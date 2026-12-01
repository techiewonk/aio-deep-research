import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const output = 'Opaque render fixture for Lantern Notes, revision two.\n';
const oldOutput = 'Opaque render fixture for Lantern Notes, revision one.\n';
const engine = 'lantern-tex-1.0';
const bibliography = 'lantern-bib-2.1';
const warning = 'warning: Fictional style uses a fallback glyph.';
const accepted = { line: 5, decision: 'accepted', reason: 'Fallback glyph permitted for this fixture.' };

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'recorded-manuscript-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [inputs, manifest, requirements, log, render, review] =
    ['inputs', 'manifest.json', 'requirements.json', 'build.txt', 'render.bin', 'review.json'].map(name => join(dir, name));
  mkdirSync(inputs);
  const files = [
    ['template', 'lantern.cls', '% Fictional Lantern Notes template\n'],
    ['section', 'opening.tex', options.section ?? 'A small lantern marks the way.\n'],
    ['bibliography', 'notes.bib', '% Fictional bibliography placeholder\n'],
    ['asset', 'lantern.txt', 'A sketch of a lantern.\n'],
  ].map(([role, name, bytes]) => {
    writeFileSync(join(inputs, name), bytes);
    return { role, name, sha256: sha(bytes) };
  });
  const manifestBytes = json('manuscript-build-inputs', { files });
  const requirementsBytes = json('manuscript-build-requirements', { venueId: 'lantern-notes', engine, bibliography, maxPages: 8 });
  const manifestSha256 = sha(manifestBytes);
  const requirementsSha256 = sha(requirementsBytes);
  const recordedOutput = options.recordedOutput ?? output;
  const outputSha256 = options.noRecordedOutput ? null : sha(recordedOutput);
  const logBytes = ['recorded-manuscript-log v1', `manifest-sha256 ${options.logManifest ?? manifestSha256}`,
    `engine ${options.engine ?? engine}`, `bibliography ${options.bibliography ?? bibliography}`,
    ...(options.diagnostics ?? [warning]), `exit ${options.exit ?? 0}`,
    outputSha256 ? `output ${outputSha256} ${options.pages ?? 7}` : 'output none', ''].join('\n');
  const logSha256 = sha(logBytes);
  const reviewBytes = json('manuscript-build-review', { manifestSha256, requirementsSha256, logSha256, outputSha256,
    warningDecisions: options.decisions ?? [accepted] });
  const pin = sha(reviewBytes);
  for (const [name, bytes] of [[manifest, manifestBytes], [requirements, requirementsBytes], [log, logBytes],
    [render, options.suppliedOutput ?? recordedOutput], [review, reviewBytes]]) writeFileSync(name, bytes);
  return { inputs, manifest, requirements, log, render, review, logBytes, reviewBytes, pin,
    run: (retainedPin = pin) => spawnSync(process.execPath, [checker, inputs, manifest, requirements, log, render, review, retainedPin],
      { encoding: 'utf8', timeout: 10_000 }) };
}

function result(f, exitCode, retainedPin) {
  const run = f.run(retainedPin);
  assert.equal(run.status, exitCode, run.error?.message ?? `${run.stderr}\n${run.stdout}`);
  assert.notEqual(run.stdout, '', run.stderr);
  return JSON.parse(run.stdout);
}

const codes = receipt => receipt.blockers.map(({ code }) => code);

test('exact pinned local bytes and an accepted warning yield a recorded-build check, not release', t => {
  const f = fixture(t);
  const retainedPin = '99a93cc8ef38d61d9f66b16952600d5a3532e51049fa50238abb7ea775469f10';
  const receipt = result(f, 0, retainedPin);
  assert.equal(receipt.status, 'recorded-build-checks-current');
  assert.deepEqual(receipt.blockers, []);
  assert.deepEqual(receipt.output, { sha256: sha(output), recordedSha256: sha(output),
    status: 'matches-recorded-build', recordedPages: 7, maxPages: 8 });
  assert.deepEqual(receipt.diagnostics, [{ line: 5, kind: 'warning', message: 'Fictional style uses a fallback glyph.',
    review: 'accepted', reason: accepted.reason }]);
  assert.equal(receipt.reviewSha256, f.pin);
  assert.deepEqual([receipt.manifestSha256, receipt.requirementsSha256, receipt.logSha256, receipt.output.sha256, f.pin], [
    '79ccd13eefc546f148267f98b7fc6600170f0be43cb938db11f1f763a84ac1a2',
    'b5e5efece00477c511401b006be86b3c6a00df13682734ba42894d5e83a212d6',
    '3df06afa6ac9390069fce816b948227e0f312167b4b27a0f0a1b77d517a7a0af',
    '5a32c9e6307dbb3fc80e0c34ec5c1b906dfd977451daf1d92a6403d092bc9bd2',
    '99a93cc8ef38d61d9f66b16952600d5a3532e51049fa50238abb7ea775469f10',
  ]);
});

test('a failed build with unresolved keys and old output preserves all the blockers', t => {
  const receipt = result(fixture(t, { exit: 1, noRecordedOutput: true, suppliedOutput: oldOutput, decisions: [], diagnostics: [
    'citation: Missing lantern-note.', 'reference: Missing sketch.', 'error: Build stopped.', warning,
  ] }), 1);
  assert.equal(receipt.status, 'blocked');
  assert.equal(receipt.output.sha256, sha(oldOutput));
  assert.equal(receipt.output.recordedSha256, null);
  assert.deepEqual(codes(receipt), ['build-failed', 'stale-output', 'unresolved-citation', 'unresolved-reference',
    'logged-build-error', 'unreviewed-warning']);
  assert.equal(receipt.diagnostics[3].review, 'unreviewed');
});

