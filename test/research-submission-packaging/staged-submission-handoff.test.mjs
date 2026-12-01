import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = new URL('../../skills/research-submission-packaging/scripts/', import.meta.url);
const receiptChecker = fileURLToPath(new URL('check-submission-receipts.mjs', scripts));
const stageChecker = fileURLToPath(new URL('check-staged-submission.mjs', scripts));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

const rules = [
  { id: 'manuscript', name: 'note.txt', requiredLine: 'Article type: Synthetic research note' },
  { id: 'supplement', name: 'counts.txt', requiredLine: 'Supplement A: Toy card counts' },
  { id: 'declaration', name: 'declaration.txt', requiredLine: 'Data availability: Invented examples only' },
];
const originalDeclaration = `${rules[2].requiredLine}\nCard labels: A, B.\n`;
const changedDeclaration = originalDeclaration.replace('A, B', 'A, C');
const correctedDeclaration = originalDeclaration.replace('Card labels:', 'Synthetic card labels:');

function packageFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'aio-r37-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const stage = join(root, 'stage');
  mkdirSync(stage);
  const manifestPath = join(root, 'manifest.json');
  const checklistPath = join(root, 'checklist.json');
  const worklistPath = join(root, 'worklist.json');
  const receiptPath = join(root, 'retained-receipt.json');
  const staged = name => join(stage, name);
  writeFileSync(staged('note.txt'), `${rules[0].requiredLine}\nTwo invented cards, A and B, each appear once (Supplement A).\n`);
  writeFileSync(staged('counts.txt'), `${rules[1].requiredLine}\nLabel,Count\nA,1\nB,1\n`);
  writeFileSync(staged('declaration.txt'), originalDeclaration);
  const checklist = { schemaVersion: 1, kind: 'venue-submission-checklist', venueId: 'fictional-index-notes', rules };
  writeFileSync(checklistPath, encode(checklist));

  function freeze(serialize = encode) {
    const manifest = {
      schemaVersion: 1, kind: 'submission-figure-manifest', figures: [],
      files: rules.map(({ id, name }) => ({ role: id, name, sha256: sha256(readFileSync(staged(name))) })),
    };
    writeFileSync(manifestPath, serialize(manifest));
    return manifest;
  }

  function review(required = rules, keepReceipt = true) {
    const candidateSha256 = sha256(readFileSync(manifestPath));
    const checklistSha256 = sha256(readFileSync(checklistPath));
    const receipts = required.map(({ id, name, requiredLine }) => {
      const bytes = readFileSync(staged(name));
      const lineFound = bytes.toString('utf8').split(/\r?\n/).includes(requiredLine);
      const evidence = { id, candidateSha256, checklistSha256, name, fileSha256: sha256(bytes), requiredLine, lineFound };
      return { id, candidateSha256, checklistSha256, result: lineFound ? 'passed' : 'failed', evidenceSha256: sha256(encode(evidence)) };
    });
    const worklist = encode({
      schemaVersion: 1, kind: 'submission-review-worklist', candidateSha256, checklistSha256,
      required: required.map(({ id }) => id), receipts,
    });
    writeFileSync(worklistPath, worklist);
    const run = spawnSync(process.execPath, [receiptChecker], { input: worklist, timeout: 10_000 });
    assert.ifError(run.error);
    assert.equal(run.status, 0, run.stderr.toString());
    assert.equal(JSON.parse(run.stdout).status, 'required-receipts-current');
    if (keepReceipt) writeFileSync(receiptPath, run.stdout);
    return { bytes: run.stdout, receiptSha256: sha256(run.stdout), candidateSha256, checklistSha256 };
  }

  function verify(receiptSha256) {
    const run = spawnSync(process.execPath, [stageChecker, stage, manifestPath, checklistPath, worklistPath, receiptPath, receiptSha256],
      { encoding: 'utf8', timeout: 15_000 });
    assert.ifError(run.error);
    assert.equal(run.signal, null);
    const result = JSON.parse(run.stdout);
    assert.equal(result.status, run.status === 0 ? 'checked-pending-owner-authorization' : 'blocked');
    assert.match(result.limits, /owner authorization\. Does not submit\./);
    return { code: run.status, result };
  }

  return { staged, checklist, checklistPath, receiptPath, freeze, review, verify };
}

