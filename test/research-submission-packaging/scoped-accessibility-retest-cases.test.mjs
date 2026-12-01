import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = new URL('../../skills/research-submission-packaging/scripts/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const standard = 'WCAG 2.2';
const scope = 'Fictional rain-gauge supplement; only the declared HTML locations and tasks';
const checks = [
  ['main-heading', 'automated', '1.3.1', '#title (main heading)'],
  ['heading-level', 'automated', '1.3.1', '#daily (direct subsection of #readings)'],
  ['retry-copy', 'automated', '3.3.3', '#range-error (known valid range: 1 to 7 days)'],
  ['plot-keys', 'manual', '2.1.1', '#plot-data (Tab to summary, Enter to reveal values)'],
  ['filter-keys', 'manual', '2.1.1', '#apply (Tab to Apply, Enter to submit)'],
  ['retry-task', 'manual', '3.3.3', '#range (enter 8, find correction, retry with 7)'],
  ['annex-order', 'manual', '1.3.2', '#annex (read the note before the units)'],
  ['caption-probe', 'automated', '4.1.2', '#plot-data (fixture probe)'],
].map(([id, method, criterion, locator]) => ({ id, method, criterion, locator }));

const clear = 'Enter a whole number from 1 to 7 days.';
const unclear = 'Invalid input.';
// Fixed HTML only: no scripts, network resources, or executable input. The error text is a static error-state sample.
function html(build, titleTag, dailyTag, message) {
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Rain-gauge supplement</title>
<main>
<${titleTag} id="title" style="font-size: 2em; font-weight: bold">Rain-gauge supplement</${titleTag}>
<h2 id="readings">Readings</h2>
<${dailyTag} id="daily">Daily total</${dailyTag}>
<details id="plot-data"><summary>Plot values</summary><p>Tuesday: 4 mm.</p></details>
<label for="range">Days</label><input id="range" value="8" aria-invalid="true" aria-describedby="range-error">
<p id="range-error">${message}</p>
<button id="apply" type="button">Apply</button>
<aside id="annex"><p>Rounded to nearest millimetre.</p><p>Units: mm.</p></aside>
</main><!-- build ${build} -->
</html>
`;
}
const a = html('A', 'p', 'h4', clear);
const b = html('B', 'h1', 'h4', unclear);
const c = html('C', 'h1', 'h4', clear);
const plan = { schemaVersion: 1, kind: 'document-accessibility-plan', standard, scope, required: checks };
const planPin = sha(json(plan));
function checkFragment(bytes, passing, failing, note, remediation) {
  const passed = bytes.includes(passing);
  assert.notEqual(passed, bytes.includes(failing), 'Expected exactly one of the two fixed source states.');
  return passed ? ['pass', `Found ${passing} in the fixed source fixture.`] : ['fail', note, remediation];
}

function receipts(bytes, { scannerError = false, modelKeyboard = false } = {}) {
  const results = {
    'main-heading': checkFragment(bytes, '<h1 id="title"', '<p id="title"',
      'The visually prominent title is a paragraph rather than the planned main heading.', 'Use an h1 for the title.'),
    'heading-level': checkFragment(bytes, '<h3 id="daily"', '<h4 id="daily"',
      'The declared direct subsection is h4 under h2, rather than h3.', 'Mark the direct subsection as h3.'),
    'retry-copy': checkFragment(bytes, `<p id="range-error">${clear}</p>`, `<p id="range-error">${unclear}</p>`,
      'The fixed error message says only Invalid input; it omits the known valid range.', 'Name the allowed range in the error message.'),
    'plot-keys': modelKeyboard ? ['pass', 'Modeled receipt only: Tab and Enter reveal Tuesday: 4 mm. No browser task run.'] :
      ['not-run', 'Plot keyboard task was not performed.'],
    'filter-keys': modelKeyboard ? ['fail', 'Modeled receipt only: Enter does not apply the filter. No browser task run.',
      'Provide a keyboard-operable Apply action.'] : ['not-run', 'Filter keyboard task was not performed.'],
    'retry-task': ['not-run', 'No user performed the correction-and-retry task.'],
    'annex-order': ['not-run', 'Annex was outside the checked reading-order scope.'],
    'caption-probe': scannerError ? ['scan-failed', 'Injected scanner error in the fixture receipt; no scanner result.'] :
      ['not-run', 'No scanner was run.'],
  };
  return { schemaVersion: 1, kind: 'document-accessibility-receipts', artifactSha256: sha(bytes), planSha256: planPin,
    receipts: checks.map(({ id, locator, method }) => {
      const [result, note, remediation = null] = results[id];
      return { id, locator, result, environment: result === 'not-run' ? null : result === 'scan-failed' ?
        'Injected scanner-error receipt' : method === 'automated' ? 'Fixed source-string check' : 'Modeled keyboard receipt',
      note, severity: result === 'fail' ? 'medium' : null, remediation };
    }) };
}

function fixture(t) {
  const dir = mkdtempSync(join(realpathSync(process.env.A11Y_TEST_TMPDIR ?? tmpdir()), 'scoped-a11y-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (name, data) => {
    const path = join(dir, name);
    writeFileSync(path, data);
    return path;
  };
  const planPath = put('plan.json', json(plan));
  function run(script, exit, args) {
    const child = spawnSync(process.execPath, [fileURLToPath(new URL(script, scripts)), ...args],
      { encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024 });
    assert.ifError(child.error);
    assert.equal(child.status, exit, child.stderr || child.stdout);
    return JSON.parse(child.stdout);
  }
  function compare(prior, current, priorRecord, currentRecord, priorPin = sha(json(priorRecord))) {
    return run('check-document-accessibility-retest.mjs', 1, [put('candidate.html', current), put('baseline.html', prior),
      planPath, put('baseline.json', json(priorRecord)), put('candidate.json', json(currentRecord)), planPin, priorPin]);
  }
  return { put, run, compare, planPath };
}

const states = report => report.findings.map(({ criterion, locator, change, status }) => [criterion, locator, change, status]);
const row = (report, id) => report.current.results.find(check => check.id === id);

function assertBindings(report, baseline, current, priorRecord, currentRecord) {
  assert.notEqual(sha(baseline), sha(current));
  assert.equal(report.baseline.artifactSha256, sha(baseline));
  assert.equal(report.current.artifactSha256, sha(current));
  assert.equal(report.planSha256, planPin);
  assert.equal(report.baselineReceiptSha256, sha(json(priorRecord)));
  assert.equal(report.currentReceiptSha256, sha(json(currentRecord)));
  assert.equal(report.baseline.bindingCurrent, true);
  assert.equal(report.current.bindingCurrent, true);
}

test('changed builds distinguish exact resolved, remaining, introduced, and untested findings', t => {
  const { compare } = fixture(t);
  const prior = receipts(a);
  const retest = receipts(b, { scannerError: true });
  const report = compare(a, b, prior, retest);
  assertBindings(report, a, b, prior, retest);
  assert.deepEqual(states(report), [
    ['1.3.1', '#title (main heading)', 'resolved', 'resolved'],
    ['1.3.1', '#daily (direct subsection of #readings)', 'carried', 'open'],
    ['3.3.3', '#range-error (known valid range: 1 to 7 days)', 'introduced', 'open'],
  ]);
  assert.deepEqual(report.findings.map(({ baselineCheckIds, currentCheckIds }) => [baselineCheckIds, currentCheckIds]), [
    [['main-heading'], []], [['heading-level'], ['heading-level']], [[], ['retry-copy']],
  ]);
  assert.deepEqual(report.current.coverage, { required: 8, tested: 3, pass: 1, fail: 2, 'not-run': 4, 'scan-failed': 1 });
  for (const id of ['filter-keys', 'plot-keys', 'retry-task', 'annex-order']) {
    assert.equal(row(report, id).result, 'not-run');
    assert.equal(row(report, id).evidenceStatus, 'bound');
    assert.ok(report.blockers.some(blocker => blocker.code === 'required-check-not-run' && blocker.id === id));
  }
  assert.equal(row(report, 'caption-probe').result, 'scan-failed');
  assert.ok(report.blockers.some(blocker => blocker.code === 'required-check-scan-failed' && blocker.id === 'caption-probe'));

  const fresh = receipts(c);
  const replacement = compare(b, c, retest, fresh);
  assertBindings(replacement, b, c, retest, fresh);
  assert.deepEqual(states(replacement), [
    ['1.3.1', '#daily (direct subsection of #readings)', 'carried', 'open'],
    ['3.3.3', '#range-error (known valid range: 1 to 7 days)', 'resolved', 'resolved'],
  ]);
  assert.equal(replacement.findings[1].id, report.findings[2].id);
  assert.equal(row(replacement, 'retry-task').result, 'not-run');

  // Same-length, different bytes: even a passing C receipt is stale on a fourth build.
  const unreviewed = c.replace('build C', 'build D');
  assert.equal(Buffer.byteLength(unreviewed), Buffer.byteLength(c));
  const stale = compare(b, unreviewed, retest, fresh);
  assert.equal(stale.current.artifactSha256, sha(unreviewed));
  assert.equal(stale.current.recordedArtifactSha256, sha(c));
  assert.equal(row(stale, 'retry-copy').reportedResult, 'pass');
  assert.equal(row(stale, 'retry-copy').result, 'not-run');
  assert.equal(row(stale, 'retry-copy').evidenceStatus, 'stale');
  assert.equal(stale.findings.find(finding => finding.id === report.findings[2].id).status, 'open');
});

test('modeled records distinguish plot success, filter failure and unperformed recovery without treating them as observations', t => {
  const { compare } = fixture(t);
  const prior = receipts(a, { modelKeyboard: true });
  const current = receipts(b, { modelKeyboard: true, scannerError: true });
  const report = compare(a, b, prior, current);
  assertBindings(report, a, b, prior, current);
  assert.equal(report.baseline.results.find(check => check.id === 'main-heading').result, 'fail');
  for (const [id, locator, result] of [
    ['plot-keys', '#plot-data (Tab to summary, Enter to reveal values)', 'pass'],
    ['filter-keys', '#apply (Tab to Apply, Enter to submit)', 'fail'],
  ]) {
    assert.equal(row(report, id).locator, locator);
    assert.equal(row(report, id).result, result);
    assert.match(row(report, id).note, /^Modeled receipt only: .* No browser task run\.$/);
  }
  assert.equal(row(report, 'retry-copy').result, 'fail');
  assert.equal(row(report, 'retry-task').result, 'not-run');
  const unmodeled = compare(a, b, receipts(a), current);
  assert.deepEqual(unmodeled.findings.filter(finding => finding.criterion === '2.1.1').map(finding => finding.change),
    ['newly-recorded']); // No prior pass means no proven regression.
});

test('versioned disposition is limited to the pinned scope and refuses stale bytes', t => {
  const { put, run, compare, planPath } = fixture(t);
  const prior = receipts(a);
  const current = receipts(b, { scannerError: true });
  const report = compare(a, b, prior, current);
  const disposition = report.current.results.filter(({ id }) => ['heading-level', 'retry-copy', 'annex-order'].includes(id))
    .map(({ criterion, locator, result }) => [report.standard, criterion, locator, result]);
  assert.deepEqual(disposition, [
    ['WCAG 2.2', '1.3.1', '#daily (direct subsection of #readings)', 'fail'],
    ['WCAG 2.2', '3.3.3', '#range-error (known valid range: 1 to 7 days)', 'fail'],
    ['WCAG 2.2', '1.3.2', '#annex (read the note before the units)', 'not-run'],
  ]);
  assert.equal(report.scope, scope);
  assert.equal(report.rationale, 'Receipt reconciliation only; no accessibility, conformance, or release determination.');

  const receiptBytes = json(current);
  const receiptPath = put('b-receipts.json', receiptBytes);
  const brief = { schemaVersion: 1, kind: 'accessibility-statement-brief', artifactSha256: sha(b), planSha256: planPin,
    receiptsSha256: sha(receiptBytes), annexCheckIds: ['annex-order'], feedback: { owner: 'Fictional rain-gauge reviewer' } };
  const briefBytes = json(brief);
  const statement = (bytes, exit) => run('draft-accessibility-statement.mjs', exit,
    [put('reviewed.html', bytes), planPath, receiptPath, put('brief.json', briefBytes), sha(briefBytes)]);
  const draft = statement(b, 0);
  assert.equal(draft.status, 'local-draft');
  assert.equal(draft.statement.standard, standard);
  assert.equal(draft.statement.declaredScope, scope);
  assert.deepEqual(draft.pins, { artifactSha256: sha(b), planSha256: planPin,
    receiptsSha256: sha(receiptBytes), briefSha256: sha(briefBytes) });
  const draftRows = draft.statement.reviewedChecks;
  assert.deepEqual(draftRows.filter(check => check.status === 'known-barrier').map(({ id, criterion, locator }) =>
    [id, criterion, locator]), [
    ['heading-level', '1.3.1', '#daily (direct subsection of #readings)'],
    ['retry-copy', '3.3.3', '#range-error (known valid range: 1 to 7 days)'],
  ]);
  assert.deepEqual(draftRows.filter(check => check.area === 'annex').map(({ id, criterion, locator, status }) =>
    [id, criterion, locator, status]), [['annex-order', '1.3.2', '#annex (read the note before the units)', 'untested']]);
  assert.equal(draftRows.find(check => check.id === 'caption-probe').status, 'scan-failed');
  assert.equal(draft.disclaimer, 'Local draft only. No accessibility conformance, compliance, or release determination.');
  assert.match(draft.statement.limitation, /Only the listed checks on the pinned artifact/);
  const stale = statement(c, 2);
  assert.equal(stale.status, 'invalid-evidence');
  assert.match(stale.error, /Stale artifact/);
  assert.ok(!Object.hasOwn(stale, 'statement'));
});
