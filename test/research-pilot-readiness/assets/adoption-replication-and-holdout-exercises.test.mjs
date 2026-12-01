import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const asset = readFileSync(new URL('../../../skills/research-pilot-readiness/assets/adoption-replication-and-holdout-exercises.md', import.meta.url), 'utf8');
const [practice, preflight] = [...asset.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)].map(match => JSON.parse(match[1]));
const first = (name, run) => test(`F-11dbc7c28007bcf7 ${name}`, run);

function adoptionChallenge(row, { saved, extraOmissions }) {
  const [before, after] = row.minutes;
  const [baseline, candidate] = row.omissions;
  assert.equal(before - after, saved);
  assert.equal(candidate - baseline, extraOmissions);
  assert.ok(saved > 0 && extraOmissions > 0);
  assert.equal(row.scope, 'at most a bounded trial');
  assert.deepEqual(row.holdout, { subgroup: row.subgroup, required: true, status: 'not run' });
}

first('b3a900e8 original: failed replication survives a reversible follow-up', () => {
  const r = practice.crossLab;
  assert.deepEqual(r.cases.map(c => c.lab), ['Paper Lab A', 'Paper Lab B']);
  assert.match(r.cases[0].result, /saved sorting time/);
  assert.match(r.cases[1].result, /replication failed: sort keys were ambiguous/);
  assert.deepEqual(r.followUp, { scope: 'one fictional batch at Paper Lab A', rollback: 'restore prior sort order', performed: false });
  assert.equal(r.decision, 'no cross-lab default');
});
first('b3a900e8 consolidated: short-label omissions limit faster sorting', () => {
  adoptionChallenge(practice.adoptionChallengeA, { saved: 6, extraOmissions: 2 });
});

first('f0558aaa original: replications support only the fixed-format local scope', () => {
  const r = practice.localPractice;
  assert.deepEqual(r.replications.map(x => [x.site, x.batch, x.supported]), [
    ['Paper Desk A', 'blue', true], ['Paper Desk A', 'green', true],
  ]);
  assert.deepEqual(r.sideEffect, { population: 'mixed-format sheets', effect: 'more unmatched headings' });
  assert.equal(r.scope, 'Paper Desk A, fixed-format sheets only');
  assert.equal(r.owner, 'fictional desk steward');
  assert.match(r.nextCheck, /unmatched headings after the next local batch/);
  assert.match(r.supersedeIf, /headings increase or the format changes/);
});
first('f0558aaa consolidated: mixed-heading omissions require an independent holdout', () => {
  adoptionChallenge(practice.adoptionChallengeB, { saved: 8, extraOmissions: 2 });
});

function checkFilter(row, stage, fixtureId, intendedIds, counterfactualIds) {
  assert.equal(row.stage, stage);
  assert.equal(row.fixtureId, fixtureId);
  assert.match(row.hypothesis, /silently drops eligible partials/);
  const eligible = row.rows.filter(([, eligible]) => eligible);
  const counterfactual = eligible.filter(([, , completed]) => completed);
  assert.deepEqual(eligible.map(([id]) => id), intendedIds);
  assert.deepEqual(counterfactual.map(([id]) => id), counterfactualIds);
  assert.deepEqual([row.intended, row.predicted], [eligible.length, counterfactual.length]);
  assert.ok(row.predicted < row.intended);
  assert.equal(row.evidenceStatus, 'unobserved');
}
first('c73efa1d original: register links the predicted failure to eligibility counting', () => {
  checkFilter(practice.filterOriginal, 'eligibility counting', 'survey-count-v1', ['a', 'b'], ['a']);
});
first('c73efa1d consolidated: frozen partial replies expose a predicted 4-to-2 count', () => {
  checkFilter(practice.filterChallenge, 'denominator aggregation', 'survey-count-v2', ['d', 'e', 'f', 'g'], ['d', 'e']);
});

function compareQueue(row) {
  const { workload, knownErrors, baseline, trial } = row;
  for (const arm of [baseline, trial]) {
    assert.deepEqual(arm.batches.flat(), workload);
    assert.deepEqual(arm.caught, knownErrors.filter(id => arm.caught.includes(id)));
  }
  assert.ok(Math.max(...trial.batches.map(b => b.length)) < Math.max(...baseline.batches.map(b => b.length)));
  const saved = baseline.minutes - trial.minutes;
  const misses = [baseline, trial].map(arm => knownErrors.filter(id => !arm.caught.includes(id)).length);
  return { saved, misses, improvement: saved > 0 && misses[1] <= misses[0] };
}
first('e083ab74 original: record the queue intervention and compare both outcomes', () => {
  assert.equal(practice.queueOriginal.stage, 'extraction review queue');
  assert.deepEqual(compareQueue(practice.queueOriginal), { saved: 4, misses: [0, 1], improvement: false });
});
first('e083ab74 consolidated: smaller batches with more misses fail the improvement gate', () => {
  assert.deepEqual(compareQueue(practice.queueChallenge), { saved: 6, misses: [1, 2], improvement: false });
});

