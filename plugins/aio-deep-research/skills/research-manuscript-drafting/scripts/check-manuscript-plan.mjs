import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const maxBytes = 256 * 1024;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const isText = value => typeof value === 'string' && value.length <= 1000 && value.trim().length > 0;
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const sameFile = (a, b) => a.dev === b.dev && a.ino === b.ino;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function readLocal(path) {
  const before = lstatSync(path);
  requireThat(before.isFile(), 'Select regular local files, not links or directories.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && sameFile(before, stat) && stat.size <= maxBytes,
      'Select stable regular local files up to 256 KiB each.');
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const n = readSync(fd, bytes, length, bytes.length - length, null);
      if (!n) break;
      length += n;
    }
    const after = fstatSync(fd);
    requireThat(length === stat.size && after.size === stat.size && after.mtimeMs === stat.mtimeMs &&
      after.ctimeMs === stat.ctimeMs, 'Input changed while reading.');
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function record(bytes, kind) {
  const raw = decode(bytes);
  const value = JSON.parse(raw);
  // Scan syntax-checked JSON without recursion; compare decoded key spellings.
  const containers = [];
  for (const [token, key] of raw.matchAll(/("(?:\\.|[^"\\])*"(?=\s*:))|"(?:\\.|[^"\\])*"|[{}\[\]]/gs)) {
    if (key !== undefined) {
      const name = JSON.parse(key);
      const keys = containers.at(-1);
      requireThat(!keys.has(name), 'Duplicate JSON object key.');
      keys.add(name);
    } else if (token === '{') containers.push(new Set());
    else if (token === '[') containers.push(null);
    else if (token === '}' || token === ']') containers.pop();
  }
  requireThat(value?.kind === kind && value.schemaVersion === 1, `Expected ${kind} version 1.`);
  return value;
}

function keys(value, names, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
    `Invalid fields for ${label}.`);
}

function list(value, min, max, label) {
  requireThat(Array.isArray(value) && value.length >= min && value.length <= max, `Invalid ${label} count.`);
  return value;
}

function pin(value, label) {
  keys(value, ['start', 'end', 'sha256'], label);
  requireThat(Number.isSafeInteger(value.start) && value.start >= 0 && Number.isSafeInteger(value.end) &&
    value.end > value.start && value.end <= maxBytes && isDigest(value.sha256), `Invalid ${label} byte span.`);
}

function matches(bytes, span) {
  if (span.end > bytes.length) return false;
  const slice = bytes.subarray(span.start, span.end);
  try { decode(slice); } catch { return false; }
  return digest(slice) === span.sha256;
}

function unique(seen, id, label) {
  requireThat(isId(id) && !seen.has(id), `Invalid or duplicate ${label} ID.`);
  seen.add(id);
}

const isBudget = n => Number.isSafeInteger(n) && n > 0 && n <= 100000;

