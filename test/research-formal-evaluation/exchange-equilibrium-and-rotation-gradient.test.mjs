import assert from 'node:assert/strict';
import test from 'node:test';
import { checkAssumptionCounterexampleTrace } from '../../skills/research-formal-evaluation/scripts/check-assumption-counterexample-trace.mjs';

const F1 = 'F-09f65541266a55ca';
const EPS = 1e-9;
const GOODS = [0, 1];
const exchange = {
  p: [1, 1], w: [[2, 0], [0, 2]], x: [[1, 1], [1, 1]],
  assumptions: 'two consumers, two goods, positive prices and income, equal Cobb–Douglas shares',
  constraints: { budget: 'p·x_i ≤ p·w_i', resource: 'Σ_i x_ig = Σ_i w_ig' },
  scope: 'competitive equilibrium for this two-consumer endowment and equal-share utility only',
  symbols: { p: 'prices', w: 'endowments', x: 'candidate allocations' },
};

function verifyExchange({ p, w, x, assumptions, constraints, scope, symbols }) {
  const missing = [
    !assumptions && 'assumptions', !scope && 'scope', !constraints?.budget && 'budget',
    !constraints?.resource && 'resource', !p && 'p', !w && 'w', !x && 'x',
    ...['p', 'w', 'x'].map(s => !symbols?.[s] && `symbol:${s}`),
  ].filter(Boolean);
  if (missing.length) return { state: 'uncheckable', missing };
  const dot = (a, b) => GOODS.reduce((sum, g) => sum + a[g] * b[g], 0);
  const incomes = w.map(row => dot(p, row));
  const budget = x.map((row, i) => dot(p, row) - incomes[i]);
  const clearing = GOODS.map(g => x[0][g] + x[1][g] - w[0][g] - w[1][g]);
  const demand = x.map((row, i) => GOODS.map(g => row[g] - incomes[i] / (2 * p[g])));
  const passes = x.flat().every(v => v >= 0) && budget.every(v => v <= EPS) &&
    clearing.every(v => Math.abs(v) <= EPS) && demand.flat().every(v => Math.abs(v) <= EPS);
  return { state: passes ? 'checked' : 'rejected', budget, clearing, demand };
}

function assertExchangeChecks() {
  assert.deepEqual(verifyExchange(exchange), {
    state: 'checked', budget: [0, 0], clearing: [0, 0], demand: [[0, 0], [0, 0]],
  });
  const overspent = verifyExchange({ ...exchange, x: [[2, 1], [1, 1]] });
  assert.equal(overspent.state, 'rejected');
  assert.deepEqual(overspent.budget, [1, 0]);
  assert.deepEqual(overspent.clearing, [1, 0]);
  const uncleared = verifyExchange({ ...exchange, x: [[1, 0.5], [1, 1]] });
  assert.equal(uncleared.state, 'rejected');
  assert.deepEqual(uncleared.budget, [-0.5, 0]);
  assert.deepEqual(uncleared.clearing, [0, -0.5]);
  assert.equal(verifyExchange({ ...exchange, x: [[2, 0], [0, 2]] }).state, 'rejected');
  for (const [delta, state] of [[EPS / 2, 'checked'], [2 * EPS, 'rejected']]) {
    assert.equal(verifyExchange({ ...exchange, x: [[1 + delta, 1], [1, 1]] }).state, state);
  }
  assert.deepEqual(verifyExchange({ ...exchange, constraints: { budget: exchange.constraints.budget } }),
    { state: 'uncheckable', missing: ['resource'] });
}

test(`${F1} c166ee78 missing resource and residual checks`, () => {
  assertExchangeChecks();
  for (const [input, missing] of [['assumptions', 'assumptions'], ['x', 'x']]) {
    assert.deepEqual(verifyExchange({ ...exchange, [input]: undefined }), { state: 'uncheckable', missing: [missing] });
  }
});

test(`${F1} c50d83b1 undeclared endowment blocks drafting`, () => {
  const { w, ...symbols } = exchange.symbols;
  assert.deepEqual(verifyExchange({ ...exchange, symbols }), { state: 'uncheckable', missing: ['symbol:w'] });
  assert.deepEqual(verifyExchange({ ...exchange, scope: undefined }), { state: 'uncheckable', missing: ['scope'] });
  assertExchangeChecks();
});

