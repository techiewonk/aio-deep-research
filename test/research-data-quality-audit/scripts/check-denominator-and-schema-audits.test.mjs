import assert from 'node:assert/strict';
import test from 'node:test';
import { auditChannels, reconcileWindow, diffSamples, auditActivations, auditScores, diagnoseDropOff } from '../../../skills/research-data-quality-audit/scripts/check-denominator-and-schema-audits.mjs';

const outreach = () => [
  { id: 'notice', viewDefinition: 'opened', followUpDaysKey: '14d', mature: true,
    view: { eligible: 30, observed: 20 }, completion: { eligible: 16, observed: 8,
      aligned: { basis: 'matched-intake-at-day-7', eligible: 4, observed: 2 } }, retention: { eligible: 8, observed: 0 } },
  { id: 'bulletin', viewDefinition: 'delivered', followUpDaysKey: '7d', mature: false,
    view: { eligible: 24, observed: 22 }, completion: { eligible: 12, observed: 2,
      aligned: { basis: 'matched-intake-at-day-7', eligible: 4, observed: 1 } }, retention: { eligible: 2, observed: 0 } },
];

test('F-8b534cc90262e7a2 d7766405 original: compare one aligned stage only', () => {
  const input = outreach();
  const result = auditChannels(input);
  assert.equal(result.pooledLift, 'blocked');
  assert.deepEqual(result.boundedComparison, { stage: 'completion', basis: 'matched-intake-at-day-7', interpretation: 'descriptive-only', records: [
    { id: 'notice', eligible: 4, observed: 2, rate: 0.5 }, { id: 'bulletin', eligible: 4, observed: 1, rate: 0.25 },
  ] });
  input[1].completion.aligned.basis = 'other-basis';
  assert.equal(auditChannels(input).boundedComparison, null);
});

test('F-8b534cc90262e7a2 d7766405 consolidated: stage denominators and immature retention', () => {
  const result = auditChannels(outreach());
  assert.equal(result.pooledLift, 'blocked');
  assert.deepEqual(result.channels.map(({ stages }) => Object.values(stages).map(s => s.eligible)), [[30, 16, 8], [24, 12, 2]]);
  assert.deepEqual(result.channels.map(({ stages }) => [stages.retention.status, stages.retention.rate]), [['verified', 0], ['immature', null]]);
});

test('F-8b534cc90262e7a2 920226ab original: subtotal is included and follow-up is not final', () => {
  const report = reconcileWindow({ total: 10, nestedSubtotal: 4, open: true });
  assert.notEqual(report.total, 14);
  assert.equal(report.rate, 0.4);
  assert.notEqual(report.status, 'final-window');
  assert.equal(reconcileWindow({ total: 10, nestedSubtotal: 4, open: false }).status, 'final-window');
});

test('F-8b534cc90262e7a2 920226ab consolidated: total 10, provisional 4/10', () => {
  assert.deepEqual(reconcileWindow({ total: 10, nestedSubtotal: 4, open: true }), { total: 10, nestedSubtotal: 4, rate: 0.4, status: 'provisional' });
});

const move = [{ from: '/meta/old~1key', to: '/meta/new~0key' }];
const moveSamples = () => [
  { meta: { 'old/key': 'fictional-coral', format: 'fictional-amber' }, items: ['fictional-green'] },
  { items: ['fictional-blue', 'fictional-silver'], meta: { 'new~key': 'fictional-coral', format: 418 } },
];
const typeChange = { kind: 'type-changed', path: '/meta/format', before: 'string', after: 'number' };
const addition = { kind: 'added', path: '/items/1', type: 'string' };

test('F-8b534cc90262e7a2 2eac3669 original: stable, value-free move, type change and array addition', () => {
  const [before, after] = moveSamples();
  const expected = [addition, typeChange, { kind: 'moved', ...move[0] }];
  assert.deepEqual(diffSamples(before, after, move), expected);
  assert.deepEqual(diffSamples({ items: before.items, meta: before.meta }, { meta: after.meta, items: after.items }, move), expected);
});

test('F-8b534cc90262e7a2 2eac3669 consolidated: explicit move only; otherwise add and remove', () => {
  const samples = moveSamples();
  assert.deepEqual(diffSamples(...samples, move), [addition, typeChange, { kind: 'moved', ...move[0] }]);
  assert.deepEqual(diffSamples(...samples), [addition, typeChange,
    { kind: 'added', path: '/meta/new~0key', type: 'string' }, { kind: 'removed', path: '/meta/old~1key', type: 'string' }]);
});

