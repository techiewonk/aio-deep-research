import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkAuthorPreflight, reconcileOrganization, resolveCandidateWorks } from
  '../../../skills/research-bibliography-management/scripts/check-scholarly-work-author-organization-identity.mjs';

const a = 'synthetic-profile:pebble-east';
const b = 'synthetic-profile:pebble-west';
const east = 'synthetic-org:ridge-east';
const west = 'synthetic-org:ridge-west';
const eastAffiliation = { month: '2024-02', orgId: east, locator: 'held-roster:east' };
const westAffiliation = { month: '2024-02', orgId: west, locator: 'held-roster:west' };

test('retains overlapping-title work pending dated evidence and excludes it from both profiles until both anchors agree', () => {
  const profiles = [
    { profileId: a, name: 'Tess Pebble', affiliations: [eastAffiliation] },
    { profileId: b, name: 'Tess Pebble', affiliations: [westAffiliation] },
  ];
  const first = { workId: 'synthetic-work:fold-east', title: 'Fold Atlas', candidates: [a, b], evidence: null };
  const other = { ...first, workId: 'synthetic-work:fold-west' };
  const pending = resolveCandidateWorks(profiles, [first, other]);
  assert.deepEqual(pending.unresolved, [first, other]);
  assert.deepEqual(pending.profiles.map(row => [row.profileId, row.workIds]), [[a, []], [b, []]]);

  const evidence = { profileId: a, affiliation: eastAffiliation, locator: 'held-work:byline-affiliation' };
  for (const affiliation of [westAffiliation, { ...eastAffiliation, month: '2024-03' }]) {
    const work = { ...first, evidence: { ...evidence, affiliation } };
    const disagrees = resolveCandidateWorks(profiles, [work]);
    assert.deepEqual(disagrees.profiles.map(row => row.workIds), [[], []]);
    assert.deepEqual(disagrees.unresolved, [work]);
  }
  const conflicting = [{ ...profiles[0], affiliations: [eastAffiliation, westAffiliation] }, profiles[1]];
  const reviewed = { ...first, evidence };
  assert.deepEqual(resolveCandidateWorks(conflicting, [reviewed]).unresolved, [reviewed]);
  assert.deepEqual(resolveCandidateWorks(profiles, [reviewed, other]), {
    profiles: [{ ...profiles[0], workIds: [first.workId] }, { ...profiles[1], workIds: [] }], unresolved: [other],
  });
});

const firstAuthor = 'synthetic-author:one';
const secondAuthor = 'synthetic-author:two';
const eastOrcid = 'synthetic-orcid:0000-0000-0000-7011';
const westOrcid = 'synthetic-orcid:0000-0000-0000-8022';
const thirdProfile = 'synthetic-profile:reed';
const thirdOrcid = 'synthetic-orcid:0000-0000-0000-9033';
const submission = () => ({ schemaVersion: 1, authors: [
  { authorId: firstAuthor, profileId: a, name: 'Tess Pebble', claimedOrcid: eastOrcid },
  { authorId: secondAuthor, profileId: b, name: 'Tess Pebble', claimedOrcid: eastOrcid },
  { authorId: 'synthetic-author:three', profileId: thirdProfile, name: 'Ivo Reed', claimedOrcid: thirdOrcid },
], publicRecords: [
  { orcid: eastOrcid, profileId: a, name: 'Tess Pebble', publicAffiliation: eastAffiliation },
  { orcid: westOrcid, profileId: b, name: 'Tess Pebble', publicAffiliation: westAffiliation },
  { orcid: thirdOrcid, profileId: thirdProfile, name: 'Ivo Reed', publicAffiliation: null },
] });
const encode = metadata => Buffer.from(`${JSON.stringify(metadata)}\n`);
const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const receipt = (row, bytes) => ({ authorId: row.authorId, orcid: row.claimedOrcid,
  metadataSha256: pin(bytes), locator: 'held-acknowledgment:author-note' });

test('preflights three supplied authors locally: exact-revision confirmation does not cure a mismatched ORCID', () => {
  const metadata = submission();
  const bytes = encode(metadata);
  const confirmations = metadata.authors.map(row => receipt(row, bytes));
  const checked = checkAuthorPreflight(bytes, confirmations);
  assert.equal(checked.metadataSha256, pin(bytes));
  assert.equal(checked.status, 'author-review-pending');
  assert.deepEqual(checked.authors.map(row => [row.authorId, row.publicMatch, row.confirmation, row.resolvedOrcid]), [
    [firstAuthor, 'match', 'current', eastOrcid], [secondAuthor, 'mismatch', 'current', null],
    ['synthetic-author:three', 'match', 'current', thirdOrcid],
  ]);

  metadata.authors[1].claimedOrcid = westOrcid;
  const changedBytes = encode(metadata);
  const stale = checkAuthorPreflight(changedBytes, confirmations);
  assert.equal(stale.status, 'author-review-pending');
  assert.notEqual(stale.metadataSha256, checked.metadataSha256);
  assert.ok(stale.authors.every(row => row.publicMatch === 'match' && row.confirmation === 'stale' && row.resolvedOrcid === null));
  assert.equal(checkAuthorPreflight(changedBytes, metadata.authors.map(row => receipt(row, changedBytes))).status,
    'author-confirmations-current');
  assert.deepEqual(bytes, encode(submission()));
});

