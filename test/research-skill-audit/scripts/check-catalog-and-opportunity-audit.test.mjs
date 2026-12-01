import assert from 'node:assert/strict';
import test from 'node:test';
import { auditCatalog, checkReachability, mergeApprovedNotes, routeRetro, triageOpportunity } from '../../../skills/research-skill-audit/scripts/check-catalog-and-opportunity-audit.mjs';

const first = 'F-3941d2dda20e9951';
const revision = '0123456789abcdef0123456789abcdef01234567';
const failure = (id, fixture, pattern = 'metadata-gap') => ({ id, fixture, pattern, outcome: 'failed' });
const proposal = cases => ({ revision, cases, pattern: 'metadata-gap',
  existing: { overlaps: true, skills: ['catalog-audit'] }, proposed: 'new-metadata-audit' });

test(`${first} d516b2af original and consolidated: locate restrictions and repair the late route`, () => {
  const resources = { 'rules': [{}, { restriction: 'check-source' }, { restriction: 'retain-null' }],
    'reminder': [{ restriction: 'check-source' }], 'unlinked': [{ restriction: 'report-conflict' }] };
  const action = { action: 'accept-row' };
  const route = entry => checkReachability({ entry, resources, action: action.action });
  const before = [{ link: 'reminder' }, action, { link: 'rules' }];
  assert.deepEqual(route(before), [
    { restriction: 'check-source', locations: [{ path: 'rules', line: 2 }, { path: 'reminder', line: 1 }], links: [1, 3], status: 'before-action' },
    { restriction: 'retain-null', locations: [{ path: 'rules', line: 3 }], links: [3], status: 'late' },
    { restriction: 'report-conflict', locations: [{ path: 'unlinked', line: 1 }], links: [], status: 'unreachable' },
  ]);
  const repaired = route([before[0], before[2], action]);
  assert.deepEqual(repaired[1], { ...route(before)[1], links: [2], status: 'before-action' });
  assert.equal(repaired[2].status, 'unreachable');
  assert.throws(() => route([{ ...action, link: 'rules' }, action]), /exactly one/);
  assert.equal(route([{ ...action, link: 'rules' }])[1].status, 'late');
});

test(`${first} 2d96c13d original and consolidated: new duplication and broken link, baseline debt, helper review`, () => {
  const baseline = Object.freeze([{ kind: 'duplicate', id: 'known', repeats: 'canonical' }]);
  const inventory = Object.freeze(['used', 'orphan']);
  assert.deepEqual(auditCatalog({
    blocks: ['canonical', 'known', 'new-copy'].map(id => ({ id, text: 'Record the source' })),
    inventory, baseline, helpers: ['used', 'orphan'],
    references: [{ id: 'valid-link', target: 'used' }, { id: 'new-link', target: 'missing' }],
  }), [
    { kind: 'duplicate', id: 'known', repeats: 'canonical', disposition: 'debt' },
    { kind: 'duplicate', id: 'new-copy', repeats: 'canonical', disposition: 'regression' },
    { kind: 'broken-reference', id: 'new-link', target: 'missing', disposition: 'regression' },
    { kind: 'suspected-unused', id: 'orphan', disposition: 'review' },
  ]);
  assert.deepEqual(inventory, ['used', 'orphan']);
});

test(`${first} 4e6474db original and consolidated: only the new unresolved reference is a regression`, () => {
  const old = { kind: 'broken-reference', id: 'known', target: 'old-missing' };
  const audit = references => auditCatalog({ blocks: [], references, inventory: [], helpers: [], baseline: [old] });
  const added = { kind: 'broken-reference', id: 'new', target: 'new-missing' };
  assert.deepEqual(audit([old, added]), [{ ...old, disposition: 'debt' }, { ...added, disposition: 'regression' }]);
  assert.equal(audit([{ ...old, target: 'changed' }])[0].disposition, 'regression');
  assert.deepEqual(audit([]), []);
});

test(`${first} 0e5bec55 original and consolidated: prefer extension only with independent fixtures`, () => {
  const one = failure('handoff-a', 'fixture-a');
  const unrelated = failure('handoff-c', 'fixture-c', 'format-glitch');
  assert.equal(triageOpportunity(proposal([one, { ...one, id: 'rerun' }, unrelated])).decision, 'defer');
  const report = triageOpportunity(proposal([one, failure('handoff-b', 'fixture-b'), unrelated]));
  assert.equal(report.decision, 'extend');
  assert.deepEqual(report.existing, ['catalog-audit']);
  assert.deepEqual(report.evidence, ['handoff-a', 'handoff-b']);
  assert.deepEqual(report.deferred, ['handoff-c']);
});

