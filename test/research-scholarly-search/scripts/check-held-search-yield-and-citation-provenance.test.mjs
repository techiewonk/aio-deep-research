import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replayPatentFamilies, replaySearch, summarizeSyllabi } from '../../../skills/research-scholarly-search/scripts/check-held-search-yield-and-citation-provenance.mjs';

const result = (id, lineage = null, cell = null) => ({ id, lineage, cell });
const root = (id, round, records, extra = {}) => ({ id, round, source: 'held-catalog', kind: 'search',
  query: 'library shelf signs', parent: null, reason: 'held terminal page', status: 'captured', records, ...extra });
const blocked = { id: 'offline-index', round: 1, source: 'disabled-index', kind: 'search',
  query: 'library shelf signs', parent: null, reason: 'source disabled', status: 'blocked' };
const target = (parent = 'initial') => ({ id: 'compare', round: 2, source: 'held-catalog', kind: 'follow-up',
  query: 'library shelf signs versus colour tabs', parent, gap: 'comparator',
  reason: 'held targeted export reviewed', status: 'captured', records: [result('sign-v1', 'cohort-a', 'intervention')] });
const edge = (id, kind, round, parent, records) => ({ id, kind, round, parent, records,
  source: 'held-citation-index', query: `held-${kind}-of-${parent}`, status: 'captured', reason: 'held edge batch ended' });
const required = ['intervention', 'comparator'];
const runTwo = attempts => replaySearch({ roundCap: 2, cells: required, attempts });
const runThree = attempts => replaySearch({ roundCap: 3, cells: required, attempts });
const seed = result('sign-v1', 'cohort-a', 'intervention');

test('deb540 original: sentinel miss, one changed query, attached citation expansion and branch stops', () => {
  const receipt = runTwo([root('initial', 1, [seed], { sentinel: 'known-paper-v1' }), target(),
    edge('forward', 'forward', 2, 'compare', [result('note-v1', 'cohort-a')])]);
  assert.deepEqual(receipt.branches[0].knownPaper, { id: 'known-paper-v1', found: false });
  assert.deepEqual(receipt.branches.slice(1).map(({ kind, parent, query, stopReason }) => [kind, parent, query, stopReason]), [
    ['follow-up', 'initial', 'library shelf signs versus colour tabs', 'held targeted export reviewed'],
    ['forward', 'compare', 'held-forward-of-compare', 'held edge batch ended'],
  ]);
  assert.equal(receipt.branches[0].stopReason, 'held terminal page');
  assert.throws(() => runTwo([root('initial', 1, [seed]), { ...target(), query: 'library shelf signs' }]), /change the query/);
  assert.throws(() => runTwo([root('initial', 1, [seed]), edge('forward', 'forward', 2, 'absent', [])]), /captured parent/);
});

test('deb540 consolidated: held targeted follow-up and blocked branch at cap leave comparator open', () => {
  const receipt = runTwo([root('initial', 1, [], { sentinel: 'known-paper-v1' }), blocked, target()]);
  assert.deepEqual(receipt.branches.filter(row => row.kind === 'follow-up').map(row => [row.id, row.gap, row.status]),
    [['compare', 'comparator', 'captured']]);
  assert.deepEqual(receipt.blocked, ['offline-index']);
  assert.equal(receipt.branches[1].stopReason, 'source disabled');
  assert.deepEqual(receipt.stop, { reason: 'round-cap', afterRound: 2 });
  assert.deepEqual(receipt.gaps, ['comparator']);
});

function yieldRows() {
  return [root('first', 1, [seed, result('shelf-v1', 'cohort-b'), result('tab-v1', 'cohort-c'), seed]),
    root('second', 2, [seed, result('shelf-v2', 'cohort-b')]), root('third', 3, [result('tab-v1', 'cohort-c')])];
}

test('f495a0 original: three rounds dedupe exact identities, not revisions or lineages', () => {
  const receipt = runThree(yieldRows());
  assert.deepEqual(receipt.rounds.map(row => [row.newExact, row.newDeclaredLineages]), [[3, 3], [1, 0], [0, 0]]);
  assert.equal(receipt.decliningYield, true);
  assert.equal(receipt.sufficiency, 'unconfirmed-missing-cell');
});

