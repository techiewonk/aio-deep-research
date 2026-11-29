import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-manuscript-plan.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const positive = (n, max) => Number.isSafeInteger(n) && n > 0 && n <= max;
function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}
function fields(value, names, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)), `Invalid ${label} fields.`);
}
function record(path, kind, names) {
  const before = lstatSync(path);
  requireThat(before.isFile(), 'Use regular local records, not links or directories.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && stat.dev === before.dev && stat.ino === before.ino && stat.size <= 64 * 1024,
      'Use stable regular local records up to 64 KiB each.');
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    const after = fstatSync(fd);
    requireThat(size === stat.size && stat.size === after.size && stat.mtimeMs === after.mtimeMs &&
      stat.ctimeMs === after.ctimeMs, 'Record changed while reading.');
    bytes = buffer.subarray(0, size);
  } finally { closeSync(fd); }
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const value = JSON.parse(raw);
  const stack = [];
  for (const [token, key] of raw.matchAll(/("(?:\\.|[^"\\])*"(?=\s*:))|"(?:\\.|[^"\\])*"|[{}\[\]]/gs)) {
    if (key !== undefined) {
      const name = JSON.parse(key);
      requireThat(!stack.at(-1).has(name), 'Duplicate JSON object key.');
      stack.at(-1).add(name);
    } else if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
  }
  fields(value, ['kind', 'schemaVersion', ...names], kind);
  requireThat(value.kind === kind && value.schemaVersion === 1, `Expected ${kind} version 1.`);
  return { value, sha256: sha(bytes) };
}
function index(rows, count, name) {
  requireThat(Array.isArray(rows) && rows.length === count, `Expected one ${name} per corresponding plan entry.`);
  const byId = new Map();
  for (const row of rows) {
    requireThat(id(row?.id) && !byId.has(row.id), `Invalid or duplicate ${name} ID.`);
    byId.set(row.id, row);
  }
  return byId;
}

