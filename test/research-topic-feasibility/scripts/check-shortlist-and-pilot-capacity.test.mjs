import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { combination, pilot, shortlist } from '../../../skills/research-topic-feasibility/scripts/check-shortlist-and-pilot-capacity.mjs';

const asset = new URL('../../../skills/research-topic-feasibility/assets/shortlist-and-pilot-capacity-fixture.md', import.meta.url);
const fixture = JSON.parse(readFileSync(asset, 'utf8').match(/^```json\r?\n([\s\S]*?)^```\r?$/m)[1]);
assert.equal(createHash('sha256').update(JSON.stringify(fixture)).digest('hex'),
  '42f7c3957c4698a31092fc5725a3a8c09f38a11d13108fa330eebb23ee9d65ab');

const lead = 'lead-v1';
const variant = 'variant-v1';
const fallback = 'snapshot-v1';
const layout = 'layout-v1';
const idsAndRanks = rows => rows.map(({ id, rank }) => [id, rank]);
const citationAt = ({ id, revision, locator }) => `${id}@${revision}#${locator}`;
const checkSupport = (row, expected) => {
  assert.deepEqual(Object.entries(row.support).map(([criterion, { score, citation }]) =>
    [criterion, score, citationAt(citation)]), expected);
  for (const { rationale } of Object.values(row.support)) assert.ok(rationale.length > 0);
};
const historyFit = 'fit-history@synthetic-brief-v1#goal/history';
const leadSupport = [['relevance', 5, historyFit], ['method', 4, 'method-lead@synthetic-notebook-v1#history/paired-fields']];
const variantSupport = [['relevance', 5, historyFit], ['method', 4, 'method-variant@synthetic-note-v1#variants/paired-fields']];
const fallbackSupport = [
  ['relevance', 4, 'fit-snapshot@synthetic-brief-v1#goal/snapshot'],
  ['method', 4, 'method-snapshot@synthetic-notebook-v1#snapshot/count'],
];

test('original aeca46d0: uncertain lead, denial reversal and confirmation preservation remain provisional', () => {
  const ids = [lead, fallback];
  const cases = [
    [undefined, 'unknown', 'access-lead@synthetic-intake-v1#access/history', [fallback, lead]],
    ['denied', 'denied', 'access-denied@synthetic-counterfactual-v1#deny/lead-v1', [fallback, lead]],
    ['confirmed', 'granted', 'access-confirmed@synthetic-counterfactual-v1#grant/lead-v1', [lead, fallback]],
  ];
  for (const [scenario, access, evidence, order] of cases) {
    const result = shortlist(fixture, { ids, scenario });
    assert.deepEqual(idsAndRanks(result.ranked), [[lead, 1], [fallback, 2]]);
    assert.deepEqual(result.retained.map(row => row.access), [access, 'granted']);
    assert.equal(citationAt(result.retained[0].accessCitation), evidence);
    assert.equal(citationAt(result.retained[1].accessCitation), 'access-fallback@synthetic-intake-v1#access/snapshot');
    assert.deepEqual(result.recommendationOrder, order);
    assert.equal(result.proposed, order[0]);
    assert.equal(result.status, 'provisional');
    assert.equal(result.decisionOwner, null);
  }
});

test('original fcf3faec: two ideas, cited scores, explicit rejection and blocked proposed implementation', () => {
  const result = shortlist(fixture, { ids: [lead, layout], scenario: 'confirmed' });
  assert.deepEqual(idsAndRanks(result.ranked), [[lead, 1], [layout, 2]]);
  checkSupport(result.ranked[0], leadSupport);
  checkSupport(result.ranked[1], [
    ['relevance', 1, 'fit-layout@synthetic-brief-v1#goal/layout'],
    ['method', 2, 'method-layout@synthetic-notebook-v1#layout/order'],
  ]);
  assert.deepEqual(result.rejections, [{ id: layout, reason: 'Score 3 below screen threshold 6.' }]);
  assert.equal(result.proposed, lead);
  const { citation, ...implementation } = result.retained[0].implementation;
  assert.equal(citationAt(citation), 'calibration@synthetic-intake-v1#dependencies/calibration');
  assert.deepEqual(implementation, { id: 'calibrate-history', owner: null, state: 'blocked', ready: false,
    action: 'Calibrate paired-field coding.', status: 'proposed' });
});