const second = 'F-8bbc6c82ba8ba437';
const rawCases = [failure('handoff-a', 'fixture-a'), failure('handoff-b', 'fixture-b'),
  failure('handoff-c', 'fixture-c', 'format-glitch')];

function assertRecurring(report, decision) {
  assert.equal(report.decision, decision);
  assert.deepEqual(report.evidence, ['handoff-a', 'handoff-b']);
  assert.deepEqual(report.fixtures, ['fixture-a', 'fixture-b']);
  assert.deepEqual(report.deferred, ['handoff-c']);
}

test(`${second} 6ad29222 original and consolidated: emit a pinned no-write comparison from two handoffs`, () => {
  const input = proposal(Object.freeze(rawCases.map(row => Object.freeze({ ...row }))));
  Object.freeze(input.existing.skills);
  Object.freeze(input.existing);
  const report = triageOpportunity(Object.freeze(input));
  assert.equal(report.revision, revision);
  assert.deepEqual(report.existing, ['catalog-audit']);
  assert.equal(report.proposed, 'new-metadata-audit');
  assert.match(report.comparison, /do not create a competing skill/);
  assertRecurring(report, 'extend');
  assert.throws(() => triageOpportunity({ ...input, revision: 'main' }), /pinned revision/);
  assert.equal(triageOpportunity(proposal([rawCases[0], failure('missing-id', '')])).decision, 'defer');
});

test(`${second} 6d876ac6 original and consolidated: compose extraction and audit for redacted recurring cases`, () => {
  const input = { ...proposal(rawCases), existing: { overlaps: true, skills: ['extract', 'catalog-audit'] } };
  const report = triageOpportunity(input);
  assert.deepEqual(report.existing, ['extract', 'catalog-audit']);
  assertRecurring(report, 'compose');
  assert.equal(triageOpportunity({ ...input, cases: [rawCases[0], rawCases[2]] }).decision, 'defer');
});

test(`${second} 852635e5 original and consolidated: route distinct fixes and record transient outage`, () => {
  const [handoff, verification, outage] = rawCases.map((row, i) => ({
    ...row, cause: ['wrong-handoff', 'missing-verification', 'transient-outage'][i],
  }));
  const cases = [handoff, verification, { ...outage, pattern: 'metadata-gap' }];
  assert.deepEqual(routeRetro(cases), [
    { id: handoff.id, cause: handoff.cause, disposition: 'review-route', owner: 'phase-routing' },
    { id: verification.id, cause: verification.cause, disposition: 'review-check', owner: 'artifact-verification' },
    { id: outage.id, cause: outage.cause, disposition: 'no-change', owner: null },
  ]);
  assertRecurring(triageOpportunity(proposal(cases)), 'extend');
});

test(`${second} 9597e0e1 original and consolidated: merge two of four notes, retaining provenance and rejection`, () => {
  const notes = [
    { id: 'note-a', key: 'metadata', source: 'handoff-a:4', finding: 'propose' },
    { id: 'note-b', key: 'metadata', source: 'handoff-b:7', finding: 'propose' },
    { id: 'note-c', key: 'new-skill', source: 'handoff-a:10', finding: 'reject', reason: 'overlap' },
    { id: 'note-d', key: 'format', source: 'handoff-c:3', finding: 'defer', reason: 'one-off' },
  ].map(row => ({ ...row, approvedForIntake: true }));
  const expected = {
    proposals: [{ key: 'metadata', evidence: [{ id: 'note-a', source: 'handoff-a:4' }, { id: 'note-b', source: 'handoff-b:7' }] }],
    rejected: [{ id: 'note-c', key: 'new-skill', source: 'handoff-a:10', reason: 'overlap' }],
    deferred: [{ id: 'note-d', key: 'format', source: 'handoff-c:3', reason: 'one-off' }],
  };
  const merged = mergeApprovedNotes(notes);
  assert.deepEqual(merged, expected);
  assert.deepEqual(mergeApprovedNotes([...notes, { ...notes[0], id: 'unapproved', approvedForIntake: false }]), expected);
  const citedHandoffs = new Set(merged.proposals[0].evidence.map(row => row.source.split(':')[0]));
  const deferredHandoff = merged.deferred[0].source.split(':')[0];
  const cases = rawCases.filter(row => citedHandoffs.has(row.id) || row.id === deferredHandoff);
  assertRecurring(triageOpportunity(proposal(cases)), 'extend');
});
