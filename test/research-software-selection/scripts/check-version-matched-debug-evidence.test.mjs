import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkVersionMatchedDebugEvidence as check } from '../../../skills/research-software-selection/scripts/check-version-matched-debug-evidence.mjs';

// Original criterion: each offline log case must reject the wrong version
// and preserve the matching result and both locators.
const originals = [
  {
    label: 'signed offset does not become its absolute value',
    tool: 'toy-offset', version: '3.0.2', oldVersion: '3.0.1',
    platform: 'windows-x64', input: 'reading=3; zero=8', expected: '-5',
    notes: ['offset not recognized; use unsigned offset', 'offset not recognized; preserve the sign'],
    receiptLog: ['signed offset fixture', '-5'],
  },
  {
    label: 'count includes only nonblank rows',
    tool: 'toy-count', version: '4.1.0', oldVersion: '4.0.9',
    platform: 'linux-arm64', input: 'red | blank | blue', expected: '2',
    notes: ['row layout not recognized; count every row', 'row layout not recognized; skip blank rows'],
    receiptLog: ['nonblank row fixture', '2'],
  },
];

for (const example of originals) {
  test(`original: ${example.label}`, () => {
    const target = {
      tool: example.tool, version: example.version,
      revision: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', platform: example.platform,
    };
    const fixture = { id: 'known-answer', input: example.input, expected: example.expected };
    const stale = { ...target, version: example.oldVersion, revision: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' };
    const [rejected, retained] = check({
      target, fixture,
      notes: [
        { pin: stale, authority: 'official', locator: 'notes.log#L1', excerpt: example.notes[0] },
        { pin: target, authority: 'community', locator: 'notes.log#L2', excerpt: example.notes[1] },
      ],
      receipt: {
        pin: target, fixtureId: 'known-answer', input: example.input,
        noteLocator: 'notes.log#L2', observed: example.receiptLog[1], locator: 'receipt.log#L2',
      },
    });
    assert.equal(rejected.decision, 'reject');
    assert.ok(rejected.mismatchedFields.includes('version'));
    assert.equal(rejected.proof, null);
    assert.equal(retained.decision, 'retain');
    assert.deepEqual(retained.sourcePin, target);
    assert.equal(retained.noteLocator, 'notes.log#L2');
    assert.equal(retained.excerpt, example.notes[1]);
    assert.equal(retained.compatibility, 'verified-for-fixture');
    assert.deepEqual(retained.proof, {
      fixtureId: 'known-answer', input: example.input,
      expected: example.expected, observed: example.expected, locator: 'receipt.log#L2',
    });
  });
}

// Consolidated criterion: use a separate fixture, from the shipped example.
const asset = readFileSync(new URL(
  '../../../skills/research-software-selection/assets/version-matched-debug-evidence.md', import.meta.url,
), 'utf8');
const documented = JSON.parse(asset.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);

test('consolidated: reject obsolete workaround and retain the exact lead before proof', () => {
  const [rejected, retained] = check({ ...documented, receipt: undefined });
  assert.deepEqual(
    [rejected.authority, rejected.relevance, rejected.decision, rejected.compatibility],
    ['official', 'mismatched', 'reject', 'unverified'],
  );
  assert.deepEqual(rejected.mismatchedFields, ['version', 'revision']);
  assert.deepEqual(
    [retained.authority, retained.relevance, retained.decision, retained.compatibility, retained.noteLocator, retained.proof],
    ['community', 'exact', 'retain', 'unverified', 'community-notes.log#L12', null],
  );
});

test('consolidated: exact local receipt changes only the referenced note', () => {
  const secondLead = { ...documented.notes[1], locator: 'later-note.log#L1' };
  const [rejected, matched, unrelated] = check({ ...documented, notes: [...documented.notes, secondLead] });
  assert.equal(rejected.compatibility, 'unverified');
  assert.equal(matched.compatibility, 'verified-for-fixture');
  assert.equal(matched.noteLocator, 'community-notes.log#L12');
  assert.deepEqual(matched.proof, {
    fixtureId: 'signed-difference', input: 'candidate=2; baseline=5', expected: '-3', observed: '-3', locator: 'toy-fixture.log#L3',
  });
  assert.equal(unrelated.compatibility, 'unverified');
  assert.equal(unrelated.proof, null);
});

const { receipt } = documented;
for (const [name, patch] of Object.entries({
  'wrong tool': { pin: { ...receipt.pin, tool: 'toy-other' } },
  'wrong platform': { pin: { ...receipt.pin, platform: 'windows-x64' } },
  'wrong revision at the same version': { pin: { ...receipt.pin, revision: '2222222222222222222222222222222222222222' } },
  'wrong version': { pin: { ...receipt.pin, version: '2.0.9' } },
  'wrong fixture': { fixtureId: 'other-case' },
  'wrong input': { input: 'candidate=5; baseline=2' },
  'wrong answer': { observed: '3' },
  'non-exact answer': { observed: '-3\n' },
  'missing proof locator': { locator: undefined },
  'source locator reused as proof': { locator: receipt.noteLocator },
  'receipt attached to rejected note': { noteLocator: 'official-notes.log#L7' },
})) {
  test(`consolidated: withhold verification for ${name}`, () => {
    const [rejected, retained] = check({ ...documented, receipt: { ...receipt, ...patch } });
    assert.equal(rejected.compatibility, 'unverified');
    assert.equal(retained.decision, 'retain');
    assert.equal(retained.compatibility, 'unverified');
    assert.equal(retained.proof, null);
  });
}

test('consolidated: a floating target version is not an exact pin', () => {
  assert.throws(() => check({ ...documented, target: { ...documented.target, version: '^2.1.0' } }), TypeError);
});
