import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  refreshClaimIndex, queryClaimIndex, measurementBrief, intakeReceipts, auditHeldSmallStudyEffects,
} from '../../../skills/research-evidence-synthesis/scripts/check-held-evidence-index-and-receipts.mjs';

const digest = label => createHash('sha256').update(`fictional:${label}`).digest('hex');
const anchor = (sourceId, locator) => ({ sourceId, sourceSha256: digest(sourceId), locator });
const relation = (id, type, target, locator, review = 'reviewed') => ({ id, type, target, locator, review });
const scope = { population: 'Practice groups', outcome: 'Completed cards', comparator: 'Blank label', window: 'One session' };
const claim = (id, polarity, locator, excerpt) => ({ id, topic: 'labels', proposition: 'Labels increase card completion.', polarity, scope, excerpt, locator });
const note = (id, paperId, supersedes, path, edges, claims) => ({ id, paperId, supersedes, path, sourceSha256: digest(id), edges, claims });

test('claim index: grounded joins, disclosure of both sides, refresh diff, and resume', () => {
  const a1 = note('a1', 'a', null, 'notes/a-old.md', [
    relation('r1', 'discusses-construct', 'labels', 'p. 1, heading 2'),
    relation('r2', 'authored-by', 'author-k', 'p. 1, byline'),
  ], [claim('c1', 'affirms', 'p. 2, paragraph 1', 'More cards were finished with labels.')]);
  const b1 = note('b1', 'b', null, 'notes/b.md', [
    relation('r3', 'discusses-construct', 'labels', 'p. 2, heading 1'),
    relation('r4', 'authored-by', 'author-k', 'p. 1, byline'),
    relation('r5', 'authored-by', 'author-m', 'p. 3, margin note', 'unreviewed'),
    relation('r6', 'discusses-construct', 'untested', 'p. 3, margin note', 'unreviewed'),
  ], [claim('c2', 'denies', 'p. 4, paragraph 2', 'Labels did not increase completion.')]);
  const initial = refreshClaimIndex(null, { notes: [b1, a1] });
  const renamed = { ...a1, path: 'notes/archive/a-first.md' };
  const a2 = note('a2', 'a', 'a1', 'notes/a-current.md', [
    relation('r7', 'discusses-construct', 'labels', 'p. 1, heading 1'),
    relation('r8', 'authored-by', 'author-k', 'p. 1, byline'),
    relation('r9', 'discusses-construct', 'sorting', 'p. 2, heading 1'),
  ], [claim('c3', 'affirms', 'p. 3, paragraph 1', 'The corrected count still favors labels.')]);
  const followUps = [{ id: 'f1', topic: 'labels', note: 'Check completion in a longer session.', locator: 'Queue item 1' }];
  const refresh = { notes: [renamed, a2], followUps };
  const next = refreshClaimIndex(JSON.parse(JSON.stringify(initial.snapshot)), refresh);
  assert.deepEqual(next.changedPages, ['concepts/labels.md', 'concepts/sorting.md', 'papers/a.md']);
  assert.deepEqual(next.pages['papers/a.md'], [
    { revision: 'a1', path: 'notes/archive/a-first.md', status: 'superseded' },
    { revision: 'a2', path: 'notes/a-current.md', status: 'current' },
  ]);
  assert.deepEqual(next.pages['concepts/sorting.md'], [{ paperId: 'a', revision: 'a2', path: 'notes/a-current.md', status: 'current' }]);
  assert.equal(next.pages['concepts/untested.md'], undefined);
  const repeat = refreshClaimIndex(JSON.parse(JSON.stringify(next.snapshot)), refresh);
  assert.deepEqual(repeat.changedPages, []);
  assert.deepEqual(repeat.pages, next.pages);
  assert.deepEqual(repeat.snapshot, next.snapshot);

  const snapshot = JSON.parse(JSON.stringify(next.snapshot));
  const scoped = queryClaimIndex(snapshot, { topic: 'labels', author: 'author-k' });
  assert.deepEqual(scoped.revisions.map(row => [row.paperId, row.revision, row.status, row.sourceSha256, row.claims[0].locator]), [
    ['a', 'a1', 'superseded', digest('a1'), 'p. 2, paragraph 1'],
    ['a', 'a2', 'current', digest('a2'), 'p. 3, paragraph 1'],
    ['b', 'b1', 'current', digest('b1'), 'p. 4, paragraph 2'],
  ]);
  assert.deepEqual(scoped.revisions[2].edges.map(({ type, target, locator }) => [type, target, locator]), [
    ['discusses-construct', 'labels', 'p. 2, heading 1'], ['authored-by', 'author-k', 'p. 1, byline'],
  ]);
  assert.deepEqual(scoped.contradicts, [
    [{ revision: 'a1', claimId: 'c1' }, { revision: 'b1', claimId: 'c2' }],
    [{ revision: 'a2', claimId: 'c3' }, { revision: 'b1', claimId: 'c2' }],
  ]);
  assert.deepEqual(queryClaimIndex(snapshot, { topic: 'labels' }).followUps, [{ ...followUps[0], status: 'pending' }]);
  assert.equal(scoped.revisions[1].claims[0].excerpt, 'The corrected count still favors labels.');
  assert.deepEqual(queryClaimIndex(snapshot, { topic: 'labels', author: 'author-m' }).revisions, []);
  assert.deepEqual(queryClaimIndex(snapshot, { topic: 'untested' }).revisions, []);
  assert.throws(() => refreshClaimIndex(snapshot, { notes: [{ ...a1, claims: [] }] }), /Held revision changed/);
  assert.throws(() => refreshClaimIndex(null, { notes: [a2] }), /Invalid predecessor/);
  const unlike = { ...b1, claims: [{ ...b1.claims[0], scope: { ...scope, window: 'Two sessions' } }] };
  assert.deepEqual(queryClaimIndex(refreshClaimIndex(null, { notes: [a1, unlike] }).snapshot, { topic: 'labels' }).contradicts, []);
});

