import { createHash } from 'node:crypto';
import { improvementQueue } from './check-readiness-improvement-queue-and-pressure-trace.mjs';

const pin = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const list = (value, max) => Array.isArray(value) && value.length <= max;
const count = value => Number.isSafeInteger(value) && value >= 0;
const sha = text => createHash('sha256').update(text).digest('hex');
function requireThat(ok, message) {
  if (!ok) throw new TypeError(message);
}

// A declared attempt and a pinned result are different; this never certifies an observation.
export function handoffReplay({ missed, intervention, artifactSha256, check, staticValidation }) {
  requireThat(label(missed) && label(intervention) && (artifactSha256 === null || pin(artifactSha256)) &&
    (check === null || (pin(check.artifactSha256) && ['pass', 'skipped', 'fail'].includes(check.status))) &&
    typeof staticValidation === 'boolean', 'Invalid handoff record');
  const manualFixture = artifactSha256 === null ? 'attempted-no-artifact' :
    check?.status === 'pass' && check.artifactSha256 === artifactSha256 ? 'pinned-check-in-fixture' : 'pending-required-check';
  return { missed, intervention, artifactSha256, check, manualFixture, recoveryEvidence: 'open',
    hostPath: 'untested', staticValidation, improvementMeasured: false };
}

export function defaultChangeReview({ validAccepted, brokenAccepted, before, after, required }) {
  requireThat(typeof validAccepted === 'boolean' && typeof brokenAccepted === 'boolean' && list(required, 16) &&
    required.length > 0 && required.every(label) && new Set(required).size === required.length &&
    [before, after].every(row => count(row?.manualHandoffs) && row.provenance && typeof row.provenance === 'object'),
    'Invalid change fixture');
  const lost = required.filter(key => !Object.hasOwn(before.provenance, key) || !pin(before.provenance[key]) ||
    !Object.hasOwn(after.provenance, key) || after.provenance[key] !== before.provenance[key]);
  const findings = [(!validAccepted || brokenAccepted) && 'detector-control-failed',
    lost.length > 0 && 'required-provenance-lost'].filter(Boolean);
  return { findings, lost, handoffsRemoved: before.manualHandoffs - after.manualHandoffs,
    recommendation: findings.length ? 'reject' : 'review-pending' };
}

export function screeningComparison(record) {
  requireThat(pin(record?.caseSha256) && label(record.id) && typeof record.titleMatch === 'boolean' &&
    ['present', 'unknown', 'absent'].includes(record.requiredField), 'Invalid screening case');
  const titleOnly = record.titleMatch ? 'include' : 'exclude';
  const evidenceFirst = !record.titleMatch || record.requiredField === 'absent' ? 'exclude' :
    record.requiredField === 'unknown' ? 'hold' : 'include';
  const drivesFixture = titleOnly === 'include' && evidenceFirst === 'hold';
  return { caseSha256: record.caseSha256, titleOnly, evidenceFirst,
    selected: drivesFixture ? 'evidence-first' : null,
    rationale: drivesFixture ? 'Title-only includes; evidence-first holds when mandatory evidence is unknown.' : null };
}

export function promptRevisionReview({ name, priorText, candidateText, fixtureSha256, rubricSha256, negativeOutput }) {
  const smallText = value => typeof value === 'string' && value.trim().length > 0 && Buffer.byteLength(value) <= 8192;
  requireThat(label(name) && [priorText, candidateText].every(smallText) && pin(fixtureSha256) && pin(rubricSha256) &&
    negativeOutput && typeof negativeOutput === 'object' && !Array.isArray(negativeOutput), 'Invalid prompt revision fixture');
  const candidateSha256 = sha(candidateText);
  const rollbackSha256 = sha(priorText);
  const evidence = { field: 'uncertainty', fixtureSha256, rubricSha256, promptSha256: candidateSha256,
    expected: 'unknown', observed: !Object.hasOwn(negativeOutput, 'uncertainty') ? 'missing' :
      negativeOutput.uncertainty === 'unknown' ? 'unknown' : 'changed' };
  return { name, candidateSha256, rollbackSha256, newDecisionRequired: candidateSha256 !== rollbackSha256, evidence,
    recommendation: evidence.observed === evidence.expected ? 'review-pending' : 'hold' };
}

export function estimatePhase({ rateRevision, cards, attempts, cap }) {
  const fields = ['uncached', 'cached', 'output'];
  requireThat(pin(rateRevision) && list(cards, 16) && list(attempts, 64) && attempts.length > 0 && count(cap), 'Invalid cost ledger');
  const rates = new Map();
  for (const card of cards) {
    requireThat(pin(card?.revision) && !rates.has(card.revision) && fields.every(key => count(card[key])), 'Invalid rate card');
    rates.set(card.revision, card);
  }
  const rate = rates.get(rateRevision);
  requireThat(rate, 'Missing pinned rate card');
  const ids = new Set();
  let total = 0;
  const rows = attempts.map(attempt => {
    requireThat(label(attempt?.id) && !ids.has(attempt.id) && fields.every(key => count(attempt[key])), 'Invalid attempt');
    ids.add(attempt.id);
    const estimate = fields.reduce((sum, key) => sum + rate[key] * attempt[key], 0);
    const crossedCap = total <= cap && total + estimate > cap;
    total += estimate;
    requireThat(count(total), 'Estimate exceeds safe integer range');
    return { id: attempt.id, estimate, cumulativeEstimate: total, crossedCap };
  });
  return { rateRevision, rows, total, capExceeded: total > cap, actualCharge: null };
}

export function compositionReplay({ reviewerEnabled, helperReturned, ledgerSha256 }) {
  requireThat(typeof reviewerEnabled === 'boolean' && typeof helperReturned === 'boolean' &&
    (ledgerSha256 === null || pin(ledgerSha256)), 'Invalid composition fixture');
  return { helperReturned, optionalHandoff: reviewerEnabled ? 'not-assessed' : 'blocked-disabled',
    caller: ledgerSha256 === null ? 'failed-missing-ledger' : 'artifact-pinned-review-pending' };
}

export function recurrentMissProposals({ observations, checks }) {
  requireThat(list(observations, 48) && list(checks, 20), 'Invalid recurrence ledger');
  const rules = new Map();
  for (const row of checks) {
    requireThat(label(row?.rule) && label(row.check) && !rules.has(row.rule) && count(row.effort) && row.effort > 0 &&
      pin(row.before) && pin(row.after) && row.before !== row.after && pin(row.fixtureSha256) &&
      [null, 'fail', 'pass'].includes(row.beforeResult) && [null, 'fail', 'pass'].includes(row.afterResult), 'Invalid rule check');
    rules.set(row.rule, { ...row, cases: new Set() });
  }
  for (const row of observations) {
    requireThat(label(row?.caseId) && rules.has(row.rule), 'Unknown rule or invalid case');
    rules.get(row.rule).cases.add(row.caseId);
  }
  const proposals = [...rules.values()].filter(row => row.cases.size >= 2);
  const { ranked } = improvementQueue(proposals.map(row => ({ id: row.rule, evidence: Math.min(row.cases.size, 3),
    effort: row.effort, eligible: true })));
  return ranked.map(({ id }) => {
    const { check, cases, before, after, fixtureSha256, beforeResult, afterResult } = rules.get(id);
    return { rule: id, check, distinctCases: cases.size, before, after, fixtureSha256, beforeResult, afterResult,
      status: beforeResult === 'fail' && afterResult === 'pass' ? 'fixture-review-pending' : 'open' };
  }).sort((a, b) => b.distinctCases - a.distinctCases);
}
