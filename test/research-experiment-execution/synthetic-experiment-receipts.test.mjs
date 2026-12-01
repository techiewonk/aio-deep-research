import assert from 'node:assert/strict';
import test from 'node:test';
import { replayCampaign } from '../../skills/research-experiment-execution/scripts/check-campaign-and-attempt-retrospective.mjs';
import { checkToyFrames, deviationRegister, iterationReceipt, reconcileResults } from '../../skills/research-experiment-execution/scripts/check-synthetic-experiment-receipts.mjs';

const candidate = (id, size, plannedScore) => ({ id, settings: { size }, plannedScore });
const campaign = (cap, candidates, rows) => replayCampaign({ schemaVersion: 1, id: 'tiles', cap,
  comparison: 'tile-v1', candidates }, rows);
const completed = (id, observedScore, comparison = 'tile-v1') => ({ id, status: 'completed', observedScore, comparison });
const failure = { id: 'failed', status: 'failed', reason: 'Toy record could not be read.' };
const infeasible = { id: 'rejected', status: 'infeasible', reason: 'Tile size outside the fixture bounds.' };

test('campaign original: three proposals, infeasible top scorer, failed attempt and observed winner at cap', () => {
  const r = campaign(2, [candidate('winner', '1', 3), candidate('rejected', '0', 99), candidate('failed', '3', 8)],
    [infeasible, failure, completed('winner', 0)]);
  assert.deepEqual([r.status, r.attempts, r.remaining], ['cap-reached', 2, 0]);
  assert.equal(r.plannedRanking[0], 'rejected');
  assert.deepEqual(r.decisions.slice(0, 2), [infeasible, failure]);
  assert.deepEqual(r.observedRanking, ['winner']);
});

test('campaign consolidated: retain exclusions at cap and rank only comparable completions', () => {
  const r = campaign(3, [candidate('winner', '1', 3), candidate('copy', '1', 10), candidate('rejected', '0', 99),
    candidate('failed', '3', 8), candidate('different', '4', 15)], [completed('winner', 2),
    { id: 'copy', status: 'duplicate', duplicateOf: 'winner' }, infeasible, failure, completed('different', 999, 'tile-v2')]);
  assert.deepEqual([r.status, r.attempts, r.remaining], ['cap-reached', 3, 0]);
  assert.deepEqual(r.decisions.slice(1), [{ id: 'copy', status: 'duplicate', duplicateOf: 'winner' }, infeasible,
    failure, { id: 'different', status: 'completed', comparable: false }]);
  assert.deepEqual(r.observedRanking, ['winner']);
});

const design = { metric: 'tiles', exclusions: ['broken'], terms: ['width'], covariates: ['color'] };
const plan = id => ({ id, ...design, seeds: ['8'], locator: `plan#${id}` });
const run = (id, extra = {}) => ({ id, execution: 'completed', ...design, seed: 8, locator: `output#${id}`,
  value: 3, outcome: 'positive', reference: { kind: 'direct', locator: `labels#${id}` },
  check: { status: 'passed', independent: true, locator: `check#${id}` }, ...extra });
const claim = (row, extra = {}) => ({ id: `draft-${row.id}`, test: row.id, output: row.locator,
  metric: row.metric, value: row.value, outcome: row.outcome, ...extra });
const audit = (plan, runs, claims) => reconcileResults({ plan, runs, claims });
const proxy = id => run(id, { reference: { kind: 'proxy', locator: `proxy#${id}` }, check: undefined });

test('proxy original: preserve descriptive value but block claimed outcome without independent check', () => {
  const sample = proxy('count');
  const r = audit([plan('count')], [sample], [claim(sample)]);
  assert.deepEqual(r.claims[0], { id: 'draft-count', status: 'descriptive-only' });
  assert.equal(r.rows[0].value, 3);
  assert.deepEqual(r.rows[0].blockers, [{ code: 'proxy-reference', locator: 'proxy#count' },
    { code: 'check-unperformed', locator: 'output#count' }]);
});

test('proxy consolidated: wrong exclusions and unchecked proxy labels have separate locators', () => {
  const sample = { ...proxy('exclude'), exclusions: ['faded'] };
  const r = audit([plan('exclude')], [sample], [claim(sample)]);
  assert.equal(r.claims[0].status, 'descriptive-only');
  assert.deepEqual(r.rows[0].blockers, [{ code: 'changed-exclusions', locator: 'output#exclude' },
    { code: 'proxy-reference', locator: 'proxy#exclude' }, { code: 'check-unperformed', locator: 'output#exclude' }]);
});

