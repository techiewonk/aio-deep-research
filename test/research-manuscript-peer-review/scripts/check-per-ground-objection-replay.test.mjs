import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-manuscript-peer-review/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-per-ground-objection-replay.mjs', skill));
const asset = readFileSync(new URL('assets/per-ground-objection-replay.md', skill), 'utf8');
const examples = [...asset.matchAll(/^```json\r?\n([\s\S]+?)\r?\n```$/gmu)].map(match => match[1]);
assert.equal(examples.length, 2, 'the bundled asset must supply an input and a disposition example');
assert.doesNotMatch(examples[0], /[\r\n]/u, 'the synthetic envelope must occupy one line');
const input = Buffer.from(`${examples[0]}\n`, 'utf8');
const fixtureSha = '8f2d6142b0b016264e5bcb94e36b00e11874226b00828443985182123854bae4';
const argSha = 'e1c54cd50f77cbe7af5c345d1423d0be857f0dcb4b9283753888a310d025d6a8';
const replySha = '5daa48e99395d6485d171f1c3110aad6158c7ef109775502d2d64142f366e507';
const evidenceSha = 'bbec03c154f78d2a9a3c5cdef60c2f9e614186210a57e5c014667577d272058d';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const envelope = () => JSON.parse(input);
const pin = text => ({ text, sha256: sha(text) });
const run = input => {
  const result = spawnSync(process.execPath, [checker], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  return result;
};
const accepted = input => {
  const result = run(input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
};
const rejected = (input, error) => {
  const result = run(input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, error);
};

const conditions = [{ groundId: 'trial-tally', closureCheck: 'Reconcile the table tally against the token ledger.' }];

test('two pinned grounds and one pinned reply retain an unanswered ground and exact conditional disposition', () => {
  assert.equal(sha(input), fixtureSha);
  const receipt = accepted(input);
  assert.deepEqual(receipt, {
    kind: 'per-ground-objection-replay-receipt', schemaVersion: 1, inputSha256: fixtureSha,
    grounds: [
      {
        id: 'counter-reset', argument: 'The toy counter may carry its prior value into the next round.',
        closureCheck: 'Show a zero reading before the next round.', argumentRef: { sha256: argSha, pointer: '/0' },
        status: 'supported', response: {
          reply: 'The log records zero before the next round.', responseRef: { sha256: replySha, pointer: '/0' },
          evidenceRef: { sha256: evidenceSha, line: 1, quote: 'Round 2 start: counter = 0.' },
        },
      },
      {
        id: 'trial-tally', argument: 'The toy table may count the last token twice.',
        closureCheck: conditions[0].closureCheck, argumentRef: { sha256: argSha, pointer: '/1' },
        status: 'unanswered', response: null,
      },
    ],
    disposition: { status: 'conditional', conditions },
  });
  assert.deepEqual(JSON.parse(examples[1]), receipt.disposition);
});

test('reply order does not change ground order or allow support to spill across grounds', () => {
  const packet = envelope();
  const [firstReply] = JSON.parse(packet.response.text);
  const secondReply = { groundId: 'trial-tally', reply: 'The ledger records three tokens, and the tally also reads three.',
    line: 2, quote: 'Ledger and tally: 3 tokens.' };
  packet.evidence = pin('Round 2 start: counter = 0.\nLedger and tally: 3 tokens.\n');
  packet.response = pin(JSON.stringify([secondReply]));
  const partial = accepted(JSON.stringify(packet));
  assert.deepEqual(partial.grounds.map(({ id, status }) => [id, status]), [['counter-reset', 'unanswered'], ['trial-tally', 'supported']]);
  assert.deepEqual(partial.disposition, { status: 'conditional', conditions: [
    { groundId: 'counter-reset', closureCheck: 'Show a zero reading before the next round.' },
  ] });
  packet.response = pin(JSON.stringify([secondReply, firstReply]));
  const complete = accepted(JSON.stringify(packet));
  assert.deepEqual(complete.grounds.map(({ id, status, response }) => [id, status, response.responseRef.pointer]), [
    ['counter-reset', 'supported', '/1'], ['trial-tally', 'supported', '/0'],
  ]);
  assert.deepEqual(complete.disposition, { status: 'supported', conditions: [] });
});

test('rejects exact-byte drift in any pinned document', () => {
  for (const key of ['arguments', 'response', 'evidence']) {
    const packet = envelope();
    packet[key].text += '\n';
    rejected(JSON.stringify(packet), new RegExp(`${key} SHA-256 mismatch`, 'u'));
  }
});

test('fresh pins cannot excuse ambiguous ground links or inaccurate evidence locators', () => {
  const packet = envelope();
  const [reply] = JSON.parse(packet.response.text);
  for (const [rows, error] of [
    [[{ ...reply, groundId: 'other-ground' }], /unknown ground/u],
    [[reply, reply], /duplicate reply/u],
    [[{ ...reply, line: 2 }], /quote does not match/u],
    [[{ ...reply, quote: `${reply.quote} ` }], /quote does not match/u],
  ]) {
    packet.response = pin(JSON.stringify(rows));
    rejected(JSON.stringify(packet), error);
  }
  const [ground] = JSON.parse(packet.arguments.text);
  packet.arguments = pin(JSON.stringify([ground, ground]));
  packet.response = pin('[]');
  rejected(JSON.stringify(packet), /duplicate ground ID/u);
});

test('rejects an envelope above the byte bound before parsing', () => {
  rejected(Buffer.alloc(64 * 1024 + 1, 0x20), /input exceeds 64 KiB/u);
});
