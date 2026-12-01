import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const checker = fileURLToPath(new URL('./check-manuscript-plan.mjs', import.meta.url));
const isId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value);
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isText = value => typeof value === 'string' && value.length <= 240 && value.trim().length > 0;

function requireThat(ok, reason) {
  if (!ok) throw new Error(reason);
}

function fields(record, expected, label) {
  requireThat(record && typeof record === 'object' && !Array.isArray(record) &&
    Object.keys(record).length === expected.length && expected.every(key => Object.hasOwn(record, key)), `Invalid ${label}.`);
}

function ids(values, label) {
  requireThat(Array.isArray(values) && values.length >= 1 && values.length <= 8 && values.every(isId) &&
    new Set(values).size === values.length, `Invalid ${label}.`);
}

function readTaxonomy(path) {
  const before = lstatSync(path);
  requireThat(before.isFile(), 'Taxonomy must be a regular local file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && before.ino === stat.ino && before.dev === stat.dev && stat.size <= 16 * 1024,
      'Taxonomy must be a stable regular local file of at most 16 KiB.');
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    const after = fstatSync(fd);
    requireThat(length === stat.size && after.size === stat.size && after.mtimeMs === stat.mtimeMs &&
      after.ctimeMs === stat.ctimeMs, 'Taxonomy changed while reading.');
    const exact = bytes.subarray(0, length);
    const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(exact);
    const taxonomy = JSON.parse(raw);
    const containers = [];
    for (const [token, key] of raw.matchAll(/("(?:\\.|[^"\\])*"(?=\s*:))|"(?:\\.|[^"\\])*"|[{}\[\]]/gs)) {
      if (key !== undefined) {
        const keys = containers.at(-1);
        const decoded = JSON.parse(key);
        requireThat(!keys.has(decoded), 'Duplicate taxonomy key.');
        keys.add(decoded);
      } else if (token === '{') containers.push(new Set());
      else if (token === '[') containers.push(null);
      else if (token === '}' || token === ']') containers.pop();
    }
    return { record: taxonomy, taxonomySha256: createHash('sha256').update(exact).digest('hex') };
  } finally {
    closeSync(fd);
  }
}

function checkedPlan(path, claims, sources, review) {
  const args = [checker, path, claims, sources, ...(review === undefined ? [] : [review])];
  const job = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 10000, maxBuffer: 4 * 1024 * 1024 });
  if (job.error) throw job.error;
  requireThat(job.status === 0 || job.status === 1, job.stderr?.trim() || 'Manuscript plan checker failed.');
  return JSON.parse(job.stdout);
}

const prompts = {
  methods: focus => ({
    readerQuestions: [`How was ${focus} performed?`, 'What inputs and decision rules were used?'],
    evidenceRequirements: [`A dated procedure record for ${focus} that identifies inputs and decision rules.`],
    passConditions: ['A reader can reconstruct the procedure and its boundaries from the pinned records.',
      'Each claim has current supporting evidence and no open dispute.'],
  }),
  synthesis: focus => ({
    readerQuestions: [`What do the records show about ${focus}?`, 'Where does the evidence stop or disagree?'],
    evidenceRequirements: [`Pinned comparison records for ${focus}, with coverage and counterexamples identified.`],
    passConditions: ['The conclusion stays within the observed cases and acknowledges disagreement or missing coverage.',
      'Each claim has current supporting evidence and no open dispute.'],
  }),
};

