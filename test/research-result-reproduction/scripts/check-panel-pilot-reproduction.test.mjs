import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as canonical from '../../../skills/research-result-reproduction/scripts/check-panel-pilot-reproduction.mjs';

const { checkExhibit, compareOfflineExports, offlineExportFixture, reproducePilot } = canonical;

test('panel checker exports its functions, replays exact bytes and stays silent on import', () => {
  const names = ['checkExhibit', 'compareOfflineExports', 'offlineExportFixture', 'reproducePilot'];
  assert.deepEqual(Object.keys(canonical), names);
  assert.throws(() => canonical.reproducePilot('unknown'), { message: 'Unknown fixture revision' });

  const cwd = new URL('../../../', import.meta.url);
  const scripts = 'skills/research-result-reproduction/scripts/';
  const run = args => {
    const result = spawnSync(process.execPath, args, { cwd });
    assert.ifError(result.error);
    assert.equal(result.status, 0);
    assert.equal(result.signal, null);
    assert.equal(result.stderr.length, 0);
    return result.stdout;
  };
  const tagged = run([`${scripts}check-panel-pilot-reproduction.mjs`]);
  assert.equal(createHash('sha256').update(tagged).digest('hex'),
    '95fecfc30aabce4ed2ce4a02cfd7663d5426f286462cb78d686a5ed3ae5a6f7d');
  assert.deepEqual(run([`${scripts}check-panel-pilot-reproduction.mjs`]), tagged);
  assert.equal(run(['--input-type=module', '--eval', `import './${scripts}check-panel-pilot-reproduction.mjs';`]).length, 0);
});

const sha = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');

function checkCausalHandoff(run) {
  const { ledger, resultRevision, exhibit } = run;
  assert.equal(resultRevision, sha(ledger));
  assert.equal(exhibit.resultRevision, resultRevision);
  assert.equal(ledger.attrition.filter(row => row.included).length, exhibit.denominator.companies);
  assert.equal(ledger.attrition.filter(row => row.included).flatMap(row => row.sourceRowIds).length, exhibit.denominator.companyYears);
  const sensitivity = ledger.estimates.find(row => row.role === 'sensitivity');
  assert.equal(exhibit.estimateRows.find(row => row.role === 'sensitivity').estimate, sensitivity.estimate);
  assert.deepEqual(exhibit.diagnostics, ledger.diagnostics);
  assert.ok(ledger.diagnostics.some(row => row.status === 'failed'));
  assert.deepEqual(ledger.interpretation, { causalWording: 'blocked', claimCeiling: 'descriptive-only' });
  assert.equal(checkExhibit(exhibit), 'matches-pinned-exhibit');
  assert.equal(checkExhibit(reproducePilot('prior').exhibit), 'stale-result-revision');
}

test('fragment 1: whole subgroup is lost and the original denominator is rejected', () => {
  const run = reproducePilot();
  const { ledger, exhibit } = run;
  assert.deepEqual(ledger.counts, { sourceRows: 14, retainedRows: 12, sourceCompanies: 5, retainedCompanies: 4 });
  assert.deepEqual(ledger.attrition.filter(row => !row.included), [{
    company: 'E', cohort: 'program', subgroup: 'outpost', absentYears: [2023], missingOutcomeRowIds: ['E/2022'],
    included: false, sourceRowIds: ['E/2021', 'E/2022'],
  }]);
  assert.equal(checkExhibit({ ...exhibit, denominator: { companyYears: 14, companies: 5 } }), 'exhibit-mismatch');
  checkCausalHandoff(run);
});

test('fragment 1: seeded replay fixes primary and sensitivity and rejects display-spec drift', () => {
  const run = reproducePilot();
  const { plan, source, ledger, exhibit } = run;
  assert.deepEqual(reproducePilot(), run);
  assert.equal(ledger.manifest.planSha256, sha(plan));
  assert.equal(ledger.manifest.sourceSha256, sha(source));
  assert.deepEqual(exhibit.estimateRows.slice(0, 2).map(row => [row.specification, row.estimand, row.estimate]),
    [[plan.primary, plan.estimand, 0], [plan.sensitivity, plan.estimand, 0]]);
  const estimateRows = structuredClone(exhibit.estimateRows);
  estimateRows[0].specification = plan.sensitivity;
  assert.equal(checkExhibit({ ...exhibit, estimateRows }), 'exhibit-mismatch');
  checkCausalHandoff(run);
});

test('fragment 1: failed placebo and eligible alternate coexist in the manifest-bound descriptive handoff', () => {
  const run = reproducePilot();
  const { plan, source, exhibit, ledger } = run;
  assert.deepEqual(ledger.diagnostics[1], { id: 'placebo', statistic: 1, threshold: 0, status: 'failed' });
  assert.deepEqual(ledger.estimates[1].strata, [{ subgroup: 'north', estimate: 1 }, { subgroup: 'south', estimate: -1 }]);
  assert.deepEqual(exhibit.manifest, { planRevision: plan.revision, planSha256: sha(plan), sourceRevision: source.revision, sourceSha256: sha(source) });
  assert.equal(checkExhibit({ ...exhibit, caption: 'The program caused the outcome.' }), 'exhibit-mismatch');
  checkCausalHandoff(run);
});

test('fragment 1: two pre-periods and one post keep the failed pretrend and sensitivity in one ledger', () => {
  const run = reproducePilot();
  assert.deepEqual(run.plan.periods, { earlyPre: 2021, baseline: 2022, post: 2023 });
  assert.deepEqual(run.ledger.diagnostics[0], { id: 'pretrend', statistic: 3, threshold: 0, status: 'failed' });
  assert.equal(run.ledger.estimates[1].estimate, 0);
  assert.equal(run.ledger.attrition.find(row => row.company === 'E').included, false);
  checkCausalHandoff(run);
});