test('original 60fd74bd: three evidence-backed ideas, tied rank, contradictory access and exact next check', () => {
  const result = shortlist(fixture, { ids: [lead, variant, fallback] });
  assert.deepEqual(idsAndRanks(result.ranked), [[lead, 1], [variant, 1], [fallback, 2]]);
  assert.deepEqual(result.ranked.map(row => row.planningAssumption), ['assumes-access', 'assumes-no-access', undefined]);
  assert.deepEqual(result.ranked.map(row => row.accessDeclaration), ['unknown', 'unknown', 'granted']);
  [leadSupport, variantSupport, fallbackSupport].forEach((expected, i) => checkSupport(result.ranked[i], expected));
  const { citation, ...check } = result.nextCheck;
  assert.deepEqual(check, { candidate: lead, status: 'proposed', action: 'Verify intended-use access to paired releases for lead-v1.' });
  assert.equal(citationAt(citation), 'access-lead@synthetic-intake-v1#access/history');
  assert.equal(result.proposed, fallback);
  assert.equal(result.status, 'provisional');
});

test('original 72cdf495: two feasible questions serve one goal; confirmed access cannot ready an unowned test', () => {
  const { retained } = shortlist(fixture, { ids: [lead, fallback], scenario: 'confirmed' });
  assert.deepEqual(retained.map(({ id, goal, access }) => [id, goal, access]),
    [[lead, 'catalog-audit', 'granted'], [fallback, 'catalog-audit', 'granted']]);
  assert.equal(retained[1].implementation, null);
  assert.equal(retained[0].implementation.owner, null);
  assert.equal(retained[0].implementation.ready, false);
  // Isolate the owner gate from the blocked-state and access gates.
  const cleared = structuredClone(fixture);
  cleared.dependencies['calibrate-history'].state = 'cleared';
  const options = { ids: [lead, fallback], scenario: 'confirmed' };
  assert.equal(shortlist(cleared, options).retained[0].implementation.ready, false);
  cleared.dependencies['calibrate-history'].owner = 'fictional-calibration-owner';
  assert.equal(shortlist(cleared, options).retained[0].implementation.ready, true);
  assert.equal(shortlist(cleared, { ids: options.ids }).retained[0].implementation.ready, false);
});

test('original a2ddc8db: two high variants and two distinct alternatives, with explicit curation deferrals', () => {
  const result = shortlist(fixture);
  assert.deepEqual(result.ranked.map(({ id, rank, score, contribution }) => [id, rank, score, contribution]), [
    [lead, 1, 9, 'paired-release-field-audit'], [variant, 1, 9, 'paired-release-field-audit'],
    [fallback, 2, 8, 'snapshot-field-audit'], [layout, 3, 3, 'layout-order-audit'],
  ]);
  assert.deepEqual(result.retained.map(row => row.id), [lead, fallback]);
  assert.equal(result.diversityRationale,
    'Retain paired-release-field-audit and snapshot-field-audit as distinct questions; one row per contribution.');
  assert.deepEqual(result.deferrals, [
    { id: variant, status: 'deferred', reason: 'Same contribution (paired-release-field-audit) as lead-v1; a second title adds no distinct question.' },
    { id: layout, status: 'deferred', reason: 'Score 3 below screen threshold 6.' },
  ]);
  assert.equal(result.decisionOwner, null);
  assert.equal(result.status, 'provisional');
});

test('original a5095202: different titles merge by shared contribution, retaining original evidence and IDs', () => {
  const { retained } = shortlist(fixture, { ids: [lead, variant, fallback] });
  assert.deepEqual(retained.map(row => row.id), [lead, fallback]);
  assert.deepEqual(retained[0].sources.map(row => [row.id, row.title]),
    [[lead, 'Catalog changes over time'], [variant, 'Two-edition metadata drift']]);
  assert.deepEqual(retained[0].mergeReasons, [
    { id: variant, reason: 'Same contribution (paired-release-field-audit) as lead-v1; a second title adds no distinct question.' },
  ]);
  checkSupport(retained[0].sources[0], leadSupport);
  checkSupport(retained[0].sources[1], variantSupport);
  assert.deepEqual(retained[1].sources.map(row => row.id), [fallback]);
  checkSupport(retained[1].sources[0], fallbackSupport);
});