test('measurement brief: revisions and as-of dates do not collapse definitions or gaps', () => {
  const release = (id, jurisdiction, coverage, releaseDate, value, supersedes = null) => ({ id, jurisdiction,
    series: 'debt', coverage, releaseDate, asOf: '2024-12-31', value, unit: 'fictional credits', supersedes, ...anchor(id, 'Table A, row 2') });
  const initial = release('north-initial', 'north', 'Central offices', '2025-01-31', 51);
  const revised = release('north-revised', 'north', 'Central offices', '2025-02-28', 56, initial.id);
  const broad = release('north-broad', 'north', 'Central and district offices', '2025-02-28', 69);
  const south = release('south-initial', 'south', 'Central offices', '2025-01-31', 43);
  const ratings = [
    { id: 'rating-n', jurisdiction: 'north', scale: '0 to 10', value: 8, ...anchor('rating-n', 'Row 1') },
    { id: 'rating-s', jurisdiction: 'south', scale: '1 to 3', value: 2, ...anchor('rating-s', 'Row 1') },
  ];
  const inputs = { releases: [broad, revised, south, initial], ratings,
    expectedJurisdictions: ['north', 'south', 'west'], outlook: 'The balance will fall next year.' };
  const brief = measurementBrief(inputs);
  assert.deepEqual(brief.releases.filter(row => row.jurisdiction === 'north').map(row => [row.id, row.releaseDate, row.asOf, row.coverage, row.value, row.status]), [
    ['north-initial', '2025-01-31', '2024-12-31', 'Central offices', 51, 'superseded'],
    ['north-broad', '2025-02-28', '2024-12-31', 'Central and district offices', 69, 'current'],
    ['north-revised', '2025-02-28', '2024-12-31', 'Central offices', 56, 'current'],
  ]);
  assert.deepEqual(brief.incompatibleDefinitionSeries, ['debt']);
  assert.deepEqual(brief.ratings.incompatibleUnitFields, ['rating']);
  assert.deepEqual(brief.ratings.cells.map(row => [row.unit, row.value]), [['0 to 10', 8], ['1 to 3', 2]]);
  assert.equal(brief.pooling, 'withheld');
  assert.deepEqual(brief.missingReleases, [{ jurisdiction: 'west', status: 'unresolved' }]);
  assert.deepEqual(brief.outlook, { statement: inputs.outlook, status: 'unresolved', reason: 'No supporting outlook evidence evaluated.' });
  assert.throws(() => measurementBrief({ ...inputs, releases: [initial, { ...broad, supersedes: initial.id }] }), /Inconsistent release lineage/);
});

