import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { planDelegation, reconcileDelegation, assessControl, assessHumanHandoff, missingRequiredEvidence }
  from '../../skills/research-task-contracts/scripts/check-bounded-research-handoff.mjs';

test('previously documented handoff import resolves to the canonical exports', async () => {
  const oldPath = await import('../../skills/research-task-contracts/scripts/check-bounded-research-handoff.mjs');
  const canonical = await import('../../skills/research-task-contracts/scripts/check-bounded-research-handoff.mjs');
  assert.deepEqual(Object.keys(oldPath), Object.keys(canonical));
  for (const key of Object.keys(canonical)) assert.equal(oldPath[key], canonical[key]);
});

const graphCli = fileURLToPath(new URL('../../skills/research-task-contracts/scripts/check-delivery-graph.mjs', import.meta.url));
const fixture = {
  revision: 'synthetic-combined-02',
  writePath: 'synthetic/analysis.cfg',
  tasks: {
    method: { id: 'method', owner: 'method-reviewer', evidence: 'method-note' },
    verify: { id: 'verify', owner: 'verifier', evidence: 'independent-row-count', role: 'verifier', context: 'fresh',
      reason: 'Independently count the mock rows without reading the lead interpretation.' },
    follow: { id: 'follow', owner: 'lead', evidence: 'comparison-note', prerequisites: ['method', 'verify'] },
    lead: { id: 'lead', owner: 'sidecar-a', evidence: 'critical-scope', critical: true, context: 'fresh' },
    writer: { id: 'writer', owner: 'sidecar-a', evidence: 'config-first', writePaths: ['synthetic/analysis.cfg'] },
    second: { id: 'second', owner: 'sidecar-b', evidence: 'config-second', writePaths: ['synthetic/analysis.cfg'] },
    test: { id: 'test', owner: 'test-writer', evidence: 'test-diff', writePaths: ['synthetic/check.test'] },
    review: { id: 'review', owner: 'combined-reviewer', evidence: 'combined-review', reviewCombined: true,
      prerequisites: ['writer', 'second', 'test'] },
    extra: { id: 'extra', owner: 'extra-reader', evidence: 'more-reading', role: 'verifier', context: 'fresh', reason: ' ' },
  },
  controls: {
    exact: { kind: 'exact-missing-evidence', fixtureId: 'missing-method-note-v1',
      failing: { required: ['method-note', 'config-first'], observed: ['config-first'] },
      passing: { required: ['method-note', 'config-first'], observed: ['method-note', 'config-first'] } },
    judgment: { kind: 'judgment', fixtureId: 'method-wording-v1', flaggedBy: 'keyword: omitted',
      excerpt: 'No samples were omitted.', manualFinding: 'false-positive' },
  },
  archive: { owner: 'archive-custodian', preview: { readId: 'archive-1', state: 'snapshot-staged' },
    latest: { readId: 'archive-1', state: 'snapshot-staged' }, confirmation: { by: 'archive-custodian', readId: 'archive-1' },
    interrupted: true, expected: 'copy-matches-inventory',
    fallback: { retain: 'synthetic/pre-restore-copy', restoreTarget: 'synthetic/staged-copy', reversible: true } },
  selection: { owner: 'reference-curator', preview: { readId: 'selection-1', state: 'mock-alpha' },
    latest: { readId: 'selection-2', state: 'mock-beta' }, confirmation: { by: 'reference-curator', readId: 'selection-1' },
    expected: 'mock-beta-in-review-collection' },
};
const pin = '96021cc1a733d1b5c91b32b8841776beb1200104fff8eb80ecdcec2e2b4c4b9a';

function task(key, changes = {}) {
  return { prerequisites: [], writePaths: [], durationMinutes: 1, context: 'inline', ...structuredClone(fixture.tasks[key]), ...changes };
}