test('successful exit cannot clear unresolved keys or rejected warnings', t => {
  const receipt = result(fixture(t, { diagnostics: [warning, 'citation: Missing note.', 'reference: Missing sketch.'],
    decisions: [{ ...accepted, decision: 'rejected' }] }), 1);
  assert.deepEqual(codes(receipt), ['rejected-warning', 'unresolved-citation', 'unresolved-reference']);
});

test('successful exit with a warning lacking a decision is blocked', t => {
  assert.deepEqual(codes(result(fixture(t, { decisions: [] }), 1)), ['unreviewed-warning']);
});

test('unavailable toolchain is distinct from failure; missing output is explicit', t => {
  const f = fixture(t, { exit: 'unavailable', noRecordedOutput: true, diagnostics: [], decisions: [] });
  unlinkSync(f.render);
  assert.deepEqual(codes(result(f, 1)), ['toolchain-unavailable', 'missing-output']);
});

test('current input manifest and exact backend and recorded page cap must reconcile', t => {
  const f = fixture(t, { logManifest: sha('older manifest\n'), bibliography: 'other-bib-1.0', pages: 9 });
  const receipt = result(f, 1);
  assert.deepEqual(codes(receipt), ['stale-build-input-binding', 'backend-mismatch', 'stale-output',
    'recorded-page-limit-exceeded', 'unreviewed-warning']);
  assert.equal(receipt.output.recordedPages, 9);
});

test('missing and changed inputs or earlier output bytes cannot pass', t => {
  const f = fixture(t);
  unlinkSync(join(f.inputs, 'lantern.txt'));
  writeFileSync(join(f.inputs, 'opening.tex'), 'A revised opening.\n');
  assert.deepEqual(result(f, 1).blockers.slice(0, 3), [
    { code: 'changed-input', name: 'opening.tex' }, { code: 'missing-input', name: 'lantern.txt' }, { code: 'stale-output' },
  ]);
  const old = result(fixture(t, { suppliedOutput: oldOutput }), 1);
  assert.deepEqual(codes(old), ['stale-output', 'unreviewed-warning']);
});

test('swapping in a prior render blocks revision two without replacing retained evidence', t => {
  const prior = fixture(t, { section: 'A lantern marks the way.\n', recordedOutput: oldOutput });
  const current = fixture(t);
  const priorReceipt = result(prior, 0);
  const currentReceipt = result(current, 0);
  assert.notEqual(priorReceipt.manifestSha256, currentReceipt.manifestSha256);
  assert.notEqual(priorReceipt.logSha256, currentReceipt.logSha256);
  assert.notEqual(priorReceipt.output.sha256, currentReceipt.output.sha256);
  writeFileSync(current.render, readFileSync(prior.render));
  assert.deepEqual(codes(result(current, 1)), ['stale-output', 'unreviewed-warning']);
  assert.deepEqual(result(prior, 0), priorReceipt);
  assert.equal(readFileSync(current.log, 'utf8'), current.logBytes);
  assert.equal(readFileSync(current.review, 'utf8'), current.reviewBytes);
});

test('changes to the log or venue bytes cannot inherit a retained warning review', t => {
  const f = fixture(t);
  writeFileSync(f.log, f.logBytes.replace('fallback glyph.', 'fallback symbol.'));
  const changedLog = result(f, 1);
  assert.deepEqual(codes(changedLog), ['changed-log', 'stale-output', 'unreviewed-warning']);
  assert.equal(changedLog.diagnostics[0].message, 'Fictional style uses a fallback symbol.');
  writeFileSync(f.log, f.logBytes);
  writeFileSync(f.requirements, json('manuscript-build-requirements', { venueId: 'lantern-notes', engine, bibliography, maxPages: 7 }));
  assert.deepEqual(codes(result(f, 1)), ['stale-requirements-review', 'unreviewed-warning']);
});

test('unmatched and duplicate warning decision keys cannot silently pass', t => {
  const unmatched = fixture(t, { decisions: [accepted, { ...accepted, line: 6 }] });
  assert.deepEqual(codes(result(unmatched, 1)), ['unmatched-warning-decision']);
  const duplicate = fixture(t, { decisions: [accepted, { ...accepted, decision: 'rejected' }] }).run();
  assert.equal(duplicate.status, 2);
  assert.match(duplicate.stderr, /duplicate warning decision line/);
  const f = fixture(t);
  const duplicateKey = f.reviewBytes.replace('      "line": 5,', '      "line": 9,\n      "l\\u0069ne": 5,');
  writeFileSync(f.review, duplicateKey);
  const wrongPin = f.run();
  assert.equal(wrongPin.status, 2);
  assert.match(wrongPin.stderr, /Retained review digest mismatch/);
  const duplicateJson = f.run(sha(duplicateKey));
  assert.equal(duplicateJson.status, 2);
  assert.match(duplicateJson.stderr, /without duplicate keys/);
});

test('unknown log diagnostics and unsupported venue rules are invalid, not clean', t => {
  const f = fixture(t, { diagnostics: ['unsupported diagnostic'], decisions: [] });
  const badLog = f.run();
  assert.equal(badLog.status, 2);
  assert.match(badLog.stderr, /Unknown diagnostic/);
  const g = fixture(t);
  writeFileSync(g.requirements, json('manuscript-build-requirements', { venueId: 'lantern-notes', engine, bibliography,
    maxPages: 8, requireAnonymity: true }));
  const badProfile = g.run();
  assert.equal(badProfile.status, 2);
  assert.match(badProfile.stderr, /unsupported venue requirements/);
});
