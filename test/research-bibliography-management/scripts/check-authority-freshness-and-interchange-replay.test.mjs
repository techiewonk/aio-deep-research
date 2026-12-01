import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { replayAuthority, reviewExportFreshness, reviewInterchangeParticles, recordStaticDraftCitations } from '../../../skills/research-bibliography-management/scripts/check-authority-freshness-and-interchange-replay.mjs';

const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const held = value => Buffer.from(`${JSON.stringify(value)}\n`);
const candidate = (id, ...evidence) => ({ id, evidence });
const decision = (id, evidence, record) => ({ id, evidence, record });
const claim = (kind, subject, raw, candidates, decision = null, month = null) => ({ kind, subject, raw, month, candidates, decision });
const first = 'fixture:author-one';
const second = 'fixture:author-two';
const university = 'fixture-ror:lantern-university';
const hospital = 'fixture-ror:lantern-hospital';
const orcid = 'fixture-orcid:0000-0000-0000-001X';
const work = 'fixture:overlap';
const people = (nameOne = 'Işıl Güneş', nameTwo = nameOne) => [{ id: first, name: nameOne }, { id: second, name: nameTwo }];
const authority = (claims, persons = []) => {
  const bytes = held({ schemaVersion: 1, persons, claims });
  return replayAuthority(bytes, pin(bytes));
};
const organizations = () => [
  claim('organization', 'fixture:raw-university', 'Lantern University', [candidate(university, 'fixture:org#parent')], decision(university, 'fixture:org#parent', 'fixture:decision#parent')),
  claim('organization', 'fixture:raw-hospital', 'Lantern University Hospital', [candidate(hospital, 'fixture:org#hospital')], decision(hospital, 'fixture:org#hospital', 'fixture:decision#hospital')),
  claim('organization', 'fixture:raw-lu', 'LU', [candidate(university), candidate(hospital)]),
];
const organizationOutcome = ({ observations }) => observations.map(({ decision, status }) => [decision?.id ?? null, status]);

test('F1 ROR original preserves raw affiliations and requires an exact evidence-backed recorded mapping', () => {
  const rows = organizations();
  const report = authority(rows);
  assert.deepEqual(report.observations.map(({ raw, candidates }) => [raw, candidates]), rows.map(row => [row.raw, row.candidates]));
  assert.deepEqual(organizationOutcome(report), [[university, 'recorded-match'], [hospital, 'recorded-match'], [null, 'unresolved']]);
  rows[2].decision = decision(hospital, 'fixture:org#hospital', 'fixture:decision#abbreviation');
  assert.throws(() => authority(rows), /exact, evidenced candidate/);
});

test('F1 ROR consolidated exports no identity decision for the ambiguous abbreviation', () => {
  assert.deepEqual(organizationOutcome(authority(organizations().reverse())), [[null, 'unresolved'], [hospital, 'recorded-match'], [university, 'recorded-match']]);
});

test('F1 ORCID original keeps similar authors separate and only replays the attested match with its evidence', () => {
  const authors = people('Işıl Güneş', 'Isil Güneş');
  const evidence = 'fixture:attestation#profile';
  const report = authority([
    claim('orcid', first, authors[0].name, [candidate(orcid, evidence)], decision(orcid, evidence, 'fixture:decision#orcid')),
    claim('orcid', second, authors[1].name, [candidate(orcid)]),
  ], authors);
  assert.deepEqual(report.persons, authors);
  assert.deepEqual(report.observations.map(row => [row.subject, row.status, row.candidates[0].evidence, row.decision?.record]), [
    [first, 'recorded-match', [evidence], 'fixture:decision#orcid'], [second, 'unresolved', [], undefined],
  ]);
});

