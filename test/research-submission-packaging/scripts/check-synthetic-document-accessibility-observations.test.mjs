import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { observeSyntheticHtml, syntheticHtml } from '../../../skills/research-submission-packaging/scripts/check-synthetic-document-accessibility-observations.mjs';

const scripts = new URL('../../../skills/research-submission-packaging/scripts/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
function cli(script, exit, ...args) {
  const child = spawnSync(process.execPath, [fileURLToPath(new URL(script, scripts)), ...args], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 65_536,
  });
  assert.ifError(child.error);
  assert.equal(child.status, exit, child.stderr || child.stdout);
  return JSON.parse(child.stdout);
}
const scan = (fixture, exit) => cli('check-synthetic-document-accessibility-observations.mjs', exit, fixture);
const row = (report, id) => report.results.find(check => check.id === id);
const defects = report => report.results.filter(check => check.result === 'fail').map(check => check.id);

function manualNotTested(report) {
  assert.deepEqual(report.results.filter(check => check.method === 'manual')
    .map(check => [check.id, check.result, check.severity]), [
    ['keyboard', 'not-run', null], ['screen-reader', 'not-run', null],
  ]);
  assert.equal(report.coverage['not-run'], 2);
  assert.equal(report.coverage.tested, report.coverage.pass + report.coverage.fail);
}

test('observe one unnamed control, with criterion, severity and locator; manual checks stay not-run', () => {
  const revision = scan('revision', 1);
  assert.equal(revision.artifactSha256, '387d362226e5a1ee2a8b52aa8c603efd3188a045110c957815562997d0f7403e');
  assert.deepEqual(revision.results.filter(check => check.criterion === '4.1.2' && check.result === 'fail'), [{
    id: 'control-name', method: 'automated', criterion: '4.1.2', locator: '#switch-view', result: 'fail',
    note: 'Native button has no text or naming attributes in this fixture.', severity: 'high',
  }]);
  assert.equal(row(scan('baseline', 1), 'control-name').result, 'pass');
  manualNotTested(revision);
});

test('observe a heading skip and substantive plot omission, not a decorative finding', () => {
  const structure = scan('structure', 1);
  assert.equal(structure.artifactSha256, 'bc41a92ed2246746f73f1e2a5ba1c6d45b4340e258d4384b2e08d78bbad37dca');
  assert.deepEqual(defects(structure), ['heading-order', 'plot-alt']);
  const observations = structure.results.filter(check => ['heading-order', 'decorative-alt', 'plot-alt'].includes(check.id));
  assert.deepEqual(observations.map(check => [check.id, check.locator, check.result]), [
    ['heading-order', '#results', 'fail'], ['decorative-alt', '#ornament', 'pass'], ['plot-alt', '#counts-plot', 'fail'],
  ]);
  assert.match(row(structure, 'heading-order').note, /h1 → h3/);
  assert.match(row(structure, 'plot-alt').note, /“Plot”.*omit.*2 at dawn, 8 at dusk/);
  assert.equal(row(structure, 'decorative-alt').severity, null);
});

test('measure source contrast independently of the heading defect; corrected samples do not fake assisted use', () => {
  const baseline = scan('baseline', 1);
  assert.equal(baseline.artifactSha256, 'aae20370eff40a5b0755f3c8f771290ef4631c7a588eefced03090e8ac11ef75');
  assert.deepEqual(defects(baseline), ['heading-order', 'plot-alt', 'text-contrast']);
  const contrast = row(baseline, 'text-contrast');
  assert.deepEqual([contrast.criterion, contrast.locator, contrast.result], ['1.4.3', '#sampling-note', 'fail']);
  const { foreground, background, ratio, minimum } = contrast.measurement;
  assert.deepEqual([foreground, background, minimum], ['#aaaaaa', '#ffffff', 4.5]);
  assert.ok(Math.abs(ratio - 2.3231230535) < 1e-9);
  manualNotTested(baseline);

  const corrected = scan('corrected', 0);
  assert.equal(corrected.artifactSha256, '081d76af33637f74bfa2fb2a529a3f7ba05daf37c00b646a0144ad767d9e6713');
  assert.equal(corrected.status, 'no-findings-in-scoped-checks');
  assert.deepEqual(defects(corrected), []);
  assert.equal(row(corrected, 'plot-alt').result, 'pass');
  const retest = row(corrected, 'text-contrast');
  assert.equal(retest.result, 'pass');
  assert.equal(retest.measurement.foreground, '#595959');
  assert.ok(Math.abs(retest.measurement.ratio - 7.0047292080) < 1e-9);
  manualNotTested(corrected);
});