test('fragment 2: old source revision invalidates an exhibit even when all displayed estimates agree', () => {
  const run = reproducePilot(), prior = reproducePilot('prior');
  assert.equal(prior.ledger.manifest.sourceSha256, sha(prior.source));
  assert.notEqual(run.ledger.manifest.sourceSha256, prior.ledger.manifest.sourceSha256);
  assert.equal(run.ledger.manifest.planSha256, prior.ledger.manifest.planSha256);
  assert.deepEqual(run.ledger.attrition, prior.ledger.attrition);
  assert.deepEqual(run.exhibit.estimateRows, prior.exhibit.estimateRows);
  assert.deepEqual(run.exhibit.diagnostics, prior.exhibit.diagnostics);
  assert.equal(checkExhibit({ ...prior.exhibit, resultRevision: run.resultRevision }), 'exhibit-mismatch');
  checkCausalHandoff(run);
});

function checkPanel(run) {
  const { source, ledger, exhibit, resultRevision } = run;
  assert.equal(resultRevision, '9ccea74a3e20a70158d8378c9860b09ce2a283098795d73a0546b783241be50d');
  assert.equal(ledger.manifest.sourceSha256, sha(source));
  const excluded = ledger.attrition.filter(row => !row.included);
  assert.deepEqual(excluded.flatMap(row => row.sourceRowIds),
    source.rows.filter(row => row.company === 'E').map(row => row.rowId));
  assert.deepEqual(exhibit.estimateRows.map(row => [row.role, row.estimate]), [['primary', 0], ['sensitivity', 0], ['exploratory', 3]]);
  assert.deepEqual(exhibit.diagnostics[0], { id: 'pretrend', statistic: 3, threshold: 0, status: 'failed' });
  assert.equal(exhibit.interpretation.claimCeiling, 'descriptive-only');
  assert.equal(exhibit.interpretation.causalWording, 'blocked');
  assert.deepEqual(reproducePilot().exhibit, exhibit);
  assert.equal(checkExhibit(exhibit), 'matches-pinned-exhibit');
}

test('fragment 2: the null panel estimate is retained and the changed-reference analysis is exploratory', () => {
  const run = reproducePilot();
  assert.equal(run.exhibit.estimateRows[0].estimate, 0);
  assert.notEqual(run.exhibit.estimateRows[2].estimand, run.exhibit.estimateRows[0].estimand);
  assert.equal(run.exhibit.estimateRows[2].specification, 'early-reference-mean-change-gap');
  assert.equal(run.exhibit.caption, 'Descriptive contrasts for complete companies; no causal conclusion.');
  checkPanel(run);
});

test('fragment 2: dated panel plan preserves estimator and distinguishes missing outcomes, absent years, and zeros', () => {
  const run = reproducePilot();
  const { plan, ledger, source, exhibit } = run;
  assert.equal(plan.frozenOn, '2021-01-01');
  assert.equal(plan.primary, 'unweighted-cohort-mean-change-gap');
  assert.equal(exhibit.estimateRows[0].specification, plan.primary);
  assert.equal(ledger.manifest.planSha256, sha(plan));
  assert.equal(source.rows.find(row => row.rowId === 'E/2022').outcome, null);
  assert.equal(source.rows.some(row => row.rowId === 'E/2023'), false);
  assert.equal(source.rows.find(row => row.rowId === 'A/2021').outcome, 0);
  assert.equal(ledger.attrition.find(row => row.company === 'A').included, true);
  assert.deepEqual(ledger.attrition.find(row => row.company === 'E').missingOutcomeRowIds, ['E/2022']);
  assert.deepEqual(ledger.attrition.find(row => row.company === 'E').absentYears, [2023]);
  assert.deepEqual(exhibit.diagnostics.map(row => [row.id, row.statistic, row.status]), [['pretrend', 3, 'failed'], ['placebo', 1, 'failed']]);
  checkPanel(run);
});

test('fragment 2: offline group-policy mismatch blocks reconciliation despite identical eligible results', () => {
  const { retained, dropped, repaired } = offlineExportFixture();
  const before = compareOfflineExports(retained, dropped);
  assert.deepEqual(before.left.eligible, before.right.eligible);
  assert.deepEqual(before.left.eligible, [{ id: 'headline', n: 2, estimate: 2, se: 1 }, { id: 'zero', n: 2, estimate: 0, se: 0 }]);
  assert.deepEqual(before.left.allMissing, ['unmeasured']);
  assert.deepEqual(before.right.allMissing, []);
  assert.equal(before.status, 'mismatch');
  assert.deepEqual(before.issues, ['missing-group-policy-mismatch', 'all-missing-group-mismatch']);
  const after = compareOfflineExports(retained, repaired);
  assert.equal(after.scope, 'recorded-offline-exports-only');
  assert.equal(after.status, 'recorded-values-reconciled');
  assert.deepEqual(after.issues, []);
  assert.deepEqual(after.left, after.right);
  assert.equal(after.right.seConvention, 'arithmetic-mean:sample-sd/sqrt(n)');
  assert.deepEqual(compareOfflineExports(retained, { ...repaired, seConvention: 'arithmetic-mean:population-sd/sqrt(n)' }).issues,
    ['se-convention-mismatch']);
  repaired.groups[0].se = 0;
  assert.deepEqual(compareOfflineExports(retained, repaired).issues, ['eligible-group-count-estimate-or-se-mismatch']);
  repaired.groups[2].estimate = 0;
  assert.throws(() => compareOfflineExports(retained, repaired), /must not have an estimate/);
});
