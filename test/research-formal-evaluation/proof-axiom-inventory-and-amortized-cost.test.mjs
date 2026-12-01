import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

const target = 'forall x in D: x + 1 > x';
const domain = [-1, 0, 1]; // increment-bound/v1

// These records describe a finite fixture only, not an external checker run.
function proofReceipt({ build = 'pass', exported = target,
  dependencies = { theorem: ['helper'], helper: [] }, allowedAxioms = [],
  declaredAxioms = [] } = {}) {
  if (build !== 'pass') return { build, claim: 'open' };
  if (exported !== target) return { build, claim: 'mismatch' };
  const seen = new Set();
  const active = new Set();
  const inventory = new Set();
  const audit = name => {
    if (Object.hasOwn(dependencies, name) && dependencies[name] === null) {
      inventory.add(name);
      return true;
    }
    if (active.has(name) || !Object.hasOwn(dependencies, name)) return false;
    if (seen.has(name)) return true;
    active.add(name);
    const complete = dependencies[name].every(audit);
    active.delete(name);
    seen.add(name);
    return complete;
  };
  if (!audit('theorem')) return { build, claim: 'open' };
  const axioms = [...inventory].sort();
  const exactInventory = JSON.stringify(axioms) === JSON.stringify([...declaredAxioms].sort());
  const claim = axioms.some(name => !allowedAxioms.includes(name)) ? 'prohibited'
    : exactInventory ? 'clean' : 'inventory-mismatch';
  return { build, claim, axioms };
}

test('S-1c660dfb547d6f33: pinned synthetic proof receipts separate build from claim', () => {
  const domain = [-1, 0, 1]; // increment-bound/v1
  assert.ok(domain.every(x => x + 1 > x));
  assert.ok(domain.every(x => x + 1 >= x));
  assert.deepEqual(proofReceipt(), { build: 'pass', claim: 'clean', axioms: [] });
  assert.deepEqual(proofReceipt({ exported: 'forall x in D: x + 1 >= x' }),
    { build: 'pass', claim: 'mismatch' });
  assert.deepEqual(proofReceipt({ dependencies: { theorem: ['helper'], helper: ['toy-prohibited'], 'toy-prohibited': null } }),
    { build: 'pass', claim: 'prohibited', axioms: ['toy-prohibited'] });
  assert.deepEqual(proofReceipt({ build: 'timeout' }), { build: 'timeout', claim: 'open' });
  assert.equal(proofReceipt({ dependencies: { theorem: ['helper'] } }).claim, 'open');
  assert.equal(proofReceipt({ dependencies: { theorem: ['helper'], helper: ['theorem'] } }).claim, 'open');
});

test('S-269a50d8491d1a5a: resizing array worst-case, amortized and space counts', () => {
  let size = 0;
  let capacity = 1;
  const costs = [];
  const peakSlots = [];
  const potential = () => Math.max(0, 2 * size - capacity);
  for (const value of [3, 1, 4, 1, 5, 9, 2, 6, 5]) {
    const before = potential();
    const oldCapacity = capacity;
    let cost = 1;
    if (size === capacity) {
      cost += size;
      capacity *= 2;
    }
    size += 1;
    costs.push(cost);
    peakSlots.push(capacity + (capacity !== oldCapacity ? oldCapacity : 0));
    assert.ok(Number.isInteger(value));
    assert.ok(cost + potential() - before <= 3);
    assert.ok(size <= capacity && capacity < 2 * size);
    assert.ok(peakSlots.at(-1) < 3 * size);
  }
  assert.deepEqual(costs, [1, 2, 3, 1, 5, 1, 1, 1, 9]);
  assert.equal(costs.reduce((a, b) => a + b), 24);
  assert.deepEqual(peakSlots, [1, 3, 6, 4, 12, 8, 8, 8, 24]);
});

const binaryWords = n => Array.from({ length: 2 ** n }, (_, i) =>
  Array.from({ length: n }, (_, j) => (i >> j) & 1));

function reductionReceipt(direction, costDerivation, suppliedTiming) {
  const missing = [];
  if (direction !== 'has-one -> nonempty') missing.push('direction');
  if (costDerivation !== 'one inspection and at most one write per input bit') missing.push('polynomial cost');
  return { missing, accepted: missing.length === 0, suppliedTiming };
}

test('S-269a50d8491d1a5a: reduction direction and polynomial cost cannot be replaced by timings', () => {
  const direction = 'has-one -> nonempty';
  const cost = 'one inspection and at most one write per input bit';
  for (let n = 0; n <= 5; n += 1) {
    for (const word of binaryWords(n)) {
      const output = [];
      let steps = 0;
      for (const bit of word) {
        steps += 1;
        if (bit === 1) {
          output.push(bit);
          steps += 1;
        }
      }
      assert.equal(output.length > 0, word.includes(1));
      assert.ok(steps <= 2 * n && output.length <= n);
    }
  }
  const syntheticTiming = 1;
  assert.deepEqual(reductionReceipt(direction, cost, syntheticTiming).missing, []);
  for (const [d, c, missing] of [[undefined, cost, ['direction']],
    ['nonempty -> has-one', cost, ['direction']], [direction, undefined, ['polynomial cost']]]) {
    assert.deepEqual(reductionReceipt(d, c, syntheticTiming), { missing, accepted: false, suppliedTiming: 1 });
  }
});

