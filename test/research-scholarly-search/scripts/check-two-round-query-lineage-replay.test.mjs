import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkLineageReceipt, replayLineage } from '../../../skills/research-scholarly-search/scripts/check-two-round-query-lineage-replay.mjs';

const asset = new URL('../../../skills/research-scholarly-search/assets/two-round-query-lineage-replay.md', import.meta.url);
const pins = {
  'lineage-plan': '017d3db3e52af86e7eff355008b00efd40241b843f6cbf29e5dcdf156378b31c',
  'lineage-captures': 'bd79e6fb64b7f5a95878cd34ce8fe619308f8feace5a7e2c90b76d4e72de8721',
  'lineage-receipt': 'ab9d1002b49ab842ccf51c57a4caf9d2bd4a76d5d03c22fdbc7f9846261a46e0',
};

function loadFixture() {
  // Pin the exact UTF-8 JSON block bodies, excluding fences and their delimiting newlines.
  // Normalize checkout line endings, not JSON whitespace or key order.
  const bytes = readFileSync(asset);
  assert.ok(bytes.length <= 8192, 'Fixture exceeds 8 KiB');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
  const blocks = [...source.matchAll(/^```json (lineage-[a-z]+)\n([\s\S]*?)\n```$/gm)];
  assert.deepEqual(blocks.map(block => block[1]), Object.keys(pins));
  return blocks.map(([, id, body]) => {
    assert.equal(createHash('sha256').update(body).digest('hex'), pins[id], `${id} changed`);
    return JSON.parse(body);
  });
}

const [plan, captures, receipt] = loadFixture();

const summary = row => [row.id, row.family, row.round, row.status, row.hitCount, row.notRunReason];

test('original acceptance: three families, two-round stop, exact probe and expansion lineage', () => {
  const result = replayLineage(plan, captures);
  assert.deepEqual(result.branches.map(summary), [
    ['A1', 'shelf-signs', 1, 'probed', 1, undefined],
    ['B1', 'reading-seats', 1, 'probed', 0, undefined],
    ['C1', 'return-bins', 1, 'not-run', undefined, 'round-attempt-limit'],
    ['A2', 'shelf-signs', 2, 'probed', 2, undefined],
    ['B2', 'reading-seats', 2, 'not-run', undefined, 'round-attempt-limit'],
  ]);
  assert.deepEqual(result.attemptsByRound, [2, 1]);
  assert.deepEqual(result.stop, { afterRound: 2, reason: 'round-cap' });
  const [a1, b1, c1, a2, b2] = result.branches;
  assert.deepEqual([a2.parent, a2.expansionReason, b2.parent, b2.expansionReason], [
    a1.id, "A1 used the phrase 'sign legibility'; replay that alternate wording.",
    b1.id, "B1 returned zero in the toy capture; try the broader phrase 'reading corner'.",
  ]);
  assert.deepEqual([a1.recordIds, b1.recordIds, a2.recordIds], [
    ['toy-sign-legibility-v1'], [], ['toy-shelf-wayfinding-v1', 'toy-sign-legibility-v1'],
  ]);
  for (const row of [c1, b2]) {
    assert.ok(!Object.hasOwn(row, 'hitCount') && !Object.hasOwn(row, 'recordIds'));
  }
});

test('original acceptance: reject missing or mismatched captures and invalid lineage or round', () => {
  assert.throws(() => replayLineage(plan, captures.filter(row => row.id !== 'B1')), /Missing capture.*B1/);
  const wrongCapture = structuredClone(captures);
  wrongCapture[2].query = plan.branches[0].query;
  assert.throws(() => replayLineage(plan, wrongCapture), /mismatched capture/);
  for (const change of [{ parent: 'B1' }, { round: 3 }, { expansionReason: '' }]) {
    const wrongPlan = structuredClone(plan);
    Object.assign(wrongPlan.branches[3], change);
    assert.throws(() => replayLineage(wrongPlan, captures), /Invalid expansion lineage: A2/);
  }
});

test('original acceptance: an unprobed parent cannot spend a round-two attempt', () => {
  const amended = structuredClone(plan);
  const c2 = { id: 'C2', family: 'return-bins', round: 2, query: 'library book drop label wording',
    parent: 'C1', expansionReason: "Try 'book drop' as alternate wording after probing C1." };
  amended.branches.splice(3, 0, c2);
  const result = replayLineage(amended, captures);
  assert.deepEqual(result.branches[3], { ...c2, status: 'not-run', notRunReason: 'parent-not-probed' });
  assert.equal(result.branches[4].id, 'A2');
  assert.equal(result.branches[4].status, 'probed');
  assert.deepEqual(result.attemptsByRound, [2, 1]);
});

test('consolidated acceptance: reconcile the independently recorded receipt', () => {
  assert.doesNotThrow(() => checkLineageReceipt(plan, captures, receipt));
});

test('consolidated acceptance: reject omitted, unbound, over-budget, or falsely zeroed branches', () => {
  for (const [label, alter] of [
    ['unprobed root omitted', copy => copy.branches.splice(2, 1)],
    ['unprobed root recast as zero', copy => {
      const { notRunReason, ...branch } = copy.branches[2];
      copy.branches[2] = { ...branch, status: 'probed', hitCount: 0, recordIds: [] };
    }],
    ['zero added to not-run variant', copy => { copy.branches[4].hitCount = 0; }],
    ['zero result recast as not-run', copy => { copy.branches[1].status = 'not-run'; }],
    ['wrong parent', copy => { copy.branches[3].parent = 'B1'; }],
    ['different but nonempty expansion reason', copy => { copy.branches[3].expansionReason += ' Changed.'; }],
    ['not-run reason omitted', copy => { delete copy.branches[4].notRunReason; }],
    ['second-round budget exceeded', copy => { copy.attemptsByRound[1] = 2; }],
    ['third round added', copy => { copy.stop.afterRound = 3; }],
  ]) {
    const changed = structuredClone(receipt);
    alter(changed);
    assert.throws(() => checkLineageReceipt(plan, captures, changed), /Receipt does not match/, label);
  }
});
