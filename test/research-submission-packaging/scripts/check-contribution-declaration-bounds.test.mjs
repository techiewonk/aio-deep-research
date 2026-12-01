import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkContributionDeclarationBounds as check } from '../../../skills/research-submission-packaging/scripts/check-contribution-declaration-bounds.mjs';

const bytes = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const sha = value => createHash('sha256').update(value).digest('hex');
const encode = (kind, body) => bytes({ schemaVersion: 1, kind, ...body });
const manifest = (revision, authors = [
  { id: 'fictional-a', revision: 'a1', roles: ['conceptualization'] },
  { id: 'fictional-b', revision: 'b1', roles: ['validation'] },
  { id: 'fictional-c', revision: 'c1', roles: ['formal-analysis'] },
]) => encode('contribution-candidate', { revision, manuscriptSha256: sha(`Synthetic manuscript ${revision}\n`), authors });
const rules = revision => encode('contribution-venue-checklist', {
  venue: 'fictional-venue', revision, requiredDeclarations: ['competing-interests', 'contributor-confirmation'],
});
const ledgerBytes = (contributions, declarations) => encode('contribution-declaration-ledger', { contributions, declarations });
const candidate = manifest('paper-1');
const checklist = rules('venue-1');
const bind = (author, authorRevision, id, state, evidence) => ({
  author, authorRevision, id, candidateSha256: sha(candidate), checklistSha256: sha(checklist), state,
  evidenceSha256: evidence === null ? null : sha(evidence),
});
const contributions = [
  bind('fictional-a', 'a1', 'conceptualization', 'reported-confirmed', 'FICTION: A contribution note\n'),
  bind('fictional-b', 'b1', 'validation', 'unconfirmed', null),
  bind('fictional-c', 'c1', 'formal-analysis', 'disputed', 'FICTION: unresolved competing account\n'),
];
const declarations = contributions.flatMap(({ author, authorRevision }) => ['competing-interests', 'contributor-confirmation']
  .filter(id => author !== 'fictional-b' || id !== 'contributor-confirmation')
  .map(id => bind(author, authorRevision, id, 'reported-signed', `FICTION: ${author} ${id} record token; not a signature\n`)));
const ledger = ledgerBytes(contributions, declarations);
// Independently retained pins for the synthetic original. Do not regenerate them during replay.
const originalPins = {
  candidate: 'ca87c62d823ec1f14f1f8ec714025a5efa8a934d40e07478faf103d5bb1c972c',
  checklist: '76c0870ce1b17169bae5c27e35679145b2e3cbbe171254488825566d981d9a24',
  ledger: '811b259dbd1f5bd1bb2b7e9af1b10df87af934188ad73430dec885e4f582d892',
};
const original = { candidate, checklist, ledger, pins: originalPins };
const changed = (overrides, pinOverrides) => ({ ...original, ...overrides, pins: { ...originalPins, ...pinOverrides } });
const row = (rows, author, id) => rows.find(r => r.author === author && r.id === id);

// Original acceptance: one replay per exact source case, targeted to its baseline gap.
test('original 4730: declaration completion is author-specific, and a prior signed record is stale', () => {
  const result = check(original);
  assert.equal(result.declarations.length, 6);
  assert.equal(row(result.declarations, 'fictional-a', 'contributor-confirmation').status, 'reported-signed');
  assert.equal(row(result.declarations, 'fictional-b', 'contributor-confirmation').status, 'missing');
  const next = manifest('paper-2');
  const revised = check(changed({ candidate: next }, { candidate: sha(next) }));
  const stale = row(revised.declarations, 'fictional-a', 'contributor-confirmation');
  assert.equal(stale.recorded.state, 'reported-signed');
  assert.equal(stale.recorded.candidateSha256, originalPins.candidate);
  assert.equal(stale.status, 'stale');
  assert.deepEqual(stale.stale, ['candidate']);
  assert.equal(revised.release, 'withheld');
});

test('original 4740: CRediT roles retain located evidence, uncertainty and disputes', () => {
  const result = check(original);
  assert.deepEqual(result.contributions.map(r => [r.author, r.authorRevision, r.id, r.status, r.recorded.evidenceSha256]), [
    ['fictional-a', 'a1', 'conceptualization', 'reported-confirmed', sha('FICTION: A contribution note\n')],
    ['fictional-b', 'b1', 'validation', 'unconfirmed', null],
    ['fictional-c', 'c1', 'formal-analysis', 'disputed', sha('FICTION: unresolved competing account\n')],
  ]);
  assert.ok(result.contributions.every(r => r.recorded.candidateSha256 === originalPins.candidate));
  assert.equal(result.release, 'withheld');
});