test('f495a0 consolidated: declining held yield does not authorize a sufficiency stop', () => {
  const rows = yieldRows();
  rows[2] = root('third', 3, []);
  const receipt = runThree(rows);
  assert.deepEqual(receipt.rounds.map(row => row.newExact), [3, 1, 0]);
  assert.deepEqual(receipt.gaps, ['comparator']);
  assert.deepEqual(receipt.stop, { reason: 'round-cap', afterRound: 3 });
  const missingThird = runThree(rows.slice(0, 2));
  assert.equal(missingThird.rounds[2].newExact, null);
  assert.equal(missingThird.decliningYield, false);
});

function syllabusFixture() {
  const fields = ['design', 'history', 'education', 'unsampled'];
  const titles = ['Shelf Sign Workbook', 'Library Corners'];
  const syllabi = Array.from({ length: 8 }, (_, i) => ({ id: `design-${i}`, field: 'design',
    assigned: [...(i < 5 ? [titles[0]] : []), ...(i === 0 ? [titles[1]] : [])] }));
  syllabi.push(...fields.slice(1, 3).map(field => ({ id: field, field, assigned: [titles[1]] })));
  return { fields, titles, syllabi };
}

test('7c614e original: narrow high raw count and broad lower count retain all sample denominators', () => {
  const { fields, titles, syllabi } = syllabusFixture();
  const receipt = summarizeSyllabi(fields, titles, syllabi);
  assert.equal(receipt.sampleSize, 10);
  assert.equal(receipt.normalizedFieldDenominator, 3);
  const [narrow, broad] = receipt.rows;
  assert.deepEqual(narrow.fieldCoverage.map(row => [row.field, row.assigned, row.sampled]), [
    ['design', 5, 8], ['history', 0, 1], ['education', 0, 1], ['unsampled', 0, 0],
  ]);
  assert.deepEqual(broad.fieldCoverage.map(row => row.assigned), [1, 1, 1, 0]);
  assert.equal(narrow.normalizedFieldRate, 5 / 24);
  assert.equal(broad.normalizedFieldRate, 17 / 24);
});

test('7c614e consolidated: rank inversion and pair count are distinct from citation evidence', () => {
  const { fields, titles, syllabi } = syllabusFixture();
  const receipt = summarizeSyllabi(fields, titles, syllabi);
  assert.deepEqual(receipt.syllabusCountOrder, titles);
  assert.deepEqual(receipt.normalizedFieldRateOrder, [...titles].reverse());
  assert.deepEqual(receipt.rows.map(row => [row.syllabusCount, row.fieldCoverage.map(field => field.sampled)]),
    [[5, [8, 1, 1, 0]], [3, [8, 1, 1, 0]]]);
  assert.deepEqual(receipt.coAssignments, [{ titles: ['Library Corners', 'Shelf Sign Workbook'], syllabusCount: 1 }]);
});

test('c796c2 original: reversed raw and normalized ranks and separately labeled co-assignment', () => {
  const fields = ['design', 'education'];
  const titles = ['A Workbook', 'B Workbook'];
  const rows = [['a', 'design', titles], ['b', 'design', [titles[0]]], ['c', 'design', [titles[0]]],
    ['d', 'education', [titles[1]]]].map(([id, field, assigned]) => ({ id, field, assigned }));
  const receipt = summarizeSyllabi(fields, titles, rows);
  assert.deepEqual(receipt.syllabusCountOrder, titles);
  assert.deepEqual(receipt.normalizedFieldRateOrder, [...titles].reverse());
  assert.deepEqual(receipt.coAssignments, [{ titles, syllabusCount: 1 }]);
  assert.throws(() => summarizeSyllabi(fields, titles, [...rows, rows[0]]), /duplicate syllabus/);
});