const packagingScript = fileURLToPath(new URL(
  '../../../skills/research-submission-packaging/scripts/check-submission-receipts.mjs', import.meta.url));
const checkPackage = (bytes, confirmations) => {
  const evidence = checkAuthorPreflight(bytes, confirmations);
  const id = 'author-identity-preflight';
  const candidateSha256 = pin(encode({ authorMetadataSha256: pin(bytes) }));
  const checklistSha256 = pin(encode({ required: [id] }));
  const worklist = { schemaVersion: 1, kind: 'submission-review-worklist', candidateSha256, checklistSha256,
    required: [id], receipts: [{ id, candidateSha256, checklistSha256, evidenceSha256: pin(encode(evidence)),
      result: evidence.status === 'author-confirmations-current' ? 'passed' : 'incomplete' }] };
  const run = spawnSync(process.execPath, [packagingScript], {
    input: encode(worklist), encoding: 'utf8', timeout: 5000, maxBuffer: 16_384,
  });
  assert.ifError(run.error);
  assert.equal(run.stderr, '');
  const report = JSON.parse(run.stdout);
  assert.equal(report.checks[0].evidenceSha256, worklist.receipts[0].evidenceSha256);
  return [run.status, report.status, report.checks[0].status];
};

test('submission receipt gate blocks mismatched and stale local author reviews', () => {
  const metadata = submission();
  const original = encode(metadata);
  const confirmations = metadata.authors.map(row => receipt(row, original));
  assert.deepEqual(checkPackage(original, confirmations), [1, 'not-ready', 'incomplete']);
  metadata.authors[1].claimedOrcid = westOrcid;
  const changed = encode(metadata);
  assert.deepEqual(checkPackage(changed, confirmations), [1, 'not-ready', 'incomplete']);
  assert.deepEqual(checkPackage(changed, metadata.authors.map(row => receipt(row, changed))),
    [0, 'required-receipts-current', 'recorded-pass']);
});

test('reports public match, unconfirmed authorship and unknown affiliation when the public projection omits a private field', () => {
  const metadata = submission();
  const author = metadata.authors[2];
  // The held fixture has a private field; the checker only receives its public projection.
  const localOnlyProfile = { ...metadata.publicRecords[2], privateAffiliation: westAffiliation };
  const { privateAffiliation, ...publicProjection } = localOnlyProfile;
  assert.equal(privateAffiliation, westAffiliation);
  metadata.publicRecords[2] = publicProjection;
  const checked = checkAuthorPreflight(encode(metadata), []);
  assert.deepEqual(checked.authors[2], {
    authorId: author.authorId, claimedOrcid: thirdOrcid, publicMatch: 'match', confirmation: 'missing',
    authorship: 'unconfirmed', resolvedOrcid: null, affiliation: { status: 'unknown' },
  });
  assert.equal(checked.status, 'author-review-pending');
});

test('reconciles same-name organizations by locality and a historical alias only within dated evidence', () => {
  const name = 'Ridge Fold Institute';
  const alias = { name: 'Old Fold Room', from: '2018-01', through: '2020-12', locator: 'held-directory:east-archive' };
  const catalog = [
    { orgId: east, name, city: 'Paperbank', locator: 'held-directory:east', aliases: [alias] },
    { orgId: west, name, city: 'Creaseridge', locator: 'held-directory:west', aliases: [] },
  ];
  const claim = { name, city: 'Paperbank', month: '2020-12' };
  for (const organization of catalog) {
    assert.deepEqual(reconcileOrganization({ ...claim, city: organization.city }, catalog), {
      status: 'resolved', orgId: organization.orgId, basis: 'name-and-locality', locator: organization.locator,
    });
  }
  assert.deepEqual(reconcileOrganization({ ...claim, name: alias.name }, catalog), {
    status: 'resolved', orgId: east, basis: 'dated-alias-and-locality', locator: alias.locator,
  });
  for (const input of [{ ...claim, city: 'Unlisted Vale' }, { ...claim, name: alias.name, city: 'Creaseridge' },
    { ...claim, name: alias.name, month: '2021-01' }]) {
    assert.deepEqual(reconcileOrganization(input, catalog), { status: 'unresolved', reason: 'no-supported-match' });
  }
  assert.deepEqual(reconcileOrganization(claim, [catalog[0], { ...catalog[1], city: claim.city }]),
    { status: 'unresolved', reason: 'conflicting-evidence' });
});
