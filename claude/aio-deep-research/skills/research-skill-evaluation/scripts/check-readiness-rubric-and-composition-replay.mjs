import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readiness } from './check-readiness-improvement-queue-and-pressure-trace.mjs';
import { compositionReplay } from './check-skill-change-evidence.mjs';

// Pure checks over bounded fictional records. Paths are manifest labels only.
const text = value => typeof value === 'string' && value.length <= 512 && value.trim().length > 0;
const id = value => text(value) && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const rows = value => Array.isArray(value) && value.length <= 100;
const count = value => Number.isSafeInteger(value) && value >= 0;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sortText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const RUBRIC = 'readiness-static-v1';
function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
function distinct(items, key, valid, message) {
  requireThat(rows(items), message);
  const map = new Map();
  for (const item of items) {
    requireThat(valid(item) && !map.has(key(item)), message);
    map.set(key(item), item);
  }
  return map;
}

function staticReview({ revision, skillText, archivePaths, unreadableResources, trigger, steps }) {
  requireThat(id(revision) && ['bounded', 'catch-all'].includes(trigger), 'Invalid static pins or trigger');
  const stepById = distinct(steps, row => row.id, row => id(row?.id) &&
    (row.outcomeField === null || id(row.outcomeField)), 'Invalid workflow steps');
  requireThat(stepById.size > 0, 'Expected at least one workflow step');
  requireThat(rows(archivePaths) && [...archivePaths].every(path => typeof path === 'string' && path.length <= 512), 'Invalid manifest record');
  const base = readiness({ skillText, archivePaths, helperStatus: 'not-run', behaviorStatus: 'not-run' });
  const included = new Set(archivePaths);
  const unreadable = distinct(unreadableResources, path => path,
    path => text(path) && path !== 'SKILL.md' && included.has(path), 'Expected unreadable required resources listed in manifest');
  const findings = [];
  const record = (criterion, severity, priority, disposition, evidence, repair) =>
    findings.push({ criterion, severity, priority, disposition, evidence, repair });
  const hasSkill = included.has('SKILL.md');
  if (base.packaging !== 'passed') record('archive-paths', 'blocker', 10, 'failed', base.packaging, 'Replace the invalid manifest entries.');
  if (!hasSkill) record('mandatory-file', 'blocker', 20, 'failed', 'SKILL.md', 'Include the mandatory skill file.');
  if (hasSkill && base.metadata !== 'passed') record('metadata', 'blocker', 30, 'failed', base.metadata, 'Correct the skill header.');
  const unresolvedLinks = hasSkill ? base.unresolvedLinks : [];
  for (const path of unresolvedLinks) record('local-reference', 'blocker', 40, 'failed', path, 'Correct the reference or include its target.');
  for (const path of unreadable.keys()) record('local-reference', 'blocker', 40, 'incomplete', path, 'Obtain a readable required resource and reinspect it.');
  for (const { id: stepId, outcomeField } of stepById.values()) {
    if (outcomeField === null) record('observable-outcome', 'advisory', 50, 'failed', stepId, 'Name a field to check when the step completes.');
  }
  if (trigger === 'catch-all') record('trigger-scope', 'advisory', 60, 'failed', trigger, 'Specify a bounded trigger.');
  findings.sort((a, b) => a.priority - b.priority || sortText(a.evidence, b.evidence));
  const verdicts = {
    archivePaths: base.packaging === 'passed' ? 'passed' : 'failed',
    mandatoryFile: hasSkill ? 'passed' : 'failed',
    metadata: hasSkill ? base.metadata === 'passed' ? 'passed' : 'failed' : 'untested',
    localReferences: !hasSkill ? 'untested' : unresolvedLinks.length ? 'failed' : unreadable.size ? 'incomplete' : 'passed',
    observableOutcome: findings.some(row => row.criterion === 'observable-outcome') ? 'failed' : 'passed',
    triggerScope: trigger === 'bounded' ? 'passed' : 'failed',
  };
  const packaging = base.packaging === 'passed' && hasSkill ? 'passed' : 'failed';
  const inspection = unreadable.size ? 'partial' : 'complete';
  const status = findings.some(row => row.severity === 'blocker' && row.disposition === 'failed') ? 'failed'
    : inspection === 'partial' ? 'incomplete' : 'passed';
  return { revision, rubric: RUBRIC, staticSha256: sha(JSON.stringify([
    skillText, [...archivePaths].sort(sortText), [...unreadable.keys()].sort(sortText), trigger,
    [...stepById.values()].sort((a, b) => sortText(a.id, b.id)).map(row => [row.id, row.outcomeField]),
  ])), packaging, status, inspection, criteria: verdicts, findings,
  score: { passed: Object.values(verdicts).filter(status => status === 'passed').length, total: Object.keys(verdicts).length } };
}

export function readinessReview({ bundle, checks, aggregateScore = null }) {
  requireThat(aggregateScore === null || (Number.isFinite(aggregateScore) && aggregateScore >= 0 && aggregateScore <= 100), 'Invalid supplied score');
  const structure = staticReview(bundle);
  const fixtures = [...distinct(checks, row => row.id, row => id(row?.id) &&
    (row.kind === 'comparison' ? text(row.expected) && text(row.actual) && typeof row.severe === 'boolean'
      : ['unavailable', 'timeout', 'skipped'].includes(row.kind) && text(row.reason)), 'Invalid behavior check').values()]
    .map(row => row.kind === 'comparison' ? { id: row.id, expected: row.expected, actual: row.actual,
      status: row.expected === row.actual ? 'passed' : row.severe ? 'severe-wrong-output' : 'wrong-output' }
      : { id: row.id, status: row.kind, reason: row.reason });
  const status = fixtures.length === 0 ? 'untested' : fixtures.some(row => row.status.endsWith('wrong-output')) ? 'failed'
    : fixtures.every(row => row.status === 'passed') ? 'passed' : 'incomplete';
  return { structure, behavior: { status, fixtures }, aggregateScore, activation: 'not-observed',
    recommendation: structure.status === 'passed' && !structure.findings.length && status === 'passed' ? 'review-ready' : 'hold' };
}

