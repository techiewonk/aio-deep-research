import assert from 'node:assert/strict';
import test from 'node:test';
import { effectLedger, issueDigest, lookupCatalog, noticeHistory, reconcileSnapshots }
  from '../../../skills/research-evidence-extraction/scripts/check-held-record-versions-and-effects.mjs';

// One wholly fictional education-office collection, frozen as structured transcriptions.
const effect = {
  reported: { revision: 'workshop-v1', locator: 'p. 2, comparison A:B', outcome: 'completed exercise',
    direction: 'A:B', measure: 'ratio of proportions', scale: 'raw-ratio', value: 1.8 },
  derived: { revision: 'workshop-v1', outcome: 'completed exercise', direction: 'A:B', measure: 'ratio of proportions',
    denominatorDispute: 'The appendix lists a different group A enrollment.',
    cells: Object.fromEntries([['a', 12], ['b', 8], ['c', 6], ['d', 14]]
      .map(([key, count], i) => [key, { count, locator: `table 2, row ${i < 2 ? 2 : 3}, col ${i % 2 + 2}` }])) },
};
const notices = [
  { revision: 1, fields: [
    { field: 'room restriction', statement: 'No room restriction.', explicitAbsence: true, locator: 'p. 2, line 4' },
    { field: 'desk hours', statement: null, locator: 'p. 3, access section' },
  ] },
  { revision: 2, fields: [
    { field: 'room restriction', statement: 'Warning: Room A is closed; replaces revision 1.', replaces: 1, locator: 'p. 1, warning' },
  ] },
];
const article = { id: 'ED-72', locator: 'item 4', abstractLocator: 'item 4, block 2',
  original: 'La biblioteca amplió su horario.', language: 'es', translation: { language: 'en', text: 'The library extended its hours.' } };
const issues = [
  { revision: 'index-a', issueId: 'online-first', items: [article] },
  { revision: 'index-b', issueId: 'vol2-no1', items: [{ ...article, locator: 'item 1', abstractLocator: 'item 1, block 3' },
    { id: 'ED-81', locator: 'item 5', original: '  ', translation: { language: 'en', text: 'Unbacked note' } }] },
];
const catalogRow = (id, label, namespace, fields = {}) => ({ id, label, namespace, status: 'current', locator: `entry ${id}`, ...fields });
const first = { release: 'catalog-1', locator: 'catalog-1, inventory', records: [catalogRow('KIT-A', 'Starter kit', 'art', { count: 0 })] };
const second = { release: 'catalog-2', locator: 'catalog-2, inventory', records: [
  catalogRow('KIT-A', 'Retired kit', 'art', { status: 'deprecated', successors: ['KIT-B'] }),
  catalogRow('KIT-B', 'Starter kit', 'art', { aliases: ['B-OLD', 'START'], count: 0, payload: 'not for output' }),
  catalogRow('KIT-C', 'Starter kit (music)', 'music', { aliases: ['START'], relatedIds: ['KIT-B'] }),
  catalogRow('KIT-X', 'Bundle', 'art', { status: 'deprecated', successors: ['KIT-B', 'KIT-C'] }),
  catalogRow('KIT-D', 'Starter kit', 'music'), catalogRow('KIT-Z', 'Starter kit', 'music'),
] };
const before = { id: 'register-a', query: 'term=autumn', expectedPages: ['p1'], pages: [{ id: 'p1', rows: [
  { kind: 'status', id: 'CLS-2', linkedIds: ['ROOM-5'], status: 'scheduled', locator: 'row 2' },
  { kind: 'status', id: 'CLS-3', linkedIds: ['ROOM-7'], status: 'scheduled', locator: 'row 3' },
  { kind: 'recall', id: 'POSTER-1', version: 1, locator: 'row 4' },
] }] };
const after = { id: 'register-b', query: 'term=autumn', expectedPages: ['p1', 'p2'], pages: [{ id: 'p1', rows: [
  { kind: 'status', id: 'CLS-2', linkedIds: ['ROOM-5'], status: 'rescheduled', locator: 'row 6' },
  { kind: 'recall', id: 'POSTER-1', version: 2, locator: 'row 7' },
  { kind: 'guidance', id: 'GUIDE-1', stage: 'draft', locator: 'row 8' },
  { kind: 'report', id: 'LOG-1', clue: 'poster/room/time overlap', locator: 'row 9' },
  { kind: 'report', id: 'LOG-2', clue: 'poster/room/time overlap', locator: 'row 10' },
] }] };

test('keep reported and calculated ratios separate; a disputed denominator blocks pooling', () => {
  const [reported, derived] = effectLedger(effect.reported, effect.derived);
  assert.deepEqual(reported, { ...effect.reported, origin: 'reported' });
  assert.equal(derived.origin, 'derived');
  assert.equal(derived.scale, 'raw-ratio');
  assert.equal(derived.value, 2);
  assert.equal(derived.formula, '(a/(a+b))/(c/(c+d))');
  assert.equal(derived.denominator, 'success plus other in each group');
  assert.deepEqual(derived.cells, effect.derived.cells);
  assert.equal(derived.pooling, 'blocked');
  const clear = { ...effect.derived, denominatorDispute: null };
  assert.equal(effectLedger(effect.reported, clear)[1].pooling, 'review-required');
  const invalid = effectLedger(effect.reported, { ...clear, cells: { ...clear.cells, c: { count: 0, locator: 'table 2, row 3, col 2' } } })[1];
  assert.equal(invalid.value, null);
  assert.equal(invalid.pooling, 'blocked');
});

