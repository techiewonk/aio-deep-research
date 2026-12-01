import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checks, fixture, hash, inspectSource, sourceReceipts, pins, runBrowser, verifyFixture } from
  '../../skills/research-submission-packaging/scripts/check-observed-keyboard-and-recovery-retest.mjs';

const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-document-accessibility-retest.mjs', import.meta.url));
const plan = { schemaVersion: 1, kind: 'document-accessibility-plan', standard: 'WCAG 2.2',
  scope: 'Named synthetic rain-gauge supplement cases only.', required: checks };
const canonical = data => `${JSON.stringify(data, null, 2)}\n`;
const planPin = 'fb69351dbf69ccc2a4ca3f42c2b9d0c857bccc6485ba9c9c60eae9dc0bf2a6af';
const outcomes = rows => Object.fromEntries(rows.map(({ id, result }) => [id, result]));
const executable = process.env.AIO_OBSERVED_RETEST_CHROMIUM;
const scratch = process.env.AIO_OBSERVED_RETEST_SCRATCH;

test('exact synthetic source findings, real parser limitation, and unperformed tasks', () => {
  assert.equal(hash(canonical(plan)), planPin);
  assert.equal(new Set(Object.values(pins)).size, 3);
  for (const name of Object.keys(pins)) {
    const bytes = fixture(name);
    assert.equal(hash(bytes), pins[name]);
    const mutation = Buffer.from(bytes);
    mutation[20] ^= 1;
    assert.throws(() => verifyFixture(name, mutation), /Unexpected bytes/);
    const rows = outcomes(sourceReceipts(name));
    for (const id of ['apply-keyboard', 'plot-keyboard', 'recovery', 'annex-order']) assert.equal(rows[id], 'not-run');
  }
  assert.throws(() => fixture('d'), /Unknown synthetic build/);
  assert.equal(inspectSource('a', fixture('a'))['main-heading'][0], 'fail');
  assert.equal(inspectSource('b', fixture('b'))['main-heading'][0], 'pass');
  assert.equal(inspectSource('b', fixture('b'))['daily-heading'][0], 'fail');
  assert.equal(inspectSource('c', fixture('c'))['daily-heading'][0], 'pass');
  assert.deepEqual(inspectSource('b', fixture('b')).contrast,
    ['scan-failed', 'Unsupported declared foreground currentColor; no contrast measurement.']);
});

test('browser replay rejects network-looking paths before probing them', async () => {
  await assert.rejects(runBrowser('//invalid.example/share/chromium', '//invalid.example/share/scratch'), /not network paths/);
});

test('source-only receipts resolve heading observations but cannot resolve an unperformed task', {
  skip: !scratch && 'Set AIO_OBSERVED_RETEST_SCRATCH to an existing local scratch directory',
}, t => {
  const onlySource = Object.fromEntries(Object.entries(pins).map(([name, artifactSha256]) =>
    [name, { artifactSha256, receipts: sourceReceipts(name) }]));
  const { records, reconcile } = reconciler(t, onlySource);
  const first = reconcile(records.a, records.b);
  const second = reconcile(records.b, records.c);
  assert.deepEqual(findings(first), { '#title': 'resolved', '#daily (direct subsection of #readings)': 'carried' });
  assert.deepEqual(findings(second), { '#daily (direct subsection of #readings)': 'resolved' });
  assert.ok(first.blockers.some(row => row.id === 'contrast' && row.code === 'required-check-scan-failed'));
  for (const id of ['apply-keyboard', 'plot-keyboard', 'recovery', 'annex-order']) {
    assert.ok(second.blockers.some(row => row.id === id && row.code === 'required-check-not-run'));
  }
  const stale = reconcile(records.b, records.c, records.b.receipt);
  assert.equal(stale.current.bindingCurrent, false);
  assert.ok(stale.findings.every(row => row.change !== 'resolved'));
});

