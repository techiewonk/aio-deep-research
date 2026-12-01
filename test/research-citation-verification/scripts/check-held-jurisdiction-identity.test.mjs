import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { openHeldSnapshot } from '../../../skills/research-citation-verification/scripts/check-held-jurisdiction-identity.mjs';

const fixture = new URL('../../../skills/research-citation-verification/assets/held-jurisdiction-identity.md', import.meta.url);
const held = {
  asOf: '2025-03-01',
  sha256: '2ce35bdf04712ff65d138343ee98f6f8487bff9860629e0a23940fe938999f17',
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function originalBytes() {
  // Latin-1 is a lossless byte mapping, not the decoding of the JSON.
  const blocks = [...readFileSync(fixture, 'latin1').matchAll(/^```json\r?\n([\s\S]*?)\r?\n```\r?$/gm)];
  assert.equal(blocks.length, 1);
  return Buffer.from(blocks[0][1], 'latin1');
}

const alder = {
  role: 'majority-opinion', jurisdiction: 'Alder', court: 'Alder Court of Review',
  date: '2025-02-14', locator: '27 Fict. Rep. 61 (Alder Rev. 2025)',
};
const briar = {
  role: 'majority-opinion', jurisdiction: 'Briar', court: 'Briar Court of Review',
  date: '2025-02-14', locator: '27 Fict. Rep. 61 (Briar Rev. 2025)',
};
const docket = {
  role: 'docket-register', jurisdiction: 'Alder', court: 'Alder Court of Review',
  date: '2025-02-12', locator: 'No. AR-25-017, entry 4',
};
const reporterCitation = '27 Fict. Rep. 61';
const caption = 'Marl Finch v. Tern Quay';

test('original acceptance: preserve exact citations, record types, access and dated scope', () => {
  const bytes = originalBytes();
  const snapshot = openHeldSnapshot(bytes, held);
  assert.equal(snapshot.asOf, '2025-03-01');
  assert.equal(JSON.parse(bytes).records.length, 3);
  assert.deepEqual(snapshot.resolve(alder), {
    ...alder, id: 'alder-op-17', caption, reporterCitation, access: 'text-held',
  });
  assert.deepEqual(snapshot.resolve(briar), {
    ...briar, id: 'briar-op-17', caption, reporterCitation, access: 'text-held',
  });
  assert.deepEqual(snapshot.resolve(docket), {
    ...docket, id: 'alder-dk-17', reporterCitation: null, access: 'metadata-only',
    linkedOpinionId: snapshot.resolve(alder).id,
  });
});

test('consolidated acceptance: exact scope disambiguates shared reporter text and linked docket', () => {
  const snapshot = openHeldSnapshot(originalBytes(), held);
  assert.equal(snapshot.resolve(alder).id, 'alder-op-17');
  assert.equal(snapshot.resolve(briar).id, 'briar-op-17');
  assert.equal(snapshot.resolve(docket).linkedOpinionId, 'alder-op-17');
  for (const query of [
    { locator: reporterCitation },
    { ...alder, jurisdiction: briar.jurisdiction },
    { ...alder, court: briar.court },
    { ...alder, locator: briar.locator },
    { ...alder, locator: '27 Fict. Rep. 61 (Alder Rev. 2025) ' },
    { ...alder, role: docket.role },
    { ...alder, date: docket.date },
    { ...docket, jurisdiction: briar.jurisdiction, court: briar.court },
  ]) {
    assert.equal(snapshot.resolve(query), null, JSON.stringify(query));
  }
});

test('consolidated acceptance: exact original bytes and date are checked before use', () => {
  const bytes = originalBytes();
  assert.equal(openHeldSnapshot(bytes, held).sha256, held.sha256);
  const reformatted = Buffer.from(JSON.stringify(JSON.parse(bytes), null, 2));
  assert.deepEqual(JSON.parse(bytes), JSON.parse(reformatted));
  assert.throws(() => openHeldSnapshot(reformatted, held), /SHA-256 mismatch/);
  assert.throws(() => openHeldSnapshot(bytes, { ...held, asOf: '2025-03-02' }), /Invalid snapshot date/);
  const oversized = Buffer.alloc(4097, 0x20);
  assert.throws(() => openHeldSnapshot(oversized, { ...held, sha256: digest(oversized) }), /1–4096/);
});

test('consolidated acceptance: even separately pinned invalid fixtures fail closed', () => {
  // These are independent negative fixtures, not replacement pins for the held snapshot.
  function openChanged(change) {
    const data = JSON.parse(originalBytes());
    change(data.records);
    const bytes = Buffer.from(JSON.stringify(data));
    return openHeldSnapshot(bytes, { ...held, sha256: digest(bytes) });
  }
  assert.throws(() => openChanged(records => { records[2].linkedOpinionId = 'briar-op-17'; }), /same scope/);
  assert.throws(() => openChanged(records => { records[2].linkedOpinionId = 'alder-dk-17'; }), /same scope/);
  assert.throws(() => openChanged(records => { records[2].linkedOpinionId = 'absent'; }), /same scope/);
  assert.throws(() => openChanged(records => { records.push({ ...records[0], id: 'other' }); }), /Ambiguous scoped identity/);
  assert.throws(() => openChanged(records => { records[0].date = '2025-03-02'; }), /Invalid or duplicate record/);
});
