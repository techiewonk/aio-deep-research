import assert from 'node:assert/strict';
import test from 'node:test';
import { compareRanks, readFixtureText, replayLookup } from '../../../skills/research-evidence-extraction/scripts/check-permitted-corpus-exact-lookup.mjs';

const map = { documentId: 'LANTERN-MAP', locator: { page: 2 },
  textSha256: '8583e35eee314c4899d890b9d4aa5b96091fdf213e6df351f219f802245793fd' };
const notes = { documentId: 'LANTERN-NOTES', locator: { heading: 'Route' },
  textSha256: 'ed9a3cd5ef9cb450467dbb4d8845313937bd996d01e5d5a5ef4386875b740344' };
const changedNotes = { ...notes, textSha256: '704d8dbc69369982de0f14d48722ee8fe7a6e57663e82e0743a552e2ac117925' };
const mapHit = { ...map, text: 'The map marks paper lanterns. Each lane ends at paper lanterns.', starts: [14, 48], count: 2 };
const notesHit = { ...notes, text: 'The route passes paper lanterns.', starts: [17], count: 1 };
const changedNotesHit = { ...changedNotes, text: 'Start at paper lanterns, pass paper lanterns, and stop at paper lanterns.', starts: [9, 30, 58], count: 3 };
const failure = { documentId: 'LANTERN-MAP', locator: { page: 3 }, status: 'failed', reason: 'parse-failed' };
const excluded = [{ documentId: 'LANTERN-RESTRICTED', reason: 'not-permitted' }];
const baselineRevision = '4e366a226abbcddb3f352c2b5733d743766438ed99867ec6840b4a1617f7924b';
const changedRevision = '486ccdd14d5bd59e484c75f503c96bad14bb05944c997e151efcafe692db019f';
const expectedReads = [
  ['LANTERN-MAP', { page: 2 }], ['LANTERN-MAP', { page: 3 }], ['LANTERN-NOTES', { heading: 'Route' }],
];

function replayAudited(variant) {
  const reads = [];
  const receipt = replayLookup({ variant, readText: (version, source) => {
    reads.push([source.documentId, source.locator]);
    assert.notEqual(source.documentId, 'LANTERN-RESTRICTED', 'excluded input must not be opened');
    return readFixtureText(version, source);
  } });
  assert.deepEqual(reads, expectedReads);
  return receipt;
}

// All four matched source rows share these original and consolidated criteria.
test('original acceptance: exact page and heading hits from two pinned permitted documents; excluded input unopened and extraction failure retained', () => {
  const baseline = replayAudited('baseline');
  assert.deepEqual(baseline, {
    query: 'paper lanterns', rankingMethod: 'literal-count-v1', indexRevision: baselineRevision,
    indexed: [map, notes], excluded, failures: [failure],
    hits: [{ rank: 1, ...mapHit }, { rank: 2, ...notesHit }],
  });
  for (const id of ['LANTERN-MAP', 'LANTERN-NOTES']) {
    assert.throws(() => replayLookup({ readText: (variant, source) => {
      const text = readFixtureText(variant, source);
      return source.documentId === id ? text + '\n' : text;
    } }), { message: `${id}: fixture text pin mismatch` });
  }
});

test('consolidated acceptance: rebuilt index keeps the exclusion and failed parse but stales the old rank comparison', () => {
  const baseline = replayAudited('baseline');
  const changed = replayAudited('changed');
  assert.deepEqual(changed, {
    query: 'paper lanterns', rankingMethod: 'literal-count-v1', indexRevision: changedRevision,
    indexed: [map, changedNotes], excluded, failures: [failure],
    hits: [{ rank: 1, ...changedNotesHit }, { rank: 2, ...mapHit }],
  });
  assert.deepEqual(compareRanks(baseline, replayLookup()), {
    status: 'comparable', previousIndexRevision: baselineRevision, currentIndexRevision: baselineRevision,
  });
  assert.deepEqual(compareRanks(baseline, changed), {
    status: 'stale', reason: 'index-revision-changed', previousIndexRevision: baselineRevision, currentIndexRevision: changedRevision,
  });
  assert.throws(() => replayLookup({ variant: 'changed', readText: (_, source) => readFixtureText('baseline', source) }), {
    message: 'LANTERN-NOTES: fixture text pin mismatch',
  });
});

test('case-sensitive no hits keep the index, failed page, and exclusion distinct', () => {
  const noMatch = replayLookup({ query: 'PAPER LANTERNS' });
  assert.deepEqual(noMatch, {
    query: 'PAPER LANTERNS', rankingMethod: 'literal-count-v1', indexRevision: baselineRevision,
    indexed: [map, notes], excluded, failures: [failure], hits: [],
  });
  assert.deepEqual(compareRanks(replayLookup(), noMatch), {
    status: 'not-comparable', reason: 'query-changed', previousIndexRevision: baselineRevision, currentIndexRevision: baselineRevision,
  });
});
