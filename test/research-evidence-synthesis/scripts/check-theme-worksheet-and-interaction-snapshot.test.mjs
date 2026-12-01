import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { interactionEvidence, outlinePin, sectionPin, surveyWorksheet } from '../../../skills/research-evidence-synthesis/scripts/check-theme-worksheet-and-interaction-snapshot.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const paper = (id, workId, excerpt, stance) => ({ id, workId, sourceSha256: sha(`${workId}\n${excerpt}\n`), locator: 'line 2', excerpt, stance });
const seed = paper('p1', 'ramp-log', 'The blue ramp gave a longer roll in tray A.', 'supporting');
const contrary = paper('p2', 'second-log', 'The blue ramp gave a shorter roll in tray B.', 'contrary');
const earlier = paper('p3', 'marks-log', 'The first distance mark was legible.', 'supporting');
const replacement = paper('p4', 'marks-correction', 'The second distance mark was legible.', 'supporting');
const outline = Object.freeze([
  Object.freeze({ id: 'roll', title: 'Roll distance' }),
  Object.freeze({ id: 'marks', title: 'Distance marks' }),
]);
const frozen = sha(JSON.stringify([['roll', 'Roll distance'], ['marks', 'Distance marks']]));
const search = (id, sectionId, source, query, terminal, count, failure = null) =>
  ({ id, sectionId, source, query, terminal, count, failure });
const rampExport = JSON.stringify([seed.excerpt, contrary.excerpt]);
function searchHeld(id, sectionId, source, query, bytes) {
  let passages;
  try {
    passages = JSON.parse(bytes);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return search(id, sectionId, source, query, false, null, 'Export unreadable');
  }
  return search(id, sectionId, source, query, true,
    passages.filter(passage => passage.toLowerCase().includes(query)).length);
}
function survey() {
  return { outline, outlineSha256: frozen, cap: 3, passages: [seed, contrary, earlier, replacement],
    sections: [
      { id: 'roll', passageIds: ['p1', 'p2'], minimumWorks: 2, approval: sectionPin(frozen, 'roll', [seed, contrary]), followUpId: null },
      { id: 'marks', passageIds: ['p3'], minimumWorks: 1, approval: sectionPin(frozen, 'marks', [earlier]), followUpId: null },
    ],
    searches: [searchHeld('found', 'roll', 'toy-index-a', 'blue ramp', rampExport)],
    chain: { seedId: 'ramp-log', edges: [
      { citing: 'ramp-log', cited: 'tray-method', locator: 'toy export, row 1' },
      { citing: 'second-log', cited: 'tray-method', locator: 'toy export, row 2' },
    ] },
    comparison: { sectionId: 'roll', supportingId: 'p1', contraryId: 'p2' },
  };
}
function capped(record) {
  const marks = record.sections[1];
  marks.followUpId = 'follow';
  record.searches.push(
    searchHeld('zero', 'marks', 'toy-index-a', 'mark legibility', rampExport),
    searchHeld('error', 'marks', 'toy-index-b', 'distance markings', '['),
    search('follow', 'marks', 'toy-index-c', 'graduated markings', false, null),
  );
  return marks;
}

test('original: a citation change stales only its own receipt, and the unanswered section stays open in the packet', () => {
  assert.equal(outlinePin(outline), frozen);
  const record = survey();
  const before = surveyWorksheet(record);
  assert.equal(before.packetStatus, 'approvals-current');
  assert.deepEqual(before.sections.map(row => [row.id, row.status]), [['roll', 'approved'], ['marks', 'approved']]);
  const marks = capped(record);
  assert.equal(surveyWorksheet(record).sections[1].approvalStatus, 'current');
  assert.equal(surveyWorksheet(record).sections[1].status, 'open');
  marks.passageIds = ['p4'];
  const after = surveyWorksheet(record);
  assert.equal(after.outlineSha256, frozen);
  assert.equal(after.packetStatus, 'held');
  assert.deepEqual(after.sections.map(row => [row.id, row.approvalStatus, row.status]),
    [['roll', 'current', 'approved'], ['marks', 'stale', 'open']]);
  assert.notEqual(after.sections[1].currentSha256, marks.approval);
  assert.deepEqual(after.sections[1].citations, [replacement]);
  assert.throws(() => surveyWorksheet({ ...record, outline: [...outline].reverse() }), /Frozen outline mismatch/);
});