function check(planPath, claimsPath, sourcePath, reviewPath) {
  const planBytes = readLocal(planPath);
  const claimBytes = readLocal(claimsPath);
  const sourceBytes = readLocal(sourcePath);
  const planSha256 = digest(planBytes);
  const claimFileSha256 = digest(claimBytes);
  const sourceFileSha256 = digest(sourceBytes);
  decode(claimBytes);
  decode(sourceBytes);
  const plan = record(planBytes, 'manuscript-plan');
  keys(plan, ['kind', 'schemaVersion', 'wordBudget', 'claimFileSha256', 'sourceFileSha256', 'sections', 'displays'], 'plan');
  requireThat(isBudget(plan.wordBudget) && isDigest(plan.claimFileSha256) && isDigest(plan.sourceFileSha256),
    'Expected a declared word budget and exact claim and source file digests.');

  const findings = [];
  const openItems = [];
  const claimFileCurrent = plan.claimFileSha256 === claimFileSha256;
  const sourceFileCurrent = plan.sourceFileSha256 === sourceFileSha256;
  if (!claimFileCurrent) findings.push({ code: 'claim-file-changed' });
  if (!sourceFileCurrent) findings.push({ code: 'source-file-changed' });

  const sectionIds = new Set();
  const claimIds = new Set();
  const displayIds = new Set();
  let allocatedWords = 0;
  for (const section of list(plan.sections, 1, 24, 'section')) {
    keys(section, ['id', 'title', 'words', 'claims'], 'section');
    unique(sectionIds, section.id, 'section');
    requireThat(isText(section.title) && isBudget(section.words), 'Expected a section title and word allocation.');
    allocatedWords += section.words;
    for (const claim of list(section.claims, 1, 24, 'section claim')) {
      keys(claim, ['id', 'anchor', 'evidence', 'open'], 'claim');
      unique(claimIds, claim.id, 'claim');
      const location = { sectionId: section.id, claimId: claim.id };
      pin(claim.anchor, 'claim anchor');
      if (!claimFileCurrent || !matches(claimBytes, claim.anchor)) findings.push({ code: 'claim-anchor-not-current', ...location });
      const evidence = list(claim.evidence, 0, 8, 'evidence anchor');
      const usedSpans = new Set();
      for (const span of evidence) {
        pin(span, 'evidence anchor');
        const spanKey = `${span.start}:${span.end}`;
        requireThat(!usedSpans.has(spanKey), 'Duplicate evidence anchor for a claim.');
        usedSpans.add(spanKey);
        if (!sourceFileCurrent || !matches(sourceBytes, span)) findings.push({ code: 'evidence-anchor-not-current', ...location, span });
      }
      if (claim.open !== null) {
        keys(claim.open, ['owner', 'reason'], 'open claim item');
        requireThat(isId(claim.open.owner) && isText(claim.open.reason), 'Expected an owner and reason for an open claim item.');
        openItems.push({ ...location, owner: claim.open.owner, reason: claim.open.reason });
      }
      if (!evidence.length) {
        findings.push({ code: 'missing-evidence', ...location });
        if (claim.open === null) findings.push({ code: 'open-item-owner-and-reason-required', ...location });
      }
      if (claim.open !== null) findings.push({ code: 'open-claim-item', ...location });
    }
  }
  if (allocatedWords > plan.wordBudget) findings.push({ code: 'word-budget-exceeded' });

  for (const display of list(plan.displays, 0, 24, 'display')) {
    keys(display, ['id', 'sectionId', 'source', 'owner'], 'display');
    unique(displayIds, display.id, 'display');
    requireThat((display.sectionId === null || isId(display.sectionId)) && isId(display.owner), 'Invalid display section or owner.');
    if (!sectionIds.has(display.sectionId)) findings.push({ code: 'display-unplaced', displayId: display.id });
    if (display.source === null) {
      findings.push({ code: 'display-proposed', displayId: display.id });
    } else {
      pin(display.source, 'display source anchor');
      if (!sourceFileCurrent || !matches(sourceBytes, display.source)) findings.push({ code: 'display-source-not-current', displayId: display.id });
    }
  }

  let approval = null;
  if (reviewPath !== undefined) {
    const review = record(readLocal(reviewPath), 'manuscript-plan-review');
    keys(review, ['kind', 'schemaVersion', 'decisions'], 'review');
    const revisions = new Set();
    for (const decision of list(review.decisions, 0, 32, 'review decision')) {
      keys(decision, ['planSha256', 'reviewerId', 'decision'], 'review decision');
      requireThat(isDigest(decision.planSha256) && isId(decision.reviewerId) &&
        ['approved', 'pending', 'declined'].includes(decision.decision), 'Invalid approval declaration.');
      requireThat(!revisions.has(decision.planSha256), 'Duplicate review decision key (plan SHA-256).');
      revisions.add(decision.planSha256);
      if (decision.planSha256 === planSha256) approval = decision;
    }
    if (approval === null && revisions.size) findings.push({ code: 'approval-revision-mismatch' });
  }
  if (approval?.decision !== 'approved') findings.push({ code: 'current-approval-required' });

  return { kind: 'manuscript-plan-handoff', schemaVersion: 1,
    status: findings.length ? 'not-ready' : 'recorded-review-ready', planSha256, claimFileSha256, sourceFileSha256,
    wordBudget: plan.wordBudget, allocatedWords, sections: plan.sections, displays: plan.displays,
    openItems, approval, findings };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 3 || args.length === 4, 'Usage: check-manuscript-plan.mjs PLAN CLAIMS SOURCE [REVIEW]');
  const report = check(...args);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.findings.length ? 1 : 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
