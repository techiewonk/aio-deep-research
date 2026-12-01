import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { checkAssumptionCounterexampleTrace } from '../../skills/research-formal-evaluation/scripts/check-assumption-counterexample-trace.mjs';

const calibration = Object.freeze({ offset: 1, reference: 3, readout: 4 });
const scope = Object.freeze({ id: 'synthetic-readout/max-5', max: 5, minCount: 4 });
function falsificationReceipt(readings, referenceCheck) {
  const calibrated = referenceCheck != null &&
    referenceCheck.readout - referenceCheck.offset === referenceCheck.reference;
  const adequate = readings.length >= scope.minCount;
  const mean = calibrated && readings.length > 0
    ? readings.reduce((sum, value) => sum + value - referenceCheck.offset, 0) / readings.length
    : null;
  return { scope: scope.id, count: readings.length, calibrated, adequate, mean,
    verdict: !calibrated ? 'untestable' : !adequate ? 'inconclusive' :
      mean > scope.max ? 'refuted' : 'not-refuted' };
}

test('F-2bd7 scoped threshold: calibration and adequacy gate the verdict', () => {
  const checks = [
    falsificationReceipt([3], calibration),
    falsificationReceipt([8], calibration),
    falsificationReceipt([8, 9, 8, 7], calibration),
    falsificationReceipt([8, 9, 8, 7], null),
    falsificationReceipt([8, 9, 8, 7], { ...calibration, readout: 5 }),
    falsificationReceipt([6, 6, 6, 6], calibration),
  ];
  assert.deepEqual(checks.map(({ verdict, mean }) => [verdict, mean]), [
    ['inconclusive', 2], ['inconclusive', 7], ['refuted', 7],
    ['untestable', null], ['untestable', null], ['not-refuted', 5],
  ]);
  assert.ok(checks.every(record => record.scope === scope.id));
  assert.deepEqual(checks.filter(record => record.verdict === 'refuted'), [
    { scope: scope.id, count: 4, calibrated: true, adequate: true, mean: 7, verdict: 'refuted' },
  ]);
});

// Only the fixed real-valued gate subset below, in |00>, |01>, |10>, |11> order.
const settings = Object.freeze({ engine: 'local-real-statevector/v1', precision: 'binary64',
  basis: 'q0 most significant', qubits: 2, tolerance: 1e-12,
  phase: 'one circuit-wide global sign', hardware: 'unverified' });
const gates = {
  H0: ([a, b, c, d]) => [a + c, b + d, a - c, b - d].map(x => x * Math.SQRT1_2),
  CX01: ([a, b, c, d]) => [a, b, d, c],
  Z0: ([a, b, c, d]) => [a, b, -c, -d],
  minusI: vector => vector.map(x => -x),
};
function simulate(circuit, input) {
  return circuit.reduce((vector, gate) => gates[gate](vector), input);
}
function compareCircuits(left, right) {
  const probes = [
    ['00', [1, 0, 0, 0]], ['01', [0, 1, 0, 0]],
    ['10', [0, 0, 1, 0]], ['11', [0, 0, 0, 1]],
  ].map(([name, input]) => ({ name, left: simulate(left, input), right: simulate(right, input) }));
  const normed = probes.every(({ left, right }) => [left, right].every(v =>
    Math.abs(v.reduce((sum, x) => sum + x * x, 0) - 1) <= settings.tolerance));
  const errors = [1, -1].map(sign => Math.max(...probes.flatMap(({ left, right }) =>
    left.map((x, i) => Math.abs(x - sign * right[i])))));
  return { settings, probes: probes.map(({ name }) => name), normed, errors,
    equivalent: normed && Math.min(...errors) <= settings.tolerance };
}