test('c796c2 consolidated: a second pair preserves denominators and co-assignment measure', () => {
  const { fields, titles, syllabi } = syllabusFixture();
  syllabi[1].assigned.push(titles[1]);
  const receipt = summarizeSyllabi(fields, titles, syllabi);
  assert.deepEqual(receipt.syllabusCountOrder, titles);
  assert.deepEqual(receipt.normalizedFieldRateOrder, [...titles].reverse());
  assert.deepEqual(receipt.rows[1].fieldCoverage, [
    { field: 'design', assigned: 2, sampled: 8 }, { field: 'history', assigned: 1, sampled: 1 },
    { field: 'education', assigned: 1, sampled: 1 }, { field: 'unsampled', assigned: 0, sampled: 0 },
  ]);
  assert.equal(receipt.coAssignments[0].syllabusCount, 2);
  assert.doesNotMatch(JSON.stringify(receipt), /citation/i);
});

function patentFixture() {
  const asset = new URL('../../../skills/research-scholarly-search/assets/held-search-yield-and-citation-provenance.md', import.meta.url);
  const source = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(asset)).replaceAll('\r\n', '\n');
  const blocks = [...source.matchAll(/^```json patent-snapshot\n([\s\S]*?)\n```$/gm)];
  assert.equal(blocks.length, 1);
  return Buffer.from(blocks[0][1]);
}
const patentPin = '12b625d7126595eccc4fccb9540a84c222ed32b2b085bd1d8210f7bb626eac24';

test('e93096 original: six frozen publications retain directed locators and family rank changes', () => {
  const bytes = patentFixture();
  const receipt = replayPatentFamilies(bytes, patentPin);
  assert.equal(receipt.publicationGraph.degreeOrder.length, 6);
  assert.deepEqual(receipt.familyGraph.degreeOrder.map(row => [row.id, row.degree]), [
    ['tab-family', 3], ['sign-family', 2], ['clip-family', 2], ['stand-family', 2], ['tray-family', 1],
  ]);
  assert.deepEqual(receipt.directed[0], { citing: 'clip', cited: 'sign-a',
    locator: { sha256: patentPin, pointer: '/citations/0' } });
  assert.deepEqual([receipt.publicationGraph.bridgeCount, receipt.familyGraph.bridgeCount, receipt.bridgeDelta], [5, 2, -3]);
  assert.equal(receipt.technicalSupport, 'not-inferred');
  assert.throws(() => replayPatentFamilies(Buffer.concat([bytes, Buffer.from('\n')]), patentPin), /SHA-256 mismatch/);
});

test('e93096 consolidated: collapse does not erase row locators or leave projected parallel edges', () => {
  const snapshot = JSON.parse(patentFixture());
  snapshot.citations.push({ citing: 'sign-a', cited: 'clip' });
  const bytes = Buffer.from(JSON.stringify(snapshot));
  const pin = createHash('sha256').update(bytes).digest('hex');
  const receipt = replayPatentFamilies(bytes, pin);
  assert.deepEqual(receipt.directed, snapshot.citations.map((row, index) => ({ ...row,
    locator: { sha256: pin, pointer: `/citations/${index}` } })));
  assert.deepEqual(receipt.familyGraph.bridges, [['stand-family', 'tab-family'], ['tray-family', 'stand-family']]);
  assert.deepEqual([receipt.publicationGraph.bridgeCount, receipt.familyGraph.bridgeCount, receipt.bridgeDelta], [5, 2, -3]);
});

test('031990 original: same-cohort forward reports add no declared lineage; backward lead remains unresolved', () => {
  const receipt = runThree([root('seed', 1, [seed]),
    edge('forward', 'forward', 2, 'seed', ['follow-v1', 'follow-v2', 'follow-v3'].map(id => result(id, 'cohort-a'))),
    edge('back', 'backward', 3, 'seed', [result('prior-v1')])]);
  const [, forward, back] = receipt.branches;
  assert.deepEqual([forward.kind, forward.newExact, forward.newDeclaredLineages],
    ['forward', ['follow-v1', 'follow-v2', 'follow-v3'], []]);
  assert.deepEqual([back.kind, back.unresolvedLineage, back.newDeclaredLineages], ['backward', ['prior-v1'], []]);
  assert.equal(receipt.independence, 'unconfirmed-unresolved-lineage');
  assert.deepEqual(receipt.stop, { reason: 'round-cap', afterRound: 3 });
});

