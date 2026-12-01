import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readRecord, checkPhysicalLevels, checkReplications, replayPortfolio, checkVisualPilots }
  from '../../../skills/research-study-design/scripts/check-factorial-replication-and-visual-pilot-portfolio.mjs';

const readAsset = name => readRecord(readFileSync(new URL(
  `../../../skills/research-study-design/assets/${name}.md`, import.meta.url,
), 'utf8'));
const fixture = readAsset('factorial-replication-and-visual-pilot-portfolio');
const coded = readAsset('fractional-factorial-alias-map');
const roundOne = () => replayPortfolio(fixture.portfolio)[0];
const roundTwo = () => replayPortfolio(fixture.portfolio)[1];

const first = 'F-5122e6783cd73981';
test(`${first} factorial original: physical boundaries and spacing cannot be omitted or relabelled`, () => {
  const output = checkPhysicalLevels(fixture.factorial, coded);
  assert.deepEqual(output.factors.map(({ quantity, unit, boundary, spacing, levels }) =>
    [quantity, unit, boundary.min, boundary.max, spacing.step, levels[-1].value, levels[1].value]),
  [['temperature', 'degC', 10, 30, 10, 20, 30], ['duration', 'min', 5, 25, 10, 15, 25]]);
  for (const [tamper, message] of [
    [record => { delete record.factors[0].boundary.min; }, /missing boundary/],
    [record => { delete record.factors[1].spacing; }, /spacing/],
    [record => { record.rows[1][2].role = 'representative'; }, /level role/],
    [record => { record.rows[0][1] = 'B1'; }, /block/],
  ]) {
    const record = structuredClone(fixture.factorial);
    tamper(record);
    assert.throws(() => checkPhysicalLevels(record, coded), message);
  }
});

test(`${first} factorial consolidated: physical handoff preserves all eight coded rows and blocks`, () => {
  const { rows, blocks, boundaries } = checkPhysicalLevels(fixture.factorial, coded);
  assert.equal(rows.length, 8);
  assert.deepEqual(blocks.map(({ runIds }) => runIds), [['R2', 'R4', 'R5', 'R7'], ['R1', 'R3', 'R6', 'R8']]);
  assert.deepEqual(boundaries, { maxRuns: 8, augmentationAllowed: false,
    randomizationScope: 'within-declared-blocks-only', executionAuthorized: false });
});

test(`${first} replication original and consolidated: pinned finding, fidelity threat and unchanged precision`, () => {
  const { original, plans: [direct, conceptual] } = checkReplications(fixture.replication);
  assert.equal(original.revision, 'toy-score-v1');
  assert.match(original.claim, /score contrast/);
  assert.deepEqual([direct.fidelity, conceptual.fidelity], ['direct', 'conceptual']);
  assert.deepEqual([direct.exactMeasureEligible, conceptual.exactMeasureEligible], [true, false]);
  assert.deepEqual(conceptual.threats, ['changed operational measure']);
  for (const [i, plan] of [direct, conceptual].entries()) {
    assert.equal(plan.team, 'independent');
    assert.equal(plan.originalRevision, original.revision);
    assert.deepEqual(plan.precision, fixture.replication.plans[i].precision);
    assert.equal(plan.precision.halfWidth, 2);
    assert.equal(plan.outcome, 'not observed');
  }
  const record = structuredClone(fixture.replication);
  delete record.plans[1].precision.rationale;
  assert.throws(() => checkReplications(record), /incomplete precision/);
});

test(`${first} selection original: two viable families survive despite a higher-scoring hard-limit veto`, () => {
  const { candidates, retained, lostViableFamilies } = roundOne();
  assert.deepEqual(retained, { serial: 'serial-1', parallel: 'parallel-1' });
  assert.deepEqual(lostViableFamilies, []);
  assert.deepEqual(candidates.map(({ id, fitness, novelty }) => [id, fitness, novelty]),
    [['serial-1', 7, 4], ['parallel-1', 8, 6], ['over-cap', 10, 9]]);
  assert.deepEqual(candidates[2].vetoes, [{ rule: 'run cap', component: 'runs', expected: 8, observed: 9 }]);
});

test(`${first} mutation original: replay one-factor edit and reject the hybrid with the changed comparator`, () => {
  const prior = roundOne().candidates;
  const [one, hybrid] = roundTwo().candidates;
  assert.deepEqual(one.parents, ['serial-1']);
  assert.deepEqual(one.edits, [{ operator: 'set', component: 'cadence', value: 2 }]);
  assert.deepEqual(one.design, { ...prior[0].design, cadence: 2 });
  assert.deepEqual(hybrid.parents, ['parallel-1', 'serial-1']);
  assert.deepEqual(hybrid.edits, [{ operator: 'inherit', component: 'cadence', from: 'serial-1' },
    { operator: 'set', component: 'comparator', value: 'swapped-reference' }]);
  assert.deepEqual(hybrid.design, { ...prior[1].design, cadence: prior[0].design.cadence, comparator: 'swapped-reference' });
  assert.deepEqual(hybrid.vetoes, [{ rule: 'frozen comparator', component: 'comparator',
    expected: 'fixed-reference', observed: 'swapped-reference' }]);
  const record = structuredClone(fixture.portfolio);
  record.rounds[1][1].parents[1] = 'over-cap';
  assert.throws(() => replayPortfolio(record), /retained variants/);
});