function check(evidencePath, planPath, claimsPath, sourcePath, reviewPath) {
  const { value, sha256: evidencePlanSha256 } = record(evidencePath, 'section-evidence-plan',
    ['manuscriptPlanSha256', 'pageLimit', 'allocations', 'claims', 'figures']);
  requireThat(digest(value.manuscriptPlanSha256) && positive(value.pageLimit, 100), 'Expected a plan digest and a page limit of 1 to 100.');
  const child = spawnSync(process.execPath, [checker, planPath, claimsPath, sourcePath],
    { encoding: 'utf8', timeout: 10000, maxBuffer: 16 * 1024 * 1024 });
  if (child.error) throw child.error;
  requireThat(child.status === 1 && child.stderr === '', child.stderr.trim() || 'Manuscript plan checker failed.');
  const base = JSON.parse(child.stdout);
  requireThat(base.planSha256 === value.manuscriptPlanSha256, 'Manuscript plan revision does not match.');
  const planningBlockers = [];
  const draftBlockers = [];
  for (const finding of base.findings) {
    if (finding.code === 'current-approval-required') continue; // This layer has its own pinned review record.
    if (['missing-evidence', 'open-claim-item', 'display-proposed'].includes(finding.code)) draftBlockers.push(finding);
    else planningBlockers.push(finding);
  }
  const locatorCodes = new Set(['claim-file-changed', 'source-file-changed', 'claim-anchor-not-current',
    'evidence-anchor-not-current', 'display-source-not-current']);
  const locatorsCurrent = !planningBlockers.some(row => locatorCodes.has(row.code));

  const pageRows = index(value.allocations, base.sections.length, 'page allocation');
  const claimRows = index(value.claims, base.sections.reduce((sum, row) => sum + row.claims.length, 0), 'claim binding');
  const figureRows = index(value.figures, base.displays.length, 'figure declaration');
  const figures = base.displays.map(display => {
    const row = figureRows.get(display.id);
    fields(row, ['id', 'render'], 'figure declaration');
    requireThat(row.render === null, 'This planning check only accepts proposed figures with an explicit null render.');
    draftBlockers.push({ code: 'figure-not-rendered', displayId: display.id });
    return { ...display, status: 'proposed', render: null };
  });
  let quarters = 0;
  const dispositions = new Set();
  const candidates = [];
  const sections = base.sections.map(section => {
    const page = pageRows.get(section.id);
    fields(page, ['id', 'quarterPages'], 'page allocation');
    requireThat(positive(page.quarterPages, 400), 'Expected 1 to 400 quarter-pages per section.');
    quarters += page.quarterPages;
    let plannedClaimWords = 0;
    const claims = section.claims.map(claim => {
      const row = claimRows.get(claim.id);
      fields(row, ['id', 'words', 'outcomes', 'figureIds', 'review', 'wording'], 'claim binding');
      requireThat(positive(row.words, 100000), 'Expected a positive claim word allocation.');
      plannedClaimWords += row.words;
      fields(row.review, ['id', 'stance', 'adjudication'], 'claim review disposition');
      const { stance, adjudication } = row.review;
      requireThat(id(row.review.id) && !dispositions.has(row.review.id) &&
        ((stance === 'supported' && adjudication === 'not-required') ||
          (['pending', 'disputed'].includes(stance) && adjudication === 'pending')), 'Invalid claim review disposition.');
      dispositions.add(row.review.id);
      requireThat(Array.isArray(row.figureIds) && row.figureIds.length > 0 && row.figureIds.length <= figures.length &&
        new Set(row.figureIds).size === row.figureIds.length && row.figureIds.every(figureId => figureRows.has(figureId)),
      'Bind each claim to known, distinct figure IDs.');
      requireThat(Array.isArray(row.outcomes) && row.outcomes.length >= 1 && row.outcomes.length <= 8, 'Declare 1 to 8 required result IDs per claim.');
      const usedIds = new Set();
      const usedSpans = new Set();
      const outcomes = row.outcomes.map(outcome => {
        fields(outcome, ['id', 'evidenceIndex'], 'required result');
        requireThat(id(outcome.id) && !usedIds.has(outcome.id), 'Invalid or duplicate result ID for claim.');
        usedIds.add(outcome.id);
        const at = outcome.evidenceIndex;
        requireThat(at === null || (Number.isSafeInteger(at) && at >= 0 && at < claim.evidence.length && !usedSpans.has(at)),
          'Each result locator must reference a distinct evidence span for its claim.');
        if (at !== null) usedSpans.add(at);
        return { id: outcome.id, evidence: at === null ? null : claim.evidence[at] };
      });
      requireThat(usedSpans.size === claim.evidence.length, 'Every claim evidence span must belong to a named result.');
      const location = { sectionId: section.id, claimId: claim.id };
      const missing = outcomes.some(outcome => outcome.evidence === null);
      if (missing) {
        draftBlockers.push({ code: 'required-result-missing', ...location });
        if (!claim.open) planningBlockers.push({ code: 'missing-source-unassigned', ...location });
      }
      if (adjudication === 'pending') {
        draftBlockers.push({ code: 'claim-adjudication-pending', ...location });
        if (!claim.open) planningBlockers.push({ code: 'pending-claim-unassigned', ...location });
      }
      requireThat(row.wording === null || (typeof row.wording === 'string' && row.wording.length > 0 &&
        row.wording.length <= 1000 && Buffer.from(row.wording).toString() === row.wording &&
        sha(row.wording) === claim.anchor.sha256), 'Claim wording must match its pinned anchor exactly.');
      if (stance === 'supported' && !claim.open && !missing && row.wording !== null) {
        candidates.push({ ...location, wording: row.wording });
      }
      return { id: claim.id, anchor: claim.anchor, words: row.words, outcomes, figureIds: row.figureIds,
        review: row.review, open: claim.open };
    });
    if (plannedClaimWords > section.words) planningBlockers.push({ code: 'section-word-budget-exceeded', sectionId: section.id });
    return { id: section.id, title: section.title, quarterPages: page.quarterPages, wordAllocation: section.words,
      plannedClaimWords, claims };
  });
  if (quarters > value.pageLimit * 4) planningBlockers.push({ code: 'page-budget-exceeded' });
  let review = null;
  let reviewSha256 = null;
  if (reviewPath !== undefined) {
    const receipt = record(reviewPath, 'section-evidence-plan-review', ['evidencePlanSha256', 'reviewerId', 'decision']);
    const row = receipt.value;
    requireThat(digest(row.evidencePlanSha256) && id(row.reviewerId) &&
      ['accepted', 'pending', 'declined'].includes(row.decision), 'Invalid planning review record.');
    if (row.evidencePlanSha256 !== evidencePlanSha256) planningBlockers.push({ code: 'review-revision-mismatch' });
    else {
      review = { reviewerId: row.reviewerId, decision: row.decision };
      reviewSha256 = receipt.sha256;
    }
  }
  if (review?.decision !== 'accepted') planningBlockers.push({ code: 'current-planning-review-required' });
  const accepted = planningBlockers.length === 0;
  return { kind: 'section-evidence-readiness', schemaVersion: 1, planningStatus: accepted ? 'recorded-review-accepted' : 'not-accepted',
    draftReady: false, evidencePlanSha256, manuscriptPlanSha256: base.planSha256, claimFileSha256: base.claimFileSha256,
    sourceFileSha256: base.sourceFileSha256, reviewSha256, review, locatorsCurrent, pageLimit: value.pageLimit,
    plannedPages: quarters / 4, renderedPages: null, wordBudget: base.wordBudget, allocatedWords: base.allocatedWords,
    sections, figures, planningBlockers, draftBlockers, reviewedWording: accepted ? candidates : [] };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 4 || args.length === 5,
    'Usage: check-section-evidence-readiness.mjs EVIDENCE_PLAN MANUSCRIPT_PLAN CLAIMS SOURCE [PLANNING_REVIEW]');
  requireThat(args.every(path => path && !/^[\\/]{2}/.test(path)), 'Select paths on trusted local storage.');
  const report = check(...args);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.planningBlockers.length ? 1 : 0;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON record.' : error.message);
  process.exitCode = 2;
}