test('supersession preserves the old version and does not convert omissions to absences', () => {
  const [absent, omitted, warning] = noticeHistory(notices);
  assert.deepEqual([absent.revision, absent.state, absent.locator], [1, 'explicitly-absent', 'p. 2, line 4']);
  assert.deepEqual(absent.supersededBy, [{ revision: 2, locator: 'p. 1, warning' }]);
  assert.deepEqual([omitted.state, omitted.locator, omitted.supersededBy], ['not-reported', 'p. 3, access section', []]);
  assert.deepEqual([warning.revision, warning.state, warning.locator], [2, 'stated', 'p. 1, warning']);
});

test('anchor online-first and numbered issue sightings to the same ID, not to abstract text', () => {
  const digest = issueDigest(issues);
  assert.deepEqual([...digest.keys()], ['ED-72', 'ED-81']);
  const sightings = digest.get('ED-72');
  assert.deepEqual(sightings.map(row => [row.revision, row.issueId, row.locator]),
    [['index-a', 'online-first', 'item 4'], ['index-b', 'vol2-no1', 'item 1']]);
  assert.deepEqual(sightings[0].abstract, { state: 'available', locator: 'item 4, block 2',
    original: { language: 'es', text: article.original }, translation: article.translation });
  assert.deepEqual(digest.get('ED-81')[0].abstract,
    { state: 'unavailable', locator: 'item 5', original: null, translation: null });
});

test('retain version-qualified statuses, explicit redirects, collisions, and unavailable counts', () => {
  assert.equal(lookupCatalog(first, { key: 'KIT-A' }).state, 'current');
  const redirect = lookupCatalog(second, { key: 'KIT-A' });
  assert.deepEqual([redirect.release, redirect.locator, redirect.state, redirect.candidates[0].locator],
    ['catalog-2', 'catalog-2, inventory', 'deprecated', 'entry KIT-A']);
  assert.deepEqual(redirect.successor, { release: 'catalog-2', id: 'KIT-B', status: 'current', locator: 'entry KIT-B' });
  const label = { key: 'Starter kit', by: 'label' };
  assert.deepEqual(lookupCatalog(first, label).candidates.map(row => row.id), ['KIT-A']);
  const collision = lookupCatalog(second, label);
  assert.equal(collision.state, 'ambiguous');
  assert.deepEqual(collision.candidates.map(row => row.id), ['KIT-B', 'KIT-D', 'KIT-Z']);
  const alias = lookupCatalog(second, { key: 'START' });
  assert.equal(alias.state, 'ambiguous');
  assert.deepEqual(alias.candidates.map(row => [row.id, row.count]), [['KIT-B', 0], ['KIT-C', null]]);
  assert.deepEqual(alias.candidates[1].relatedIds, ['KIT-B']);
  assert.equal(lookupCatalog(second, { key: 'START', namespace: 'music' }).candidates[0].id, 'KIT-C');
  assert.deepEqual(lookupCatalog(second, { key: 'B-OLD' }).candidates[0],
    { id: 'KIT-B', namespace: 'art', locator: 'entry KIT-B', status: 'current', successors: [], relatedIds: [], count: 0 });
  const split = lookupCatalog(second, { key: 'KIT-X' });
  assert.equal(split.state, 'ambiguous');
  assert.deepEqual(split.candidates[0].successors, ['KIT-B', 'KIT-C']);
  assert.equal(split.successor, null);
  assert.deepEqual(lookupCatalog(second, { key: 'KIT-AA' }),
    { release: 'catalog-2', locator: 'catalog-2, inventory', state: 'unknown', candidates: [], successor: null });
});

test('preserve status changes and possible duplicates without filling partial coverage', () => {
  const options = { guidanceId: 'GUIDE-1', recallId: 'POSTER-1' };
  const result = reconcileSnapshots(before, after, options);
  assert.deepEqual(result.captures, [
    { id: 'register-a', query: 'term=autumn', expectedPages: ['p1'], heldPages: ['p1'], missingPages: [], state: 'complete' },
    { id: 'register-b', query: 'term=autumn', expectedPages: ['p1', 'p2'], heldPages: ['p1'], missingPages: ['p2'], state: 'partial' },
  ]);
  const [changed, missing] = result.changes;
  assert.deepEqual([changed.id, changed.kind, changed.before.status, changed.after.status],
    ['CLS-2', 'status-change', 'scheduled', 'rescheduled']);
  assert.deepEqual([changed.before.linkedIds, changed.after.linkedIds, missing.linkedIds], [['ROOM-5'], ['ROOM-5'], ['ROOM-7']]);
  assert.deepEqual(changed.after.source, { snapshot: 'register-b', page: 'p1', locator: 'row 6' });
  assert.deepEqual([missing.id, missing.kind, missing.coverage], ['CLS-3', 'not-seen', 'partial']);
  assert.deepEqual(result.recallVersions.map(row => [row.version, row.source.snapshot]), [[1, 'register-a'], [2, 'register-b']]);
  assert.equal(result.latestCapturedRecall.version, 2);
  assert.equal(result.guidance.draft.state, 'available');
  assert.deepEqual(result.guidance.final, { state: 'unavailable', coverage: 'partial' });
  assert.deepEqual(result.reports.map(row => row.id), ['LOG-1', 'LOG-2']);
  assert.deepEqual(result.possibleDuplicates, [{ state: 'potential-duplicate-unconfirmed', reports: result.reports }]);
  assert.equal(reconcileSnapshots(before, { ...after, expectedPages: null }, options).changes[1].coverage, 'unknown');
  assert.throws(() => reconcileSnapshots(before, { ...after, query: 'term=spring' }, options), /queries differ/);
});