const second = (name, run) => test(`F-93bdd179e45c086f ${name}`, run);

function checkJourney(row, step, failure, recovery, denied) {
  assert.equal(row.path, 'ingest-to-review');
  assert.deepEqual(row.steps, ['ingest', 'review']);
  assert.notEqual(row.permittedRole, row.deniedRole);
  const path = row.trace.filter(s => s.role === row.permittedRole);
  assert.deepEqual([...new Set(path.map(s => s.step))], row.steps);
  const [failed, recovered] = path.filter(s => s.step === step);
  assert.deepEqual([failed.result, recovered.result], ['failed', 'recovered']);
  assert.equal(failed.detail, failure);
  assert.equal(recovered.detail, recovery);
  assert.equal(recovered.retestOf, failed.id);
  assert.deepEqual(row.trace.filter(s => s.role === row.deniedRole).map(({ step, result, detail }) => [step, result, detail]),
    [[step, 'denied', denied]]);
  const unseen = row.steps.filter(s => !row.trace.some(t => t.role === row.deniedRole && t.step === s));
  assert.equal(unseen.length, 1);
  assert.deepEqual(row.untested, unseen.map(step => ({ role: row.deniedRole, step, result: 'unknown' })));
}
second('f5db512a original: preserve ingest failure, recovery and denial in the mock', () => {
  checkJourney(preflight.journeyOriginal, 'ingest', 'missing mock column', 'restored mock column; accepted 2 cards', 'no mock records staged');
  assert.equal(preflight.journeyOriginal.trace.find(s => s.id === 'i3').result, 'reached');
});
second('f5db512a consolidated: mock review recovery does not resolve unknown observer ingest', () => {
  checkJourney(preflight.journeyChallenge, 'review', 'mock page token stale', 'reset mock page token; one card rendered', 'no mock card rendered');
  assert.equal(preflight.journeyChallenge.trace.find(s => s.id === 'r1').result, 'reached');
});

function checkResource(row, cap, inputCpu, inputId, malformed) {
  const [exhausted, rejected] = row.runs;
  assert.equal(row.runs.length, 2);
  assert.equal(row.cap, cap);
  assert.deepEqual([exhausted.cpu, exhausted.status, exhausted.malformedRows], [row.cap, 'stopped at cap', 0]);
  assert.deepEqual([rejected.cpu, rejected.status, rejected.malformedRows], [inputCpu, 'input rejected', malformed]);
  assert.ok(rejected.cpu < row.cap);
  assert.equal(rejected.id, inputId);
  assert.deepEqual(row.retest, {
    target: rejected.id, attempts: 1, records: 4, cap: row.cap, infrastructureChanges: false,
    change: 'add local input validation', success: `${4 - malformed} valid accepted and ${malformed} malformed rejected before cap`,
    status: 'not performed',
  });
}
second('481c7425 original: a cap stop and malformed input below cap have different causes', () => {
  checkResource(preflight.resourceOriginal, 10, 3, 'input-a', 2);
});
second('481c7425 consolidated: nominate one input retest within unchanged constraints', () => {
  checkResource(preflight.resourceChallenge, 8, 2, 'input-b', 1);
});

function checkBudget(row, base, worst, ceiling) {
  assert.equal(row.workers.length, 2);
  assert.equal(new Set(row.workers).size, 2);
  const baseCost = row.workers.length * row.creditsPerAttempt;
  const maximumCost = baseCost * (1 + row.retryLimitPerWorker);
  assert.deepEqual([baseCost, maximumCost, row.ceiling], [base, worst, ceiling]);
  assert.ok(baseCost <= row.ceiling && maximumCost > row.ceiling);
  assert.deepEqual([row.execution, row.teardown], ['blocked', 'not performed']);
}
second('91fa7fdc original: two workers fit only when retries are ignored', () => {
  checkBudget(preflight.budgetOriginal, 8, 16, 12);
});
second('91fa7fdc consolidated: retry-inclusive overage blocks and teardown stays unperformed', () => {
  checkBudget(preflight.budgetChallenge, 6, 18, 17);
});

second('060c8f85 original: correction increase in one cohort withholds full promotion', () => {
  const r = preflight.cohortOriginal;
  assert.deepEqual(r.cohorts.map(c => [c.id, c.total, c.completed[1] - c.completed[0], c.corrections[1] - c.corrections[0]]),
    [['amber', 20, 4, 0], ['violet', 20, 4, 3]]);
  assert.deepEqual(r.uncertainty, { cohort: 'violet', status: 'unresolved', reason: 'corrections increased despite higher completion' });
  assert.equal(r.fullPromotion, 'withheld');
});
second('060c8f85 consolidated: denser-card omissions bar promotion without a holdout', () => {
  adoptionChallenge(preflight.adoptionChallengeC, { saved: 6, extraOmissions: 1 });
});
