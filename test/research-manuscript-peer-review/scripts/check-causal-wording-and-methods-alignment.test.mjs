import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = new URL('../../../skills/research-manuscript-peer-review/scripts/check-causal-wording-and-methods-alignment.mjs', import.meta.url);
const receipt = JSON.parse(execFileSync(process.execPath, [fileURLToPath(checker)], { encoding: 'utf8' }));

function evidence(id, locators) {
  const row = receipt.findings[id];
  assert.equal(row.status, 'open');
  assert.ok(row.closureCheck);
  assert.deepEqual(row.evidence.map(entry => entry.locator), locators);
  return [row, ...row.evidence.map(entry => entry.value)];
}

function sampleShift() {
  const [row, results, main, restricted] = evidence('sample-shift', ['draft.Results', 'analysis.Table1.main', 'analysis.Table1.restricted']);
  assert.equal(results.robustnessClaim, 'The restricted run confirms the same estimand.');
  assert.deepEqual([main.sample, main.n, restricted.sample, restricted.n], ['all matched adopters', 40, 'matched weekday-only adopters', 18]);
  assert.equal(row.interpretation, 'separate restricted-sample comparison');
  assert.equal(row.sameEstimandRobustness, 'withheld');
  return [main, restricted];
}

function estimand() {
  const [row, memo, methods, results] = evidence('estimand-label', ['design.Memo', 'draft.Methods', 'draft.Results', 'analysis.Table1.main']);
  assert.deepEqual([memo.estimand, methods.estimand, results.estimand], ['ATT', 'ATT', 'ATE']);
  assert.deepEqual(methods.assumptions, ['parallel untreated trends', 'no anticipation', 'no spillovers', 'stable measurement']);
  assert.equal(row.methodsMatchDesign, true);
  assert.match(row.effectLanguage, /average treatment effect on the treated \(ATT\): matched adopting branches/);
  assert.match(row.effectLanguage, /share of holds picked up within seven days, measured in percentage points/);
  assert.match(row.effectLanguage, /Do not claim a population-wide effect or interpret the current estimate causally/);
}

function mechanism() {
  const [row, results, main, checks] = evidence('mechanism', ['draft.Results', 'analysis.Table1.main', 'analysis.MechanismChecks']);
  assert.equal(results.mechanismClaim, 'Reminders explain the change.');
  assert.deepEqual(checks.performed, []);
  assert.deepEqual([main.estimate, main.unit, main.level, main.interval], [0.8, 'percentage points', 95, [-0.4, 2]]);
  assert.equal(row.intervalSpansZero, true);
  assert.match(row.interpretation, /0\.8 percentage points \(95% interval -0\.4 to 2 percentage points\)/);
  assert.match(row.interpretation, /reminders are an untested hypothesis/);
}

function sharedMethod() {
  const [row, intro, body, nearest] = evidence('shared-method', ['draft.Introduction', 'draft.Body', 'nearestStudy.Methods']);
  assert.equal(body.status, 'complete');
  assert.equal(intro.novelMethod, body.method);
  assert.equal(body.method, nearest.method);
  assert.match(row.boundedFraming, /application to hold-desk pickup/);
  assert.match(row.boundedFraming, /Do not assert novelty/);
}

function coverage() {
  const [row, theorem, simulation] = evidence('coverage-target', ['methodsAppendix.Theorem1', 'methodsAppendix.SimulationMetric']);
  assert.deepEqual([theorem.target, theorem.nominalCoverage], ['population effect', 95]);
  assert.deepEqual([simulation.target, simulation.conditioning, simulation.nominalCoverage], ['conditional effect', 'fixed branch-size stratum', 95]);
  assert.deepEqual(row.mismatch, ['target', 'conditioning']);
  assert.equal(row.populationCoverageClaim, 'withheld');
}

function consolidatedCausal() {
  estimand();
  const [main, restricted] = sampleShift();
  assert.deepEqual([main, restricted].map(row => [row.estimate, row.unit, row.level, row.interval]), [
    [0.8, 'percentage points', 95, [-0.4, 2]], [0.7, 'percentage points', 95, [-0.6, 2]],
  ]);
  mechanism();
}

test('fixed fixture revision and scope', () => {
  assert.equal(receipt.kind, 'fictional-local-review-replay');
  assert.equal(receipt.revision, 'hold-desk-review-r1');
  assert.equal(receipt.fixtureSha256, 'a28ebe808223d2d975180e0301fef20780227dfa596a26b5c2b70ba7c969035f');
});

const causalOriginals = {
  '1320a1ea': sampleShift,
  '207bed17': () => {
    const [row, draft, secondary, benchmark] = evidence('magnitude', ['draft.SecondaryResults', 'analysis.Table2.secondary', 'design.PracticalBenchmark']);
    assert.equal(draft.magnitudeClaim, 'large');
    assert.deepEqual([secondary.estimate, secondary.unit, secondary.level, secondary.interval, benchmark.minimum, benchmark.unit],
      [0.2, 'percentage points', 95, [0.1, 0.3], 2, 'percentage points']);
    assert.equal(row.intervalExcludesZero, true);
    assert.match(row.interpretation, /precise but small/);
    const [replication, base, note] = evidence('replication-outcome', ['analysis.Table2.secondary', 'analysis.ReplicationNote']);
    assert.deepEqual([base.outcome, note.outcome], ['share of holds picked up within seven days', 'share of holds renewed within seven days']);
    assert.equal(note.claim, 'direct replication');
    assert.equal(replication.directReplication, 'withheld');
  },
  '67c37f50': () => {
    const [row, memo, estimator] = evidence('comparison-eligibility', ['design.Memo', 'analysis.Estimator']);
    assert.equal(memo.window, estimator.window);
    assert.deepEqual(memo.eligibleComparators, ['not-yet-adopting', 'never-adopting']);
    assert.equal(estimator.comparator, 'already-adopting');
    assert.match(row.refereeObjection, /biasing the contrast intended to represent untreated changes/);
    assert.equal(row.causalInterpretation, 'withheld');
  },
  'b0b33e03': estimand,
  'b0edc6f6': mechanism,
  'b376e597': () => {
    const [row, intro, body] = evidence('intro-scope', ['draft.Introduction', 'draft.Body']);
    assert.deepEqual([intro.estimand, intro.population, body.estimand, body.population], ['ATE', 'all branches', 'ATT', 'matched adopting branches']);
    assert.match(row.boundedFraming, /matched adopting branches \(ATT\), not all branches/);
    sharedMethod();
  },
  'fbbaa367': () => {
    sharedMethod();
    const [row, abstract, policy] = evidence('abstract-cap', ['draft.Abstract', 'suppliedPolicy.AbstractRule']);
    assert.match(abstract, /population effect/);
    assert.equal(policy.countRule, 'whitespace-separated tokens');
    assert.deepEqual([row.wordCount, policy.maxWords, row.cap, row.overBy, row.policyCurrency], [20, 18, 18, 2, 'not checked']);
  },
};
for (const [unit, original] of Object.entries(causalOriginals)) {
  test(`${unit} original`, original);
  test(`${unit} consolidated`, consolidatedCausal);
}
test('1550996a original', coverage);
test('1550996a consolidated', coverage);
