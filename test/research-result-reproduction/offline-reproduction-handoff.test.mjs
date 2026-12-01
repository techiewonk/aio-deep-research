import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { retentionFlags as sourceRetentionFlags } from '../../skills/research-code-review/scripts/check-offline-link-debt-and-change-review.mjs';
import {
  meshReceipt, reconstructMethod, rerunWorkspaceReceipt, retentionFlags,
} from '../../skills/research-result-reproduction/scripts/check-method-mesh-and-rerun-workspace.mjs';

const cli = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));

const pin = label => createHash('sha256').update(label).digest('hex');

await test('offline reproduction handoff preserves blockers and their evidence', async t => {
  await t.test('reported steps, inferred order, and the missing rule are distinct', () => {
    const paper = {
      paperRevision: pin('fictional library shelf observations, revision 1'),
      reportedSteps: [
        { id: 'summarize', description: 'Summarize shelf inventory counts by stratum.', locator: 'Methods ¶2' },
        { id: 'inventory', description: 'Record labeled shelf inventory counts.', locator: 'Methods ¶1' },
      ],
      ordering: [{ before: 'inventory', after: 'summarize', basis: 'inferred', reason: 'The summary needs the counts.' }],
      parameters: [{ name: 'stratification-rule', step: 'summarize', checkedAt: 'Methods ¶2; Appendix A', reported: null }],
    };
    const base = reconstructMethod(paper);
    assert.equal(base.paperRevision, paper.paperRevision);
    assert.deepEqual(base.reportedSteps, paper.reportedSteps);
    assert.deepEqual(base.inferredOrder, paper.ordering);
    assert.deepEqual(base.candidateOrder, ['inventory', 'summarize']);
    assert.deepEqual(base.reportedOrder, []);
    assert.deepEqual(base.gaps, [{ name: 'stratification-rule', step: 'summarize', checkedAt: 'Methods ¶2; Appendix A', status: 'missing' }]);
    assert.deepEqual(base.reportedParameters, []);
    assert.deepEqual(base.blockers, ['reported-order-incomplete', 'inferred-order', 'missing:stratification-rule']);
    assert.equal(base.readiness, 'not-replication-ready');
    assert.equal(base.rerun, 'not-performed');

    const proposal = { name: 'stratification-rule', rule: 'Group by shelf label prefix.', rationale: 'Prefix is recorded in the fictional inventory.' };
    const adapted = reconstructMethod({ ...paper, proposed: [proposal] });
    assert.deepEqual(adapted, { ...base, adaptation: [{ ...proposal, status: 'proposed-only' }] });

    const reported = { before: 'inventory', after: 'summarize', basis: 'reported', locator: 'Methods ¶3' };
    const documented = reconstructMethod({ ...paper, ordering: [reported], parameters: [{ ...paper.parameters[0],
      reported: { value: 'Group by shelf zone.', locator: 'Methods ¶3' } }] });
    assert.deepEqual(documented.reportedOrder, [reported]);
    assert.deepEqual(documented.reportedParameters, [{ name: 'stratification-rule', step: 'summarize',
      value: 'Group by shelf zone.', locator: 'Methods ¶3' }]);
    assert.deepEqual(documented.blockers, []);
    assert.equal(documented.readiness, 'documentarily-specified');
    assert.equal(documented.rerun, 'not-performed');
    assert.equal(reconstructMethod({ ...paper, ordering: [] }).candidateOrder, null);
    assert.throws(() => reconstructMethod({ ...paper, ordering: [...paper.ordering,
      { ...reported, before: reported.after, after: reported.before }] }), /cyclic method ordering/);
  });

  await t.test('three pinned toy resolutions fail convergence and a quality gate', () => {
    const levels = [8, 16, 32].map(resolution => ({ resolution, meshSha256: pin(`fictional square grid ${resolution}`) }));
    const plan = { levels, solverSha256: pin('fictional grid scorer revision 1'),
      metric: { id: 'tile-score', unit: 'points' }, absoluteTolerance: 0.25, minQuality: 0.75 };
    const observations = levels.map((level, i) => ({ ...level, solverSha256: plan.solverSha256,
      metric: plan.metric, value: [10, 11, 13][i], quality: [0.875, 0.5, 0.875][i] }));
    const receipt = meshReceipt(plan, observations.toReversed());
    assert.deepEqual(receipt.runs.map(run => ({ resolution: run.resolution, meshSha256: run.observedMeshSha256 })), levels);
    assert.ok(receipt.runs.every(run => run.binding && run.expectedMeshSha256 === run.observedMeshSha256
      && run.expectedSolverSha256 === plan.solverSha256 && run.observedSolverSha256 === plan.solverSha256));
    assert.deepEqual(receipt.deltas, [{ from: 8, to: 16, delta: 1 }, { from: 16, to: 32, delta: 2 }]);
    assert.deepEqual(receipt.runs.map(run => run.qualityFlag), ['acceptable', 'unacceptable', 'acceptable']);
    assert.equal(receipt.convergence, 'nonconverged');
    assert.deepEqual(receipt.issues, ['mesh-quality-unacceptable:16', 'nonconverged']);
    assert.equal(receipt.decision, 'not-verified');
    assert.equal(receipt.verification, 'not-established');

    const stable = observations.map((row, i) => ({ ...row, value: 10 + i * 0.25 }));
    assert.deepEqual(meshReceipt(plan, stable).issues, ['mesh-quality-unacceptable:16']);
    assert.deepEqual(meshReceipt(plan, observations.map(row => ({ ...row, quality: 0.75 }))).issues, ['nonconverged']);
    const clean = stable.map(row => ({ ...row, quality: 0.75 }));
    assert.equal(meshReceipt(plan, clean).decision, 'within-declared-bounds');
    assert.equal(meshReceipt(plan, clean).verification, 'not-established');
    const mismatched = meshReceipt(plan, clean.map(row => row.resolution === 16 ? { ...row, solverSha256: pin('other solver') } : row));
    assert.equal(mismatched.convergence, 'not-assessed');
    assert.deepEqual(mismatched.issues, ['unbound-run:16', 'not-assessed']);
  });

  await t.test('shared modeled output blocks both reruns and unmerged notes block teardown', () => {
    const workspaces = [
      { id: 'blue', site: 'Workspace inventory ¶1', dirty: false, unmerged: true, recoveryPointer: 'notes-blue-snapshot-1' },
      { id: 'green', site: 'Workspace inventory ¶2', dirty: false, unmerged: false },
    ];
    const flags = retentionFlags(workspaces);
    assert.deepEqual(flags, sourceRetentionFlags(workspaces));
    assert.deepEqual(flags, [
      { id: 'blue', site: 'Workspace inventory ¶1', reasons: ['unmerged'], disposition: 'retain' },
    ]);
    const reruns = [
      { id: 'first', workspace: 'blue', output: 'reports/score.json' },
      { id: 'second', workspace: 'green', output: 'reports/score.json' },
    ];
    const receipt = rerunWorkspaceReceipt(reruns, workspaces);
    assert.deepEqual(receipt.runs.map(({ id, conflicts, issues, concurrency }) => ({ id, conflicts, issues, concurrency })), [
      { id: 'first', conflicts: ['second'], issues: ['resource-collision'], concurrency: 'blocked' },
      { id: 'second', conflicts: ['first'], issues: ['resource-collision'], concurrency: 'blocked' },
    ]);
    assert.deepEqual(receipt.teardown, [
      { id: 'blue', site: 'Workspace inventory ¶1', reasons: ['unmerged'], recoveryPointer: 'notes-blue-snapshot-1', decision: 'blocked-retain' },
      { id: 'green', site: 'Workspace inventory ¶2', reasons: [], recoveryPointer: null, decision: 'no-retention-flag' },
    ]);
    assert.equal(receipt.execution, 'not-performed');
    assert.equal(receipt.filesystemChanges, 'not-performed');

    const withOutput = output => [reruns[0], { ...reruns[1], output }];
    assert.deepEqual(rerunWorkspaceReceipt(withOutput('./REPORTS\\score.json'), workspaces).runs[1].conflicts, ['first']);
    assert.deepEqual(rerunWorkspaceReceipt(withOutput('reports'), workspaces).runs[1].conflicts, ['first']);
    assert.deepEqual(rerunWorkspaceReceipt(withOutput('../score.json'), workspaces).runs[1].issues, ['output-unresolved']);
    const isolated = rerunWorkspaceReceipt(withOutput('reports/score-green.json'), workspaces);
    assert.ok(isolated.runs.every(run => run.concurrency === 'no-declared-conflict'));
    assert.deepEqual(isolated.teardown, receipt.teardown);
    const missingRecovery = rerunWorkspaceReceipt(reruns, [{ ...workspaces[0], recoveryPointer: null }, workspaces[1]]);
    assert.equal(missingRecovery.teardown[0].decision, 'blocked-retain');
    assert.deepEqual(missingRecovery.teardown[0].reasons, ['unmerged', 'recovery-pointer-missing']);
  });
});