function blocked(fixture, hash, reason) {
  const { code, result } = fixture.verify(hash);
  assert.equal(code, 1);
  assert.match(result.reason, reason);
}

test('staged declaration changes block a retained review; a newly reviewed correction stays pending owner authorization', t => {
  const fixture = packageFixture(t);
  fixture.freeze();
  const previous = fixture.review();
  assert.equal(fixture.verify(previous.receiptSha256).code, 0);

  assert.equal(Buffer.byteLength(originalDeclaration), Buffer.byteLength(changedDeclaration));
  writeFileSync(fixture.staged('declaration.txt'), changedDeclaration);
  blocked(fixture, previous.receiptSha256, /declaration: staged bytes differ/);

  writeFileSync(fixture.staged('declaration.txt'), correctedDeclaration);
  const currentManifest = fixture.freeze();
  blocked(fixture, previous.receiptSha256, /receipt does not bind the current candidate/);
  fixture.review(rules, false);
  blocked(fixture, previous.receiptSha256, /differs from the exact retained receipt/);

  const current = fixture.review();
  assert.notEqual(current.candidateSha256, previous.candidateSha256);
  assert.equal(current.checklistSha256, previous.checklistSha256);
  assert.notEqual(current.receiptSha256, previous.receiptSha256);
  const { code, result } = fixture.verify(current.receiptSha256);
  assert.equal(code, 0);
  assert.equal(result.status, 'checked-pending-owner-authorization');
  assert.deepEqual(result.files, currentManifest.files);
  assert.equal(result.candidateSha256, current.candidateSha256);
  assert.equal(result.checklistSha256, current.checklistSha256);
  assert.equal(result.receiptSha256, current.receiptSha256);
});

test('a changed checklist or receipt and a receipt missing a required rule all block', t => {
  const fixture = packageFixture(t);
  fixture.freeze();
  const previous = fixture.review();
  const changedChecklist = { ...fixture.checklist, revision: 'toy-2' };
  writeFileSync(fixture.checklistPath, encode(changedChecklist));
  blocked(fixture, previous.receiptSha256, /receipt does not bind the current venue checklist/);

  const incomplete = fixture.review(rules.slice(0, 2));
  blocked(fixture, incomplete.receiptSha256, /does not cover the exact venue rules/);

  const current = fixture.review();
  const reformatted = Buffer.concat([current.bytes, Buffer.from('\n')]);
  writeFileSync(fixture.receiptPath, reformatted);
  blocked(fixture, current.receiptSha256, /Retained receipt digest mismatch/);
  blocked(fixture, sha256(reformatted), /differs from the exact retained receipt/);
});

test('packet checks independently reject unlisted bytes and an unmet checklist line', t => {
  const fixture = packageFixture(t);
  fixture.freeze();
  const current = fixture.review();
  writeFileSync(fixture.staged('extra.txt'), 'Unreviewed extra.\n');
  blocked(fixture, current.receiptSha256, /unexpected file or non-file/);

  const second = packageFixture(t);
  second.freeze();
  const unmet = rules.map(row => row.id === 'declaration' ? { ...row, requiredLine: 'A different declaration line' } : row);
  writeFileSync(second.checklistPath, encode({ ...second.checklist, rules: unmet }));
  // Deliberately supply a recorded pass for the old line, bound to the new checklist digest.
  const unsupported = second.review();
  blocked(second, unsupported.receiptSha256, /declaration: required venue checklist line is absent/);
});

test('duplicate decision keys fail even with a matching current receipt', t => {
  const duplicate = (value, key, insertion) => encode(value).toString().replace(key, insertion + key);

  const first = packageFixture(t);
  first.freeze(manifest => duplicate(manifest, '"role": "declaration"', String.raw`"role": "manuscript", `));
  const firstReceipt = first.review();
  blocked(first, firstReceipt.receiptSha256, /Manifest: expected generated JSON without duplicate keys/);

  const second = packageFixture(t);
  second.freeze();
  writeFileSync(second.checklistPath, duplicate(second.checklist, '"venueId":', '"venueId": "another-venue", '));
  const secondReceipt = second.review();
  blocked(second, secondReceipt.receiptSha256, /Checklist: expected generated JSON without duplicate keys/);
});