test('F1 ORCID consolidated separately distinguishes parent, hospital and abbreviation within the same snapshot', () => {
  const report = authority([...organizations(), claim('orcid', first, 'Işıl Güneş', [candidate(orcid)])], people());
  assert.deepEqual(organizationOutcome(report), [[university, 'recorded-match'], [hospital, 'recorded-match'], [null, 'unresolved'], [null, 'unresolved']]);
});

const conflictingAffiliation = () => claim('affiliation', first, 'Lantern affiliation', [
  candidate(university, 'fixture:held-wikidata#affiliation'), candidate(hospital, 'fixture:held-orcid#affiliation'),
], null, '2024-02');

test('F1 Wikidata original distinguishes a supported link, a dated conflict and an absent work link', () => {
  const report = authority([
    claim('orcid', first, 'Işıl Güneş', [candidate(orcid, 'fixture:held-wikidata#orcid')]),
    conflictingAffiliation(), claim('work', work, 'Indexing quiet libraries', []),
  ], people());
  assert.deepEqual(report.observations.map(row => row.status), ['source-supported', 'conflict', 'absent']);
  assert.deepEqual(report.exportLinks, []);
});

test('F1 Wikidata consolidated preserves both dated claims and exports only exact recorded work bindings', () => {
  const conflict = conflictingAffiliation();
  const report = authority([
    conflict, claim('work', work, 'Indexing quiet libraries', [candidate(first, 'fixture:held-wikidata#work'), candidate(second)]),
    claim('work', 'fixture:distinct', 'Reading room guides', [candidate(second, 'fixture:held-orcid#work')], decision(second, 'fixture:held-orcid#work', 'fixture:decision#work')),
  ], people());
  assert.deepEqual(report.persons, people());
  assert.deepEqual(report.observations[0], { ...conflict, status: 'conflict' });
  assert.deepEqual(report.exportLinks, [{ work: 'fixture:distinct', person: second, evidence: 'fixture:held-orcid#work', record: 'fixture:decision#work' }]);
});

test('F1 Turkish original retains literal homonyms, distinct stable IDs and an unresolved dated affiliation', () => {
  const report = authority([
    claim('affiliation', second, 'Lantern affiliation', [candidate(hospital)], null, '2023-06'),
    claim('work', work, 'Kütüphane dizinleri', [candidate(first), candidate(second)]),
  ], people());
  assert.deepEqual(report.persons, [{ id: first, name: 'Işıl Güneş' }, { id: second, name: 'Işıl Güneş' }]);
  assert.deepEqual(report.observations.map(row => [row.subject, row.month, row.status]), [[second, '2023-06', 'unresolved'], [work, null, 'unresolved']]);
});

test('F1 Turkish consolidated withholds the overlapping title from both stable profiles', () => {
  const report = authority([claim('work', work, 'Kütüphane dizinleri', [candidate(second), candidate(first)])], people().reverse());
  assert.deepEqual(report.observations[0].candidates.map(row => row.id), [second, first]);
  assert.equal(report.observations[0].status, 'unresolved');
  assert.deepEqual(report.exportLinks, []);
});

test('F1 refuses altered pins, duplicate claim scopes and decisions over conflicting claims', () => {
  const bytes = held({ schemaVersion: 1, persons: [], claims: [] });
  assert.throws(() => replayAuthority(bytes, '0'.repeat(64)), /SHA-256 mismatch/);
  const row = conflictingAffiliation();
  assert.throws(() => authority([row, row], people()), /Duplicate authority claim/);
  assert.throws(() => authority([{ ...row, decision: decision(university, 'fixture:held-wikidata#affiliation', 'fixture:decision#affiliation') }], people()), /without conflict/);
  const staff = people();
  assert.throws(() => authority(staff.map(({ id, name }, i) => {
    const ref = `fixture:orcid#row-${i}`;
    return claim('orcid', id, name, [candidate(orcid, ref)], decision(orcid, ref, `fixture:decision#row-${i}`));
  }), staff), /cannot bind multiple/);
});