const actions = ['A', 'B'];
const payoff = (a, b, t) => a === b ? (a === 'A' ? t : 2) : 0;
function best(options, utility) {
  const max = Math.max(...options.map(utility));
  return options.filter(a => utility(a) === max);
}
const openRules = { enforced: false };
function leaderActions(record) {
  return record.enforced === true && record.origin === 'synthetic rule observation' ? ['A'] : actions;
}
function simultaneous(t, record = openRules) {
  const leaders = leaderActions(record);
  const leaderBR = Object.fromEntries(actions.map(b => [b, best(leaders, a => payoff(a, b, t))]));
  const followerBR = Object.fromEntries(leaders.map(a => [a, best(actions, b => payoff(a, b, t))]));
  return { leaderBR, followerBR, equilibria: leaders.flatMap(a =>
    followerBR[a].filter(b => leaderBR[b].includes(a)).map(b => a + b)) };
}
function observedMove(t) {
  const plans = actions.flatMap(a => actions.map(b => ({ A: a, B: b })));
  return plans.filter(plan => actions.every(a => best(actions, b => payoff(a, b, t)).includes(plan[a])))
    .flatMap(plan => best(actions, a => payoff(a, plan[a], t)).map(first => ({ first, plan, outcome: first + plan[first] })));
}
function assertInformationChange() {
  assert.deepEqual(simultaneous(1).equilibria, ['AA', 'BB']);
  assert.deepEqual(observedMove(1), [{ first: 'B', plan: { A: 'A', B: 'B' }, outcome: 'BB' }]);
}

test(`${F1} e736f17c promise is not a rule change`, () => {
  const before = simultaneous(1);
  assert.deepEqual(before.leaderBR, { A: ['A'], B: ['B'] });
  assert.deepEqual(before.followerBR, { A: ['A'], B: ['B'] });
  assert.deepEqual(simultaneous(1, { promised: 'A', enforced: false }), before);
  assert.deepEqual(simultaneous(1, { promised: 'A', enforced: true }), before);
  const changed = simultaneous(1, { enforced: true, origin: 'synthetic rule observation' });
  assert.deepEqual(changed.leaderBR, { A: ['A'], B: ['A'] });
  assert.deepEqual(changed.followerBR, { A: ['A'] });
  assert.deepEqual(changed.equilibria, ['AA']);
  assertInformationChange();
});

test(`${F1} f05c1ab7 threshold, tie and failed illustration`, () => {
  const rows = [-1, 0, 1].map(t => ({ t, equilibria: simultaneous(t).equilibria }));
  assert.deepEqual(rows, [{ t: -1, equilibria: ['BB'] }, { t: 0, equilibria: ['AA', 'BB'] }, { t: 1, equilibria: ['AA', 'BB'] }]);
  assert.deepEqual(simultaneous(0).leaderBR.A, ['A', 'B']);
  assert.deepEqual(simultaneous(0).followerBR.A, ['A', 'B']);
  const failedIllustration = { t: -1, predicted: 'AA', observed: rows[0].equilibria };
  assert.equal(failedIllustration.observed.includes(failedIllustration.predicted), false);
  assertInformationChange();
});

const F2 = 'F-111a6aba89d3074e';
function marketRows(p, demand, supply) {
  return GOODS.map(g => ({ good: g + 1, price: p[g], demand: demand[0][g] + demand[1][g],
    supply: supply[0][g] + supply[1][g] }));
}
test(`${F2} f8e15103 normalized demand and supply by good`, () => {
  assertExchangeChecks();
  assert.equal(exchange.p[0], 1);
  assert.deepEqual(marketRows(exchange.p, exchange.x, exchange.w), [
    { good: 1, price: 1, demand: 2, supply: 2 }, { good: 2, price: 1, demand: 2, supply: 2 },
  ]);
  const nonClearing = [[1, 0.5], [1, 1]];
  assert.deepEqual(marketRows(exchange.p, nonClearing, exchange.w), [
    { good: 1, price: 1, demand: 2, supply: 2 }, { good: 2, price: 1, demand: 1.5, supply: 2 },
  ]);
  assert.deepEqual(verifyExchange({ ...exchange, x: nonClearing }).clearing, [0, -0.5]);
});

