import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-question-framing/scripts/check-question-handoff.mjs', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const source = (id, syntheticContents) => ({ id, sha256: sha256(syntheticContents) });
const plainBytes = record => Buffer.from(JSON.stringify(record));

const initial = {
  schemaVersion: 1,
  question: {
    text: 'Did the blue reminder sign cause more locker returns on time?',
    claimKind: 'causal',
    unit: 'One scheduled locker return',
    scope: 'East kiosk records for synthetic week 1; exclude canceled bookings.',
  },
  recordedDesign: {
    kind: 'descriptive',
    source: source('design-note', 'Tabulate return status only; no comparison condition is recorded.'),
  },
  sources: [
    source('kiosk-log', 'return,day,status\n1,1,on-time\n2,1,late\n'),
    source('status-guide', 'on-time: returned by the scheduled deadline'),
  ],
};
const corrected = {
  ...initial,
  question: {
    ...initial.question,
    text: 'What share of scheduled locker returns were classified as "on time"?',
    claimKind: 'descriptive',
  },
};

function run(bytes, expected = sha256(bytes)) {
  const result = spawnSync(process.execPath, [script, expected], { input: bytes, encoding: 'utf8', timeout: 5000 });
  if (result.error) throw result.error;
  return result;
}

function receipt(record) {
  const bytes = plainBytes(record);
  const result = run(bytes);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const output = JSON.parse(result.stdout);
  assert.equal(output.inputSha256, sha256(bytes));
  assert.equal(output.designValidated, false);
  assert.equal(output.executionApproved, false);
  return output;
}

function rejects(bytes, pattern, expected) {
  const result = run(bytes, expected);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, pattern);
}

test('holds a causal question and sends only the frozen descriptive correction to protocol review', () => {
  const hold = receipt(initial);
  assert.equal(hold.status, 'held-for-reframing');
  assert.equal(hold.nextPhase, 'R04');
  assert.equal(hold.reason, 'causal-question-descriptive-design');
  assert.equal(hold.handoff, null);

  const onward = receipt(corrected);
  assert.equal(onward.status, 'for-protocol-review');
  assert.equal(onward.reason, null);
  assert.equal(onward.nextPhase, 'R20');
  assert.notEqual(onward.inputSha256, hold.inputSha256);
  assert.deepEqual(onward.handoff, {
    question: corrected.question,
    recordedDesign: initial.recordedDesign,
    sources: initial.sources,
  });
  assert.equal(onward.handoff.question.unit, initial.question.unit);
  assert.equal(onward.handoff.question.scope, initial.question.scope);
});

test('does not reuse a frozen receipt after a question, unit, scope or source revision changes', () => {
  const digest = sha256(plainBytes(corrected));
  for (const change of [
    { question: { ...corrected.question, text: `${corrected.question.text} By day?` } },
    { question: { ...corrected.question, unit: 'One day' } },
    { question: { ...corrected.question, scope: 'Both kiosks' } },
    { sources: [source('kiosk-log', 'different frozen bytes'), corrected.sources[1]] },
    { recordedDesign: { ...corrected.recordedDesign, source: source('design-note', 'changed design note') } },
  ]) {
    rejects(plainBytes({ ...corrected, ...change }), /SHA-256 mismatch/, digest);
  }
});

test('rejects duplicate decision and nested source keys, including escaped equivalents', () => {
  const json = plainBytes(corrected).toString('utf8');
  rejects(`{"schemaVersion":1,${json.slice(1)}`, /duplicate JSON key/);
  rejects(json.replace('"claimKind":"descriptive"', '"claimKind":"causal","claim\\u004bind":"descriptive"'), /duplicate JSON key/);
  rejects(json.replace('"id":"kiosk-log"', '"id":"other-log","\\u0069d":"kiosk-log"'), /duplicate JSON key/);
});

test('fails closed on missing scope, ambiguous sources and unsupported design declarations', () => {
  rejects(plainBytes({ ...corrected, question: { ...corrected.question, scope: ' ' } }), /scope must be nonblank/);
  rejects(plainBytes({ ...corrected, sources: [] }), /evidence source revisions/);
  rejects(plainBytes({ ...corrected, sources: [{ ...corrected.sources[0], sha256: 'latest' }] }), /specific SHA-256/);
  rejects(plainBytes({ ...corrected, sources: [corrected.recordedDesign.source] }), /unique/);
  rejects(plainBytes({ ...corrected, recordedDesign: { ...corrected.recordedDesign, kind: 'unknown' } }), /recorded descriptive design/);
});

test('rejects malformed, invalid UTF-8, oversized and overnested inputs', () => {
  rejects('{"schemaVersion":1,}', /valid JSON/);
  rejects(Buffer.from([0xff]), /utf-8/i);
  rejects(` ${' '.repeat(32768)}`, /exceeds 32 KiB/);
  rejects(`${'['.repeat(17)}0${']'.repeat(17)}`, /nesting limit/);
});
