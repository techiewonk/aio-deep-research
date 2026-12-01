import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-evidence-extraction/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-organizer-limitation-trace.mjs', skill));
const asset = readFileSync(new URL('assets/organizer-limitation-trace.md', skill));
const pin = 'a51ab8bc67a7b3bc89d259277a9ddd5827eba272106481bb758059736b761c8c';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (input, expectedPin = pin) => spawnSync(process.execPath, [checker, expectedPin], { input, encoding: 'utf8', timeout: 5000 });
const encode = record => Buffer.from(`${JSON.stringify(record, null, 2)}\n`);

function fixtureBytes() {
  const opening = Buffer.from('```json\n');
  const start = asset.indexOf(opening);
  assert.notEqual(start, -1);
  const end = asset.indexOf('\n```', start + opening.length);
  assert.ok(end > start);
  const bytes = asset.subarray(start + opening.length, end + 1);
  assert.equal(sha256(bytes), pin);
  assert.ok(asset.includes(`The SHA-256 is \`${pin}\`.`));
  return bytes;
}

function result(input, expectedPin) {
  const proc = run(input, expectedPin);
  assert.ifError(proc.error);
  assert.equal(proc.status, 0, proc.stderr);
  assert.equal(proc.stderr, '');
  return JSON.parse(proc.stdout);
}

function rejected(input, expectedPin, message) {
  const proc = run(input, expectedPin);
  assert.ifError(proc.error);
  assert.equal(proc.status, 1);
  assert.equal(proc.stdout, '');
  assert.match(proc.stderr, message);
}

const mention = (numeral, feature, embodiment, figure, locator) => ({ numeral, feature, embodiment, figure, locator });

test('preserves every numbered drawing mention and leaves both fixture defects unresolved', () => {
  const left = '/embodiments/0/callouts';
  const right = '/embodiments/1/callouts';
  const mentions = [
    mention(10, 'tray base', 'shallow-tray', 'FIG. 1', `${left}/0`),
    mention(18, 'pencil ledge', 'shallow-tray', 'FIG. 1', `${left}/1`),
    mention(10, 'tray base', 'upright-tray', 'FIG. 2', `${right}/0`),
    mention(18, 'note stop', 'upright-tray', 'FIG. 2', `${right}/1`),
  ];
  const literal = (feature, index, ...disclosureLocators) => ({ feature, reviewLocator: `/review/${index}`, disclosureLocators, status: 'literal-mention' });
  assert.deepEqual(result(fixtureBytes()), {
    schemaVersion: 1,
    disclosureId: 'toy-desk-organizer-v1',
    sha256: pin,
    mentions,
    numeralConflicts: [{ numeral: 18, status: 'unresolved', resolutionOwner: 'disclosure-owner', mentions: [mentions[1], mentions[3]] }],
    featureTrace: [
      literal('tray base', 0, `${left}/0`, `${right}/0`),
      literal('pencil ledge', 1, `${left}/1`),
      literal('note stop', 2, `${right}/1`),
      { feature: 'fold-down handle', reviewLocator: '/review/3', disclosureLocators: [], status: 'unresolved',
        reason: 'no-exact-label-in-pinned-legends', inspectedLocators: [left, right], resolutionOwner: 'disclosure-owner' },
    ],
  });
});

test('rejects changed source bytes even when the JSON content is unchanged', () => {
  rejected(Buffer.concat([fixtureBytes(), Buffer.from('\n')]), pin, /SHA-256 mismatch/);
});

test('recomputes the trace from pinned mentions and does not treat similar wording as an exact match', () => {
  const alternate = JSON.parse(fixtureBytes());
  alternate.embodiments[1].callouts[1].numeral = 19;
  alternate.embodiments[1].callouts.push({ numeral: 20, feature: 'fold-down handle pocket' });
  const bytes = encode(alternate);
  const trace = result(bytes, sha256(bytes));
  assert.deepEqual(trace.numeralConflicts, []);
  assert.equal(trace.mentions.at(-1).locator, '/embodiments/1/callouts/2');
  assert.equal(trace.featureTrace.at(-1).status, 'unresolved');
  assert.deepEqual(trace.featureTrace.at(-1).disclosureLocators, []);
});

test('rejects ambiguous callouts, duplicate JSON members, and oversized input', () => {
  const alternate = JSON.parse(fixtureBytes());
  alternate.embodiments[0].callouts.push({ numeral: 18, feature: 'small lip' });
  const duplicateCallout = encode(alternate);
  rejected(duplicateCallout, sha256(duplicateCallout), /duplicate drawing callout/);
  const duplicateMember = Buffer.from(fixtureBytes().toString('utf8').replace('"numeral": 18,', '"numeral": 19,\n          "numeral": 18,'));
  rejected(duplicateMember, sha256(duplicateMember), /Expected canonical organizer JSON/);
  const large = Buffer.alloc(8193, 32);
  rejected(large, sha256(large), /exceeds 8 KiB/);
});
