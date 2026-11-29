import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('./check-manuscript-plan.mjs', import.meta.url));
const maxBytes = 32 * 1024;
const quarterPageBudget = 24;
const isId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const isSha = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function readRecord(path, kind, fields) {
  const before = lstatSync(path);
  requireThat(before.isFile(), 'Use regular local page records, not links or directories.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && before.dev === stat.dev && before.ino === stat.ino && stat.size <= maxBytes,
      'Use stable regular local page records up to 32 KiB each.');
    const buffer = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const count = readSync(fd, buffer, length, buffer.length - length, null);
      if (!count) break;
      length += count;
    }
    const after = fstatSync(fd);
    requireThat(length === stat.size && after.size === stat.size && after.mtimeMs === stat.mtimeMs &&
      after.ctimeMs === stat.ctimeMs, 'Page record changed while reading.');
    bytes = buffer.subarray(0, length);
  } finally {
    closeSync(fd);
  }
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const value = JSON.parse(raw);
  // Scan syntax-checked JSON, comparing decoded key spellings within each object.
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
  exactFields(value, ['kind', 'schemaVersion', ...fields], kind);
  requireThat(value.kind === kind && value.schemaVersion === 1, `Expected ${kind} version 1.`);
  return { value, sha256: sha(bytes) };
}

function exactFields(value, fields, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field)),
  `Invalid fields for ${label}.`);
}

function check(pagePath, planPath, claimsPath, sourcePath, reviewPath) {
  const { value: plan, sha256: pagePlanSha256 } = readRecord(pagePath, 'manuscript-page-plan',
    ['manuscriptPlanSha256', 'sections']);
  requireThat(isSha(plan.manuscriptPlanSha256), 'Expected the exact manuscript plan SHA-256.');
  requireThat(Array.isArray(plan.sections) && plan.sections.length >= 2 && plan.sections.length <= 24,
    'Expected 2 to 24 page allocations.');
  const sectionIds = new Set();
  let quarters = 0;
  for (const section of plan.sections) {
    exactFields(section, ['sectionId', 'quarterPages'], 'page allocation');
    requireThat(isId(section.sectionId) && !sectionIds.has(section.sectionId), 'Invalid or duplicate page section ID.');
    sectionIds.add(section.sectionId);
    requireThat(Number.isSafeInteger(section.quarterPages) && section.quarterPages > 0 &&
      section.quarterPages <= quarterPageBudget, 'Each allocation must be 1 to 24 whole quarter-pages.');
    quarters += section.quarterPages;
  }

  // The new declaration covers the allocation and its pinned manuscript plan together.
  // Ask the existing checker for evidence and placement findings, not for a second approval.
  const child = spawnSync(process.execPath, [checker, planPath, claimsPath, sourcePath],
    { encoding: 'utf8', timeout: 10000, maxBuffer: 8 * 1024 * 1024 });
  if (child.error) throw child.error;
  requireThat(child.status === 1 && child.stderr === '', child.stderr.trim() || 'Manuscript plan checker failed.');
  const handoff = JSON.parse(child.stdout);
  const findings = handoff.findings.filter(finding => finding.code !== 'current-approval-required');
  if (handoff.planSha256 !== plan.manuscriptPlanSha256) findings.push({ code: 'manuscript-plan-revision-mismatch' });
  if (plan.sections[0].sectionId !== 'abstract' || plan.sections.at(-1).sectionId !== 'appendix') {
    findings.push({ code: 'abstract-to-appendix-required' });
  }
  if (quarters !== quarterPageBudget) findings.push({ code: 'six-page-budget-mismatch' });
  const claimSections = new Set(handoff.sections.map(section => section.id));
  const allocatedClaimSections = [...sectionIds].filter(id => claimSections.has(id));
  if (allocatedClaimSections.length !== handoff.sections.length ||
      handoff.sections.some((section, index) => section.id !== allocatedClaimSections[index])) {
    findings.push({ code: 'claim-section-allocation-mismatch' });
  }
  if (handoff.displays.length !== 2) findings.push({ code: 'two-displays-required' });

  let approval = null;
  if (reviewPath !== undefined) {
    const { value: review } = readRecord(reviewPath, 'manuscript-page-plan-review',
      ['pagePlanSha256', 'reviewerId', 'decision']);
    requireThat(isSha(review.pagePlanSha256) && isId(review.reviewerId) &&
      ['approved', 'pending', 'declined'].includes(review.decision), 'Invalid page plan approval declaration.');
    if (review.pagePlanSha256 === pagePlanSha256) approval = review;
    else findings.push({ code: 'approval-revision-mismatch' });
  }
  if (approval?.decision !== 'approved') findings.push({ code: 'current-approval-required' });

  return {
    ...handoff,
    kind: 'manuscript-page-plan-handoff',
    status: findings.length ? 'not-ready' : 'recorded-review-ready',
    pagePlanSha256,
    pageBudget: quarterPageBudget / 4,
    plannedPages: quarters / 4,
    renderedPages: null,
    allocations: plan.sections,
    approval,
    findings,
  };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 4 || args.length === 5,
    'Usage: check-manuscript-page-plan.mjs PAGE_PLAN MANUSCRIPT_PLAN CLAIMS SOURCE [PAGE_REVIEW]');
  requireThat(args.every(path => path && !/^[\\/]{2}/.test(path)), 'Select paths on trusted local storage.');
  const report = check(...args);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.findings.length ? 1 : 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