const transparency = prefix => {
  const ids = ['null', 'unrun', 'outside', 'supported'].map(id => `${prefix}-${id}`);
  const [zero, missing, outside, supported] = ids;
  const rows = [run(zero, { value: 0, outcome: 'null' }), run(outside), run(supported)];
  return audit([plan(zero), plan(missing), plan(supported)], rows, [claim(rows[1]), claim(rows[2]),
    claim(rows[2], { id: 'wrong-value', value: 99 }), claim(rows[2], { id: 'wrong-output', output: 'output#other' })]);
};

function assertTransparency(prefix) {
  const r = transparency(prefix);
  const row = id => r.rows.find(entry => entry.id === `${prefix}-${id}`);
  assert.deepEqual([row('null').status, row('null').outcome, row('null').value, row('null').omitted], ['planned', 'null', 0, true]);
  assert.deepEqual([row('unrun').status, row('unrun').output, row('unrun').value], ['unrun', null, null]);
  assert.deepEqual([row('outside').status, row('outside').outcome, row('outside').value], ['unplanned', 'positive', 3]);
  assert.deepEqual(r.claims.map(entry => entry.status), ['descriptive-only', 'confirmed-in-fixture', 'unsupported', 'unsupported']);
}

test('transparency original: reconcile draft against complete register and exact support', () => assertTransparency('original'));
test('transparency consolidated: omitted null, unrun plan and unplanned positive remain distinct', () => assertTransparency('distinct'));

test('preregistration original: retain unrun test and actual amended covariate output', () => {
  const changed = run('changed', { covariates: ['shape'], amendment: 'amendment#rev2' });
  const r = audit([plan('not-started'), plan('changed')], [changed], [claim(changed)]);
  assert.deepEqual(r.rows.map(row => [row.status, row.output, row.amendment]),
    [['unrun', null, null], ['amended', 'output#changed', 'amendment#rev2']]);
  assert.deepEqual(r.rows[1].comparison.covariates, ['color']);
  assert.deepEqual(r.rows[1].actual.covariates, ['shape']);
  assert.equal(r.rows[1].value, 3);
  assert.equal(r.claims[0].status, 'descriptive-only');
});

test('preregistration consolidated: preserve all result classes before confirmation', () => assertTransparency('register'));

test('receipt guards distinguish failed, unknown and zero without granting confirmation', () => {
  const failed = { id: 'failed', locator: 'output#failed', execution: 'failed' };
  const broken = run('broken', { value: 0, check: { status: 'failed', independent: true, locator: 'check#broken' } });
  const r = audit([plan('failed'), plan('broken')], [failed, broken], [claim(broken)]);
  assert.deepEqual(r.rows.map(row => [row.value, row.blockers[0].code]), [[null, 'failed'], [0, 'check-failed']]);
  assert.equal(r.claims[0].status, 'descriptive-only');
  assert.throws(() => audit([plan('duplicate'), plan('duplicate')], [], []), /repeated plan/);
});

test('fitted receipt original: extra interaction and undeclared seed block clearance', () => {
  const fitted = run('fit', { terms: ['width', 'width:color'], seed: 19 });
  const r = audit([plan('fit')], [fitted], [claim(fitted)]);
  assert.deepEqual(r.rows[0].comparison.terms, ['width']);
  assert.deepEqual(r.rows[0].comparison.seeds, ['8']);
  assert.deepEqual(r.rows[0].actual.terms, ['width', 'width:color']);
  assert.deepEqual(r.rows[0].blockers, [{ code: 'changed-terms', locator: 'output#fit' },
    { code: 'undeclared-seed', locator: 'output#fit' }]);
  assert.equal(r.claims[0].status, 'descriptive-only');
});

test('fitted receipt consolidated: only exact supported planned claims clear', () => assertTransparency('fitted'));

const trajectory = { integrator: 'toy-counter', seed: 17, timestep: 0.5, frameCount: 4, driftTolerance: 2 };
const frames = (...items) => items.map(([index, energy]) => ({ index, energy }));

test('toy frames original: record integrator and observation identity and reject a drift breach', () => {
  const capture = frames([0, 0], [2, 4], [3, 0]);
  const r = checkToyFrames({ ...trajectory, frames: capture });
  assert.deepEqual([r.integrator, r.seed, r.timestep], ['toy-counter', 17, 0.5]);
  assert.match(r.trajectorySha256, /^[0-9a-f]{64}$/);
  assert.notEqual(r.trajectorySha256, checkToyFrames({ ...trajectory, frames: frames([0, 0], [2, 3], [3, 0]) }).trajectorySha256);
  assert.deepEqual([r.missingFrames, r.observedDrift, r.status], [[1], 4, 'rejected']);
});

