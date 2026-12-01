import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { reviewSyntheticDeposit } from '../../../skills/research-artifact-deposit/scripts/check-deposit-packet-preflight.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const baseline = JSON.parse(readFileSync(new URL('../../../skills/research-artifact-deposit/assets/release-inventory.json', import.meta.url), 'utf8'));
const [table, controlled, methods] = baseline.inventory;
const [publicObject, controlledObject] = [
  { id: 'toy:table', file: table.name, version: table.version, format: 'text/plain', reuseTerm: 'CC0-1.0',
    access: 'public', accessRoute: 'Toy table catalog', citation: 'Fictional summary table v1', metadataApproved: true },
  { id: 'toy:data', file: controlled.name, version: controlled.version, format: 'text/plain', reuseTerm: 'No general reuse license',
    access: 'controlled', accessRoute: 'Toy controlled-access request procedure', citation: 'Fictional archive dataset v1', metadataApproved: true },
];
const plan = 'Produce a one-column count of toy archive labels.';
const abstract = 'We cataloged paper labels. The catalog records one color per label.';
const doi = '10.0000/toy.dataset.v2';
const stageOne = { id: 'toy-plan', status: 'in-principle-accepted', acceptanceRef: 'toy-venue-letter', plan, digest: sha(plan) };
const swh = (kind, n) => `swh:1:${kind}:${n.repeat(40)}`;
const [first, second] = [
  { snapshot: swh('snp', '1'), revision: swh('rev', '2'), directory: swh('dir', '3'), path: 'notes.txt' },
  { snapshot: swh('snp', '4'), revision: swh('rev', '5'), directory: swh('dir', '6'), path: 'notes.txt' },
];
const archived = [
  { id: 'v1', manifestSha256: sha('toy manifest v1'), license: 'CC-BY-4.0' },
  { id: 'v2', manifestSha256: sha('toy manifest v2'), license: 'CC-BY-4.0' },
];
const preprint = 'https://preprint.invalid/toy-v1';
const finalUrl = 'https://journal.invalid/toy-final';
const external = 'https://linked-workbook.invalid/toy.xlsx';
const chosenTerm = 'paper labels';
const unsupportedTerm = 'wooden frames';
const fixture = {
  kind: 'synthetic-deposit-review', schemaVersion: 1,
  objects: [publicObject, controlledObject],
  manuscript: [publicObject, controlledObject].map(({ id, format, reuseTerm, accessRoute }) =>
    ({ id, format, reuseTerm, accessRoute, unrestricted: true })),
  archive: {
    versions: archived, candidate: 'v2', asOf: '2026-04-12',
    rights: [{ ref: 'toy-license-note', version: 'v2', effective: '2026-04-10', requiredLicense: 'CC-BY-NC-4.0' }],
    recordLink: { version: 'v2', recordId: 'toy:journal-final' },
    receipts: [first, second, { ...second, path: 'summary.txt', directory: undefined }],
    lookups: [first, second, { ...second, revision: first.revision },
      { ...second, snapshot: swh('snp', '7') }, { ...second, path: 'summary.txt' }],
  },
  notebook: {
    pages: [
      { id: 'page-a', revision: 'p3', links: [{ id: 'missing', revision: 'a1' }, { id: 'stale', revision: 'a2' }] },
      { id: 'page-b', revision: 'p1', links: [{ id: 'duplicate', revision: 'a1' }] },
    ],
    attachments: [
      { id: 'stale', revision: 'a1' }, { id: 'orphan', revision: 'a2' },
      { id: 'duplicate', revision: 'a1' }, { id: 'duplicate', revision: 'a2' },
    ],
  },
  stages: {
    stage1: stageOne,
    stage2: { revision: baseline.releaseRevision, reproduceFrom: table.name,
      deviations: [{ id: 'dev-1', planId: stageOne.id, planDigest: stageOne.digest, detail: 'Added a totals row.' }] },
    inventory: { kind: 'synthetic-release-inventory-receipt', schemaVersion: 1, releaseRevision: baseline.releaseRevision,
      status: 'local-inventory-verified', depositStatus: 'pending', requestedPayload: baseline.requestedPayload,
      verified: [table, methods], exclusions: [controlled], issues: [] },
  },
  metadata: {
    canonical: preprint, preprint, final: { url: finalUrl, indexed: true }, abstract, abstractSha256: sha(abstract),
    terms: [chosenTerm, unsupportedTerm], manifest: { versionDoi: doi, version: 'v2', license: 'CC0-1.0' },
    jsonLd: { '@context': 'https://schema.org', '@type': 'Dataset', identifier: '10.0000/toy.dataset.v1', version: 'v2' },
  },
  workbook: {
    workbook: `<?xml version="1.0"?>
      <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
        xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="Hidden Notes" sheetId="2" state="hidden" r:id="rId2"/></sheets>
        <externalReferences><externalReference r:id="rId3"/></externalReferences>
        <definedNames><definedName name="ToyCount">Summary!$B$2:$B$6</definedName></definedNames>
      </workbook>`,
    worksheets: {
      rId1: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData><row r="2"><c r="B2"><f>1/0</f></c></row></sheetData>
        <!-- <dataValidation type="list" sqref="A1"/> -->
        <dataValidations count="1"><dataValidation type="whole" sqref="B2:B6"><formula1>0</formula1></dataValidation></dataValidations>
      </worksheet>`,
      rId2: '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>',
    },
    externalLinkRelationships: {
      rId3: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1"
        Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLinkPath" Target="${external}" TargetMode="External"/></Relationships>`,
    },
  },
};