const optionalDiff = [
  { kind: 'type-changed', path: '/meta/items', before: 'array', after: 'object' },
  { kind: 'removed', path: '/meta/optional', type: 'string' },
];

test('F-8b534cc90262e7a2 8c89c64f original: array becomes object, optional key absent', () => {
  assert.deepEqual(diffSamples({ meta: { items: ['fictional-moss'], optional: 'fictional-clay' } },
    { meta: { items: { label: 'fictional-ochre' } } }), optionalDiff);
});

test('F-8b534cc90262e7a2 8c89c64f consolidated: JSON sample exact paths and no payload values', () => {
  const before = JSON.parse('{"meta":{"optional":"fictional-cedar","items":[42,null]}}');
  const after = JSON.parse('{"meta":{"items":{"x":"fictional-elm"}}}');
  assert.deepEqual(diffSamples(before, after), optionalDiff);
  assert.deepEqual(diffSamples(before, { meta: { items: {}, optional: null } })[1],
    { kind: 'type-changed', path: '/meta/optional', before: 'string', after: 'null' });
});

test('F-8b534cc90262e7a2 boundary states: absent, unknown, failed, and verified zero differ', () => {
  assert.equal(reconcileWindow({ total: 10 }).status, 'absent');
  assert.equal(reconcileWindow({ total: 10, nestedSubtotal: null }).status, 'unknown');
  assert.equal(reconcileWindow({ total: 10, nestedSubtotal: 11 }).status, 'failed');
  assert.equal(reconcileWindow({ total: 10, nestedSubtotal: 0, open: false }).rate, 0);
  assert.equal(reconcileWindow({ total: 0, nestedSubtotal: 0, open: false }).rate, null);
});

const activationCohorts = () => [
  { id: 'early', eligibleIds: ['x', 'y', 'z'], activationIds: ['x', 'x', 'unlisted'],
    expectedEligible: 3, tolerance: 0, loggingBasis: 'event-v1', retentionWindow: '14d' },
  { id: 'late', eligibleIds: ['x', 'y'], activationIds: ['x', 'y', 'y'],
    expectedEligible: 2, tolerance: 0, loggingBasis: 'event-v2', retentionWindow: '14d' },
];

test('F-99088c6b04c03673 6b68eac3 original: reconstruct roster denominators and withhold retention', () => {
  const result = auditActivations(activationCohorts());
  assert.deepEqual(result.cohorts.map(r => [r.eligible, r.activated, r.excludedEvents, r.guardrail]),
    [[3, 1, 1, 'verified'], [2, 2, 0, 'verified']]);
  assert.equal(result.retentionComparison, 'blocked');
});

test('F-99088c6b04c03673 6b68eac3 consolidated: dedup, guardrail mismatch and incompatible logging', () => {
  const cohorts = activationCohorts();
  const result = auditActivations(cohorts);
  assert.deepEqual(result.cohorts.map(r => [r.eligible, r.expectedEligible, r.duplicateActivations, r.guardrail]),
    [[3, 3, 1, 'verified'], [2, 2, 1, 'verified']]);
  assert.equal(result.retentionComparison, 'blocked');
  cohorts[1].loggingBasis = cohorts[0].loggingBasis;
  assert.equal(auditActivations(cohorts).retentionComparison, 'unknown');
  cohorts[1].expectedEligible = 3;
  const mismatch = auditActivations(cohorts);
  assert.equal(mismatch.cohorts[1].guardrail, 'failed');
  assert.equal(mismatch.retentionComparison, 'blocked');
});

const scores = () => [
  { namespace: 'tiles', id: 'A', release: 'r1', scoreBasis: 'weighted', score: 0 },
  { namespace: 'panels', id: 'A', release: 'r1', scoreBasis: 'plain', score: 0.7 },
  { namespace: 'panels', id: 'B', release: 'r1', scoreBasis: 'plain', score: null },
];
const withDuplicate = rows => [...rows, { ...rows[1], score: 0.8 }];