function checkConsolidatedPortfolio() {
  const [prior, next] = replayPortfolio(fixture.portfolio);
  assert.deepEqual(prior.lostViableFamilies, []);
  assert.deepEqual(next.candidates.map(({ parents }) => parents),
    [['serial-1'], ['parallel-1', 'serial-1'], ['parallel-1']]);
  assert.deepEqual(next.retained, { serial: 'cadence-2', parallel: null });
  assert.deepEqual(next.lostViableFamilies, ['parallel']);
  assert.ok(next.candidates[1].vetoes.some(veto => veto.rule === 'frozen comparator'));
}

test(`${first} selection and mutation consolidated: retain lineage, flag family loss, veto comparator change`, checkConsolidatedPortfolio);

const second = 'F-b3f82e2c38f8a6e7';
test(`${second} structural transformation original: log cadence and unit operators and block incompatible aggregation`, () => {
  const [cadence, , unit] = roundTwo().candidates;
  assert.deepEqual(cadence.edits, [{ operator: 'set', component: 'cadence', value: 2 }]);
  assert.deepEqual(cadence.vetoes, []);
  assert.deepEqual(unit.edits, [{ operator: 'set', component: 'unit', value: 'tokens' }]);
  assert.deepEqual(unit.vetoes, [{ rule: 'fixed aggregation unit', component: 'unit', expected: 'points', observed: 'tokens' }]);
  const record = structuredClone(fixture.portfolio);
  record.rounds[1][2].edits[0].value = 'points';
  assert.throws(() => replayPortfolio(record), /no-op/);
});

test(`${second} evolution original: three descendants with prior parent IDs and parallel loss only in round two`, () => {
  const [prior, next] = replayPortfolio(fixture.portfolio);
  assert.deepEqual([prior.round, next.round], [1, 2]);
  assert.deepEqual(prior.retained, { serial: 'serial-1', parallel: 'parallel-1' });
  assert.deepEqual(next.candidates.map(({ id, parents }) => [id, parents]), [
    ['cadence-2', ['serial-1']], ['hybrid-2', ['parallel-1', 'serial-1']], ['unit-2', ['parallel-1']],
  ]);
  assert.deepEqual(next.retained, { serial: 'cadence-2', parallel: null });
  assert.deepEqual([prior.lostViableFamilies, next.lostViableFamilies], [[], ['parallel']]);
});

test(`${second} transformation and evolution consolidated: retain lineage, flag family loss, veto comparator change`, checkConsolidatedPortfolio);

test(`${second} unit label original and consolidated: freeze two annotations and select neither below threshold`, () => {
  const [unit] = checkVisualPilots(fixture.visual);
  assert.equal(unit.plan.task, 'Identify the unit used for the score');
  assert.equal(unit.plan.stage, 'preregistered-toy-plan');
  assert.equal(unit.plan.component, 'unit-label');
  assert.equal(unit.plan.minCorrect, 8);
  assert.deepEqual(unit.plan.variants, [{ id: 'u1', annotation: 'Score (points)' },
    { id: 'u2', annotation: 'Score — measured in points' }]);
  assert.deepEqual(unit.observations.map(({ value }) => [value.correct, value.n, value.metThreshold]), [[6, 10, false], [7, 10, false]]);
  assert.equal(unit.decision, 'no variant meets threshold');
  assert.equal(unit.selected, null);
  const record = structuredClone(fixture.visual);
  record.plans[0].minCorrect = 7;
  assert.throws(() => checkVisualPilots(record), /preregistered/);
  record.plans[0].minCorrect = 8;
  record.plans[0].variants[1].base = 'changed-content';
  assert.throws(() => checkVisualPilots(record), /annotation-only/);
});

test(`${second} legend original and consolidated: permitted theme, null comprehension contrast, no engagement tie-break`, () => {
  const [, legend] = checkVisualPilots(fixture.visual);
  assert.deepEqual(legend.plan.feedback, { source: 'synthetic-permitted-feedback', theme: 'Confusing legends' });
  assert.equal(legend.plan.outcome, 'correct comprehension answers');
  assert.equal(legend.plan.task, 'Identify which series is the fixed reference');
  assert.deepEqual(legend.observations.map(({ value }) => [value.correct, value.engaged, value.metThreshold]), [[8, 4, true], [8, 9, true]]);
  assert.equal(legend.correctDifference, 0);
  assert.equal(legend.decision, 'null observed contrast');
  assert.equal(legend.selected, null);
  const record = structuredClone(fixture.visual);
  record.readouts[1].rows.pop();
  const [, incomplete] = checkVisualPilots(record);
  assert.equal(incomplete.decision, 'open');
  assert.equal(incomplete.observations[1].value, null);
  assert.equal(incomplete.correctDifference, null);
  assert.equal(incomplete.selected, null);
  record.readouts[1].sequence = 1;
  assert.throws(() => checkVisualPilots(record), /readout must follow/);
});