test('original: an oriented discovery chain links a contrary passage to the same comparison without treating an edge as support', () => {
  const record = survey();
  const result = surveyWorksheet(record);
  assert.deepEqual(result.comparison, { sectionId: 'roll', supporting: seed, contrary });
  assert.deepEqual(result.discovery, { seedId: 'ramp-log', edges: [
    { citing: 'ramp-log', cited: 'tray-method', locator: 'toy export, row 1', use: 'discovery-only' },
    { citing: 'second-log', cited: 'tray-method', locator: 'toy export, row 2', use: 'discovery-only' },
  ] });
  const unmatched = structuredClone(record);
  unmatched.chain.edges[1].citing = 'other-log';
  assert.throws(() => surveyWorksheet(unmatched), /Comparison is not attributed/);
  const reversed = structuredClone(record);
  reversed.chain.edges[1] = { citing: 'tray-method', cited: 'second-log', locator: 'toy export, row 2' };
  assert.throws(() => surveyWorksheet(reversed), /Invalid citing-to-cited orientation/);
});

test('consolidated: the capped worksheet distinguishes terminal zero, failed source, thin theme and unrun follow-up', () => {
  const record = survey();
  capped(record).minimumWorks = 2;
  const result = surveyWorksheet(record);
  assert.equal(result.atCap, true);
  assert.equal(result.attempts, 3);
  assert.deepEqual(result.searches.slice(1).map(row => [row.id, row.source, row.status, row.count, row.failure]), [
    ['zero', 'toy-index-a', 'empty', 0, undefined],
    ['error', 'toy-index-b', 'failed', null, 'Export unreadable'],
    ['follow', 'toy-index-c', 'unrun', null, null],
  ]);
  const marks = result.sections[1];
  assert.deepEqual([marks.coverage, marks.distinctWorks, marks.followUpId, marks.status], ['thin', 1, 'follow', 'open']);
  assert.throws(() => surveyWorksheet({ ...record, searches: record.searches.filter(row => row.id !== 'follow') }), /unrun follow-up/);
  record.searches[2].count = 0;
  assert.throws(() => surveyWorksheet(record), /Invalid search outcome/);
});

// Invented ornamental-plant labels are opaque; there are no sequences, real datasets, or biological claims.
function interaction() {
  const release = 'toy-garden-r2';
  const pair = (id, to, evidenceIds, coverage = 'available', unmappedIds = []) =>
    ({ id, from: 'toy-gene-A', to, evidenceIds, coverage, unmappedIds });
  const row = (id, pairId, type, locator, review, stance = 'supports', revision = release) =>
    ({ id, pairId, type, locator, release: revision, stance, review });
  const pairs = [
    pair('held', 'toy-gene-B', ['e1', 'e2']), pair('mixed', 'toy-gene-C', ['e3', 'e4']),
    pair('unknown', 'toy-gene-X', ['e5'], 'available', ['toy-gene-X']), pair('stale', 'toy-gene-D', ['e6']),
    pair('gap', 'toy-gene-E', [], 'unavailable'), pair('tentative', 'toy-gene-F', ['e7']),
  ];
  const evidence = [
    row('e1', 'held', 'fabricated enrichment', 'held sheet, row 1', 'corroborated'),
    row('e2', 'held', 'fabricated cross-reference', 'held sheet, row 2', 'provisional'),
    row('e3', 'mixed', 'fabricated assertion', 'held sheet, row 3', 'corroborated'),
    row('e4', 'mixed', 'fabricated contrary assertion', 'held sheet, row 4', 'provisional', 'contradicts'),
    row('e5', 'unknown', 'fabricated enrichment', 'held sheet, row 5', 'corroborated'),
    row('e6', 'stale', 'fabricated enrichment', 'old sheet, row 6', 'corroborated', 'supports', 'toy-garden-r1'),
    row('e7', 'tentative', 'fabricated cross-reference', 'held sheet, row 7', 'provisional'),
  ];
  return { snapshotSha256: sha(JSON.stringify([release, pairs, evidence])), release, denominatorSize: 6, pairs, evidence };
}

