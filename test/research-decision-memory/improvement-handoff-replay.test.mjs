import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../../skills/research-decision-memory/fixtures/r44/', import.meta.url));
const file = name => join(workspace, name);
const read = name => readFileSync(file(name), 'utf8');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const pin = name => ({ name, sha256: createHash('sha256').update(readFileSync(file(name))).digest('hex') });
const run = (relative, args, status) => {
  const script = fileURLToPath(new URL(relative, import.meta.url));
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout;
};

test('R44 retains the exact scoped decision when aggregate gains mask a required held-out regression', () => {
  const prior = {
    schemaVersion: 1, kind: 'scoped-research-decision', decisionId: 'synthetic-ledger-draft-method', revision: 1,
    scope: 'synthetic-project/decision-ledger-draft', owner: 'synthetic-project-steward', recordedOn: '2026-11-28',
    methodRevision: 'ledger-draft-v1', rule: 'Keep unresolved findings visible in every decision ledger recap.',
  };
  // These decision artifacts are tested as exact fixture bytes, not parsed as decision inputs.
  assert.equal(read('prior-decision.json'), json(prior));
  const plan = JSON.parse(read('required-held-out.json'));
  assert.equal(plan.scope, prior.scope);
  const trials = JSON.parse(read('scored-trials.json'));
  const output = run('../../scripts/compare-evaluations.mjs', [file('scored-trials.json')], 0);
  assert.equal(output, read('comparison-receipt.json'));
  const comparison = JSON.parse(output);
  assert.deepEqual(comparison.planCoverage, { missing: [], unexpected: [], status: 'declared-plan-matches' });
  assert.equal(comparison.fixtureRevision, plan.fixtureRevision);
  assert.equal(comparison.baselineRevision, prior.methodRevision);
  assert.equal(comparison.candidateRevision, 'ledger-draft-v2-short-recap');
  assert.ok(comparison.candidate.deliverablesPassing > comparison.baseline.deliverablesPassing);
  assert.ok(comparison.candidate.tokens < comparison.baseline.tokens);
  const repeat = comparison.repeatReliability.find(row => row.kind === 'regression' && row.expectedActivation);
  assert.deepEqual(repeat.baseline, { anyPass: 1, allPass: 1 });
  assert.deepEqual(repeat.candidate, { anyPass: 1, allPass: 0 });

  // The comparator aggregates across cases. Use the required plan and paired rows to locate the failure.
  const requiredRegressions = plan.requiredAttempts.flatMap(({ caseId, seed }) => {
    const matches = ({ caseId: id, seed: attempt }) => caseId === id && seed === attempt;
    assert.equal(trials.plannedAttempts.filter(matches).length, 1);
    const rows = trials.trials.filter(matches);
    assert.equal(rows.length, 1);
    const [{ caseKind, baseline, candidate }] = rows;
    assert.equal(caseKind, 'regression');
    return baseline.passed && !candidate.passed ? [{ caseId, seed, baselinePassed: true, candidatePassed: false }] : [];
  });
  assert.deepEqual(requiredRegressions, [{ caseId: 'retain-unresolved-finding', seed: 17, baselinePassed: true, candidatePassed: false }]);

  const { baselineRevision, candidateRevision, fixtureRevision, rubricRevision } = comparison;
  const handoff = {
    schemaVersion: 1, kind: 'research-improvement-handoff', scope: prior.scope,
    recordedBy: prior.owner, recordedOn: '2026-11-29',
    retainedDecision: { id: prior.decisionId, revision: prior.revision, methodRevision: prior.methodRevision, ...pin('prior-decision.json') },
    evaluatedChange: { baselineRevision, candidateRevision, fixtureRevision, rubricRevision },
    evidence: { requiredPlan: pin('required-held-out.json'), scoredTrials: pin('scored-trials.json'), comparisonReceipt: pin('comparison-receipt.json') },
    requiredRegressions, recommendation: 'no-promotion', supersedes: null,
    lesson: 'More passing deliverables and lower recorded cost do not justify losing an unresolved finding on a required held-out attempt.',
    nextReview: 'If revised, record a new candidate revision and recheck every required held-out attempt before reconsidering.',
    limits: 'Synthetic local evidence only; no model execution, promotion, live authorization, or global memory write.',
  };
  assert.equal(read('improvement-handoff.json'), json(handoff));
  const task = JSON.parse(run('../../scripts/check-task.mjs', [workspace, file('task.json')], 1));
  assert.equal(task.status, 'not-ready');
  assert.deepEqual(task.checks.map(({ name, status }) => [name, status]), [
    'prior-decision.json', 'required-held-out.json', 'scored-trials.json', 'comparison-receipt.json', 'improvement-handoff.json',
  ].map(name => [name, 'matches']));
  assert.deepEqual(task.openFindings, requiredRegressions.map(({ caseId, seed }) => `${caseId} (seed ${seed}): baseline passed, candidate failed.`));
  assert.equal(read('prior-decision.json'), json(prior));
});
