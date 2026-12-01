import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { checkSlideReplacement, planCommitteeBrief } from '../../../skills/research-deck-assembly/scripts/check-isolated-slide-replacement-and-committee-brief.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const slide = (id, source, figure) => ({ id, source: Buffer.from(source), figure: figure === null ? null : Buffer.from(figure) });
const rights = ({ id, figure }, decision) => ({ slideId: id, figureSha256: sha(figure), useRevision: 'committee-draft', decision });

function fixture() {
  const before = [slide('method', 'Method: Sort paper cards.', 'Original tray schematic.'),
    slide('result', 'Result: Two cards in tray A. See borrowed schematic.', 'Borrowed tray schematic.'),
    slide('next', 'Next: Count the remaining cards.', null)];
  const after = before.map(({ id, source, figure }) => ({ id, source: Buffer.from(source), figure: figure && Buffer.from(figure) }));
  after[1] = slide('result', 'Result: Two cards in tray A. See original sketch.', 'Original result sketch.');
  const expectedBase = [
    { id: 'method', sourceSha256: sha('Method: Sort paper cards.'), figureSha256: sha('Original tray schematic.') },
    { id: 'result', sourceSha256: sha('Result: Two cards in tray A. See borrowed schematic.'), figureSha256: sha('Borrowed tray schematic.') },
    { id: 'next', sourceSha256: sha('Next: Count the remaining cards.'), figureSha256: null },
  ];
  return { expectedBase, before, after, slideId: 'result', useRevision: 'committee-draft',
    beforeRecords: [rights(before[0], 'cleared'), rights(before[1], 'unresolved')],
    afterRecords: [rights(after[0], 'cleared'), rights(after[1], 'cleared')] };
}

test('hold only the unresolved slide and test a replacement by ID without changing the other source or figure pins', () => {
  const input = fixture();
  const result = checkSlideReplacement(input);
  assert.deepEqual(result, {
    status: 'replacement-checks-clear', beforeHolds: [{ id: 'result', reason: 'figure-reuse-unresolved' }], issues: [],
    unaffected: [input.expectedBase[0], input.expectedBase[2]], replaced: {
      before: input.expectedBase[1], after: { id: 'result',
        sourceSha256: sha('Result: Two cards in tray A. See original sketch.'), figureSha256: sha('Original result sketch.') },
    },
  });
  assert.deepEqual(checkSlideReplacement(input), result, 'replay leaves both revisions untouched');
});

test('same-count edits to another slide fail even with a current disposition for its changed asset', () => {
  const input = fixture();
  input.after[0] = slide('method', 'Method: Move paper cards.', 'Different tray schematic.');
  input.afterRecords[0] = rights(input.after[0], 'cleared');
  assert.deepEqual(checkSlideReplacement(input).issues, [{ id: 'method', reason: 'unaffected-slide-changed' }]);
});

test('a stale or missing replacement disposition cannot travel to new asset bytes or a different use', () => {
  for (const [update, reason] of [
    [p => { p.afterRecords[1].figureSha256 = p.beforeRecords[1].figureSha256; }, 'figure-record-stale'],
    [p => { p.afterRecords[1].useRevision = 'other-use'; }, 'figure-record-stale'],
    [p => { p.afterRecords.pop(); }, 'figure-record-missing'],
    [p => { p.afterRecords[1].decision = 'unresolved'; }, 'figure-reuse-unresolved'],
  ]) {
    const input = fixture();
    update(input);
    const result = checkSlideReplacement(input);
    assert.equal(result.status, 'held');
    assert.deepEqual(result.issues, [{ id: 'result', reason }]);
  }
});

test('an unchanged target, changed base, reordered slides or a changed repair target cannot pass', () => {
  const input = fixture();
  input.after[1] = input.before[1];
  input.afterRecords[1] = rights(input.before[1], 'cleared');
  assert.deepEqual(checkSlideReplacement(input).issues, [{ id: 'result', reason: 'target-not-replaced' }]);
  const stale = fixture();
  stale.before[0].source[0] = 0x4e;
  assert.throws(() => checkSlideReplacement(stale), /stale base/u);
  const reordered = fixture();
  reordered.after.reverse();
  assert.throws(() => checkSlideReplacement(reordered), /slide order or identity changed/u);
  assert.throws(() => checkSlideReplacement({ ...fixture(), slideId: 'method' }), /exactly one unresolved reuse request/u);
});

test('committee briefing retains two source locators in proposed order and withholds the unresolved result', () => {
  const claims = ['Tray A holds two cards.', 'Tray B holds three cards.'];
  const sourceBytes = Buffer.from(claims.join('\n') + '\n');
  const expectedSourceSha256 = sha(sourceBytes);
  const sourceId = 'tray-ledger';
  const input = { sourceId, sourceBytes, expectedSourceSha256, proposedOrder: [
    { id: 'tray-b', statement: claims[1], line: 2 },
    { id: 'outstanding', statement: 'Tray C might hold four cards.', line: null },
    { id: 'tray-a', statement: claims[0], line: 1 },
  ] };
  assert.deepEqual(planCommitteeBrief(input), { kind: 'draft-committee-brief', slides: [
    { id: 'tray-b', statement: claims[1], locator: { sourceId, sha256: expectedSourceSha256, line: 2 } },
    { id: 'tray-a', statement: claims[0], locator: { sourceId, sha256: expectedSourceSha256, line: 1 } },
  ], held: [{ id: 'outstanding', reason: 'unresolved-result' }] });
  assert.doesNotMatch(JSON.stringify(planCommitteeBrief(input)), /Tray C/u);
  input.proposedOrder[0].line = 1;
  assert.deepEqual(planCommitteeBrief(input).held, [
    { id: 'tray-b', reason: 'unmatched-source-line' }, { id: 'outstanding', reason: 'unresolved-result' },
  ]);
  assert.throws(() => planCommitteeBrief({ ...input, sourceBytes: Buffer.from(claims.toReversed().join('\n')) }), /stale or invalid source/u);
});