test('enrichment original: retain stale annotation and one unmapped gene outside release-bound support', () => {
  const record = interaction();
  const result = interactionEvidence(record);
  assert.deepEqual([result.release, result.denominatorSize, result.snapshotSha256], ['toy-garden-r2', 6, record.snapshotSha256]);
  assert.deepEqual(result.supportedIds, ['held']);
  assert.deepEqual(result.quarantine, [{ id: 'unknown', unmappedIds: ['toy-gene-X'] }]);
  assert.deepEqual(result.rows[3].evidence, [{ id: 'e6', type: 'fabricated enrichment', locator: 'old sheet, row 6',
    release: 'toy-garden-r1', stance: 'supports', review: 'corroborated', currency: 'stale' }]);
  assert.equal(result.rows[3].status, 'stale-only');
});

test('interaction original: preserve corroborated and provisional types and anchors, keeping unavailable coverage unknown', () => {
  const record = interaction();
  const result = interactionEvidence(record);
  assert.deepEqual(result.rows[0].evidence.map(row => [row.id, row.type, row.locator, row.review]), [
    ['e1', 'fabricated enrichment', 'held sheet, row 1', 'corroborated'],
    ['e2', 'fabricated cross-reference', 'held sheet, row 2', 'provisional'],
  ]);
  assert.equal(result.rows[5].status, 'provisional');
  assert.deepEqual(result.rows[4], { id: 'gap', from: 'toy-gene-A', to: 'toy-gene-E', unmappedIds: [],
    coverage: 'unavailable', status: 'coverage-unavailable', evidence: [] });
  assert.equal(result.biologicalAbsence, 'not-inferred');
});

test('graph consolidated: reconcile the entire denominator and evidence IDs, preserving opposed reports and unmapped IDs', () => {
  const record = interaction();
  const result = interactionEvidence(record);
  assert.deepEqual(result.rows.map(row => [row.id, row.status]), [
    ['held', 'supported'], ['mixed', 'conflicting'], ['unknown', 'unmapped'], ['stale', 'stale-only'],
    ['gap', 'coverage-unavailable'], ['tentative', 'provisional'],
  ]);
  assert.equal(result.rows.length, result.denominatorSize);
  assert.deepEqual(result.rows.flatMap(row => row.evidence.map(ev => ev.id)), ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7']);
  assert.deepEqual(result.rows[1].evidence.map(ev => [ev.id, ev.stance]), [['e3', 'supports'], ['e4', 'contradicts']]);
  assert.deepEqual(result.quarantine, [{ id: 'unknown', unmappedIds: ['toy-gene-X'] }]);
  assert.equal(result.biologicalAbsence, 'not-inferred');
  assert.throws(() => interactionEvidence({ ...record, denominatorSize: 5 }), /denominator mismatch/);
  const wrongLink = structuredClone(record);
  wrongLink.pairs[1].evidenceIds[1] = 'e7';
  assert.throws(() => interactionEvidence(wrongLink), /misbound evidence/);
  wrongLink.pairs[1].evidenceIds = ['e3'];
  assert.throws(() => interactionEvidence(wrongLink), /Unlinked evidence/);
  const changedSnapshot = structuredClone(record);
  changedSnapshot.evidence[0].locator = 'held sheet, row 99';
  assert.throws(() => interactionEvidence(changedSnapshot), /Held snapshot mismatch/);
});