const item = (name, citationKey) => ({ itemId: `fixture:${name}`, citationKey });
const snapshot = (revision, items, settings = {}, collectionId = 'fixture:reading-list') => held({
  schemaVersion: 1, collectionId, revision, settings: { format: 'bibtex', includeNotes: false, useJournalAbbreviations: false, ...settings }, items,
});
const compare = (a, b) => reviewExportFreshness(a, pin(a), b, pin(b));
const a = item('reading-room', 'Room:25');
const b = item('stacks', 'Stacks:25');
const successor = item('garden-room', 'Room:25');

test('F2 freshness original sees replaced membership with identical keys apart from settings-only drift', () => {
  const exported = snapshot(1, [a, b]);
  const newer = snapshot(2, [successor, b]);
  assert.deepEqual(JSON.parse(exported).items.map(row => row.citationKey), JSON.parse(newer).items.map(row => row.citationKey));
  assert.deepEqual(compare(exported, newer), {
    collectionId: 'fixture:reading-list', exportRevision: 1, currentRevision: 2, exportSha256: pin(exported), currentSha256: pin(newer),
    membershipDrift: true, added: [successor.itemId], removed: [a.itemId], keyChanges: [], settingsDrift: [], keyCollisions: [], reExportPerformed: false,
  });
  const settingsOnly = compare(exported, snapshot(2, [b, a], { includeNotes: true }));
  assert.equal(settingsOnly.membershipDrift, false);
  assert.deepEqual(settingsOnly.settingsDrift, [{ field: 'includeNotes', before: false, after: true }]);
  assert.deepEqual(settingsOnly.keyCollisions, []);
});

test('F2 freshness consolidated distinguishes independent membership, settings and collision findings', () => {
  const exported = snapshot(1, [a, b]);
  const stableKeys = compare(exported, snapshot(2, [successor, b], { format: 'ris' }));
  assert.equal(stableKeys.membershipDrift, true);
  assert.deepEqual(stableKeys.keyChanges, []);
  assert.deepEqual(stableKeys.settingsDrift, [{ field: 'format', before: 'bibtex', after: 'ris' }]);
  assert.deepEqual(stableKeys.keyCollisions, []);
  assert.equal(stableKeys.reExportPerformed, false);
  const duplicate = item('quiet-desk', 'stacks:25');
  const collided = compare(exported, snapshot(3, [successor, b, duplicate], { format: 'ris' }));
  assert.equal(collided.membershipDrift, true);
  assert.deepEqual(collided.keyCollisions, [{ snapshot: 'current', rows: [b, duplicate] }]);
  assert.deepEqual(collided.settingsDrift, stableKeys.settingsDrift);
  assert.equal(collided.reExportPerformed, false);
});

test('F2 collision original reports a repeated key and removal together without an export', () => {
  const extra = item('new-desk', b.citationKey);
  const report = compare(snapshot(7, [a, b]), snapshot(9, [b, extra]));
  assert.equal(report.membershipDrift, true);
  assert.deepEqual(report.removed, [a.itemId]);
  assert.deepEqual(report.added, [extra.itemId]);
  assert.deepEqual(report.keyCollisions, [{ snapshot: 'current', rows: [b, extra] }]);
  assert.equal(report.reExportPerformed, false);
});

test('F2 collision consolidated distinguishes membership with unchanged keys, then a collision and a settings change', () => {
  const baseline = snapshot(7, [b, a]);
  const changed = compare(baseline, snapshot(8, [b, successor], { useJournalAbbreviations: true }));
  assert.equal(changed.membershipDrift, true);
  assert.deepEqual(changed.removed, [a.itemId]);
  assert.deepEqual(changed.keyChanges, []);
  assert.deepEqual(changed.keyCollisions, []);
  assert.deepEqual(changed.settingsDrift, [{ field: 'useJournalAbbreviations', before: false, after: true }]);
  const collided = compare(baseline, snapshot(9, [b, item('garden-room', b.citationKey)]));
  assert.equal(collided.membershipDrift, true);
  assert.equal(collided.keyCollisions.length, 1);
  assert.deepEqual(collided.settingsDrift, []);
  assert.equal(collided.reExportPerformed, false);
});

