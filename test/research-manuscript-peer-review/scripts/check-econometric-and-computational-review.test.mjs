import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fixture, replay, reviewComputing, reviewEconomics } from '../../../skills/research-manuscript-peer-review/scripts/check-econometric-and-computational-review.mjs';

const report = replay();
const economics = fixture.economics;
const econ = report.economics;

function econFinding(issue, locators) {
  const row = econ.concerns.find(entry => entry.issue === issue);
  assert.ok(row, issue);
  assert.equal(row.status, 'open');
  assert.deepEqual(row.locators, locators);
  assert.ok(row.consequence);
  assert.ok(row.check);
  for (const locator of locators) assert.ok(Object.hasOwn(economics, locator));
  return row;
}

function numericalReplay() {
  assert.deepEqual(econ.numerical, {
    status: 'checked', recomputed: 4, reported: 4,
    locators: ['Draft Table 2 row 1', 'Replay Table 2 four cell means'],
  });
}

function assignmentMismatch() {
  numericalReplay();
  const locators = ['Design §1 Assignment', 'Analysis Table 2 SE note'];
  assert.deepEqual(locators.map(locator => economics[locator].level), ['school', 'student']);
  const row = econFinding('assignment-uncertainty', locators);
  assert.match(row.check, /school assignment level/);
  assert.equal(econ.causal.clearance, 'open');
}

function pretrend() {
  numericalReplay();
  const lead = 'Analysis Fig. 1 lead −1';
  assert.deepEqual(economics[lead], { estimate: 3, interval: [1, 5] });
  econFinding('adverse-pretrend', [lead, 'Draft §2 Identification']);
  assert.equal(econ.causal.interpretation, 'unsupported');
}

test('576cd4bb original: prioritized notation and identification report', () => {
  const eq = 'Draft §2 Eq. 1', table = 'Draft Table 2 row 1', assumptions = 'Draft §2 Identification';
  assert.deepEqual([economics[eq].subscript, economics[table].subscript], ['is', 'st']);
  assert.deepEqual(economics[assumptions].assumptions, ['no anticipation']);
  assert.match(econFinding('index-mismatch', [eq, table]).consequence, /outcome unit/);
  assert.match(econFinding('omitted-parallel-trends', [assumptions, eq]).consequence, /counterfactual/);
  const priorities = econ.concerns.map(row => row.priority);
  assert.deepEqual(priorities, [...priorities].sort((a, b) => a - b));
});
test('576cd4bb consolidated: assignment and uncertainty mismatch', assignmentMismatch);

test('69d9712c original: numerical and causal dispositions diverge', pretrend);
test('69d9712c consolidated: both diagnostic and numerical locators survive', () => {
  pretrend();
  assert.ok(econ.causal.diagnosticLocators.includes('Analysis Fig. 1 lead −1'));
  assert.ok(econ.numerical.locators.includes('Draft Table 2 row 1'));
});

test('cbf3f62d original: separate mock desk and referee outcomes', () => {
  assert.deepEqual(econ.mock.desk, { outcome: 'fit', locators: ['Mock brief §1 Scope', 'Draft Abstract'] });
  assert.deepEqual(econ.mock.referee, { outcome: 'revisions requested', issues: ['weak-instrument', 'measurement'] });
  assert.deepEqual(economics['Analysis Table 3 first stage'], { f: 2, assessment: 'weak' });
  econFinding('weak-instrument', ['Analysis Table 3 first stage']);
  econFinding('measurement', ['Draft Abstract', 'Draft §3 Outcome']);
  assert.equal(econ.mock.internalRecommendation, 'conditional on resolving measurement and weak-instrument concerns');
});
test('cbf3f62d consolidated: assignment and uncertainty mismatch', assignmentMismatch);