const variant = edit => {
  const input = structuredClone(fixture);
  edit(input);
  return reviewSyntheticDeposit(input);
};

test('one offline deposit packet reconciles release evidence without completing a deposit', () => {
  const before = structuredClone(fixture);
  const receipt = reviewSyntheticDeposit(fixture);
  assert.deepEqual(fixture, before);
  assert.equal(receipt.depositStatus, 'pending');
  assert.ok(!Object.hasOwn(receipt, 'depositId'));

  assert.deepEqual(receipt.fair.objects, [publicObject, controlledObject]);
  assert.deepEqual(receipt.fair.issues, [{ code: 'false-unrestricted-claim', id: 'toy:data' }]);

  assert.deepEqual(receipt.archive.versions, archived);
  assert.deepEqual(receipt.archive.holds, [{ version: 'v2', ref: 'toy-license-note', effective: '2026-04-10',
    proposedLicense: 'CC-BY-4.0', requiredLicense: 'CC-BY-NC-4.0' }]);
  assert.deepEqual(receipt.archive.relationship, { from: 'v2', relation: 'has-version-of-record', to: 'toy:journal-final' });
  assert.deepEqual(receipt.archive.citations, fixture.archive.lookups.map((query, index) => ({ ...query,
    status: ['matches-recorded-receipt', 'matches-recorded-receipt', 'rejected-binding', 'unresolved', 'unresolved'][index] })));

  assert.deepEqual(receipt.notebook, {
    status: 'incomplete', pageVersions: [{ id: 'page-a', revision: 'p3' }, { id: 'page-b', revision: 'p1' }],
    duplicateIds: { pages: [], attachments: ['duplicate'] },
    missing: [{ page: 'page-a', pageRevision: 'p3', attachment: 'missing', expectedRevision: 'a1' }],
    stale: [{ page: 'page-a', pageRevision: 'p3', attachment: 'stale', expectedRevision: 'a2', foundRevision: 'a1' }],
    orphan: [{ id: 'orphan', revision: 'a2' }],
  });

  assert.equal(receipt.stages.status, 'local-readme-draft');
  assert.deepEqual(receipt.stages.issues, []);
  assert.deepEqual(receipt.stages.payload, [table.name]);
  assert.deepEqual(receipt.stages.excluded, ['toy:data']);
  assert.deepEqual(receipt.stages.deviations, fixture.stages.stage2.deviations);
  assert.deepEqual(receipt.stages.citations, fixture.objects.map(({ id, version, citation, accessRoute, format, reuseTerm }) =>
    ({ id, version, citation, accessRoute, format, reuseTerm })));
  for (const value of [stageOne.id, stageOne.digest, 'toy-venue-letter', baseline.releaseRevision, 'Added a totals row.',
    controlledObject.citation, controlledObject.accessRoute, controlledObject.reuseTerm, `Reproduce from: ${table.name}`]) {
    assert.ok(receipt.stages.readme.includes(value), value);
  }
  assert.ok(!receipt.stages.readme.includes(controlled.name));

  assert.deepEqual(receipt.metadata, { publicationStatus: 'unverified', indexingStatus: 'unverified', issues: [
    { code: 'stale-canonical-target', found: preprint, expected: finalUrl },
    { code: 'unsupported-indexing-term', term: unsupportedTerm },
    { code: 'version-doi-mismatch', found: '10.0000/toy.dataset.v1', expected: doi },
    { code: 'missing-license' },
  ] });
  assert.deepEqual(receipt.workbook, { status: 'static-disclosure-inventory', hiddenSheets: [{ name: 'Hidden Notes', state: 'hidden' }],
    definedNames: ['ToyCount'], validations: [{ sheet: 'Summary', range: 'B2:B6', type: 'whole' }], externalLinks: [external] });
});