function analyze(tasks, exit = 0, options) {
  const plan = planDelegation(tasks, options);
  const run = spawnSync(process.execPath, [graphCli, '--analyze'], { input: plan.bytes, encoding: 'utf8', timeout: 5000 });
  assert.ifError(run.error);
  assert.equal(run.status, exit, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  const report = JSON.parse(run.stdout);
  assert.equal(report.inputSha256, createHash('sha256').update(plan.bytes).digest('hex'));
  return { plan, result: (returns = [], revision = fixture.revision) => reconcileDelegation(plan, report, revision, returns) };
}

function receipt(task, changes = {}) {
  return { taskId: task.id, owner: task.owner, revision: fixture.revision, evidence: task.evidence,
    observation: `Synthetic observation of ${task.evidence}`, ...(task.reviewCombined && { verdict: 'accepted' }), ...changes };
}
const states = record => Object.fromEntries(record.coverage.map(row => [row.taskId, row.state]));
const tests = {
  parallel: '507203aba59232087bfd753dfcbe4a802b19d3bed65d192a8611f35a6d1b52ab',
  roles: '804b49a4bd855ffe21f159363071f7bebfa4beac24aaf53e0e81bd1bcc45775e',
  split: 'a082ddd2e06923076ff8c1e8e2e1bfa159dbbc76aba70fb82f7141b65f786756',
  sidecars: 'ad21509cc5edbad9d47120e1d44bc3d2ea7847cc48c8db7abb43286db425d67b',
  combined: 'b1e456fbc472aaf399a7dfb9df626945b0f05cac623c020954e861f744c75b06',
  escalation: '47d644a09c998e676faeddd8b5ec5e74ae53f58c81f08f33ed9188affb9510f7',
  archive: '1e738ac84994d6808cf886a2c5de99a33c218c9eda2de3a441e51413184ad816',
  selection: '430b75dfee50da82dda0260438c5daed334b65daead0ca3497f5c6f21e9cff23',
};
const original = (key, check) => test(`${tests[key]} original: ${key}`, check);
const consolidated = (key, check) => test(`${tests[key]} consolidated: ${key}`, check);

test('pin the first-party synthetic record', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(fixture)).digest('hex'), pin);
});

original('parallel', () => {
  const method = task('method'), verify = task('verify'), follow = task('follow');
  const run = analyze([method, verify, follow]);
  assert.deepEqual(run.plan.selected.map(row => row.writePaths), [[], [], []]);
  const oneAbsent = run.result([receipt(method), receipt(follow)]);
  assert.deepEqual(oneAbsent.waves, [['method', 'verify'], ['follow']]);
  assert.deepEqual(states(oneAbsent), { method: 'received', verify: 'unresolved', follow: 'received' });
  assert.equal(oneAbsent.synthesis, 'incomplete');
});

original('roles', () => {
  const method = task('method'), writer = task('writer'), second = task('second');
  assert.deepEqual(analyze([method, writer, second], 1).result().conflicts,
    [{ taskIds: ['second', 'writer'], writePaths: [fixture.writePath, fixture.writePath] }]);
  const run = analyze([method, writer]);
  assert.deepEqual(run.plan.selected.map(row => [row.owner, row.writePaths]),
    [['method-reviewer', []], ['sidecar-a', [fixture.writePath]]]);
  const valid = [receipt(method), receipt(writer)];
  assert.equal(run.result(valid).synthesis, 'ready-for-local-review');
  for (const [index, role] of [method, writer].entries()) {
    const altered = [...valid];
    altered[index] = receipt(role, { evidence: 'unbound-note' });
    assert.equal(states(run.result(altered))[role.id], 'unresolved');
    assert.equal(run.result(altered).synthesis, 'incomplete');
  }
});