test('F-2bd7 circuit receipt: common global sign allowed, relative phase detected', () => {
  const base = ['CX01'];
  const equivalent = compareCircuits(base, ['H0', 'H0', 'CX01', 'minusI']);
  const altered = compareCircuits(base, ['CX01', 'Z0']);
  assert.deepEqual(equivalent.probes, ['00', '01', '10', '11']);
  assert.equal(equivalent.normed, true);
  assert.equal(equivalent.equivalent, true);
  assert.ok(equivalent.errors[1] <= settings.tolerance && equivalent.errors[0] > settings.tolerance);
  assert.deepEqual(altered.errors, [2, 2]);
  assert.equal(altered.normed, true);
  assert.equal(altered.equivalent, false);
  assert.deepEqual(simulate(['CX01', 'Z0'], [1, 0, 0, 0]).map(x => x + 0), [1, 0, 0, 0]);
  assert.deepEqual(simulate(base, [0, 0, 1, 0]), [0, 0, 0, 1]);
  assert.equal(simulate(['CX01', 'Z0'], [0, 0, 1, 0])[3], -1);
  assert.equal(altered.settings.hardware, 'unverified');
});

function model(x) {
  const intermediate = 2 * x;
  const final = intermediate + 1;
  const consistency = x >= 0 ? 'consistent' : 'rejected';
  return { x, intermediate, final, consistency,
    claimDirection: final >= x ? 'meets-bound' : 'violates-bound',
    admissible: consistency === 'consistent' };
}

test('F-2bd7 premise change: recompute descendants, reject invalid state, reuse dependency trace', () => {
  assert.deepEqual([model(1), model(-2), model(-1)], [
    { x: 1, intermediate: 2, final: 3, consistency: 'consistent', claimDirection: 'meets-bound', admissible: true },
    { x: -2, intermediate: -4, final: -3, consistency: 'rejected', claimDirection: 'violates-bound', admissible: false },
    { x: -1, intermediate: -2, final: -1, consistency: 'rejected', claimDirection: 'meets-bound', admissible: false },
  ]);
  assertFailedPremiseTrace();
});

function assertFailedPremiseTrace() {
  const trace = checkAssumptionCounterexampleTrace();
  assert.equal(trace.premise.after, 'failed');
  assert.deepEqual(trace.claims.map(({ id, after }) =>
    [id, after.status, after.reopenedBy, after.evidenceNeeded.length]), [
    ['I', 'reopened', ['A'], 1], ['F', 'reopened', ['I'], 1],
  ]);
  assert.deepEqual(trace.unrelated.after, trace.unrelated.before);
}

function narrowLemma(previousDomain, revisedDomain, consumers) {
  assert.deepEqual([previousDomain, revisedDomain], ['all-reals', 'positive-reals']);
  return consumers.map(consumer => {
    if (!consumer.usesLemma) return { id: consumer.id, status: 'unchanged', evidenceNeeded: [] };
    const scopeMismatch = consumer.domain === previousDomain && consumer.domain !== revisedDomain;
    const positivityVerified = typeof consumer.lowerBound === 'bigint' && consumer.lowerBound > 0n;
    return { id: consumer.id, initial: 'reopened', scopeMismatch, positivityVerified,
      status: !scopeMismatch && positivityVerified ? 'closed-locally' : 'reopened',
      evidenceNeeded: scopeMismatch ? ['Narrow the restatement to positive reals or supply a new derivation.'] :
        positivityVerified ? [] : ['Verify positivity at the lemma application.'] };
  });
}

test('F-2bd7 lemma narrowing: flag all-real restatement and reclose only independently checked consumer', () => {
  const rows = narrowLemma('all-reals', 'positive-reals', [
    { id: 'restatement', usesLemma: true, domain: 'all-reals' },
    { id: 'verified-use', usesLemma: true, domain: 'bounded', lowerBound: 3n - 1n },
    { id: 'unverified-use', usesLemma: true, domain: 'bounded' },
    { id: 'boundary-use', usesLemma: true, domain: 'bounded', lowerBound: 1n - 1n },
    { id: 'unrelated', usesLemma: false, domain: 'all-reals' },
  ]);
  assert.deepEqual(rows.map(({ id, initial, status }) => [id, initial, status]), [
    ['restatement', 'reopened', 'reopened'], ['verified-use', 'reopened', 'closed-locally'],
    ['unverified-use', 'reopened', 'reopened'], ['boundary-use', 'reopened', 'reopened'],
    ['unrelated', undefined, 'unchanged'],
  ]);
  assert.deepEqual(rows.filter(row => row.scopeMismatch).map(row => row.id), ['restatement']);
  assert.deepEqual(rows.filter(row => row.positivityVerified).map(row => row.id), ['verified-use']);
  assert.deepEqual(rows.map(row => row.evidenceNeeded.length), [1, 0, 1, 1, 0]);
});

