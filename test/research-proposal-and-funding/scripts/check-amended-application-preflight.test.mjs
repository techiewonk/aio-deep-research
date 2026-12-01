import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { reviewAmendedApplication } from '../../../skills/research-proposal-and-funding/scripts/check-amended-application-preflight.mjs';

const skill = new URL('../../../skills/research-proposal-and-funding/', import.meta.url);
const asset = new URL('assets/amended-application-preflight.md', skill);
const checker = fileURLToPath(new URL('scripts/check-amended-application-preflight.mjs', skill));
const bytes = readFileSync(asset);
const text = bytes.toString('utf8');
const records = text.split(/\r?\n/).filter(line => line.startsWith('{'));
const sha = record => createHash('sha256').update(record, 'utf8').digest('hex');

function run(args = []) {
  const child = spawnSync(process.execPath, [checker, ...args], { encoding: 'utf8', timeout: 5000 });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}

test('the pinned fictional amendment blocks the retained draft on both exact clause differences', () => {
  const result = run();
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.changes, [
    {
      code: 'page-cap-changed',
      before: { clause: '4.1', pages: 8, text: 'The narrative must not exceed 8 pages.' },
      after: { clause: '4.1', pages: 6, text: 'The narrative must not exceed 6 pages.' },
      observed: { narrativePages: 7, excessPages: 1 },
      blocksDraft: true,
    },
    {
      code: 'declaration-added',
      before: null,
      after: { clause: '4.2', text: 'Declare any donated materials, or state that none were received.' },
      observed: { declaration: null },
      blocksDraft: true,
    },
  ]);
  assert.deepEqual(report.originalCall, { id: 'tile-garden-call', revision: 'v1', sha256: sha(records[0]) });
  assert.deepEqual(report.amendedCall, { id: 'tile-garden-call', revision: 'v2', sha256: sha(records[1]) });
  assert.notEqual(report.originalCall.sha256, report.amendedCall.sha256);
  assert.deepEqual(report.draft, {
    id: 'tile-garden-application', revision: 'v1', sha256: sha(records[2]), status: 'unsent',
  });
  assert.deepEqual(report.previousCheck, {
    id: 'tile-garden-preflight', revision: 'v1', sha256: sha(records[3]), recordedResult: 'passed',
    status: 'stale', reason: 'call-pin-superseded', callSha256: report.originalCall.sha256,
    draftSha256: report.draft.sha256,
  });
  assert.deepEqual(readFileSync(asset), bytes);
});

test('each packet record independently rejects even a meaning-preserving byte change', () => {
  for (const [index, label] of ['originalCall', 'amendedCall', 'draft', 'previousCheck'].entries()) {
    const edited = Buffer.from(text.replace(records[index], `${records[index]} `));
    assert.throws(() => reviewAmendedApplication(edited), new RegExp(`SHA-256 pin mismatch: ${label}`));
  }
});

test('the checker recognizes LF and CRLF as framing, not record bytes', () => {
  const lf = text.replace(/\r\n/g, '\n');
  assert.deepEqual(reviewAmendedApplication(Buffer.from(lf)),
    reviewAmendedApplication(Buffer.from(lf.replace(/\n/g, '\r\n'))));
});

test('missing, duplicate, oversized or malformed input does not yield a preflight report', () => {
  const missing = text.split(/\r?\n/).filter(line => line !== records[2]).join('\n');
  const duplicateBlock = Buffer.from(text + '\n```jsonl amended-application-preflight\n');
  assert.throws(() => reviewAmendedApplication(Buffer.from(missing)), /Expected four packet records/);
  assert.throws(() => reviewAmendedApplication(duplicateBlock), /Expected one packet block/);
  assert.throws(() => reviewAmendedApplication(Buffer.from(text.replace(records[0], `${records[0]}\n${records[0]}`))),
    /Expected four packet records/);
  assert.throws(() => reviewAmendedApplication(Buffer.alloc(8 * 1024 + 1)), /at most 8 KiB/);
  assert.throws(() => reviewAmendedApplication(Buffer.concat([bytes, Buffer.from([0xff])])), { code: 'ERR_ENCODING_INVALID_ENCODED_DATA' });
  const result = run(['unexpected-input']);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /only its bundled packet/);
});
