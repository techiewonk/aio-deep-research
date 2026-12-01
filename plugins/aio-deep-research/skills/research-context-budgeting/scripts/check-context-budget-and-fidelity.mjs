import { createHash } from 'node:crypto';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Resolve only against a caller-supplied local byte map, never a filesystem path.
export function resolvePin(sources, pin) {
  const bytes = pin && sources.get(pin.id);
  return Buffer.isBuffer(bytes) && sha256(bytes) === pin.sha256 ? bytes : null;
}

export function planReads(cap, proposals, sources) {
  if (![cap, ...proposals.map(p => p.pages)].every(Number.isSafeInteger) ||
      cap < 0 || proposals.some(p => p.pages <= 0)) throw new RangeError('Invalid page allowance');
  let remaining = cap;
  let stopped = false;
  const selected = [];
  const limitations = [];
  for (const { pin, pages, required = false } of proposals) {
    const reason = stopped || pages > remaining ? 'page-cap' :
      resolvePin(sources, pin) === null ? 'stale-or-missing-pin' : null;
    if (reason) {
      if (reason === 'page-cap') stopped = true;
      limitations.push({ pin, estimatedPages: pages, required, reason });
      continue;
    }
    selected.push({ pin, estimatedPages: pages });
    remaining -= pages;
  }
  return { selected, limitations, spentEstimate: cap - remaining, remaining,
    coverage: limitations.length ? 'unresolved' : 'complete-for-proposals' };
}

// Field IDs are non-sensitive schema keys; only permitted fresh values are copied.
export function proposeHandoff(fields, { allowedIds, now, maxAge }) {
  const included = [];
  const excluded = [];
  for (const field of fields) {
    const reasons = [];
    if (field.classification !== 'public' || !allowedIds.has(field.id)) reasons.push('not-permitted');
    const age = now - field.observedAt;
    if (![now, maxAge, field.observedAt, age].every(Number.isFinite) || age < 0 || age > maxAge) {
      reasons.push('stale-or-invalid');
    }
    if (reasons.length) excluded.push({ id: field.id, reasons });
    else included.push({ id: field.id, value: field.value });
  }
  return { status: 'proposed', included, excluded };
}

const lines = bytes => bytes.toString('utf8').split(/\r?\n/);

export function checkSummary(before, after, requiredPins, sources) {
  const original = new Set(lines(before));
  const summary = new Set(lines(after));
  const issues = [];
  for (const pin of requiredPins) {
    const bytes = resolvePin(sources, pin);
    const anchor = bytes?.toString('utf8');
    if (!anchor || !original.has(anchor)) issues.push({ pin, reason: 'invalid-baseline-anchor' });
    else if (!summary.has(anchor)) issues.push({ pin, reason: 'omitted-anchor' });
  }
  return { status: issues.length ? 'failed' : 'passed', beforeBytes: before.length,
    afterBytes: after.length, issues };
}

// Only the explicit allowlist is consulted. IDs are logical names, not paths to open.
export function inventoryInstructions(allowlist, loadedFiles) {
  const files = [];
  const categoryBytes = new Map();
  const byLine = new Map();
  const missing = [];
  for (const [id, category] of allowlist) {
    const bytes = loadedFiles.get(id);
    if (!Buffer.isBuffer(bytes)) {
      missing.push(id);
      continue;
    }
    files.push({ id, category, bytes: bytes.length });
    categoryBytes.set(category, (categoryBytes.get(category) ?? 0) + bytes.length);
    for (const line of new Set(lines(bytes).filter(line => line.trim().length))) {
      if (!byLine.has(line)) byLine.set(line, []);
      byLine.get(line).push(id);
    }
  }
  const duplicates = [...byLine].filter(([, ids]) => ids.length > 1)
    .map(([text, ids]) => ({ text, ids }));
  return { files, categoryBytes: Object.fromEntries(categoryBytes), duplicates, missing,
    runtimeLoadedCost: 'unobserved' };
}

export function compactContext({ cap, reserve, pressureAt }, components, sources) {
  const demand = components.reduce((sum, { pages }) => sum + pages, 0);
  if (![cap, reserve, demand, ...components.map(c => c.pages)].every(Number.isSafeInteger) ||
      reserve < 0 || reserve >= cap || !(pressureAt > 0 && pressureAt <= 1) ||
      components.some(c => c.pages <= 0)) throw new RangeError('Invalid compaction allowance');
  const usable = cap - reserve;
  const pressure = demand / usable >= pressureAt;
  let remaining = usable;
  const retained = [];
  const evicted = [];
  const blockers = [];
  const ordered = [...components.filter(c => c.mandatory), ...components.filter(c => !c.mandatory)];
  for (const { pin, pages, mandatory } of ordered) {
    const bytes = resolvePin(sources, pin);
    if (!bytes) {
      blockers.push({ pin, reason: 'unresolvable-locator' });
    } else if (mandatory && pages > remaining) {
      blockers.push({ pin, reason: 'mandatory-overflow' });
    } else if (!mandatory && (pages > remaining || pressure)) {
      evicted.push({ pin, pages, reason: pages > remaining ? 'preserve-mandatory-and-reserve' : 'pressure' });
    } else {
      retained.push({ pin, pages, bytes: Buffer.from(bytes) });
      remaining -= pages;
    }
  }
  return { status: blockers.length ? 'blocked' : 'ready', pressure, reserve, remaining,
    retained: blockers.length ? [] : retained, evicted, blockers };
}