original('split', () => {
  const verify = task('verify');
  const run = analyze([task('lead'), verify, task('extra'), task('test', { context: 'fresh', reason: 'Would like a second writer' })]);
  assert.deepEqual(run.plan.selected.map(row => [row.id, row.owner, row.context]),
    [['lead', 'lead', 'inline'], ['verify', 'verifier', 'fresh']]);
  assert.deepEqual(run.plan.excluded.map(row => row.id), ['extra', 'test']);
  assert.ok(verify.reason.includes('Independently count'));
  const returns = [receipt(run.plan.selected[0])];
  assert.deepEqual(states(run.result(returns)), { lead: 'received', verify: 'unresolved' });
  assert.equal(run.result(returns).synthesis, 'incomplete');
});

original('sidecars', () => {
  const lead = task('lead'), writer = task('writer', { prerequisites: ['lead'] });
  const second = task('second', { prerequisites: ['lead'] });
  assert.equal(analyze([lead, writer, second], 1).result().waves, null);
  const run = analyze([lead, writer, { ...second, prerequisites: ['writer'] }]);
  assert.equal(run.plan.selected[0].owner, 'lead');
  const returns = run.plan.selected.map(row => receipt(row));
  assert.deepEqual(run.result(returns).waves, [['lead'], ['writer'], ['second']]);
  assert.equal(run.result(returns.slice(0, 2)).synthesis, 'incomplete');
  assert.equal(run.result([...returns, receipt(second)]).synthesis, 'incomplete', 'Duplicate returns are unresolved');
  assert.equal(run.result(returns).synthesis, 'ready-for-local-review');
});

original('combined', () => {
  const writer = task('writer'), second = task('second'), testChange = task('test'), review = task('review');
  const options = { combinedReviewId: review.id };
  const blocked = analyze([writer, second, testChange, review], 1, options).result();
  assert.deepEqual(blocked.conflicts, [{ taskIds: ['second', 'writer'], writePaths: [fixture.writePath, fixture.writePath] }]);
  assert.equal(blocked.waves, null);
  const serialized = { ...second, prerequisites: ['writer'] };
  const run = analyze([writer, serialized, testChange, review], 0, options);
  const writerReturns = [writer, serialized, testChange].map(row => receipt(row));
  assert.equal(analyze([writer, serialized, testChange], 0, options).result(writerReturns).synthesis, 'incomplete');
  assert.deepEqual(run.result().waves, [['test', 'writer'], ['second'], ['review']]);
  assert.equal(run.result(writerReturns).synthesis, 'incomplete');
  assert.equal(run.result([...writerReturns, receipt(review, { revision: 'synthetic-combined-01' })]).synthesis, 'incomplete');
  assert.equal(run.result([...writerReturns, receipt(review, { verdict: 'rejected' })]).synthesis, 'incomplete');
  assert.equal(run.result([...writerReturns, receipt(review)]).synthesis, 'ready-for-local-review');
  const selfReview = { ...review, owner: writer.owner };
  assert.equal(analyze([writer, serialized, testChange, selfReview]).result([...writerReturns, receipt(selfReview)]).synthesis,
    'incomplete');
});

// The five identical consolidated criteria share this replay, but each has its own executed assertion.
for (const key of ['parallel', 'roles', 'split', 'sidecars', 'combined']) consolidated(key, () => {
  const writer = task('writer'), second = task('second'), verify = task('verify');
  const blocked = analyze([writer, second, verify], 1).result([writer, second, verify].map(row => receipt(row)));
  assert.equal(blocked.conflicts.length, 1);
  assert.equal(blocked.waves, null);
  assert.equal(blocked.synthesis, 'incomplete');
  const run = analyze([writer, { ...second, prerequisites: ['writer'] }, verify]);
  const returns = [receipt(writer), receipt(second)];
  const absent = run.result(returns);
  assert.deepEqual(absent.waves, [['verify', 'writer'], ['second']]);
  assert.deepEqual(states(absent), { writer: 'received', second: 'received', verify: 'unresolved' });
  assert.equal(absent.synthesis, 'incomplete');
  const complete = run.result([...returns, receipt(verify)]);
  assert.equal(complete.synthesis, 'ready-for-local-review');
  for (const record of [blocked, absent, complete]) assert.equal(record.dispatch, 'not-performed');
});