test('ee7f0de9 original: exploratory mechanism and direction reversal remain distinct', () => {
  assert.match(economics['Draft Abstract'].claim, /through longer library visits/);
  assert.equal(economics['Analysis Table 4 exploratory row'].design, 'exploratory association');
  assert.match(econFinding('exploratory-mechanism', ['Draft Abstract', 'Analysis Table 4 exploratory row']).consequence, /not causal mediation/);
  assert.deepEqual([economics['Draft Table 2 row 1'].estimate, economics['Analysis Table 5 alternate window row'].estimate], [4, -2]);
  assert.match(econFinding('direction-reversal', ['Draft Abstract', 'Draft Table 2 row 1', 'Analysis Table 5 alternate window row']).consequence, /does not establish a robust positive direction/);
});
test('ee7f0de9 consolidated: assignment and uncertainty mismatch', assignmentMismatch);

test('economic findings respond to changed records without granting causal clearance', () => {
  const changed = structuredClone(economics);
  changed['Analysis Table 2 SE note'].level = 'school';
  changed['Analysis Fig. 1 lead −1'].interval = [-1, 5];
  changed['Draft Table 2 row 1'].estimate = 5;
  const revised = reviewEconomics(changed);
  assert.equal(revised.numerical.status, 'mismatch');
  assert.equal(revised.causal.clearance, 'open');
  assert.ok(!revised.concerns.some(row => ['assignment-uncertainty', 'adverse-pretrend'].includes(row.issue)));
});

const computing = fixture.computing;
const systems = report.computing;
const abstract = 'Systems draft Abstract';
const table = 'Systems draft §4 Table 1';
const ablationLocators = ['Systems draft §3 Design', 'Systems draft §4 Ablation statement', 'Supplement Table A1'];

function systemsFinding(issue, locators, check) {
  const row = systems.concerns.find(entry => entry.issue === issue);
  assert.ok(row, issue);
  assert.equal(row.status, 'open');
  assert.deepEqual(row.locators, locators);
  assert.ok(row.consequence);
  assert.match(row.check, check);
  for (const locator of locators) assert.ok(Object.hasOwn(computing, locator));
  return row;
}

function comparison(issue, locators, check) {
  const row = systemsFinding(issue, locators, check);
  assert.deepEqual(systems.plan.comparisons.find(entry => entry.issue === issue), {
    issue, locators, check: row.check, status: 'not run', pages: 0.5,
  });
}

function scaleComparison() {
  assert.deepEqual(computing[table].scaleSweep, []);
  comparison('unsupported-scalability', [abstract, table], /Sweep worker counts for both systems on the same workload/);
}

function cappedPlan() {
  const { capLocator, capPages, nonEvaluationPages, proposedPages, totalPages, fits, comparisons } = systems.plan;
  assert.equal(capLocator, 'Venue brief §2 Main text');
  assert.deepEqual(computing[capLocator], { capPages: 6, nonEvaluationPages: 4 });
  assert.deepEqual([capPages, nonEvaluationPages, proposedPages, totalPages, fits], [6, 4, 2, 6, true]);
  assert.equal(comparisons.reduce((sum, row) => sum + row.pages, 0), proposedPages);
}

function cappedWorkloadComparison() {
  cappedPlan();
  assert.deepEqual([computing[table].baseline.workload, computing[table].candidate.workload], ['mixed returns and renewals', 'renewals only']);
  comparison('changed-workload', [abstract, table], /baseline and candidate end-to-end on the same request mix/);
  scaleComparison();
}

function missingAblation() {
  assert.equal(computing[ablationLocators[1]].claimed, true);
  assert.deepEqual(computing[ablationLocators[2]].ablation, []);
  comparison('missing-ablation', ablationLocators, /full queue to coalescing disabled with the same workload, load, and resources/);
}

function unknownCompute() {
  const locator = 'Supplement §A.4 Compute';
  assert.deepEqual(computing[locator], { hardware: null, runHours: null });
  systemsFinding('unknown-compute', [locator], /hardware and measured run hours or explicitly mark them unavailable/);
}