function affectedBy(graph, changed) {
  const reached = new Set([changed]);
  for (let size = 0; size < reached.size;) {
    size = reached.size;
    for (const [id, dependencies] of Object.entries(graph)) {
      if (dependencies.some(dependency => reached.has(dependency))) reached.add(id);
    }
  }
  reached.delete(changed);
  return reached;
}

function nonzeroAudit(prior, graph, applications) {
  const affected = affectedBy(graph, 'lemma');
  const current = prior.entries.map(entry => {
    if (!affected.has(entry.id)) return entry;
    const x = applications[entry.id]?.();
    const verified = typeof x === 'bigint' && x !== 0n;
    return { id: entry.id, initial: 'reopened', status: verified ? 'closed-locally' : 'reopened',
      evidenceNeeded: verified ? [] : ['Independently establish a nonzero argument at this use.'] };
  });
  return { prior, scopeChange: [prior.scope, 'nonzero'], current };
}

const theoremIds = ['checked-use', 'pending-use', 'unrelated'];
const priorAudit = Object.freeze({ scope: 'all-integers', entries: Object.freeze(theoremIds.map(id =>
  Object.freeze({ id, status: 'prior-recorded' }))) });
const applicationChecks = { 'checked-use': () => 1n - 3n };

function assertNonzeroAudit(receipt) {
  assert.deepEqual(receipt.scopeChange, ['all-integers', 'nonzero']);
  assert.deepEqual(receipt.current.filter(row => row.initial === 'reopened').map(row => row.id), theoremIds.slice(0, 2));
  assert.deepEqual(receipt.current.map(({ id, status }) => [id, status]), [
    ['checked-use', 'closed-locally'], ['pending-use', 'reopened'], ['unrelated', 'prior-recorded'],
  ]);
  assert.deepEqual(receipt.current[0].evidenceNeeded, []);
  assert.deepEqual(receipt.current[1].evidenceNeeded, ['Independently establish a nonzero argument at this use.']);
}

test('F-9a87 helper narrowing: preserve prior audit and close only the nonzero use', () => {
  const graph = { lemma: [], 'checked-use': ['lemma'], 'pending-use': ['lemma'], unrelated: [] };
  const before = structuredClone(priorAudit);
  const receipt = nonzeroAudit(priorAudit, graph, applicationChecks);
  assertNonzeroAudit(receipt);
  assert.deepEqual(receipt.prior, before);
  assert.strictEqual(receipt.current[2], priorAudit.entries[2]);
  const zero = nonzeroAudit(priorAudit, graph, { 'checked-use': () => 1n - 1n });
  assert.equal(zero.current[0].status, 'reopened');
});

test('F-9a87 conjunction: classify controlled factors, leave correlated proxy unclassified, replay propagation', () => {
  const values = [false, true];
  const rows = values.flatMap(a => values.map(b => ({ a, b, proxy: a, result: a && b })));
  const register = Object.fromEntries(['a', 'b'].map(factor => {
    const present = rows.filter(row => row[factor]);
    const absent = rows.filter(row => !row[factor]);
    return [factor, { necessary: absent.every(row => !row.result), sufficient: present.every(row => row.result),
      strength: `complete synthetic table (${absent.length + present.length}/4 combinations)` }];
  }));
  register.proxy = { necessary: 'unclassified', sufficient: 'unclassified', strength: 'untested independently' };
  const both = { necessary: rows.filter(row => !(row.a && row.b)).every(row => !row.result),
    sufficient: rows.filter(row => row.a && row.b).every(row => row.result) };
  assert.deepEqual(rows.map(row => row.result), [false, false, false, true]);
  assert.deepEqual(register, {
    a: { necessary: true, sufficient: false, strength: 'complete synthetic table (4/4 combinations)' },
    b: { necessary: true, sufficient: false, strength: 'complete synthetic table (4/4 combinations)' },
    proxy: { necessary: 'unclassified', sufficient: 'unclassified', strength: 'untested independently' },
  });
  assert.deepEqual(both, { necessary: true, sufficient: true });
  assert.ok(rows.every(row => row.proxy === row.a));
  assertFailedPremiseTrace();
});

