import { createHash } from 'node:crypto';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readPinned(ref) {
  if (!ref || !Buffer.isBuffer(ref.bytes) || sha256(ref.bytes) !== ref.sha256) {
    throw new Error('byte pin mismatch');
  }
  return ref.bytes;
}

// This reads only the small JSON page-list format. It does not open slides or execute an extractor.
export function checkPageLineage(source, intermediary, extracts) {
  const pages = JSON.parse(readPinned(source).toString('utf8'));
  const receipt = JSON.parse(readPinned(intermediary).toString('utf8'));
  if (receipt.sourceSha256 !== source.sha256) return { status: 'stale-intermediary' };
  if (!Array.isArray(pages) || !Array.isArray(receipt.pages) || !extracts.length ||
      extracts.length !== receipt.pages.length) throw new Error('page inventory mismatch');
  const seen = new Set();
  const mappings = receipt.pages.map((entry, index) => {
    const { page, slideId, imageSha256 } = entry;
    if (!Number.isSafeInteger(page) || page < 1 || seen.has(page) ||
        pages[page - 1]?.id !== slideId || typeof slideId !== 'string' ||
        typeof pages[page - 1].image !== 'string') {
      throw new Error('invalid page locator');
    }
    seen.add(page);
    readPinned(extracts[index]);
    if (imageSha256 !== extracts[index].sha256 || imageSha256 !== sha256(Buffer.from(pages[page - 1].image))) {
      throw new Error('image does not match pinned page');
    }
    return { page, slideId, imageSha256 };
  });
  return { status: 'mapped', sourceSha256: source.sha256, intermediarySha256: intermediary.sha256, mappings };
}

export function repairLabels(figure, labelMap) {
  const blocks = JSON.parse(readPinned(figure).toString('utf8'));
  const map = JSON.parse(readPinned(labelMap).toString('utf8'));
  if (map.figureSha256 !== figure.sha256) throw new Error('stale label map');
  if (!Array.isArray(blocks) || !Array.isArray(map.entries) ||
      blocks.some((block) => typeof block?.id !== 'string' || !block.id.trim() || typeof block.text !== 'string') ||
      new Set(blocks.map(({ id }) => id)).size !== blocks.length ||
      map.entries.some((entry) => typeof entry?.id !== 'string' || !entry.id.trim() ||
        typeof entry.before !== 'string' || typeof entry.after !== 'string' || !entry.after.trim())) {
    throw new Error('invalid label records');
  }
  const log = [];
  const repaired = blocks.map((block) => {
    const candidates = [...new Set(map.entries
      .filter((entry) => entry.id === block.id && entry.before === block.text).map((entry) => entry.after))];
    if (candidates.length !== 1) {
      log.push({ id: block.id, before: block.text, status: 'open', reason: candidates.length ? 'ambiguous' : 'unmapped' });
      return { ...block };
    }
    log.push({ id: block.id, before: block.text, after: candidates[0], status: 'corrected' });
    return { ...block, text: candidates[0] };
  });
  return { figureSha256: figure.sha256, mapSha256: labelMap.sha256, repaired, log };
}

// Interpolate in log space from operator-supplied mark coordinates and axis ticks.
export function estimateLogAxis(exportRef, { axis, marks, exportSha256 }) {
  readPinned(exportRef);
  if (exportSha256 !== exportRef.sha256) throw new Error('stale mark readings');
  const [{ pixel: p0, value: v0 }, { pixel: p1, value: v1 }] = axis;
  if (axis.length !== 2 || ![p0, p1, v0, v1].every(Number.isFinite) || p0 === p1 || v0 <= 0 || v1 <= 0 || v0 === v1) {
    throw new Error('invalid log calibration');
  }
  return marks.map(({ id, pixel, status }) => {
    const record = { id, kind: 'plot-estimate', exportSha256 };
    if (status === 'obscured') return { ...record, status, value: null };
    if (status !== 'visible' || !Number.isFinite(pixel) || pixel < Math.min(p0, p1) || pixel > Math.max(p0, p1)) {
      throw new Error('mark outside calibrated axis or missing visibility');
    }
    const weight = (pixel - p0) / (p1 - p0);
    const value = Math.exp((1 - weight) * Math.log(v0) + weight * Math.log(v1));
    if (!Number.isFinite(value) || value <= 0) throw new Error('estimate outside numeric range');
    return { ...record, status: 'estimated', value };
  });
}

export function checkComponentVersions(requirementsRef, figures) {
  const requirements = JSON.parse(readPinned(requirementsRef).toString('utf8'));
  const findings = [];
  for (const { id, exportRef, componentRef } of figures) {
    readPinned(exportRef);
    const { figureSha256, components } = JSON.parse(readPinned(componentRef).toString('utf8'));
    if (figureSha256 !== exportRef.sha256) throw new Error('stale component inventory');
    const seen = new Set();
    for (const { id: component, version } of components) {
      if (seen.has(component) || !Object.hasOwn(requirements, component) || typeof version !== 'string') {
        throw new Error('duplicate or undeclared component');
      }
      seen.add(component);
      const expected = requirements[component];
      if (expected !== version) findings.push({ figure: id, figureSha256, component, version, expected });
    }
  }
  return { requirementsSha256: requirementsRef.sha256, findings };
}

// Drafts use whole-line placeholder and figure directive records, not arbitrary Markdown syntax.
export function checkInsertion({ before, after, variants, handoff }) {
  const original = readPinned(before).toString('utf8');
  const revised = readPinned(after).toString('utf8');
  const plan = JSON.parse(readPinned(handoff).toString('utf8'));
  const blockers = [];
  if (plan.beforeSha256 !== before.sha256 || plan.afterSha256 !== after.sha256) blockers.push('stale-draft');
  const candidateById = new Map(variants.map(({ id, exportRef }) => {
    readPinned(exportRef);
    return [id, exportRef.sha256];
  }));
  const choices = plan.candidates;
  if (variants.length !== 2 || candidateById.size !== 2 || choices.length !== 2 ||
      new Set(choices.map(({ id }) => id)).size !== 2 ||
      choices.some(({ id, exportSha256 }) => !candidateById.has(id) || candidateById.get(id) !== exportSha256)) {
    throw new Error('candidate inventory mismatch');
  }
  const chosen = choices.find(({ disposition }) => disposition === 'selected');
  const rejected = choices.find(({ disposition }) => disposition === 'rejected');
  const { slot, label, caption } = plan;
  const token = /^[a-z][a-z0-9-]*$/;
  if (!chosen || !rejected || ![chosen.id, rejected.id, slot, label].every((id) => typeof id === 'string' && token.test(id)) ||
      typeof caption !== 'string' || !caption.trim() || /[\r\n]/.test(caption)) throw new Error('invalid insertion plan');
  const slotLine = `@figure-slot(${slot})`;
  const expectedLine = `@figure(${chosen.id}) [${label}] ${caption}`;
  const refs = revised.split(/\r?\n/);
  const targetStart = `@figure(${chosen.id})`;
  const originalLines = original.split(/\r?\n/);
  if (originalLines.filter((line) => line === slotLine).length !== 1 ||
      refs.includes(slotLine) || refs.filter((line) => line.startsWith(targetStart)).length !== 1 ||
      refs[originalLines.indexOf(slotLine)] !== expectedLine) blockers.push('placement-label-or-caption');
  if (revised.includes(`@figure(${rejected.id})`)) blockers.push('rejected-variant-reference');
  return { handoffSha256: handoff.sha256, candidates: choices, blockers };
}