test('toy frames consolidated: flag a different gap and breach; distinguish absent baseline from verified zero', () => {
  const r = checkToyFrames({ ...trajectory, seed: 0, timestep: 1, frames: frames([0, 2], [1, 5], [3, 2]) });
  assert.deepEqual([r.seed, r.timestep, r.missingFrames, r.drift], [0, 1, [2], 'breach']);
  assert.match(r.trajectorySha256, /^[0-9a-f]{64}$/);
  const absent = checkToyFrames({ ...trajectory, frames: frames([1, 0]) });
  assert.deepEqual([absent.observedDrift, absent.drift, absent.status], [null, 'unknown', 'incomplete']);
  const zero = checkToyFrames({ ...trajectory, frameCount: 2, frames: frames([0, 0], [1, 0]) });
  assert.deepEqual([zero.observedDrift, zero.drift, zero.status], [0, 'within', 'accepted-in-fixture']);
});

const clerical = { id: 'typo', kind: 'clerical', locator: 'ledger#typo', owner: 'scribe', action: 'correct-label',
  reason: 'Caption typo; tile assignment unchanged.', affected: ['summary'],
  resolution: { owner: 'scribe', locator: 'review#typo', decision: 'no-impact' } };
const assignment = { id: 'swap', kind: 'assignment', locator: 'ledger#swap', owner: 'counter', action: 'reconcile-groups',
  reason: 'Tile assigned to the wrong tray.', affected: ['tray-comparison'] };

test('deviations original: carry reason and owner action; block unresolved assignment impact', () => {
  const r = deviationRegister([clerical, assignment]);
  assert.deepEqual(r.rows, [{ ...clerical, status: 'resolved-in-fixture' }, { ...assignment, status: 'awaiting-owner' }]);
  assert.deepEqual(r.blocked, ['tray-comparison']);
});

test('deviations consolidated: only owner resolution unblocks affected analysis', () => {
  const sample = { ...assignment, affected: ['summary', 'tray-comparison'] };
  const pending = deviationRegister([clerical, sample]);
  assert.deepEqual(pending.rows.map(row => row.kind), ['clerical', 'assignment']);
  assert.deepEqual(pending.blocked, ['summary', 'tray-comparison']);
  const resolved = { ...sample, resolution: { owner: 'counter', locator: 'review#swap', decision: 'resolved-impact' } };
  assert.throws(() => deviationRegister([{ ...resolved, resolution: { ...resolved.resolution, owner: 'scribe' } }]), /Invalid/);
  assert.deepEqual(deviationRegister([clerical, resolved]).blocked, []);
});

const regression = { locator: 'run#held', state: 'technical-failure', comparison: 'held-tiles', expected: 'sorted', observed: 'reversed' };
const revised = { id: 'rev2', design: { revision: 'rev2', locator: 'design#rev2', review: 'reviewed' },
  scope: { revision: 'rev2', locator: 'scope#rev2', decision: 'architecture-in-scope' },
  ablation: { revision: 'rev2', locator: 'ablation#rev2', comparison: 'held-tiles', checks: ['same-fixture', 'ordering'] } };

test('iteration original: distinguish held-out null from repeat defect and bind all revision prerequisites', () => {
  const repeat = { ...regression, locator: 'run#repeat' };
  assert.equal(iterationReceipt({ heldOut: { ...regression, state: 'valid-null' }, reproduction: repeat }).finding, 'valid-null');
  assert.equal(iterationReceipt({ heldOut: regression, reproduction: regression }).finding, 'suspected-defect');
  const pending = iterationReceipt({ heldOut: regression, reproduction: repeat, revision: { ...revised, scope: undefined } });
  assert.equal(pending.finding, 'reproduced-defect-in-fixture');
  assert.deepEqual(pending.evidence, ['run#held', 'run#repeat']);
  assert.deepEqual(pending.pending, ['scope-decision']);
  assert.equal(pending.architecture, 'pending');
  const linked = iterationReceipt({ heldOut: regression, reproduction: repeat, revision: revised });
  assert.deepEqual([linked.revision, linked.design, linked.scope, linked.ablation, linked.architecture],
    ['rev2', 'design#rev2', 'scope#rev2', { locator: 'ablation#rev2', checks: ['same-fixture', 'ordering'] }, 'ready-for-owner-review']);
});

test('iteration consolidated: a valid null is not a defect and unreviewed or stale records do not clear', () => {
  const heldOut = { ...regression, locator: 'run#zero', state: 'valid-null' };
  const r = iterationReceipt({ heldOut, revision: { ...revised,
    design: { ...revised.design, review: 'draft' }, ablation: { ...revised.ablation, revision: 'rev1' } } });
  assert.deepEqual([r.finding, r.architecture, r.pending], ['valid-null', 'pending', ['reviewed-design', 'linked-ablation']]);
});
