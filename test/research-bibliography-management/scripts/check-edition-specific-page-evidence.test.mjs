import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { checkEditionSpecificPageEvidence as check } from '../../../skills/research-bibliography-management/scripts/check-edition-specific-page-evidence.mjs';

const editionA = 'synthetic-isbn:9780000000019';
const editionB = 'synthetic-isbn:9780000000026';
const sourceSha256 = 'b248117bf449e88e404477a58517bf141b07447ce0c9d360a58fd620bfbfaddf';
const textSha256 = '828f2f6919dc5b7087942b2a6ddd27b5ad3bb97d94ddd43fe080f796e12e4de2';
const pin = '83995fddf26f281b421105e18e71a5ec838a99e262d525950676412764cafd96';
const request = { editionId: editionA, physicalPage: 7 };
const fixture = {
  schemaVersion: 1,
  workId: 'synthetic-work:cedar',
  editions: [
    { editionId: editionA, access: { kind: 'local-full-text', sourceSha256 } },
    { editionId: editionB, access: { kind: 'analog-holding', holdingId: 'synthetic-holding:stacks-b' } },
  ],
  pageReport: { editionId: editionA, sourceSha256, physicalPage: 7, printedPageLabel: 'iii', textSha256 },
};
const encode = value => Buffer.from(JSON.stringify(value), 'utf8');
const bytes = encode(fixture);

// Repin deliberate mutations to exercise validation *after* the byte check.
function checkVariant(mutate, selection = request) {
  const variant = structuredClone(fixture);
  mutate(variant);
  const input = encode(variant);
  return check(input, createHash('sha256').update(input).digest('hex'), selection);
}

function assertWithheld(report, status) {
  assert.equal(report.status, status);
  assert.equal(report.pageEvidence, null);
}

test('pins two edition IDs to one work and attaches evidence only to the checked edition', () => {
  assert.deepEqual(check(bytes, pin, request), {
    status: 'recorded', snapshotSha256: pin, workId: 'synthetic-work:cedar', request,
    editions: [
      { ...fixture.editions[0], fullTextStatus: 'retrieved' },
      { ...fixture.editions[1], fullTextStatus: 'not-retrieved' },
    ],
    pageEvidence: { editionId: editionA, sourceSha256, physicalPage: 7, printedPageLabel: 'iii', textSha256 },
  });
});

test('an analog holding is retained but is not a full-text retrieval or page fallback', () => {
  const report = check(bytes, pin, { ...request, editionId: editionB });
  assertWithheld(report, 'edition-not-retrieved');
  assert.deepEqual(report.editions[1], {
    editionId: editionB, access: { kind: 'analog-holding', holdingId: 'synthetic-holding:stacks-b' },
    fullTextStatus: 'not-retrieved',
  });
});

test('even matching source hash and page number do not transfer evidence across editions', () => {
  const report = checkVariant(value => {
    value.editions[1].access = { kind: 'local-full-text', sourceSha256 };
  }, { ...request, editionId: editionB });
  assertWithheld(report, 'page-edition-mismatch');
  assert.equal(report.editions[1].fullTextStatus, 'retrieved');
});

test('a page report with a different source digest is withheld despite matching edition ID', () => {
  const report = checkVariant(value => { value.pageReport.sourceSha256 = '1'.repeat(64); });
  assertWithheld(report, 'page-source-mismatch');
  assert.equal(report.editions[0].fullTextStatus, 'retrieved');
});

test('a different physical page of the checked edition is not verified', () => {
  assertWithheld(check(bytes, pin, { ...request, physicalPage: 3 }), 'page-not-checked');
});

test('an unlisted edition does not resolve to another edition of the work', () => {
  assertWithheld(check(bytes, pin, { ...request, editionId: 'synthetic-isbn:9780000000033' }), 'edition-not-listed');
});

test('the pin rejects a byte change even if it leaves the decoded JSON equivalent', () => {
  assert.throws(() => check(Buffer.concat([bytes, Buffer.from('\n')]), pin, request), /SHA-256 mismatch/);
});

test('duplicate edition IDs are invalid even under a matching pin', () => {
  assert.throws(() => checkVariant(value => { value.editions[1].editionId = editionA; }), /distinct synthetic editions/);
});

test('a body field is rejected by the metadata-only contract', () => {
  assert.throws(() => checkVariant(value => { value.pageReport.text = 'synthetic payload'; }), /Invalid synthetic page report/);
});

test('oversized evidence is rejected before hashing or parsing', () => {
  assert.throws(() => check(Buffer.alloc(4097), pin, request), /1–4096 snapshot bytes/);
});