test('F2 freshness refuses bad pins, unrelated or non-newer snapshots, and duplicate item IDs', () => {
  const exported = snapshot(1, [a, b]);
  const newer = snapshot(2, [a]);
  assert.throws(() => reviewExportFreshness(exported, pin(exported), newer, pin(exported)), /SHA-256 mismatch/);
  assert.throws(() => compare(exported, exported), /newer held snapshot/);
  assert.throws(() => compare(exported, snapshot(2, [a], {}, 'fixture:other')), /same collection/);
  assert.throws(() => compare(exported, snapshot(2, [a, a])), /duplicate collection item ID/);
});

const scripts = new URL('../../../skills/research-bibliography-management/scripts/', import.meta.url);
const run = (name, args, status = 0) => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(name, scripts)), ...args], { timeout: 15_000 });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr.toString());
  assert.equal(result.stderr.length, 0);
  return result.stdout;
};
const fileFixture = t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-bundle-2f4c-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (name, bytes) => {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    return path;
  };
};
const title = 'Échos de la Bibliothèque';
const worklist = () => ({ schemaVersion: 1, records: [
  ['reading-room', a.citationKey, title], ['stacks', b.citationKey, 'A Guide to the Stacks'],
].map(([id, key, title], i) => ({ id, title, year: 2025, version: 'fixture edition', bibtex: {
  key, type: 'misc', authors: [{ family: i ? 'Orvale' : 'Vesper', given: i ? 'Lina' : 'Miro' }],
  provenance: Object.fromEntries(['title', 'year', 'version', 'author'].map(field => [field,
    { sourceSha256: pin(`fixture ${id}`), locator: `fixture ${field}` }])),
} })) });
const keyMap = [a, b].map(({ itemId, citationKey }) => {
  const id = itemId.replace('fixture:', '');
  return { keptId: id, citationKey, sourceIds: [id] };
});

function roundTrip(format, put, bytes, path) {
  const script = `export-reviewed-${format}.mjs`;
  const exportArgs = format === 'bibtex' ? [path] : [path, pin(bytes)];
  const draft = run(script, ['export', ...exportArgs]);
  const output = put(`draft.${format}`, draft);
  const receipt = run(script, ['round-trip', path, pin(bytes), output]);
  const report = JSON.parse(receipt);
  assert.equal(report.status, 'round-trip-preserved');
  assert.equal(report.inputSha256, pin(bytes));
  assert.equal(report[`${format}Sha256`], pin(draft));
  assert.deepEqual(report.keyMap, keyMap);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(readFileSync(path), bytes);
  assert.deepEqual(readFileSync(output), draft);
  return { draft, receipt };
}

test('F2 interchange original replays two chosen keys in BibTeX and RIS and reports an actually dropped returned particle', t => {
  const put = fileFixture(t);
  const source = worklist();
  source.records[0].bibtex.authors[0].family = 'de Vesper';
  const bytes = held(source);
  const path = put('particle-as-literal.json', bytes);
  roundTrip('bibtex', put, bytes, path);
  const { draft } = roundTrip('ris', put, bytes, path);
  assert.match(draft.toString(), /AU  - de Vesper, Miro/);
  const returned = put('returned.ris', draft.toString().replace('AU  - de Vesper, Miro', 'AU  - Vesper, Miro'));
  const mismatch = JSON.parse(run('export-reviewed-ris.mjs', ['round-trip', path, pin(bytes), returned], 1));
  assert.equal(mismatch.status, 'round-trip-mismatch');
  assert.deepEqual(mismatch.keyMap, keyMap);
  assert.equal(mismatch.findings.length, 1);
  assert.equal(mismatch.findings[0].citationKey, a.citationKey);
  assert.deepEqual(mismatch.findings[0].before, ['de Vesper, Miro']);
  assert.deepEqual(mismatch.findings[0].after, ['Vesper, Miro']);
  assert.deepEqual(readFileSync(path), bytes);
});

