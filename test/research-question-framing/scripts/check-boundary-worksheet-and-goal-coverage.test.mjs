import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { boundaryWorksheet, goalCoverage } from '../../../skills/research-question-framing/scripts/check-boundary-worksheet-and-goal-coverage.mjs';

const asset = new URL('../../../skills/research-question-framing/assets/boundary-worksheet-and-goal-coverage.md', import.meta.url);
const markdown = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n');
const blocks = [...markdown.matchAll(/^```json\n([\s\S]+?)^```$/gm)];
assert.equal(blocks.length, 1);
const bytes = blocks[0][1];
assert.equal(createHash('sha256').update(bytes, 'utf8').digest('hex'), '29814331f4c1c25464c84bdb5611b12de585dbfa173f5dae3f185649a74b21d9');
const seed = () => JSON.parse(bytes);

function boundaries(fixture = seed()) {
  const worksheet = boundaryWorksheet(fixture);
  return { ...worksheet, component: worksheet.options.find(option => option.id === 'component'),
    system: worksheet.options.find(option => option.id === 'system') };
}
const statuses = inventory => Object.fromEntries(inventory.map(({ id, status }) => [id, status]));

const boundaryOriginals = [
  ['a00cde09f0d03313aafbfca3b3c71c3bd38e5615f2fbc107eb2c9a7359067734', 'outside role and feasibility', () => {
    const fixture = seed();
    const { component, system } = boundaries(fixture);
    assert.deepEqual(component.includes, ['menu']);
    assert.deepEqual(system.includes, ['menu', 'queue']);
    assert.equal(fixture.components.find(row => row.id === 'queue').role, 'front desk');
    const [burden] = component.transferred;
    assert.equal(burden.role, 'front desk');
    assert.equal(burden.activity, 'assisted triage');
    assert.equal(burden.added, 6);
    assert.deepEqual(burden.needs, ['Accessible intake', 'Protected triage time']);
    assert.match(burden.salience, /Owns assisted triage/);
    assert.equal(burden.needsEvidence.id, 'desk-note');
    assert.match(burden.needsEvidence.text, /accessible intake and protected triage time/);
    assert.equal(component.feasibility, 'within boundary allocation; conditional on external handoff');
    assert.deepEqual(system.transferred, []);
    assert.deepEqual(system.overCapacity, ['front desk']);
    assert.equal(system.feasibility, 'not feasible at recorded allocation');
    fixture.roles.find(role => role.id === 'front desk').allocation = 6;
    assert.equal(boundaries(fixture).system.feasibility, 'within boundary allocation');
  }],
  ['a286249fd19c884c372501b7862b380967953aa37bacb0fff8a38b582723fb8b', 'component and system abstraction', () => {
    const { component, system } = boundaries();
    assert.equal(component.decision, system.decision);
    assert.equal(component.questionFamily, system.questionFamily);
    assert.match(component.question, /open to submit/);
    assert.match(system.question, /open to queue acceptance/);
    assert.equal(component.unit, 'menu interaction within a first request');
    assert.equal(system.unit, "person's first request");
    assert.deepEqual(component.mechanisms, ['form entry and submit']);
    assert.deepEqual(system.mechanisms, ['form entry and submit', 'assisted triage and queue wait']);
    assert.ok(component.inference.observedOnly.includes('menu-only-trace'));
    assert.ok(!system.inference.observedOnly.includes('menu-only-trace'));
    assert.equal(system.inference.componentEvidenceCanSupportSystemInference, false);
  }],
  ['aaf6d9677759cd3c0c3a83ef4c598703bd7ea78aaabcb166115e9626f93b8bf7', 'person scope versus available organizations', () => {
    const fixture = seed();
    const rollup = fixture.records.find(row => row.id === 'organization-rollup');
    assert.equal(rollup.access, 'available');
    rollup.clocks = { open: 0, submit: 2, accept: 3 };
    const result = boundaries(fixture);
    assert.equal(result.scope.entity, 'person');
    assert.equal(result.scope.relation, 'first request');
    assert.equal(statuses(result.inventory)[rollup.id], 'excluded');
    assert.ok(result.options.every(option => !option.inference.observedOnly.includes(rollup.id)));
    assert.equal(result.scope.reopenWhen, 'The decision changes to allocation across organizations.');
  }],
  ['b6d99db1d9860ccb6fed239addbc368fc6b8179d19af8583995f4c1f3660b02e', 'inaccessible versus excluded cohorts', () => {
    const fixture = seed();
    const held = boundaries(fixture);
    assert.equal(statuses(held.inventory)['assisted-window'], 'eligible-inaccessible');
    assert.equal(statuses(held.inventory)['repeat-users'], 'excluded');
    assert.deepEqual(held.system.inference.observedOnly, ['walk-up']);
    for (const row of fixture.records.filter(row => row.access === 'unavailable')) {
      row.access = 'available';
      row.clocks = { open: 0, submit: 30, accept: 75 };
    }
    const available = boundaries(fixture);
    assert.deepEqual(available.scope, held.scope);
    assert.equal(statuses(available.inventory)['assisted-window'], 'eligible-accessible');
    assert.equal(statuses(available.inventory)['repeat-users'], 'excluded');
    assert.deepEqual(available.system.inference.observedOnly, ['walk-up', 'assisted-window']);
  }],
  ['c8c48140e97e02ac03ef1f3984b540740503454efdb425be01f67a95df431a49', 'optional contested service and clock scope', () => {
    const { component, system, disputes } = boundaries();
    assert.deepEqual([component.from, component.to], ['open', 'submit']);
    assert.deepEqual([system.from, system.to], ['open', 'accept']);
    assert.ok(!component.includes.includes('queue') && system.includes.includes('queue'));
    assert.equal(disputes.length, 1);
    assert.equal(disputes[0].component, 'queue');
    assert.equal(disputes[0].upstreamOf, 'final intake');
    assert.deepEqual(disputes[0].positions.map(({ role, include }) => [role, include]), [['menu team', false], ['front desk', true]]);
    assert.ok(disputes[0].positions.every(position => position.reason && position.citation.id === 'boundary-notes'));
    const elapsed = option => option.observations.find(row => row.id === 'walk-up').seconds;
    assert.equal(elapsed(component), 20);
    assert.equal(elapsed(system), 65);
    assert.equal(elapsed(system) - elapsed(component), 45);
  }],
];