original('escalation', () => {
  const { exact, judgment } = fixture.controls;
  for (let i = 0; i < 2; i++) assert.deepEqual(missingRequiredEvidence(exact.failing), ['method-note']);
  assert.deepEqual(missingRequiredEvidence(exact.passing), []);
  assert.match(judgment.excerpt, /omitted/);
  assert.equal(judgment.manualFinding, 'false-positive');
  assert.equal(assessControl(exact).nomination.fixtureId, exact.fixtureId);
  assert.deepEqual(assessControl(judgment), { route: 'manual-review', nomination: null });
});

consolidated('escalation', () => {
  const { exact, judgment } = fixture.controls;
  assert.deepEqual(assessControl(exact), { route: 'nominate-gate',
    nomination: { fixtureId: 'missing-method-note-v1', check: 'missingRequiredEvidence', missing: ['method-note'] } });
  assert.deepEqual(assessControl(judgment), { route: 'manual-review', nomination: null });
  assert.equal(assessControl({ ...exact, passing: exact.failing }).nomination, null);
});

const observedAfter = (handoff, extra = {}) => ({ observed: true, observationId: `${handoff.latest.readId}-after`,
  fromReadId: handoff.latest.readId, state: handoff.expected, ...extra });

original('archive', () => {
  const { archive } = fixture;
  assert.equal(archive.interrupted, true);
  const paused = assessHumanHandoff(archive);
  assert.equal(paused.status, 'paused');
  assert.deepEqual(paused.fallback, { retain: 'synthetic/pre-restore-copy', restoreTarget: 'synthetic/staged-copy', reversible: true });
  assert.equal(assessHumanHandoff({ ...archive, after: observedAfter(archive, { observed: false }) }).status, 'paused');
  assert.equal(assessHumanHandoff({ ...archive, after: observedAfter(archive) }).status, 'verified-in-record');
});

consolidated('archive', () => {
  const record = assessHumanHandoff(fixture.archive);
  assert.equal(record.status, 'paused');
  assert.equal(record.expected, 'copy-matches-inventory');
  assert.deepEqual(record.nextRequired, ['observe-postcondition']);
  assert.equal(record.fallback.reversible, true);
  assert.equal(record.action, 'not-performed');
});

original('selection', () => {
  const initial = fixture.selection;
  const stale = assessHumanHandoff(initial);
  assert.notEqual(initial.preview.state, initial.latest.state);
  assert.deepEqual(stale.nextRequired, ['reread-and-rebuild-preview', 'fresh-human-confirmation', 'observe-postcondition']);
  assert.equal(stale.expected, 'mock-beta-in-review-collection');
  const reread = { ...initial, preview: initial.latest };
  assert.ok(assessHumanHandoff(reread).nextRequired.includes('fresh-human-confirmation'));
});

consolidated('selection', () => {
  const initial = fixture.selection;
  const after = observedAfter(initial);
  const stale = assessHumanHandoff({ ...initial, after });
  assert.equal(stale.preview, 'stale');
  assert.equal(stale.status, 'paused', 'An after observation cannot substitute for a fresh confirmation');
  const reread = { ...initial, preview: initial.latest };
  assert.equal(assessHumanHandoff({ ...reread, after }).status, 'paused');
  const confirmed = { ...reread, confirmation: { by: initial.owner, readId: initial.latest.readId } };
  for (const result of [undefined, { ...after, fromReadId: 'selection-1' }, { ...after, state: 'mock-alpha-in-review-collection' }]) {
    assert.equal(assessHumanHandoff({ ...confirmed, after: result }).status, 'paused');
  }
  const verified = assessHumanHandoff({ ...confirmed, after });
  assert.equal(verified.status, 'verified-in-record');
  assert.equal(verified.action, 'not-performed');
});