export function recheckReadiness(before, changed) {
  const prior = staticReview(before);
  const next = staticReview(changed);
  requireThat(prior.revision !== next.revision && prior.staticSha256 !== next.staticSha256, 'Expected a changed static revision and inputs');
  return { prior: { revision: prior.revision, staticSha256: prior.staticSha256 }, next };
}

// The optimizer record lists cases exposed during tuning. Both ID and exact UTF-8 content must be disjoint.
export function typedPromptReplay({ optimizer, heldOut, intermediate }) {
  const readCases = cases => distinct(cases, row => row.id, row => id(row?.id) && text(row.fixture), 'Invalid prompt cases');
  requireThat(id(optimizer?.revision) && text(optimizer?.candidate), 'Invalid optimizer record');
  const tuned = readCases(optimizer.tuningCases);
  const evaluation = readCases(heldOut);
  requireThat(tuned.size && evaluation.size, 'Expected both tuning and evaluation cases');
  const tunedHashes = new Set([...tuned.values()].map(row => sha(row.fixture)));
  const reused = [...evaluation.values()].flatMap(row => {
    const byId = tuned.has(row.id);
    const byContent = tunedHashes.has(sha(row.fixture));
    return byId || byContent ? [{ id: row.id, byId, byContent }] : [];
  });
  // Select stage: one fictional item ID and nonnegative count; rendering only reads validated fields.
  const valid = intermediate !== null && typeof intermediate === 'object' && !Array.isArray(intermediate) &&
    Object.keys(intermediate).length === 2 && Object.hasOwn(intermediate, 'item') && Object.hasOwn(intermediate, 'count') &&
    id(intermediate.item) && count(intermediate.count);
  return { optimizer: { revision: optimizer.revision, candidateSha256: sha(optimizer.candidate) },
    intermediate: valid ? 'accepted' : 'rejected-malformed', split: reused.length ? 'invalid-tuning-reuse' : 'disjoint-records', reused,
    rendered: valid && !reused.length ? `${intermediate.item}: ${intermediate.count}` : null,
    evaluation: valid && !reused.length ? 'ready-for-scoring' : 'invalid' };
}

function sentenceSpan(prose) {
  // Toy readability rule: maximum words per sentence. Not a human readability judgment.
  return Math.max(...prose.split(/[.!?]+/u).filter(sentence => sentence.trim()).map(sentence => sentence.trim().split(/\s+/u).length), 0);
}

export function guidanceReplay({ mode, expectedRevision, pinnedSource, table, originalProse, reviewerEnabled, helper, callerArtifact }) {
  requireThat(['inline', 'forked'].includes(mode) && id(expectedRevision) && id(pinnedSource?.item) && count(pinnedSource?.count) &&
    text(originalProse) && typeof helper?.activated === 'boolean' && typeof helper?.returned === 'boolean' &&
    typeof reviewerEnabled === 'boolean' && (!helper.returned || helper.activated) &&
    (mode !== 'forked' || !helper.returned || text(helper.suggestion)), 'Invalid guidance fixture');
  const expected = distinct(table, row => row.item, row => id(row?.item) && count(row.count), 'Invalid expected table');
  requireThat(expected.get(pinnedSource.item)?.count === pinnedSource.count, 'Expected table differs from pinned source');
  const optional = compositionReplay({ reviewerEnabled, helperReturned: helper.returned, ledgerSha256: null });
  const artifact = callerArtifact ?? {};
  const outputTable = rows(artifact.table) && artifact.table.every(row => id(row?.item) && count(row.count)) ? artifact.table : [];
  const retainedTable = isDeepStrictEqual(outputTable, table);
  const preservedSource = outputTable.filter(row => row.item === pinnedSource.item).length === 1 &&
    outputTable.find(row => row.item === pinnedSource.item)?.count === pinnedSource.count &&
    isDeepStrictEqual(artifact.summary?.source, pinnedSource);
  const revisionLinked = artifact.summary?.revision === expectedRevision;
  const afterSpan = text(artifact.prose) ? sentenceSpan(artifact.prose) : 0;
  const readability = { before: sentenceSpan(originalProse), after: afterSpan,
    improved: afterSpan > 0 && afterSpan < sentenceSpan(originalProse) };
  const reasons = [!helper.returned && 'helper-did-not-return', !callerArtifact && 'missing-final-artifact',
    !retainedTable && 'table-changed-or-missing', !preservedSource && 'source-not-preserved', !revisionLinked && 'summary-not-revision-linked',
    (mode === 'inline' ? !readability.improved && 'readability-not-improved' : !afterSpan && 'missing-prose')].filter(Boolean);
  return { mode, modeled: true, helperActivated: helper.activated, helperReturned: helper.returned,
    helperSuggestion: mode === 'forked' && helper.returned ? helper.suggestion : null,
    optionalHandoff: optional.optionalHandoff, retainedTable, preservedSource, revisionLinked, readability,
    continuation: reasons.length ? 'failed' : 'passed', reasons };
}

export { compositionReplay };
