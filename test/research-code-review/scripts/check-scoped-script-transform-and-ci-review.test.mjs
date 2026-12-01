import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { loadFixture, reviewPacket } from '../../../skills/research-code-review/scripts/check-scoped-script-transform-and-ci-review.mjs';

const fixture = loadFixture();
const before = JSON.stringify(fixture);
const report = reviewPacket(fixture);
const digest = text => createHash('sha256').update(text).digest('hex');
const replay = edit => {
  const scenario = structuredClone(fixture);
  edit(scenario);
  return reviewPacket(scenario);
};

test('the toy R transform keeps its declared columns and distinguishes error fallback from valid zero', () => {
  const { transform } = report;
  assert.equal(transform.status, 'modeled');
  assert.equal(transform.nativeExecution, 'not-run');
  assert.equal(transform.sha256, digest(fixture.transform.source));
  assert.deepEqual(transform.trials, [
    { group: 'empty', error: null, returned: { n: 0, total: 0 }, columns: ['n', 'total'], contract: 'matches' },
    { group: 'stocked', error: null, returned: { n: 2, total: 5 }, columns: ['n', 'total'], contract: 'matches' },
    { group: 'legitimate-zero', error: null, returned: { n: 1, total: 0 }, columns: ['n', 'total'], contract: 'matches' },
    { group: 'bad-label', error: 'sum-requires-numeric-values', returned: { n: 1, total: 0 },
      columns: ['n', 'total'], contract: 'matches' },
  ]);
  assert.deepEqual(transform.findings, [{ id: 'error-masked-as-valid-zero', severity: 'blocking', group: 'bad-label',
    locations: ['shelf-draft-1#summarize.R:3', 'shelf-draft-1#summarize.R:4'] }]);

  const rethrow = replay(({ transform: spec }) => {
    spec.source = spec.source.replace('data.frame(n = length(values), total = 0)', 'stop(e)');
  }).transform;
  assert.deepEqual(rethrow.trials.at(-1), { group: 'bad-label', error: 'sum-requires-numeric-values', returned: null,
    columns: null, contract: 'no-return' });
  assert.deepEqual(rethrow.trials.slice(0, 3), transform.trials.slice(0, 3));
  assert.deepEqual(rethrow.findings, []);
  const renamed = replay(({ transform: spec }) => { spec.source = spec.source.replace('total = sum', 'count = sum'); });
  assert.equal(renamed.transform.trials[0].contract, 'mismatch');
});

test('each declared script is separate; unrun seed and out-of-scope helper are not clean findings', () => {
  const { receipts: [recode, format, helper], inspected, severity } = report.scripts;
  assert.equal(report.scripts.receipts.length, 3);
  assert.deepEqual([recode.path, recode.status, recode.sha256], ['recode.R', 'findings', digest(fixture.scripts.declared[0].source)]);
  assert.deepEqual(recode.findings, [{ id: 'implicit-factor-recode', severity: 'blocking', location: 'shelf-draft-1#recode.R:2',
    evidence: 'The numeric cast returns factor level codes rather than the original label values.' }]);
  assert.deepEqual(format, { path: 'format.R', runtime: 'not-run', location: 'shelf-draft-1#format.R:2', findings: [],
    status: 'checked-clean', revision: 'shelf-draft-1', sha256: digest(fixture.scripts.declared[1].source),
    checks: { seed: 'not-run' } });
  assert.deepEqual(helper, { path: 'helper.R', status: 'uninspected', runtime: 'not-run' });
  assert.equal(inspected, 2);
  assert.deepEqual(severity, { blocking: 1, advisory: 0 });
  assert.equal(JSON.stringify(fixture), before);

  const clean = replay(({ scripts }) => {
    scripts.declared[0].source = scripts.declared[0].source.replace('as.numeric(factor(labels))', 'labels');
  }).scripts;
  assert.equal(clean.receipts[0].status, 'checked-clean');
  assert.notEqual(clean.receipts[0].sha256, recode.sha256);
  assert.deepEqual(clean.severity, { blocking: 0, advisory: 0 });
  assert.throws(() => replay(({ scripts }) => scripts.excluded.push('recode.R')), /must not overlap/);
});

test('CI review cites only the write-requesting job on the untrusted event and runs no workflow', () => {
  const { workflow } = report;
  assert.equal(workflow.status, 'statically-reviewed');
  assert.equal(workflow.execution, 'not-run');
  assert.equal(workflow.sha256, digest(fixture.workflow.source));
  assert.deepEqual(workflow.event, { name: 'pull_request', trust: 'untrusted', location: 'shelf-draft-1#shelf-review.yml:3' });
  assert.deepEqual(workflow.jobs.map(({ id, permission, execution }) => [id, permission, execution]), [
    ['publish-results', 'write', 'not-run'], ['verify-results', 'read', 'not-run'],
  ]);
  assert.deepEqual(workflow.findings, [{ id: 'write-on-untrusted-event', severity: 'blocking', job: 'publish-results',
    locations: ['shelf-draft-1#shelf-review.yml:3', 'shelf-draft-1#shelf-review.yml:5', 'shelf-draft-1#shelf-review.yml:9'] }]);
  const readOnly = replay(({ workflow: spec }) => { spec.source = spec.source.replace('contents: write', 'contents: read'); });
  assert.equal(readOnly.workflow.status, 'statically-reviewed');
  assert.deepEqual(readOnly.workflow.findings, []);
  const unsupported = replay(({ workflow: spec }) => { spec.source = spec.source.replace('pull_request:', 'schedule:'); });
  assert.equal(unsupported.workflow.status, 'unassessed');
  assert.deepEqual(unsupported.workflow.findings, []);
});