function meanObligations({ iid, finiteMean, finiteSecondMoment }) {
  const steps = [
    { step: 'center at the population mean', missing: finiteMean ? [] : ['finite mean'] },
    { step: 'sum variances and divide by n squared', missing: [
      ...(!iid ? ['iid'] : []), ...(!finiteSecondMoment ? ['finite second moment'] : []),
    ] },
  ];
  steps.push({ step: 'apply the iid CLT to the centered and scaled mean',
    missing: [...new Set(steps.flatMap(step => step.missing))] });
  return { steps, limitVariance: steps.at(-1).missing.length ? 'open' : 'conditional' };
}

test('S-37b7e0503e61dfc2: exact sample mean examples do not fill a missing moment condition', () => {
  for (let n = 1; n <= 5; n += 1) {
    const sums = binaryWords(n).map(word => word.reduce((s, b) => s + 2 * b - 1, 0));
    assert.equal(sums.reduce((a, b) => a + b), 0);
    assert.equal(sums.reduce((a, b) => a + b * b, 0), sums.length * n);
  }
  const complete = { iid: true, finiteMean: true, finiteSecondMoment: true };
  assert.equal(meanObligations(complete).limitVariance, 'conditional');
  assert.deepEqual(meanObligations({ iid: true, finiteMean: true }), {
    steps: [
      { step: 'center at the population mean', missing: [] },
      { step: 'sum variances and divide by n squared', missing: ['finite second moment'] },
      { step: 'apply the iid CLT to the centered and scaled mean', missing: ['finite second moment'] },
    ], limitVariance: 'open',
  });
});

const digest = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const statementLocator = 'increment-bound/v1#theorem';

function checkFiniteArithmetic(stepBudget) {
  const receipt = { statementLocator, tool: `Node ${process.version}` };
  for (const x of domain) {
    if (stepBudget-- === 0) return { ...receipt, status: 'unresolved', cause: 'step budget exhausted' };
    if (!(x + 1 > x)) return { ...receipt, status: 'counterexample', x };
  }
  return { ...receipt, status: 'exhaustive-on-D', exported: target };
}

test('S-1c660dfb547d6f33: admitted dependency is rejected under the same axiom policy', () => {
  const allowedAxioms = [];
  assert.equal(proofReceipt({ allowedAxioms }).claim, 'clean');
  assert.deepEqual(proofReceipt({ allowedAxioms, declaredAxioms: ['toy-admitted'],
    dependencies: { theorem: ['subgoal'], subgoal: ['toy-admitted'], 'toy-admitted': null } }),
  { build: 'pass', claim: 'prohibited', axioms: ['toy-admitted'] });
});

test('S-1c660dfb547d6f33: finite arithmetic completes or stays unresolved at the step limit', () => {
  const meta = { statementLocator, tool: `Node ${process.version}` };
  assert.deepEqual(checkFiniteArithmetic(3), { ...meta, status: 'exhaustive-on-D', exported: target });
  assert.deepEqual(checkFiniteArithmetic(2), { ...meta, status: 'unresolved', cause: 'step budget exhausted' });
});

function bindToyExport(project, exported, build) {
  if (exported.projectDigest !== digest(project)) return 'stale-export';
  if (exported.statementLocator !== project.statementLocator || exported.exported !== project.statement) return 'mismatch';
  if (build.projectDigest !== digest(project) || build.exportDigest !== digest(exported)) return 'build-binding-mismatch';
  return 'fixture-bound';
}

test('S-1c660dfb547d6f33: old export cannot accompany a new project digest', () => {
  const project = { id: 'increment-bound/v1', statement: target, statementLocator, allowedAxioms: [], domain };
  const previous = { ...project, domain: [-1, 0] };
  const fixtureExport = checkFiniteArithmetic(3);
  const exported = { projectDigest: digest(project), statementLocator, exported: fixtureExport.exported };
  const build = { id: 'synthetic-build/v1', projectDigest: digest(project), exportDigest: digest(exported) };
  assert.equal(bindToyExport(project, exported, build), 'fixture-bound');
  assert.equal(bindToyExport(project, { ...exported, projectDigest: digest(previous) }, build), 'stale-export');
  assert.equal(bindToyExport(project, { ...exported, exported: 'forall x in D: x + 1 >= x' }, build), 'mismatch');
  assert.equal(bindToyExport(project, exported, { ...build, exportDigest: digest({}) }), 'build-binding-mismatch');
});

test('S-1c660dfb547d6f33: exact toy export and transitive axiom inventory', () => {
  const { exported } = checkFiniteArithmetic(3);
  const dependencies = {
    theorem: ['importedLemma', 'toy-allowed'], importedLemma: ['toy-allowed'], 'toy-allowed': null,
    'unreachable-axiom': null,
  };
  const policy = { dependencies, exported, allowedAxioms: ['toy-allowed'], declaredAxioms: ['toy-allowed'] };
  assert.deepEqual(proofReceipt(policy), { build: 'pass', claim: 'clean', axioms: ['toy-allowed'] });
  assert.equal(proofReceipt({ ...policy, declaredAxioms: [] }).claim, 'inventory-mismatch');
  assert.equal(proofReceipt({ ...policy, exported: 'forall x in D: x + 1 >= x' }).claim, 'mismatch');
  assert.deepEqual(proofReceipt({ ...policy, dependencies: {
    ...dependencies, importedLemma: ['toy-allowed', 'toy-forbidden'], 'toy-forbidden': null,
  } }), { build: 'pass', claim: 'prohibited', axioms: ['toy-allowed', 'toy-forbidden'] });
});