const theoremGraph = { lemma: [], 'checked-use': ['lemma'], 'pending-use': ['checked-use'], unrelated: [] };

test('F-9a87 shared hypothesis: traverse three theorems and report the undischargeable use', () => {
  const receipt = nonzeroAudit(priorAudit, theoremGraph, {
    ...applicationChecks, 'pending-use': () => 3n - 3n,
  });
  assertNonzeroAudit(receipt);
  assert.deepEqual(receipt.current.filter(row => row.status === 'reopened').map(row => row.id), ['pending-use']);
});

function firstCycle(graph) {
  const done = new Set();
  function visit(id, path) {
    if (path.includes(id)) return [...path.slice(path.indexOf(id)), id];
    if (done.has(id)) return null;
    for (const next of graph[id]) {
      const cycle = visit(next, [...path, id]);
      if (cycle) return cycle;
    }
    done.add(id);
    return null;
  }
  for (const id of Object.keys(graph)) {
    const cycle = visit(id, []);
    if (cycle) return cycle;
  }
  return null;
}

const revisionOf = fixture => createHash('sha256').update(JSON.stringify(fixture)).digest('hex');

// This local arithmetic check derives the argument from fixture inputs; it does not trust a supplied verdict.
function independentArithmeticCheck(fixture) {
  const x = fixture.inputs.left - fixture.inputs.right;
  return { revision: revisionOf(fixture), finding: 'critical-use', discharged: x !== 0 };
}

function criticalAudit(fixture, evidence) {
  const cycle = firstCycle(fixture.graph);
  const expected = independentArithmeticCheck(fixture);
  const checked = evidence != null && evidence.revision === expected.revision &&
    evidence.finding === expected.finding && evidence.discharged === true && expected.discharged;
  return { cycle, status: !cycle && checked ? 'closed-locally' : 'open' };
}

test('F-9a87 critical finding: repair cycle, reject stale or unsupported evidence, require exact revision', () => {
  const broken = { graph: { ...theoremGraph, lemma: ['checked-use'] }, inputs: { left: 5, right: 3 } };
  const repaired = { ...broken, graph: theoremGraph };
  const zero = { ...repaired, inputs: { left: 3, right: 3 } };
  const stale = independentArithmeticCheck(broken);
  const current = independentArithmeticCheck(repaired);
  assert.notEqual(stale.revision, current.revision);
  const cycle = ['lemma', 'checked-use', 'lemma'];
  assert.deepEqual(criticalAudit(broken, null), { cycle, status: 'open' });
  assert.deepEqual(criticalAudit(broken, stale), { cycle, status: 'open' });
  assert.deepEqual(criticalAudit(repaired, null), { cycle: null, status: 'open' });
  assert.deepEqual(criticalAudit(repaired, stale), { cycle: null, status: 'open' });
  assert.deepEqual(criticalAudit(repaired, { ...current, finding: 'another-use' }), { cycle: null, status: 'open' });
  assert.deepEqual(criticalAudit(zero, { ...independentArithmeticCheck(zero), discharged: true }),
    { cycle: null, status: 'open' });
  assert.deepEqual(criticalAudit(repaired, current), { cycle: null, status: 'closed-locally' });
  assertNonzeroAudit(nonzeroAudit(priorAudit, repaired.graph, applicationChecks));
});