function checkConsolidatedBoundary() {
  const { inventory, component, system } = boundaries();
  assert.equal(statuses(inventory)['assisted-window'], 'eligible-inaccessible');
  assert.equal(statuses(inventory)['organization-rollup'], 'excluded');
  const [transfer] = component.transferred;
  assert.equal(transfer.role, 'front desk');
  assert.equal(transfer.added, 6);
  assert.equal(transfer.workEvidence.id, 'work-note');
  assert.match(transfer.workEvidence.text, /handed off from the kiosk to the desk/);
  assert.deepEqual(component.inference.observedOnly, ['walk-up', 'menu-only-trace']);
  assert.deepEqual(system.inference.observedOnly, ['walk-up']);
  assert.equal(system.inference.componentEvidenceCanSupportSystemInference, false);
  const onlyComponent = seed();
  delete onlyComponent.records.find(row => row.id === 'walk-up').clocks.accept;
  assert.deepEqual(boundaries(onlyComponent).system.observations, []);
}

const goalOriginals = [
  ['25de309c4f5ecceb3ad713f48041dbbad4cf70ed6183595bd258f24d2370c38e', 'audit and alternative measurements with a provisional leaf', () => {
    const { goal } = seed();
    const plan = goalCoverage(goal);
    assert.deepEqual(plan.edges, [
      { from: 'staffing', to: 'audit', kind: 'AND' },
      { from: 'staffing', to: 'describe', kind: 'AND' },
      { from: 'staffing', to: 'effect-choice', kind: 'AND' },
      { from: 'effect-choice', to: 'randomized', kind: 'OR' },
      { from: 'effect-choice', to: 'staged', kind: 'OR' },
    ]);
    assert.equal(plan.satisfiesMembership(['describe', 'randomized', 'staged']), false);
    assert.equal(plan.satisfiesMembership(['audit', 'describe']), false);
    for (const measurement of ['randomized', 'staged']) {
      assert.equal(plan.satisfiesMembership(['audit', 'describe', measurement]), true);
    }
    assert.deepEqual(plan.provisional, [{ id: 'staged', unresolved: ['comparable staffed windows'] }]);
    goal.resources['comparable staffed windows'] = 'confirmed';
    assert.deepEqual(goalCoverage(goal).provisional, []);
  }],
  ['86d8ed822fea11fc7bb07bb4005fc09dcf174543c29576d187b1cccbe39384d5', 'redundancy and uncovered dimension hold decomposition', () => {
    const { goal } = seed();
    const questions = goal.leaves.filter(leaf => leaf.dimension === 'baseline');
    assert.equal(questions.length, 2);
    assert.notEqual(questions[0].question, questions[1].question);
    const plan = goalCoverage(goal);
    assert.deepEqual(plan.redundant, [{ id: 'describe-again', duplicates: 'describe' }]);
    assert.deepEqual(plan.missing, ['accessibility']);
    assert.equal(plan.coverageReview, 'revise');
    goal.leaves = goal.leaves.filter(leaf => leaf.id !== 'describe-again');
    assert.equal(goalCoverage(goal).coverageReview, 'revise');
    goal.leaves.push({ ...questions[0], id: 'accessibility-review', dimension: 'accessibility', outcome: 'accessible intake', question: 'Which people can use the intake?' });
    goal.allOf.push('accessibility-review');
    assert.equal(goalCoverage(goal).coverageReview, 'mapped');
  }],
  ['a0c39a08c49865f99b40e94b4cfd2e7ad935346538b110428f048346536b401c', 'justified descriptive-before-causal answer order', () => {
    const { goal } = seed();
    const byId = Object.fromEntries(goal.leaves.map(leaf => [leaf.id, leaf]));
    const plan = goalCoverage(goal);
    assert.equal(byId.describe.parent, goal.id);
    assert.equal(byId.describe.kind, 'descriptive');
    for (const member of goal.choice.anyOf) {
      assert.equal(byId[member].parent, goal.id);
      assert.equal(byId[member].kind, 'causal');
      const edge = plan.precedence.find(edge => edge.before === 'describe' && edge.after === member);
      assert.match(edge.why, /baseline outcome and measurement window/);
      assert.ok(plan.answerOrder.indexOf('describe') < plan.answerOrder.indexOf(member));
    }
    assert.deepEqual(plan.missing, ['accessibility']);
    goal.precedence.push({ before: 'randomized', after: 'describe', why: 'Contradicts the existing order.' });
    assert.throws(() => goalCoverage(goal), /Cyclic precedence/);
  }],
];