test('opt-in offline Chromium observes Apply, plot disclosure and recovery on three exact builds', {
  skip: !executable && 'Set AIO_OBSERVED_RETEST_CHROMIUM to a trusted installed Chromium executable', timeout: 90000,
}, async t => {
  const { environment, runs } = await runBrowser(executable, scratch ?? '');
  t.diagnostic(`${environment}\n${JSON.stringify(Object.fromEntries(Object.entries(runs)
    .map(([name, { artifactSha256, observation }]) => [name, { artifactSha256, ...observation }])))}`);

  // Original main-heading and keyboard case: a focused Apply failure, then a pinned retest.
  assert.equal(outcomes(runs.a.receipts)['main-heading'], 'fail');
  assert.deepEqual(runs.a.observation.apply, { focus: '#apply', keyboard: 'Pending', pointer: 'Applied' });
  assert.equal(outcomes(runs.b.receipts)['main-heading'], 'pass');
  assert.deepEqual(runs.b.observation.apply, { focus: '#apply', keyboard: 'Applied', pointer: 'Applied' });

  // Original interactive report case: the plot task is distinct from Apply and recovery.
  for (const run of Object.values(runs)) {
    assert.deepEqual(run.observation.plot, { focus: '#plot-data > summary', collapsed: true,
      rows: [['Dawn', '2'], ['Dusk', '8']], closed: true, pass: true });
    assert.equal(outcomes(run.receipts)['annex-order'], 'not-run');
  }
  assert.equal(outcomes(runs.b.receipts)['daily-heading'], 'fail');
  assert.deepEqual(runs.b.observation.recovery, { invalidInput: '8', focus: '#save', visibleError: 'Invalid input.', retry: null, pass: false });
  for (const name of ['a', 'c']) {
    assert.deepEqual(runs[name].observation.recovery, { invalidInput: '8', focus: '#save',
      visibleError: 'Enter 7, then choose Save range.', retry: { input: '7', output: 'Saved 7', error: null }, pass: true });
  }
  assert.equal(outcomes(runs.c.receipts)['daily-heading'], 'pass');

  // Consolidated acceptance: reconcile only live/current observations, or scoped source probes.
  const { records, reconcile } = reconciler(t, runs);
  const first = reconcile(records.a, records.b);
  const second = reconcile(records.b, records.c);
  assert.deepEqual(findings(first), { '#title': 'resolved', '#daily (direct subsection of #readings)': 'carried',
    '#apply -> #applied': 'resolved', '#range -> #range-error -> #saved': 'introduced' });
  assert.deepEqual(findings(second), { '#daily (direct subsection of #readings)': 'resolved', '#range -> #range-error -> #saved': 'resolved' });
  assert.ok(first.blockers.some(row => row.id === 'contrast' && row.code === 'required-check-scan-failed'));
  assert.deepEqual(second.blockers, [{ code: 'required-check-not-run', id: 'annex-order' }]);
});

const findings = report => Object.fromEntries(report.findings.map(row => [row.locator, row.change]));

function reconciler(t, runs) {
  const directory = mkdtempSync(join(scratch, 'accessibility-receipts-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  function put(name, bytes) {
    const path = join(directory, name);
    writeFileSync(path, bytes, { flag: 'wx' });
    return path;
  }
  const planPath = put('plan.json', canonical(plan));
  const records = Object.fromEntries(Object.entries(runs).map(([name, run]) => {
    assert.equal(run.artifactSha256, pins[name]);
    const bytes = canonical({ schemaVersion: 1, kind: 'document-accessibility-receipts',
      artifactSha256: run.artifactSha256, planSha256: planPin, receipts: run.receipts });
    const retained = hash(bytes);
    return [name, { artifact: put(`${name}.html`, fixture(name)), receipt: put(`${name}.json`, bytes), retained }];
  }));
  function reconcile(prior, latest, override) {
    const result = spawnSync(process.execPath, [checker, latest.artifact, prior.artifact, planPath,
      prior.receipt, override ?? latest.receipt, planPin, prior.retained], { timeout: 10000, maxBuffer: 65536, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.stderr, '');
    assert.equal(result.status, 1, 'Scanner error or annex must keep the scope blocked');
    const report = JSON.parse(result.stdout);
    assert.equal(result.stdout.replace(/\r\n/g, '\n'), canonical(report));
    assert.equal(report.status, 'blocked');
    assert.equal(report.rationale, 'Receipt reconciliation only; no accessibility, conformance, or release determination.');
    return report;
  }
  return { records, reconcile };
}