test('F2 interchange consolidated replays supported fields in both formats and withholds the pair for a structured particle', t => {
  const put = fileFixture(t);
  const source = worklist();
  const bytes = held(source);
  assert.equal(reviewInterchangeParticles(bytes, pin(bytes)).status, 'no-particle-findings');
  const path = put('two-records.json', bytes);
  roundTrip('bibtex', put, bytes, path);
  roundTrip('ris', put, bytes, path);
  source.records[0].bibtex.authors[0]['non-dropping-particle'] = 'de';
  const unsupported = held(source);
  const originalBytes = Buffer.from(unsupported);
  assert.deepEqual(reviewInterchangeParticles(unsupported, pin(unsupported)), {
    inputSha256: pin(unsupported), status: 'withhold-pair', findings: [{ code: 'unrepresentable-author-particle',
      recordId: 'reading-room', citationKey: a.citationKey, authorPosition: 1, field: 'non-dropping-particle', value: 'de', formats: ['bibtex', 'ris'] }],
  });
  assert.deepEqual(unsupported, originalBytes);
  assert.throws(() => reviewInterchangeParticles(unsupported, pin(bytes)), /SHA-256 mismatch/);
  assert.deepEqual(readFileSync(path), bytes);
});

function parity(t, format, usage, usedPositions, missingPositions) {
  const put = fileFixture(t);
  const bytes = held(worklist());
  const path = put('normalized-input.json', bytes);
  const { draft, receipt } = roundTrip('bibtex', put, bytes, path);
  const exactTitle = Buffer.from(`  title = {{${title}}},\n`);
  assert.ok(draft.includes(exactTitle));
  const report = JSON.parse(run('citation-key-preflight.mjs', [format, put('usage.txt', usage), pin(usage),
    put('bibtex-receipt.json', receipt), pin(receipt)], 1));
  assert.equal(report.bibtexSha256, pin(draft));
  assert.equal(report.claimSupport, 'not-assessed');
  assert.deepEqual(report.matched, [{ ...keyMap[0], positions: usedPositions }]);
  assert.deepEqual(report.missing, [{ code: 'missing-citation-record', severity: 'blocking', citationKey: 'Missing-1', positions: missingPositions }]);
  assert.deepEqual(report.unused, [{ code: 'unused-retained-key', severity: 'informational', ...keyMap[1] }]);
  assert.ok(readFileSync(path).includes(Buffer.from(title)));
}

test('F2 parity original distinguishes missing and unused keys via the held usage manifest and preserves braced title bytes', t => {
  parity(t, 'manifest', held({ schemaVersion: 1, citationKeys: [a.citationKey, 'Missing-1'] }), [1], [2]);
});

test('F2 parity consolidated checks a fixed draft against the exact local BibTeX receipt without TeX', t => {
  const draft = Buffer.from('We compared reading rooms \\cite{Missing-1, Room:25}.\n');
  const usage = recordStaticDraftCitations(draft, pin(draft));
  assert.deepEqual(usage, { draftSha256: pin(draft), manifest: { schemaVersion: 1, citationKeys: ['Missing-1', a.citationKey] } });
  parity(t, 'manifest', held(usage.manifest), [2], [1]);
});

test('F2 literal draft intake refuses unsupported syntax rather than silently dropping citations', () => {
  for (const text of ['\\input{other}', '% \\cite{Room:25}', '\\citep{Room:25}', '\\cite{Room:25,}', '\\cite{{Room:25}}']) {
    const draft = Buffer.from(text);
    assert.throws(() => recordStaticDraftCitations(draft, pin(draft)), /Unsupported draft syntax|Invalid or excessive/);
  }
});