test('original 4769: a new venue checklist version invalidates every prior declaration', () => {
  const next = rules('venue-2');
  const result = check(changed({ checklist: next }, { checklist: sha(next) }));
  assert.deepEqual(result.checklist, { venue: 'fictional-venue', revision: 'venue-2', sha256: sha(next) });
  assert.equal(result.declarations.filter(r => r.status === 'missing').length, 1);
  const stale = result.declarations.filter(r => r.status === 'stale');
  assert.equal(stale.length, 5);
  assert.ok(stale.every(r => r.stale.join(',') === 'checklist' && r.recorded.checklistSha256 === originalPins.checklist));
  assert.equal(result.release, 'withheld');
});

// Consolidated acceptance: the distinct blockers coexist on one revised candidate.
test('consolidated 1930: stale signature, unconfirmed role and disputed role stay distinct', () => {
  const next = manifest('paper-2');
  // Model fresh observations on paper-2, not rebinding the prior evidence.
  const nextContributions = contributions.map(r => ({ ...r, candidateSha256: sha(next),
    evidenceSha256: r.evidenceSha256 === null ? null : sha(`FICTION: paper-2 ${r.author} ${r.state}\n`) }));
  const nextLedger = ledgerBytes(nextContributions, declarations);
  const result = check(changed({ candidate: next, ledger: nextLedger }, { candidate: sha(next), ledger: sha(nextLedger) }));
  assert.deepEqual(result.contributions.map(r => r.status), ['reported-confirmed', 'unconfirmed', 'disputed']);
  assert.equal(row(result.declarations, 'fictional-a', 'competing-interests').status, 'stale');
  assert.equal(row(result.declarations, 'fictional-b', 'contributor-confirmation').status, 'missing');
  assert.equal(result.recordStatus, 'needs-review');
  assert.equal(result.release, 'withheld');
});

test('current candidate and checklist do not hide a mismatched author revision or transfer a record', () => {
  const wrongRevision = declarations.map((r, i) => i === 0 ? { ...r, authorRevision: 'c1' } : r);
  const modified = ledgerBytes(contributions, wrongRevision);
  const result = check(changed({ ledger: modified }, { ledger: sha(modified) }));
  const stale = row(result.declarations, 'fictional-a', 'competing-interests');
  assert.equal(stale.status, 'stale');
  assert.deepEqual(stale.stale, ['author']);
  const wrongSubject = ledgerBytes(contributions.map((r, i) => i === 0 ? { ...r, author: 'fictional-c' } : r), declarations);
  assert.throws(() => check(changed({ ledger: wrongSubject }, { ledger: sha(wrongSubject) })), /unexpected contribution fictional-c\/conceptualization/);
});

test('a structurally current ledger is not attestation or release', () => {
  const completeContributions = contributions.map(r => ({ ...r, state: 'reported-confirmed',
    evidenceSha256: sha(`FICTION: ${r.author} contribution token\n`) }));
  const completeDeclarations = [...declarations,
    bind('fictional-b', 'b1', 'contributor-confirmation', 'reported-signed', 'FICTION: missing record token supplied\n'),
  ];
  const complete = ledgerBytes(completeContributions, completeDeclarations);
  const result = check(changed({ ledger: complete }, { ledger: sha(complete) }));
  assert.equal(result.recordStatus, 'recorded-current');
  assert.equal(result.release, 'withheld');

  const oneStale = ledgerBytes(completeContributions, completeDeclarations.map((r, i) => i === 0
    ? { ...r, candidateSha256: sha(manifest('paper-0')) } : r));
  const blocked = check(changed({ ledger: oneStale }, { ledger: sha(oneStale) }));
  assert.equal(blocked.declarations.filter(r => r.status !== 'reported-signed').length, 1);
  assert.equal(blocked.declarations[0].status, 'stale');
  assert.equal(blocked.recordStatus, 'needs-review');
  assert.equal(blocked.release, 'withheld');
});

test('original pins cover exact bytes and malformed or duplicate evidence cannot pass', () => {
  assert.deepEqual({ candidate: sha(candidate), checklist: sha(checklist), ledger: sha(ledger) }, originalPins);
  for (const name of ['candidate', 'checklist', 'ledger']) {
    assert.throws(() => check(changed({ [name]: Buffer.concat([original[name], Buffer.from(' ')]) })), /pin mismatch/);
  }
  const repacked = Buffer.from(ledger.toString().replace(/\n/g, '\r\n'));
  assert.throws(() => check(changed({ ledger: repacked }, { ledger: sha(repacked) })), /serialization/);
  const duplicated = ledgerBytes(contributions, [...declarations, declarations[0]]);
  assert.throws(() => check(changed({ ledger: duplicated }, { ledger: sha(duplicated) })), /duplicate declaration/);
});
