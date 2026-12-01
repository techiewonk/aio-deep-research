import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/check-document-accessibility-retest.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const baselineBytes = 'Opaque synthetic lantern report, revision A.\n';
const candidateBytes = 'Opaque synthetic lantern report, revision B.\n';
const checks = [
  ['control-name', 'automated', '4.1.2', 'HTML #lantern-filter'],
  ['heading-scan', 'automated', '1.3.1', 'HTML #lantern-summary'],
  ['heading-review', 'manual', '1.3.1', 'HTML #lantern-summary'],
  ['keyboard', 'manual', '2.1.1', 'HTML #open-map, Tab then Enter'],
  ['table', 'manual', '1.3.1', 'Page 2, Table 1, row 3 column 2'],
  ['reading-order', 'manual', '1.3.2', 'Page 2, paragraph 3 and note 1'],
  ['description', 'manual', '1.1.1', 'Page 3, plot 1'],
  ['contrast', 'automated', '1.4.3', 'HTML #unit-label'],
  ['link-purpose', 'manual', '2.4.4', 'Page 3, link below plot 1'],
  ['annex', 'manual', '1.3.2', 'Annex A, page 4, paragraphs 1–2'],
].map(([id, method, criterion, locator]) => ({ id, method, criterion, locator }));

function fixture(t) {
  const base = realpathSync(process.env.A11Y_TEST_TMPDIR ?? tmpdir());
  const dir = mkdtempSync(join(base, 'document-accessibility-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [candidatePath, baselinePath, planPath, previousPath, latestPath] =
    ['candidate.bin', 'baseline.bin', 'plan.json', 'previous.json', 'latest.json'].map(name => join(dir, name));
  const plan = { schemaVersion: 1, kind: 'document-accessibility-plan', standard: 'WCAG 2.2 (exercise only)',
    scope: 'Fictional lantern supplement, declared locations only', required: checks };
  const planBytes = json(plan);
  const planSha256 = sha(planBytes);
  const run = (bytes, states) => ({ schemaVersion: 1, kind: 'document-accessibility-receipts',
    artifactSha256: sha(bytes), planSha256, receipts: checks.flatMap(({ id, method, locator }) => {
      const result = states[id];
      return result ? [{ id, locator, result,
        environment: result === 'not-run' ? null : method === 'manual' ? 'Mock reader 1.0' : 'Mock scanner 2.0',
        note: result === 'fail' ? 'Synthetic barrier observed at declared location' : result === 'not-run' ?
          'Required environment unavailable' : result === 'scan-failed' ? 'Synthetic scanner timed out' : 'Synthetic task succeeded',
        severity: result === 'fail' ? (id === 'keyboard' ? 'critical' : 'medium') : null,
        remediation: result === 'fail' ? 'Correct the source at the declared location and export again' : null }] : [];
    }) });
  const passing = Object.fromEntries(checks.map(({ id }) => [id, 'pass']));
  let previousPin;
  const writePrevious = record => {
    const bytes = json(record);
    writeFileSync(previousPath, bytes);
    previousPin = sha(bytes);
  };
  writeFileSync(candidatePath, candidateBytes);
  writeFileSync(baselinePath, baselineBytes);
  writeFileSync(planPath, planBytes);
  writePrevious(run(baselineBytes, { ...passing, 'heading-scan': 'fail', 'heading-review': 'fail' }));
  const writeLatest = record => writeFileSync(latestPath, json(record));
  writeLatest(run(candidateBytes, passing));
  function check(exit, overrides = {}) {
    const output = spawnSync(process.execPath, [checker, overrides.candidate ?? candidatePath, baselinePath, planPath,
      previousPath, latestPath, overrides.planPin ?? planSha256, previousPin], { encoding: 'utf8', timeout: 10_000 });
    assert.ifError(output.error);
    assert.equal(output.status, exit, output.stderr || output.stdout);
    assert.ok(output.stdout, output.stderr || 'Checker emitted no JSON.');
    const result = JSON.parse(output.stdout);
    assert.match(result.rationale, /no accessibility, conformance, or release determination/);
    return result;
  }
  return { check, run, writePrevious, writeLatest, passing, dir, candidatePath, baselinePath, planPath, plan,
    planBytes, previousPath, latestPath };
}

test('distinguishes exact duplicate observations from a separate critical blocker and reports four of ten tested', t => {
  const f = fixture(t);
  f.writeLatest(f.run(candidateBytes, { 'heading-scan': 'fail', 'heading-review': 'fail', keyboard: 'fail',
    table: 'pass', annex: 'not-run', contrast: 'scan-failed' }));
  const result = f.check(1);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.current.coverage, { required: 10, tested: 4, pass: 1, fail: 3, 'not-run': 5, 'scan-failed': 1 });
  assert.equal(result.findings.length, 2);
  const heading = result.findings.find(row => row.locator === 'HTML #lantern-summary');
  assert.deepEqual(heading.currentCheckIds, ['heading-scan', 'heading-review']);
  assert.equal(heading.status, 'open');
  const keyboard = result.current.results.find(row => row.id === 'keyboard');
  assert.equal(keyboard.severity, 'critical');
  assert.equal(keyboard.method, 'manual');
  assert.equal(result.current.results.find(row => row.id === 'annex').evidenceStatus, 'bound');
  assert.equal(result.current.results.find(row => row.id === 'description').evidenceStatus, 'missing');
  for (const code of ['required-check-not-run', 'required-check-scan-failed', 'open-finding']) {
    assert.ok(result.blockers.some(row => row.code === code));
  }
});

test('reports introduced and resolved findings on revised bytes, then reconciles a fresh complete retest', t => {
  const f = fixture(t);
  f.writeLatest(f.run(candidateBytes, { ...f.passing, 'control-name': 'fail' }));
  const blocked = f.check(1);
  assert.deepEqual(blocked.findings.map(row => [row.criterion, row.locator, row.change]), [
    ['4.1.2', 'HTML #lantern-filter', 'introduced'], ['1.3.1', 'HTML #lantern-summary', 'resolved'],
  ]);
  // Retain the failed B review as the baseline before checking replacement C.
  f.writePrevious(f.run(candidateBytes, { ...f.passing, 'control-name': 'fail' }));
  writeFileSync(f.baselinePath, candidateBytes);
  const replacement = candidateBytes.replace('B.', 'C.');
  writeFileSync(f.candidatePath, replacement);
  f.writeLatest(f.run(replacement, f.passing));
  const snapshots = [f.candidatePath, f.baselinePath, f.planPath, f.previousPath, f.latestPath].map(path => [path, readFileSync(path)]);
  const result = f.check(0);
  assert.equal(result.status, 'recorded-retest-reconciled');
  assert.equal(result.baseline.artifactSha256, sha(candidateBytes));
  assert.equal(result.current.artifactSha256, sha(replacement));
  assert.deepEqual(result.blockers, []);
  assert.equal(result.findings[0].id, blocked.findings[0].id);
  assert.equal(result.findings[0].change, 'resolved');
  for (const [path, bytes] of snapshots) assert.deepEqual(readFileSync(path), bytes);
});

test('a clean baseline can regress; a location-specific fresh retest is required to close', t => {
  const f = fixture(t);
  f.writePrevious(f.run(baselineBytes, f.passing));
  const regressed = f.run(candidateBytes, { ...f.passing, 'control-name': 'fail', contrast: 'scan-failed', keyboard: 'not-run' });
  const control = regressed.receipts.find(row => row.id === 'control-name');
  control.note = 'The filter control has no accessible name, so its purpose cannot be identified by its spoken label.';
  f.writeLatest(regressed);
  const blocked = f.check(1);
  assert.deepEqual(blocked.findings.map(row => [row.locator, row.change]), [['HTML #lantern-filter', 'introduced']]);
  const result = blocked.current.results.find(row => row.id === 'control-name');
  assert.equal(result.severity, 'medium');
  assert.equal(result.note, control.note);
  assert.equal(blocked.current.results.find(row => row.id === 'contrast').result, 'scan-failed');
  assert.equal(blocked.current.results.find(row => row.id === 'keyboard').result, 'not-run');
  f.writePrevious(regressed);
  writeFileSync(f.baselinePath, candidateBytes);
  const replacement = candidateBytes.replace('B.', 'C.');
  writeFileSync(f.candidatePath, replacement);
  f.writeLatest(f.run(replacement, f.passing));
  const refreshed = f.check(0);
  assert.equal(refreshed.current.artifactSha256, sha(replacement));
  assert.deepEqual(refreshed.findings.map(row => [row.locator, row.change]), [['HTML #lantern-filter', 'resolved']]);
});

test('stale receipts remain not-run even after a same-size change; current evidence at one location cannot close another', t => {
  const f = fixture(t);
  writeFileSync(f.candidatePath, candidateBytes.replace('B.', 'C.'));
  const stale = f.check(1);
  assert.equal(stale.current.coverage.tested, 0);
  assert.equal(stale.current.results[0].reportedResult, 'pass');
  assert.equal(stale.current.results[0].result, 'not-run');
  assert.equal(stale.current.results[0].evidenceStatus, 'stale');
  assert.ok(stale.blockers.some(row => row.code === 'stale-current-binding'));
  assert.equal(stale.findings[0].status, 'open');
  writeFileSync(f.candidatePath, candidateBytes);
  f.writeLatest(f.run(candidateBytes, { ...f.passing, 'heading-review': 'not-run' }));
  assert.equal(f.check(1).findings[0].status, 'open');
  const wrongLocation = f.run(candidateBytes, f.passing);
  wrongLocation.receipts.find(row => row.id === 'heading-review').locator = 'Page 2, Table 1, row 3 column 2';
  f.writeLatest(wrongLocation);
  assert.match(f.check(2).error, /receipt location/);
});

test('a required not-run or scanner error blocks even when there are no findings', t => {
  const f = fixture(t);
  f.writePrevious(f.run(baselineBytes, f.passing));
  for (const [id, result] of [['keyboard', 'not-run'], ['contrast', 'scan-failed']]) {
    f.writeLatest(f.run(candidateBytes, { ...f.passing, [id]: result }));
    const blocked = f.check(1);
    assert.deepEqual(blocked.findings, []);
    assert.deepEqual(blocked.blockers, [{ code: `required-check-${result}`, id }]);
  }
});

test('same-build declarations cannot close a baseline finding; stale baseline or stale plan bindings block', t => {
  const f = fixture(t);
  writeFileSync(f.candidatePath, baselineBytes);
  f.writeLatest(f.run(baselineBytes, f.passing));
  assert.equal(f.check(1).findings[0].status, 'open');
  writeFileSync(f.baselinePath, candidateBytes);
  assert.ok(f.check(1).blockers.some(row => row.code === 'stale-baseline-binding'));
  writeFileSync(f.baselinePath, baselineBytes);
  f.writeLatest({ ...f.run(baselineBytes, f.passing), planSha256: '0'.repeat(64) });
  assert.ok(f.check(1).blockers.some(row => row.code === 'stale-current-binding'));
});

test('rejects duplicate JSON keys, declaration IDs, and receipt decision IDs', t => {
  const f = fixture(t);
  const latest = json(f.run(candidateBytes, f.passing));
  writeFileSync(f.latestPath, latest.replace('"result": "pass"', '"result": "fail", "res\\u0075lt": "pass"'));
  assert.match(f.check(2).error, /without duplicate keys/);
  const run = f.run(candidateBytes, { keyboard: 'pass' });
  run.receipts.push(run.receipts[0]);
  f.writeLatest(run);
  assert.match(f.check(2).error, /duplicate receipt ID/);
  const duplicatePlan = json({ ...f.plan, required: [...checks, { ...checks[0], locator: 'HTML #other' }] });
  writeFileSync(f.planPath, duplicatePlan);
  assert.match(f.check(2, { planPin: sha(duplicatePlan) }).error, /Duplicate required check ID/);
  const noManual = json({ ...f.plan, required: checks.filter(row => row.method === 'automated') });
  writeFileSync(f.planPath, noManual);
  assert.match(f.check(2, { planPin: sha(noManual) }).error, /required manual and automated/);
});

test('rejects changed retained records and missing or oversized inputs', t => {
  const f = fixture(t);
  writeFileSync(f.planPath, json({ ...f.plan, scope: 'Altered scope' }));
  assert.match(f.check(2).error, /Retained plan digest mismatch/);
  writeFileSync(f.planPath, f.planBytes);
  writeFileSync(f.latestPath, Buffer.alloc(65_537));
  assert.match(f.check(2).error, /Current receipts: expected a readable, bounded/);
  f.writeLatest(f.run(candidateBytes, f.passing));
  assert.match(f.check(2, { candidate: join(f.dir, 'missing.bin') }).error, /Candidate artifact/);
  writeFileSync(f.candidatePath, Buffer.alloc(8 * 1024 * 1024 + 1));
  assert.match(f.check(2).error, /Candidate artifact/);
  writeFileSync(f.previousPath, json(f.run(baselineBytes, f.passing)));
  assert.match(f.check(2).error, /Retained baseline receipt digest mismatch/);
});

test('does not follow an artifact symlink', t => {
  const f = fixture(t);
  const link = join(f.dir, 'linked.bin');
  try { symlinkSync(f.candidatePath, link, 'file'); } catch (error) {
    if (error.code !== 'EPERM' && error.code !== 'EACCES' && error.code !== 'ENOSYS') throw error;
    t.skip(`Symlink creation unavailable: ${error.code}`);
    return;
  }
  assert.match(f.check(2, { candidate: link }).error, /Candidate artifact/);
});