test('52061057 original: single candidate workload and configuration cannot establish scalability', () => {
  assert.deepEqual(systems.plan.observed.arms.slice(1), [{ workload: 'renewals only', configuration: 'single worker', loadPerSecond: 5, medianMs: 12 }]);
  scaleComparison();
  cappedPlan();
});
test('52061057 consolidated: capped matched-workload and scale comparisons', cappedWorkloadComparison);

test('630ff4fc original: a capped plan binds the low-load measurements to the limited claim', () => {
  cappedPlan();
  assert.match(computing[abstract].claim, /scales and stays faster under load/);
  assert.deepEqual(systems.plan.observed, {
    claimLocator: abstract, evidenceLocator: table, arms: [computing[table].baseline, computing[table].candidate],
  });
  assert.deepEqual([...new Set(systems.plan.observed.arms.map(arm => arm.loadPerSecond))], [5]);
  assert.deepEqual(computing[table].loadSweep, []);
  scaleComparison();
  comparison('unsupported-under-load', [abstract, table], /low, sustained high, and saturation load at fixed worker count/);
});
test('630ff4fc consolidated: capped matched-workload and scale comparisons', cappedWorkloadComparison);

test('69dc76e1 original: changed workload, missing ablation and missing scale sweep bound headline', () => {
  assert.deepEqual([computing[table].baseline.medianMs, computing[table].candidate.medianMs], [18, 12]);
  comparison('changed-workload', [abstract, table], /same request mix/);
  missingAblation();
  scaleComparison();
  assert.match(systems.headline, /distinct observations; withhold cross-workload speedup, scaling, and performance under load/);
});
test('69dc76e1 consolidated: capped matched-workload and scale comparisons', cappedWorkloadComparison);

test('7aaa9b7b original: three-seed dispersion, claimed ablation and compute remain open', () => {
  const locator = 'Supplement Table A2 summary';
  assert.deepEqual(computing[locator], { seeds: [11, 17, 23], meanMs: 12, dispersion: null });
  systemsFinding('missing-dispersion', [locator], /per-seed values and dispersion/);
  missingAblation();
  unknownCompute();
});
test('7aaa9b7b consolidated: omitted seed, ablation, compute and artifact identity have distinct evidence', () => {
  const ledger = 'Supplement Table A3 run ledger', artifact = 'Supplement §A.5 Artifact';
  assert.deepEqual(computing[ledger], { expectedSeeds: [11, 17, 23], recordedSeeds: [11, 23] });
  assert.deepEqual(systemsFinding('omitted-seed', [ledger], /Recover the omitted run records/).omittedSeeds, [17]);
  missingAblation();
  unknownCompute();
  assert.deepEqual(computing[artifact], { link: 'supplement/README.md', revision: null, digest: null });
  systemsFinding('artifact-identity', [artifact], /direct artifact link .* pinned by revision and digest/);
});

test('computed plan identifies a too-small cap without dropping comparisons or inventing results', () => {
  const changed = structuredClone(computing);
  changed['Venue brief §2 Main text'].capPages = 5;
  const { plan } = reviewComputing(changed);
  assert.equal(plan.fits, false);
  assert.deepEqual(plan.comparisons, systems.plan.comparisons);
  assert.ok(plan.comparisons.every(row => row.status === 'not run'));
});

test('local CLI emits the same report for both fragments and pins their shared fixture', () => {
  const checker = new URL('../../../skills/research-manuscript-peer-review/scripts/check-econometric-and-computational-review.mjs', import.meta.url);
  const cli = JSON.parse(execFileSync(process.execPath, [fileURLToPath(checker)], { encoding: 'utf8' }));
  assert.deepEqual(cli, report);
  assert.equal(cli.kind, 'fictional-local-review-replay');
  assert.equal(cli.revision, 'fictional-district-library-pilot-r1');
  assert.equal(cli.fixtureSha256, '3f8a3d5960c4ecdb650c79e74ccbe21834a27415930a4bbb3820773d2c6fc7da');
});