test('held intake keeps scope and partial/final receipts but does not verify self-attested citations', () => {
  const jobId = 'job-demo';
  const transferScope = 'Fictional card counts only';
  const supported = { id: 'c1', claim: 'The held record lists two card sets.', locator: 'Report §1' };
  const unsupported = { id: 'c2', claim: 'Labels caused the difference.', locator: 'Report §2', cited: 'Reference 5', verified: true };
  const receipt = (id, stage, receivedOn, contributions) => ({ id, jobId, transferScope, stage, receivedOn,
    ...anchor(id, 'Receipt heading'), contributions });
  const exports = [receipt('partial', 'partial', '2025-02-01', [supported]),
    receipt('final', 'final', '2025-02-02', [supported, unsupported])];
  const support = anchor('review-note', 'Table 1, row 1');
  const reviewedSupport = [{ id: 'c1', claim: supported.claim, ...support },
    { id: 'c2', claim: 'The difference was listed.', ...anchor('other-note', 'Table 2') }];
  const inputs = { jobId, transferScope, exports, reviewedSupport };
  const intake = intakeReceipts(inputs);
  assert.equal(intake.jobId, jobId);
  assert.equal(intake.transferScope, transferScope);
  assert.equal(intake.dispatch, 'not performed');
  assert.deepEqual(intake.receipts.map(row => [row.id, row.stage, row.receivedOn, row.sourceSha256]), [
    ['partial', 'partial', '2025-02-01', digest('partial')], ['final', 'final', '2025-02-02', digest('final')],
  ]);
  assert.deepEqual(intake.receipts[1].claims, [
    { id: 'c1', claim: supported.claim, exportLocator: 'Report §1', disposition: 'linked-to-held-review', support },
    { id: 'c2', claim: unsupported.claim, exportLocator: 'Report §2', disposition: 'quarantined', support: null },
  ]);
  assert.throws(() => intakeReceipts({ ...inputs, exports: [{ ...exports[0], transferScope: 'Different scope' }] }), /Inconsistent held export/);
});

test('reporting-bias audit withholds the same test everywhere and traces larger held points', () => {
  const studies = Array.from({ length: 10 }, (_, i) => ({ id: `study-${i + 1}`, revision: digest(`study-${i + 1}`),
    locator: `Result table, row ${i + 1}`, availability: 'available', status: 'assessed', reason: 'Fictional checked extraction',
    effect: i + 1, spread: (i + 1) / 10 }));
  const diagnostic = { finding: 'small-study-effects-reported', ...anchor('held-diagnostic', 'Summary row 2'), pointIds: studies.map(row => row.id) };
  const small = auditHeldSmallStudyEffects({ studies: studies.slice(0, 4), diagnostic: { ...diagnostic, pointIds: diagnostic.pointIds.slice(0, 4) } });
  assert.equal(small.diagnosticStatus, 'withheld');
  assert.equal(small.diagnosticSource, null);
  assert.equal(new Set(Object.values(small.diagnosticViews)).size, 1);
  assert.match(small.diagnosticViews.caption, /^Test withheld: Fewer than 10/);
  const large = auditHeldSmallStudyEffects({ studies, diagnostic });
  assert.equal(large.diagnosticStatus, 'supplied');
  assert.deepEqual(large.diagnosticSource, anchor('held-diagnostic', 'Summary row 2'));
  assert.deepEqual(large.points, studies.map(({ id, revision, locator, effect, spread }) => ({ id, revision, locator, effect, spread })));
  for (const text of Object.values(large.diagnosticViews)) {
    assert.match(text, /reports small-study effects \(association only\)/);
    assert.match(text, /No cause or absence of bias established/);
  }
  assert.equal(auditHeldSmallStudyEffects({ studies, diagnostic: { ...diagnostic, locator: '' } }).diagnosticStatus, 'withheld');
  assert.throws(() => auditHeldSmallStudyEffects({ studies: [{ ...studies[0], spread: 0 }, ...studies.slice(1)], diagnostic }), /positive spread/);
});