test('consolidated S-d1fbf60d6261c368: source IDs survive merge, distinct fallback survives, ownerless calibration stays not ready', () => {
  const { retained } = shortlist(fixture, { scenario: 'confirmed' });
  assert.deepEqual(retained.map(row => row.sources.map(source => source.id)), [[lead, variant], [fallback]]);
  assert.notEqual(retained[0].sources[0].contribution, retained[1].sources[0].contribution);
  assert.equal(retained[0].access, 'granted');
  const calibration = retained[0].implementation;
  assert.equal(calibration.id, 'calibrate-history');
  assert.equal(calibration.owner, null);
  assert.equal(calibration.ready, false);
});

const feasible = ['A', 'B', 'C'];
const policyPair = ['A', 'D'];
const scheduleCitation = 'schedule@synthetic-reservations-v1#hour/0';
const policyCitation = 'policy@synthetic-questions-v1#policy/shared-review';

test('original 915c2ac7: each singleton and pair of three components fits, triple conflicts; policy is unverified', () => {
  for (const subset of [['A'], ['B'], ['C'], ['A', 'B'], ['A', 'C'], ['B', 'C']]) {
    assert.equal(combination(fixture, subset).status, 'feasible-under-declarations');
  }
  assert.equal(fixture.combination.policy.state, 'unverified');
  const excluded = combination(fixture, feasible);
  const conditional = combination(fixture, policyPair);
  assert.deepEqual([excluded.status, conditional.status], ['excluded', 'conditional']);
  assert.equal(excluded.reason, 'Hour 0: 3 reservations exceed the 2-lane cap.');
  assert.equal(conditional.reason, 'Whether joint A+D review requires permission is unverified.');
  assert.deepEqual([citationAt(excluded.citation), citationAt(conditional.citation)], [scheduleCitation, policyCitation]);
});

test('consolidated S-d3c06c987bfbbb6b: different combination is conditional on policy alone', () => {
  for (const id of feasible) assert.equal(combination(fixture, [id]).status, 'feasible-under-declarations');
  const policyVerified = structuredClone(fixture);
  policyVerified.combination.policy.state = 'verified';
  assert.equal(combination(policyVerified, policyPair).status, 'feasible-under-declarations');
  const { citation: capacity, ...excluded } = combination(policyVerified, feasible);
  assert.deepEqual(excluded, { status: 'excluded', reason: 'Hour 0: 3 reservations exceed the 2-lane cap.' });
  assert.equal(citationAt(capacity), scheduleCitation);
  const { citation: policy, ...conditional } = combination(fixture, policyPair);
  assert.deepEqual(conditional, { status: 'conditional', reason: 'Whether joint A+D review requires permission is unverified.' });
  assert.equal(citationAt(policy), policyCitation);
});

test('original 498f06d0: 7 GiB overlapping batches exceed 10 GiB; stage only within deadline', () => {
  const { jobs, windowHours, shortWindowHours } = fixture.pilot;
  assert.deepEqual(jobs.map(job => job.gib), [7, 7]);
  const overlap = pilot(fixture, 'parallel', windowHours);
  assert.equal(overlap.limitGiB, 10);
  assert.equal(overlap.peakGiB, 14);
  assert.deepEqual([overlap.status, overlap.blockers], ['hold', ['peak-memory']]);
  const staged = pilot(fixture, 'sequential', windowHours);
  assert.deepEqual([staged.status, staged.peakGiB], ['fits-under-declarations', 7]);
  const late = pilot(fixture, 'sequential', shortWindowHours);
  assert.deepEqual([late.status, late.blockers], ['hold', ['deadline']]);
});

test('consolidated S-e9785a835350850b: two-hour jobs and exact four-hour sequential boundary', () => {
  const { jobs } = fixture.pilot;
  assert.deepEqual(jobs.map(({ hours, gib }) => [hours, gib]), [[2, 7], [2, 7]]);
  for (const [mode, window, status, peak, finish, blockers] of [
    ['parallel', 4, 'hold', 14, 2, ['peak-memory']],
    ['sequential', 4, 'fits-under-declarations', 7, 4, []],
    ['sequential', 3, 'hold', 7, 4, ['deadline']],
  ]) {
    const { citation, ...receipted } = pilot(fixture, mode, window);
    assert.deepEqual(receipted, { status, peakGiB: peak, limitGiB: 10, finishHours: finish, windowHours: window, blockers });
    assert.equal(citationAt(citation), 'pilot@synthetic-budget-v1#pilot/memory');
  }
});