function checkConsolidatedGoal() {
  const plan = goalCoverage(seed().goal);
  assert.ok(plan.edges.some(edge => edge.from === 'staffing' && edge.to === 'audit' && edge.kind === 'AND'));
  assert.deepEqual(plan.edges.filter(edge => edge.kind === 'OR').map(edge => edge.to), ['randomized', 'staged']);
  assert.ok(plan.precedence.some(edge => edge.before === 'describe' && edge.after === 'staged'));
  assert.deepEqual(plan.answerOrder, ['audit', 'describe', 'randomized', 'staged']);
  assert.deepEqual(plan.redundant, [{ id: 'describe-again', duplicates: 'describe' }]);
  assert.deepEqual(plan.missing, ['accessibility']);
  assert.deepEqual(plan.provisional, [{ id: 'staged', unresolved: ['comparable staffed windows'] }]);
}

for (const [hash, label, check] of boundaryOriginals) {
  test(`${hash} original: ${label}`, check);
  test(`${hash} consolidated: access, burden and inference`, checkConsolidatedBoundary);
}
for (const [hash, label, check] of goalOriginals) {
  test(`${hash} original: ${label}`, check);
  test(`${hash} consolidated: edges, precedence, gaps and blocked resources`, checkConsolidatedGoal);
}
