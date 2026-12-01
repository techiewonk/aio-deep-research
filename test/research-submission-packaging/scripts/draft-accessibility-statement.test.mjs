import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/draft-accessibility-statement.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const artifact = '<h1>Fictional atlas</h1><button id="palette"></button><h2>Annex A</h2>\n';

function seed(t) {
  const dir = mkdtempSync(join(realpathSync(process.env.A11Y_TEST_TMPDIR ?? tmpdir()), 'accessibility-statement-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [artifactPath, planPath, receiptsPath, briefPath] = ['atlas.html', 'plan.json', 'receipts.json', 'brief.json']
    .map(name => join(dir, name));
  const plan = { schemaVersion: 1, kind: 'document-accessibility-plan', standard: 'WCAG 2.2',
    scope: 'Fictional atlas HTML export, listed checks only', required: [
      { id: 'palette', method: 'automated', criterion: '4.1.2', locator: 'HTML #palette' },
      { id: 'annex', method: 'manual', criterion: '1.3.2', locator: 'Annex A, reading order' },
      { id: 'title', method: 'manual', criterion: '2.4.6', locator: 'HTML h1' },
      { id: 'contrast', method: 'automated', criterion: '1.4.3', locator: 'HTML h2' },
    ] };
  const receipts = { schemaVersion: 1, kind: 'document-accessibility-receipts', artifactSha256: sha(artifact),
    planSha256: sha(json(plan)), receipts: [
      { id: 'palette', locator: 'HTML #palette', result: 'fail', environment: 'Synthetic scanner 1.0',
        note: 'The palette button has no accessible name, so its purpose is not announced.', severity: 'high',
        remediation: 'Give the palette button a descriptive label.' },
      { id: 'annex', locator: 'Annex A, reading order', result: 'not-run', environment: null,
        note: 'The mock reader was unavailable for Annex A.', severity: null, remediation: null },
      { id: 'title', locator: 'HTML h1', result: 'pass', environment: 'Synthetic viewer 1.0',
        note: 'The title describes the report.', severity: null, remediation: null },
      { id: 'contrast', locator: 'HTML h2', result: 'scan-failed', environment: 'Synthetic scanner 1.0',
        note: 'The mock contrast scan timed out.', severity: null, remediation: null },
    ] };
  const brief = { schemaVersion: 1, kind: 'accessibility-statement-brief', artifactSha256: sha(artifact),
    planSha256: sha(json(plan)), receiptsSha256: sha(json(receipts)), annexCheckIds: ['annex'],
    feedback: { route: 'Fictional atlas feedback desk (exercise only)' } };
  let pin;
  function writeBrief() {
    writeFileSync(briefPath, json(brief));
    pin = sha(json(brief));
  }
  function writeReceipts(raw = json(receipts)) {
    writeFileSync(receiptsPath, raw);
    brief.receiptsSha256 = sha(raw);
    writeBrief();
  }
  function bindPlan() {
    writeFileSync(planPath, json(plan));
    brief.planSha256 = receipts.planSha256 = sha(json(plan));
    writeReceipts();
  }
  writeFileSync(artifactPath, artifact);
  bindPlan();

  function run(exit = 0, path = artifactPath) {
    const output = spawnSync(process.execPath, [script, path, planPath, receiptsPath, briefPath, pin],
      { encoding: 'utf8', timeout: 10_000 });
    assert.ifError(output.error);
    assert.equal(output.status, exit, output.stderr || output.stdout);
    const result = JSON.parse(output.stdout);
    assert.match(result.disclaimer, /No accessibility conformance, compliance, or release determination/);
    if (exit === 2) {
      assert.equal(result.status, 'invalid-evidence');
      assert.equal(Object.hasOwn(result, 'statement'), false);
      assert.equal(Object.hasOwn(result, 'pins'), false);
    }
    return result;
  }
  return { dir, run, artifactPath, planPath, receiptsPath, briefPath, plan, receipts, brief, writeBrief, writeReceipts, bindPlan };
}

test('drafts only the scoped findings on exact reviewed bytes with a version, explicit untested annex and one feedback route', t => {
  const f = seed(t);
  const files = readdirSync(f.dir);
  const before = [f.artifactPath, f.planPath, f.receiptsPath, f.briefPath].map(path => [path, readFileSync(path)]);
  const result = f.run();
  assert.equal(result.kind, 'accessibility-statement-draft');
  assert.equal(result.status, 'local-draft');
  assert.deepEqual(result.pins, {
    artifactSha256: sha(before[0][1]), planSha256: sha(before[1][1]), receiptsSha256: sha(before[2][1]), briefSha256: sha(before[3][1]),
  });
  const { standard, declaredScope, limitation, reviewedChecks, declaredFeedback } = result.statement;
  assert.equal(standard, 'WCAG 2.2');
  assert.equal(declaredScope, f.plan.scope);
  assert.match(limitation, /annex scope.*no passing evidence/);
  assert.deepEqual(reviewedChecks.map(row => [row.id, row.status]), [
    ['palette', 'known-barrier'], ['annex', 'untested'], ['title', 'check-passed'], ['contrast', 'scan-failed'],
  ]);
  assert.deepEqual(reviewedChecks[0], { ...f.plan.required[0], status: 'known-barrier', severity: 'high',
    recordedObservation: f.receipts.receipts[0].note });
  assert.deepEqual(reviewedChecks[1], { ...f.plan.required[1], area: 'annex', status: 'untested',
    recordedObservation: f.receipts.receipts[1].note });
  assert.deepEqual(declaredFeedback, f.brief.feedback);
  assert.doesNotMatch(JSON.stringify(result.statement), /fully conform|compliant|published|sent/i);
  assert.deepEqual(readdirSync(f.dir), files);
  for (const [path, bytes] of before) assert.deepEqual(readFileSync(path), bytes);
});

test('rejects byte changes to all pinned inputs, including a same-size candidate edit', t => {
  const f = seed(t);
  const changes = [
    [f.artifactPath, artifact.replace('atlas', 'Atlas'), /Stale artifact/],
    [f.planPath, json({ ...f.plan, scope: 'Different scope' }), /Stale plan/],
    [f.receiptsPath, `${json(f.receipts)}\n`, /Stale receipts/],
    [f.briefPath, json({ ...f.brief, feedback: { owner: 'Different fictional desk' } }), /Retained statement brief digest mismatch/],
  ];
  for (const [path, changed, error] of changes) {
    const original = readFileSync(path);
    writeFileSync(path, changed);
    assert.match(f.run(2).error, error);
    writeFileSync(path, original);
  }
});

test('rejects stale relationships even when the retained brief pins the supplied receipt bytes', t => {
  const f = seed(t);
  for (const key of ['artifactSha256', 'planSha256']) {
    const original = f.receipts[key];
    f.receipts[key] = 'f'.repeat(64);
    f.writeReceipts();
    assert.match(f.run(2).error, /Stale receipt binding/);
    f.receipts[key] = original;
  }
});

test('rejects missing records, missing check evidence and a passing result substituted for the untested annex', t => {
  const f = seed(t);
  rmSync(f.receiptsPath);
  assert.match(f.run(2).error, /receipts: expected/);
  const annex = f.receipts.receipts.splice(1, 1)[0];
  f.writeReceipts();
  assert.match(f.run(2).error, /Missing required receipt/);
  f.receipts.receipts.push({ ...annex, result: 'pass', environment: 'Synthetic viewer 1.0' });
  f.writeReceipts();
  assert.match(f.run(2).error, /explicit not-run receipt/);
});

test('accepts a single synthetic feedback owner; rejects both, neither, and an unversioned standard', t => {
  const f = seed(t);
  f.brief.feedback = { owner: 'Fictional atlas accessibility desk' };
  f.writeBrief();
  assert.deepEqual(f.run().statement.declaredFeedback, f.brief.feedback);
  for (const feedback of [{ ...f.brief.feedback, route: 'Fictional desk' }, {}, { route: ' ' }]) {
    f.brief.feedback = feedback;
    f.writeBrief();
    assert.match(f.run(2).error, /exactly one feedback owner or route/);
  }
  f.brief.feedback = { owner: 'Fictional atlas accessibility desk' };
  f.plan.standard = 'WCAG';
  f.bindPlan();
  assert.match(f.run(2).error, /explicit standard version/);
});

test('rejects duplicate JSON keys, duplicate receipt IDs and a review without a known barrier', t => {
  const f = seed(t);
  f.writeReceipts(json(f.receipts).replace('"result": "fail"', '"res\\u0075lt": "pass", "result": "fail"'));
  assert.match(f.run(2).error, /without duplicate keys/);
  const contrast = f.receipts.receipts.pop();
  f.receipts.receipts.push(f.receipts.receipts[0]);
  f.writeReceipts();
  assert.match(f.run(2).error, /duplicate receipt ID/);
  f.receipts.receipts.pop();
  f.receipts.receipts.push(contrast);
  Object.assign(f.receipts.receipts[0], { result: 'pass', severity: null, remediation: null });
  f.writeReceipts();
  assert.match(f.run(2).error, /No known barrier/);
});

test('rejects an oversized record and an artifact symlink', t => {
  const f = seed(t);
  f.writeReceipts(Buffer.alloc(64 * 1024 + 1, 32));
  assert.match(f.run(2).error, /receipts: expected a nonempty bounded/);
  f.writeReceipts();
  const link = join(f.dir, 'linked-atlas.html');
  try { symlinkSync(f.artifactPath, link, 'file'); } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
    t.diagnostic(`Symlink creation unavailable: ${error.code}`);
    return;
  }
  assert.match(f.run(2, link).error, /artifact: expected a nonempty bounded/);
});
