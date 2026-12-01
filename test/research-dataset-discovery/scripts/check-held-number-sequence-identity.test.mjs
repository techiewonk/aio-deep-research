import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { openHeldNumberSequences } from '../../../skills/research-dataset-discovery/scripts/check-held-number-sequence-identity.mjs';

const fixture = new URL('../../../skills/research-dataset-discovery/assets/held-number-sequence-identity.md', import.meta.url);
const sha256 = 'ef4a24648e7cad4cb3c0c5c2addbb7316402838e50fcf61688892293883481c0';
const prefix = [1, 2, 4];
const a = { accession: 'FICT-NUM-A', offset: 0 };
const b = { accession: 'FICT-NUM-B', offset: 3 };
const identityOf = ({ accession, offset }) => ({ accession, offset });

function fixtureBytes() {
  const blocks = [...readFileSync(fixture, 'latin1').matchAll(/^```json\r?\n([^\r\n]+)\r?\n```\r?$/gm)];
  assert.equal(blocks.length, 1);
  return Buffer.from(blocks[0][1], 'latin1');
}

const open = () => openHeldNumberSequences(fixtureBytes());

test('shared integer prefix retains both accession/offset pairs and distinct continuations', () => {
  const result = open().identify(prefix);
  assert.equal(result.status, 'unresolved');
  assert.equal(result.selected, null);
  assert.deepEqual(result.candidates.map(identityOf), [a, b]);
  assert.deepEqual(result.candidates.map(entry => entry.terms.slice(prefix.length)), [[9, 21], [6, 13]]);
});

test('only an exact accession and offset on the same prefix candidate verify identity', () => {
  const snapshot = open();
  for (const identity of [{ accession: a.accession }, { offset: b.offset },
    { accession: a.accession, offset: b.offset }, { accession: b.accession, offset: a.offset },
    { accession: b.accession, offset: '3' }, { accession: 'FICT-NUM-C', offset: 3 }]) {
    const unresolved = snapshot.identify(prefix, identity);
    assert.equal(unresolved.status, 'unresolved');
    assert.equal(unresolved.selected, null);
    assert.deepEqual(unresolved.candidates.map(identityOf), [a, b]);
  }
  assert.deepEqual(identityOf(snapshot.identify(prefix, a).selected), a);
  const longerPrefix = [...prefix, 9];
  const narrowed = snapshot.identify(longerPrefix, b);
  assert.equal(narrowed.status, 'unresolved');
  assert.deepEqual(narrowed.candidates.map(identityOf), [a]);
  assert.equal(narrowed.selected, null);
  assert.equal(snapshot.identify(longerPrefix).status, 'unresolved');
  assert.deepEqual(snapshot.identify([4], a), { status: 'no-match', candidates: [], selected: null });
});

test('verified choice retains a typed relation to the other candidate without merging records', () => {
  const snapshot = open();
  const held = snapshot.identify(prefix);
  const verified = snapshot.identify(prefix, b);
  assert.equal(verified.status, 'verified');
  assert.deepEqual(identityOf(verified.selected), b);
  assert.deepEqual(verified.candidates, held.candidates);
  assert.deepEqual(verified.selected.related, [{ type: 'related-sequence', accession: a.accession }]);
  const related = verified.candidates.find(entry => entry.accession === verified.selected.related[0].accession);
  assert.deepEqual(identityOf(related), a);
  assert.notEqual(related, verified.selected);
  assert.throws(() => { verified.selected.related[0].accession = b.accession; }, TypeError);
});

test('exact fixture bytes are pinned and input bounds reject invalid values', () => {
  const bytes = fixtureBytes();
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
  assert.equal(openHeldNumberSequences(bytes).sha256, sha256);
  const reformatted = Buffer.from(JSON.stringify(JSON.parse(bytes), null, 2));
  assert.deepEqual(JSON.parse(reformatted), JSON.parse(bytes));
  assert.throws(() => openHeldNumberSequences(reformatted), /SHA-256 mismatch/);
  const changed = Buffer.from(bytes);
  changed[changed.indexOf('9')] = '8'.charCodeAt(0);
  assert.equal(changed.length, bytes.length);
  assert.throws(() => openHeldNumberSequences(changed), /SHA-256 mismatch/);
  for (const invalid of [Buffer.alloc(0), Buffer.alloc(1025), bytes.toString()]) {
    assert.throws(() => openHeldNumberSequences(invalid), /fixture bytes/);
  }
  const snapshot = open();
  for (const invalid of [[], [1, 2, '4'], Array(3), [1, 2, 4.1], [1, 2, 4, 9, 21, 42]]) {
    assert.throws(() => snapshot.identify(invalid), TypeError);
  }
});