function check(taxonomyPath, basePath, revisedPath, claimsPath, sourcesPath, reviewPath) {
  const { record, taxonomySha256 } = readTaxonomy(taxonomyPath);
  fields(record, ['kind', 'schemaVersion', 'revision', 'sections', 'displayDecisions'], 'taxonomy');
  requireThat(record.kind === 'taxonomy-section-questions' && record.schemaVersion === 1, 'Expected taxonomy-section-questions version 1.');
  const { revision } = record;
  fields(revision, ['basePlanSha256', 'revisedPlanSha256', 'reason', 'removedSectionIds', 'reviewedSectionIds'], 'scope revision');
  requireThat(isDigest(revision.basePlanSha256) && isDigest(revision.revisedPlanSha256) &&
    revision.basePlanSha256 !== revision.revisedPlanSha256 && isText(revision.reason), 'Expected an exact, declared scope revision.');
  ids(revision.removedSectionIds, 'removed section IDs');
  ids(revision.reviewedSectionIds, 'reviewed section IDs');

  const base = checkedPlan(basePath, claimsPath, sourcesPath, reviewPath);
  const revised = checkedPlan(revisedPath, claimsPath, sourcesPath, reviewPath);
  requireThat(base.planSha256 === revision.basePlanSha256 && revised.planSha256 === revision.revisedPlanSha256,
    'Scope revision plan pins do not match.');
  requireThat(base.claimFileSha256 === revised.claimFileSha256 && base.sourceFileSha256 === revised.sourceFileSha256 &&
    ![base, revised].some(plan => plan.findings.some(row => ['claim-file-changed', 'source-file-changed'].includes(row.code))),
  'Scope revision requires the same pinned claim and source files.');

  const removed = new Set(revision.removedSectionIds);
  const retained = base.sections.filter(section => !removed.has(section.id));
  requireThat(base.sections.length - retained.length === removed.size &&
    isDeepStrictEqual(retained.map(section => section.id), revised.sections.map(section => section.id)),
  'Section changes do not match the declared scope removal.');
  const missingReviewed = revision.reviewedSectionIds.filter(id => !retained.some(section => section.id === id));
  requireThat(missingReviewed.length === 0, 'Reviewed sections may not be removed.');

  const findings = [...revised.findings];
  const preservedReviewedSectionIds = [];
  for (const id of revision.reviewedSectionIds) {
    if (isDeepStrictEqual(retained.find(section => section.id === id), revised.sections.find(section => section.id === id))) {
      preservedReviewedSectionIds.push(id);
    } else findings.push({ code: 'reviewed-section-changed', sectionId: id });
  }

  requireThat(Array.isArray(record.sections) && record.sections.length === revised.sections.length &&
    record.sections.length <= 8, 'Taxonomy must cover the retained sections.');
  const sectionBriefs = record.sections.map((leaf, index) => {
    fields(leaf, ['sectionId', 'category', 'focus'], 'taxonomy leaf');
    const section = revised.sections[index];
    requireThat(leaf.sectionId === section.id && typeof leaf.category === 'string' &&
      Object.hasOwn(prompts, leaf.category) && isText(leaf.focus),
      'Expected ordered taxonomy leaves with a known category and a focus.');
    const requirements = prompts[leaf.category](leaf.focus);
    const claimCoverage = section.claims.map(claim => {
      const gaps = revised.findings.filter(row => row.claimId === claim.id);
      const currentSource = !gaps.some(row => row.code === 'claim-anchor-not-current') &&
        claim.evidence.some(span => !gaps.some(row => row.code === 'evidence-anchor-not-current' && isDeepStrictEqual(row.span, span)));
      return { claimId: claim.id, currentSource };
    });
    const hasSupportingSource = claimCoverage.some(row => row.currentSource);
    if (!hasSupportingSource) findings.push({ code: 'section-without-supporting-source', sectionId: section.id });
    return { ...leaf, ...requirements, hasSupportingSource, claimCoverage };
  });

  requireThat(Array.isArray(record.displayDecisions) && record.displayDecisions.length === revised.displays.length &&
    record.displayDecisions.length <= 8, 'Taxonomy must account for every display.');
  const displayDecisions = record.displayDecisions.map((decision, index) => {
    fields(decision, ['displayId', 'claimIds'], 'display decision');
    ids(decision.claimIds, 'display claim IDs');
    const display = revised.displays[index];
    const section = revised.sections.find(section => section.id === display.sectionId);
    requireThat(decision.displayId === display.id && section &&
      decision.claimIds.every(id => section.claims.some(claim => claim.id === id)),
    'Display decision must name its placed display and claims from the owning section.');
    return { ...decision, ...display, fulfilled: !revised.findings.some(row => row.displayId === display.id) };
  });

  return { kind: 'taxonomy-section-handoff', schemaVersion: 1, status: findings.length ? 'not-ready' : 'recorded-review-ready',
    taxonomySha256, revision, preservedReviewedSectionIds, baseApproval: base.approval, approval: revised.approval,
    claimFileSha256: revised.claimFileSha256, sourceFileSha256: revised.sourceFileSha256,
    wordBudget: revised.wordBudget, allocatedWords: revised.allocatedWords, sectionBriefs, displayDecisions,
    openItems: revised.openItems, findings };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 5 || args.length === 6,
    'Usage: check-taxonomy-section-questions.mjs TAXONOMY BASE_PLAN REVISED_PLAN CLAIMS SOURCES [REVIEW]');
  const report = check(...args);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.findings.length ? 1 : 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