test('031990 consolidated: citation batches yield 3/1/0 with a missing cell, not a sufficiency stop', () => {
  const receipt = runThree([root('seed', 1, [seed, result('shelf-v1', 'cohort-b'), result('tab-v1', 'cohort-c')]),
    edge('forward', 'forward', 2, 'seed', [result('follow-v1', 'cohort-a'), seed]),
    edge('back', 'backward', 3, 'seed', [seed])]);
  assert.deepEqual(receipt.rounds.map(row => row.newExact), [3, 1, 0]);
  assert.deepEqual(receipt.gaps, ['comparator']);
  assert.equal(receipt.sufficiency, 'unconfirmed-missing-cell');
  assert.equal(receipt.stop.reason, 'round-cap');
  assert.throws(() => runTwo([root('seed', 1, [seed]),
    edge('back', 'backward', 2, 'seed', [result(seed.id, 'different-cohort')])]), /Conflicting lineage/);
});

test('3dc853 original: continue held local replay while a disabled source remains blocked', () => {
  const receipt = runTwo([blocked, root('local-start', 1, [seed]), target('local-start')]);
  assert.equal(receipt.branches[0].status, 'blocked');
  assert.equal(receipt.branches[0].stopReason, 'source disabled');
  assert.ok(!Object.hasOwn(receipt.branches[0], 'records'));
  assert.equal(receipt.branches[2].status, 'captured');
  assert.equal(receipt.sourceCoverage, 'blocked-sources-remain');
  assert.deepEqual(receipt.stop, { reason: 'round-cap', afterRound: 2 });
  assert.throws(() => runTwo([{ ...blocked, records: [] }]), /cannot claim results/);
});

test('3dc853 consolidated: targeted held follow-up with disabled source still leaves comparator open', () => {
  const unavailable = { ...blocked, id: 'other-index', round: 2, reason: 'index not available offline' };
  const receipt = runTwo([root('initial', 1, [seed]), unavailable, target()]);
  assert.deepEqual(receipt.branches.filter(branch => branch.kind === 'follow-up').map(branch => [branch.gap, branch.status]),
    [['comparator', 'captured']]);
  assert.deepEqual(receipt.blocked, ['other-index']);
  assert.equal(receipt.branches[1].stopReason, 'index not available offline');
  assert.deepEqual(receipt.gaps, ['comparator']);
  assert.equal(receipt.stop.reason, 'round-cap');
});

test('3e7e20 original: log targeted second query and reject any branch beyond fixed cap', () => {
  const rows = [root('initial', 1, [seed]), target()];
  const receipt = runTwo(rows);
  const [, second] = receipt.branches;
  assert.deepEqual([second.round, second.parent, second.gap, second.query],
    [2, 'initial', 'comparator', 'library shelf signs versus colour tabs']);
  assert.deepEqual(receipt.stop, { reason: 'round-cap', afterRound: 2 });
  assert.deepEqual(receipt.gaps, ['comparator']);
  assert.throws(() => runTwo([...rows, root('over-cap', 3, [])]), /round cap exceeded/);
});

test('3e7e20 consolidated: one held comparator follow-up at cap even with blocked source and zero hits', () => {
  const receipt = runTwo([root('initial', 1, [seed]), blocked, { ...target(), records: [], reason: 'held empty export' }]);
  assert.deepEqual(receipt.branches.filter(branch => branch.kind === 'follow-up').map(branch => [branch.status, branch.stopReason]),
    [['captured', 'held empty export']]);
  assert.deepEqual(receipt.rounds.map(row => row.newExact), [1, 0]);
  assert.deepEqual(receipt.blocked, ['offline-index']);
  assert.deepEqual(receipt.gaps, ['comparator']);
  assert.equal(receipt.stop.reason, 'round-cap');
});