const notationBefore = [{ step: 'I', symbol: 'x', means: 'input' }, { step: 'U', symbol: 'x', means: 'input' }];
const notationAfter = [{ step: 'I', symbol: 'x', means: 'doubled input' }, notationBefore[1]];
function notationConflicts(declarations) {
  const bySymbol = new Map();
  for (const declaration of declarations) {
    const uses = bySymbol.get(declaration.symbol) ?? [];
    uses.push(declaration);
    bySymbol.set(declaration.symbol, uses);
  }
  return [...bySymbol].filter(([, uses]) => new Set(uses.map(use => use.means)).size > 1)
    .map(([symbol, uses]) => ({ symbol, uses }));
}
function revisionLedger() {
  const trace = checkAssumptionCounterexampleTrace();
  const before = { premise: trace.premise.id, checkedInputs: trace.fixture.assumedInputs };
  const after = { premise: null, claimedInputs: trace.fixture.domain };
  const missing = trace.claims.find(step => step.id === 'I').dependsOn.filter(id => id !== after.premise);
  return {
    lemma: { id: 'I', before, after, missing },
    witness: trace.witness,
    steps: trace.claims.map(({ id, after }) => ({ id, status: after.status,
      reopenedBy: after.reopenedBy, failures: after.failures, evidenceNeeded: after.evidenceNeeded })),
    independent: trace.unrelated,
    notation: { before: notationConflicts(notationBefore), after: notationConflicts(notationAfter) },
    theoremDisposition: 'not assessed',
  };
}
function assertRevisionChecks(ledger) {
  assert.deepEqual(ledger.lemma, { id: 'I', before: { premise: 'A', checkedInputs: [0, 1, 2] },
    after: { premise: null, claimedInputs: [-2, -1, 0, 1, 2] }, missing: ['A'] });
  assert.equal(ledger.witness.x, -2);
  assert.deepEqual(ledger.steps.map(({ id, status, reopenedBy, failures }) => ({ id, status, reopenedBy, failures })), [
    { id: 'I', status: 'reopened', reopenedBy: ['A'], failures: [-2, -1] },
    { id: 'F', status: 'reopened', reopenedBy: ['I'], failures: [-2] },
  ]);
  assert.ok(ledger.steps.every(step => step.evidenceNeeded.length > 0));
  assert.deepEqual(ledger.independent.after, ledger.independent.before);
  assert.equal(ledger.independent.after.id, 'U');
  assert.equal(ledger.independent.after.status, 'supported');
  assert.deepEqual(ledger.notation, { before: [], after: [{ symbol: 'x', uses: notationAfter }] });
  assert.equal(ledger.theoremDisposition, 'not assessed');
}
test(`${F2} 2138aa74 changed lemma and reused symbol`, () => {
  assertRevisionChecks(revisionLedger());
  assert.deepEqual(notationConflicts([{ ...notationAfter[0], symbol: 'y' }, notationAfter[1]]), []);
});
test(`${F2} 457b7a1d loss of premise preserves independent review`, () => {
  const ledger = revisionLedger();
  assertRevisionChecks(ledger);
  assert.deepEqual(ledger.independent.after.evidenceNeeded, []);
  assert.deepEqual(ledger.independent.after.dependsOn, []);
});

const gradientTolerance = 1e-12;
const shots = 4096;
const zAmplitude = angle => Math.cos(angle / 2) ** 2 - Math.sin(angle / 2) ** 2;
function sampleZ(angle, uniform) {
  const p0 = Math.cos(angle / 2) ** 2;
  let sum = 0;
  for (let shot = 0; shot < shots; shot++) sum += uniform() < p0 ? 1 : -1;
  return sum / shots;
}
function gradientRow(theta, seed) {
  let state = seed;
  const uniform = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32;
  const plus = theta + Math.PI / 2;
  const minus = theta - Math.PI / 2;
  const zPlus = sampleZ(plus, uniform);
  const zMinus = sampleZ(minus, uniform);
  return { analytic: -Math.sin(theta), exact: (zAmplitude(plus) - zAmplitude(minus)) / 2,
    sampled: (zPlus - zMinus) / 2,
    standardError: Math.sqrt(((1 - zPlus ** 2) + (1 - zMinus ** 2)) / (shots - 1)) / 2 };
}
test(`${F2} ecee514d rotation gradient at two pinned settings`, t => {
  for (const [theta, seed] of [[Math.PI / 6, 17], [Math.PI / 3, 29]]) {
    const row = gradientRow(theta, seed);
    t.diagnostic(JSON.stringify({ theta, seed, shotsPerShift: shots, numericTolerance: gradientTolerance, ...row }));
    assert.deepEqual(gradientRow(theta, seed), row);
    assert.ok(Math.abs(row.exact - row.analytic) <= gradientTolerance, JSON.stringify(row));
    assert.ok(row.standardError > 0 && row.standardError <= Math.sqrt(2 / (shots - 1)) / 2);
    const sampleError = Math.abs(row.sampled - row.analytic);
    assert.ok(sampleError > gradientTolerance && sampleError <= 4 * row.standardError, JSON.stringify(row));
  }
});