test('reconciliation responds to changed evidence, not seeded labels', () => {
  const corrected = variant(input => {
    input.manuscript[1].unrestricted = false;
    input.archive.asOf = '2026-04-09';
    input.archive.lookups[2].revision = second.revision;
    input.notebook.pages[0].links = [{ id: 'stale', revision: 'a1' }];
    input.notebook.attachments = [input.notebook.attachments[0], input.notebook.attachments[2]];
    input.metadata.canonical = finalUrl;
    input.metadata.terms.pop();
    Object.assign(input.metadata.jsonLd, { identifier: doi, license: 'CC0-1.0' });
    input.workbook.workbook = input.workbook.workbook.replace('state="hidden"', 'state="veryHidden"');
  });
  assert.deepEqual(corrected.fair.issues, []);
  assert.deepEqual(corrected.archive.holds, []);
  assert.equal(corrected.archive.citations[2].status, 'matches-recorded-receipt');
  assert.equal(corrected.notebook.status, 'matches-local-inventory');
  assert.deepEqual(corrected.metadata, { issues: [], publicationStatus: 'unverified', indexingStatus: 'unverified' });
  assert.equal(corrected.workbook.hiddenSheets[0].state, 'veryHidden');
});

test('bad evidence fails closed for the affected handoff', () => {
  const held = variant(input => {
    input.stages.stage1.plan += ' Unrecorded change.';
    input.objects[1].metadataApproved = false;
    input.stages.inventory.verified.push({ ...controlled, accessStatus: 'allowed' });
    input.metadata.abstract += ' We used wooden frames.';
  });
  assert.equal(held.stages.status, 'held');
  assert.deepEqual(held.stages.issues, ['stage1-not-frozen', 'unbound-deviation', 'controlled-exclusion-not-confirmed', 'metadata-not-cleared']);
  assert.deepEqual(held.stages.payload, []);
  assert.deepEqual(held.stages.deviations, []);
  assert.equal(held.stages.readme, null);
  assert.ok(!held.stages.citations.some(row => row.id === controlledObject.id));
  assert.equal(held.metadata.issues[1].code, 'abstract-not-pinned');
  assert.throws(() => variant(input => { delete input.workbook.worksheets.rId1; }), /Unmatched workbook part inventory/);
  assert.throws(() => variant(input => { input.workbook.workbook = '<!DOCTYPE workbook>' + input.workbook.workbook; }), /Unsupported workbook XML/);
});
