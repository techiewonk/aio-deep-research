import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeBeamerReportFixture } from '../../../skills/research-deck-assembly/scripts/check-owner-fit-beamer-report.mjs';

const { AIO_TEST_SCRATCH: scratch, AIO_TEST_PDFLATEX: pdflatex, AIO_TEST_PDFTOTEXT: pdftotext } = process.env;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const scaffold = 'tutorial.tex', asset = 'aio-tutorial-swatch.png';

function replay(t, variant, tools = {}) {
  const dir = writeBeamerReportFixture({ scratch, variant, ...tools });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const read = name => readFileSync(join(dir, name));
  const exists = name => existsSync(join(dir, name));
  const bytes = read('build-report.json');
  const report = JSON.parse(bytes);
  assert.equal(report.version, 1);
  assert.deepEqual(report.inputs, Object.fromEntries([scaffold, asset].map(name => [name,
    exists(name) ? sha256(read(name)) : null])));
  t.diagnostic(JSON.stringify({ variant, reportSha256: sha256(bytes), ...report }));
  return { dir, read, exists, report };
}

function assertNoCurrentPdf(attempt) {
  assert.equal(attempt.report.pdf, null);
  assert.equal(attempt.exists('checked.pdf'), false);
}

test('offline tutorial Beamer report distinguishes a checked build, a missing asset and a missing scaffold', {
  skip: !scratch && 'Set AIO_TEST_SCRATCH to an existing local disposable directory', timeout: 140_000,
}, async t => {
  const absent = replay(t, 'missing-scaffold');
  assert.equal(absent.exists(scaffold), false);
  assert.deepEqual(absent.report, { version: 1, status: 'skipped', reason: 'missing-scaffold',
    inputs: { [scaffold]: null, [asset]: null }, compile: null, pdf: null });
  assertNoCurrentPdf(absent);

  const noTools = replay(t, 'good');
  assert.equal(noTools.report.status, 'skipped');
  assert.equal(noTools.report.reason, 'native-tools-not-opted-in');
  assert.equal(noTools.report.compile, null);
  assertNoCurrentPdf(noTools);

  await t.test('compile and check the intact deck, then compile the same scaffold without its asset', {
    skip: !(pdflatex && pdftotext) && 'Opt in with AIO_TEST_PDFLATEX and AIO_TEST_PDFTOTEXT',
  }, native => {
    const good = replay(native, 'good', { pdflatex, pdftotext });
    assert.equal(good.report.status, 'checked');
    assert.equal(good.report.reason, null);
    assert.equal(good.report.compile.exitCode, 0);
    const checked = good.read('checked.pdf');
    assert.equal(checked.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.deepEqual(good.report.pdf, { name: 'checked.pdf', sha256: sha256(checked), pages: 1 });
    assert.equal(sha256(good.read('tutorial.pdf')), good.report.pdf.sha256);
    assert.deepEqual(good.report.inputs, noTools.report.inputs);

    const broken = replay(native, 'broken-asset', { pdflatex, pdftotext });
    assert.notEqual(broken.dir, good.dir);
    assert.equal(broken.report.inputs[scaffold], good.report.inputs[scaffold]);
    assert.equal(broken.report.inputs[asset], null);
    assert.ok(good.exists(asset));
    assert.equal(broken.report.status, 'failed');
    assert.equal(broken.report.reason, 'compiler-error');
    assert.ok(Number.isInteger(broken.report.compile.exitCode) && broken.report.compile.exitCode > 0);
    assert.equal(broken.report.compile.missingAssetDiagnostic, true);
    assertNoCurrentPdf(broken);
    assert.equal(sha256(good.read('checked.pdf')), good.report.pdf.sha256, 'the earlier checked PDF remains historical');
  });
});