test('reconcile one introduced and one resolved observation; a real scanner limitation is not a pass or resolution', t => {
  const dir = mkdtempSync(join(realpathSync(process.env.A11Y_TEST_TMPDIR ?? tmpdir()), 'synthetic-a11y-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function write(name, bytes) {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    return path;
  }
  const baseline = scan('baseline', 1);
  const baselinePath = write('baseline.html', syntheticHtml('baseline'));
  const plan = json({ schemaVersion: 1, kind: 'document-accessibility-plan', standard: 'WCAG 2.2 criterion references (exercise only)',
    scope: 'Pinned marsh count supplement source only', required: baseline.results.map(({ id, criterion, locator, method }) =>
      ({ id, criterion, locator, method })) });
  const planPath = write('plan.json', plan);
  const receiptBytes = report => json({ schemaVersion: 1, kind: 'document-accessibility-receipts',
    artifactSha256: report.artifactSha256, planSha256: sha(plan),
    receipts: report.results.map(({ id, locator, result, note, severity }) => ({ id, locator, result, note, severity,
      environment: result === 'not-run' ? null : `Static synthetic HTML observer; Node ${process.version}`,
      remediation: result === 'fail' ? 'Correct this synthetic export location and repeat the scoped observation.' : null })) });
  const baselineReceipt = receiptBytes(baseline);
  const baselineReceiptPath = write('baseline.json', baselineReceipt);
  function reconcile(fixture, report) {
    return cli('check-document-accessibility-retest.mjs', 1, write(`${fixture}.html`, syntheticHtml(fixture)),
      baselinePath, planPath, baselineReceiptPath, write(`${fixture}.json`, receiptBytes(report)), sha(plan), sha(baselineReceipt));
  }

  const revision = reconcile('revision', scan('revision', 1));
  assert.equal(revision.status, 'blocked');
  assert.ok(revision.baseline.bindingCurrent && revision.current.bindingCurrent);
  assert.deepEqual(revision.findings.map(finding => [finding.locator, finding.change]), [
    ['#switch-view', 'introduced'], ['#results', 'resolved'], ['#counts-plot', 'carried'], ['#sampling-note', 'carried'],
  ]);
  manualNotTested(revision.current);

  const unsupported = scan('unsupported', 2);
  assert.equal(unsupported.artifactSha256, 'ff322a50d8e540430d03017d471a76615af29229cd900a4ccc38733ed3001bb6');
  assert.equal(unsupported.status, 'scan-failed');
  const unmeasured = row(unsupported, 'text-contrast');
  assert.equal(unmeasured.result, 'scan-failed');
  assert.equal(unmeasured.severity, null);
  assert.equal(Object.hasOwn(unmeasured, 'measurement'), false);
  assert.match(unmeasured.note, /expected two explicit opaque sRGB hex colors/);
  assert.deepEqual(unsupported.coverage, { tested: 4, pass: 2, fail: 2, 'not-run': 2, 'scan-failed': 1 });
  manualNotTested(unsupported);
  const errored = reconcile('unsupported', unsupported);
  assert.equal(errored.status, 'blocked');
  assert.ok(errored.current.bindingCurrent);
  assert.equal(row(errored.current, 'text-contrast').result, 'scan-failed');
  const contrast = errored.findings.find(finding => finding.locator === '#sampling-note');
  assert.deepEqual([contrast.change, contrast.status, contrast.currentCheckIds], ['carried', 'open', []]);
  for (const [code, id] of [['required-check-scan-failed', 'text-contrast'], ['required-check-not-run', 'keyboard'],
    ['required-check-not-run', 'screen-reader']]) assert.ok(errored.blockers.some(blocker => blocker.code === code && blocker.id === id));
});

test('reject cross-revision, same-size mutated, and oversized HTML before scanning', () => {
  assert.throws(() => observeSyntheticHtml('baseline', syntheticHtml('revision')), /matching the built-in revision pin/);
  const html = syntheticHtml('baseline');
  const edited = html.replace('#aaaaaa', '#bbbbbb');
  assert.equal(Buffer.byteLength(html), Buffer.byteLength(edited));
  assert.throws(() => observeSyntheticHtml('baseline', edited), /matching the built-in revision pin/);
  assert.throws(() => observeSyntheticHtml('baseline', 'x'.repeat(4097)), /bounded UTF-8 HTML/);
  assert.throws(() => syntheticHtml('constructor'), /Unknown built-in fixture/);
});