test('F-99088c6b04c03673 6ffb0ec1 original: same ID in two namespaces, unlike definitions', () => {
  const result = auditScores(scores().slice(0, 2));
  assert.deepEqual(result.records.map(r => [r.namespace, r.id, r.score]), [['tiles', 'A', 0], ['panels', 'A', 0.7]]);
  assert.equal(result.pooling, 'blocked');
});

test('F-99088c6b04c03673 6ffb0ec1 consolidated: scoped keys, duplicate and unscored vs zero', () => {
  const result = auditScores(withDuplicate(scores()));
  assert.deepEqual(result.records.map(r => [r.namespace, r.id, r.status, r.score, r.occurrences]), [
    ['tiles', 'A', 'verified', 0, 1], ['panels', 'A', 'duplicate', null, 2], ['panels', 'B', 'unscored', null, 1],
  ]);
  assert.equal(result.pooling, 'blocked');
  const [tiles, panels] = scores();
  const releaseOnly = auditScores([tiles, { ...panels, release: 'r2', scoreBasis: tiles.scoreBasis }]);
  assert.equal(releaseOnly.pooling, 'blocked');
});

test('F-99088c6b04c03673 85508121 original: exposure-adjusted description and next discriminating check', () => {
  assert.deepEqual(diagnoseDropOff(outreach()), { status: 'descriptive-only', completion: [
    { id: 'notice', status: 'verified', eligible: 16, observed: 8, rate: 0.5 },
    { id: 'bulletin', status: 'verified', eligible: 12, observed: 2, rate: 2 / 12 },
  ], lowerObservedRate: 'bulletin', hypotheses: ['unequal eligible exposure volume', 'different audience relevance', 'different offer or completion friction'],
  nextCheck: 'Recount at a common follow-up by eligible intake and audience stratum; within matched strata compare completion by offer.' });
  const noGap = outreach();
  noGap[1].completion.observed = 6;
  assert.equal(diagnoseDropOff(noGap).status, 'no-observed-rate-gap');
});

test('F-99088c6b04c03673 85508121 consolidated: pooling blocked, differentiated exposure and windows', () => {
  const channels = outreach();
  channels[0].mature = false;
  const audit = auditChannels(channels);
  assert.deepEqual(audit.channels.map(({ stages: { view, completion, retention } }) => [view.eligible, completion.eligible,
    retention.eligible, retention.status, retention.rate]), [[30, 16, 8, 'immature', null], [24, 12, 2, 'immature', null]]);
  assert.equal(audit.pooledLift, 'blocked');
});

test('F-99088c6b04c03673 8ff97b86 original: no imputation or pooled inference', () => {
  const result = auditScores(scores());
  assert.deepEqual(result.records.map(({ status, score }) => [status, score]), [['verified', 0], ['verified', 0.7], ['unscored', null]]);
  assert.equal(result.definitions, 'blocked');
  assert.equal(result.pooling, 'blocked');
});

test('F-99088c6b04c03673 8ff97b86 consolidated: both namespaces, duplicate, and release or basis mismatch', () => {
  const records = scores();
  const mixed = auditScores(withDuplicate(records));
  assert.deepEqual(mixed.records.map(({ namespace, id, status }) => [namespace, id, status]), [
    ['tiles', 'A', 'verified'], ['panels', 'A', 'duplicate'], ['panels', 'B', 'unscored'],
  ]);
  assert.equal(mixed.records[2].score, null);
  assert.equal(mixed.pooling, 'blocked');
  const [tiles, panels] = records;
  assert.equal(auditScores([tiles, panels]).pooling, 'blocked');
  assert.equal(auditScores([tiles, { ...panels, scoreBasis: tiles.scoreBasis, release: 'r2' }]).pooling, 'blocked');
  assert.equal(auditScores([tiles, { ...panels, scoreBasis: tiles.scoreBasis }]).pooling, 'aligned');
});

test('F-99088c6b04c03673 score states: absent, unscored, failed and verified zero', () => {
  const [base] = scores();
  const result = auditScores([base, { ...base, id: 'B', score: undefined },
    { ...base, id: 'C', score: null }, { ...base, id: 'D', score: '0' }]);
  assert.deepEqual(result.records.map(({ status, score }) => [status, score]), [
    ['verified', 0], ['absent', null], ['unscored', null], ['failed', null],
  ]);
  assert.equal(auditScores(result.records.slice(0, 2).map(({ namespace, id }) => ({ namespace, id }))).pooling, 'unknown');
});
