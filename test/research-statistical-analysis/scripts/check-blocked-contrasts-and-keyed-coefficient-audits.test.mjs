import assert from 'node:assert/strict';
import test from 'node:test';
import {
  associationReceipt, contrastReceipt, moduleReceipt, orientationReceipt, verifyPlotExport,
} from '../../../skills/research-statistical-analysis/scripts/check-blocked-contrasts-and-keyed-coefficient-audits.mjs';

function contrastFixture() {
  const ids = Array.from({ length: 6 }, (_, i) => `toy-slot-${i}`);
  const labels = ['left', 'left', 'right', 'left', 'right', 'right'].map((g, i) => [ids[i], [g, Number(i > 2)]]);
  return { ids, labels, rows: [['toy-rise', [2, 4, 7, 9, 13, 15]], ['toy-flat', [3, 3, 3, 3, 3, 3]]] };
}

function moduleFixture() {
  const ids = ['toy-a', 'toy-b', 'toy-c', 'toy-d'];
  return { ids, rows: [['toy-first', [1, 3, 5, 7]], ['toy-second', [3, 5, 7, 9]]],
    traits: ids.map((id, i) => [id, i % 2]),
    modules: [['toy-bundle-a', ['toy-first', 'toy-second']], ['toy-bundle-b', ['toy-second']]] };
}

test('S-a71b4169e2efc14f 375a5b original, offline portion: both exports follow reversal', () => {
  const input = contrastFixture();
  const before = contrastReceipt(input, 'right-left');
  const after = contrastReceipt(input, 'left-right');
  assert.equal(before.run.adjusted.find(r => r.id === 'toy-rise').effect, 4.5);
  assert.equal(after.run.adjusted.find(r => r.id === 'toy-rise').effect, -4.5);
  assert.notEqual(before.runSha256, after.runSha256);
  assert.deepEqual(after.plotExports.map(e => e.kind), ['all-rows', 'nonzero-rows']);
  for (const [i, output] of after.plotExports.entries()) {
    assert.equal(output.runSha256, after.runSha256);
    assert.equal(output.points.find(r => r.id === 'toy-rise').effect, -4.5);
    assert.equal(verifyPlotExport(after.run, output), true);
    assert.throws(() => verifyPlotExport(after.run, before.plotExports[i]), /stale plot export/i);
  }
});

test('S-a71b4169e2efc14f 375a5b consolidated: aliased design, reversal, exact adjusted rows', () => {
  const input = contrastFixture();
  const labels = input.labels.map(([id, [group]]) => [id, [group, Number(group === 'right')]]);
  assert.throws(() => contrastReceipt({ ...input, labels }, 'left-right'), /aliased/i);
  const a = contrastReceipt(input, 'left-right');
  const b = contrastReceipt(input, 'right-left');
  assert.deepEqual(a.run.adjusted, [{ id: 'toy-flat', effect: 0 }, { id: 'toy-rise', effect: -4.5 }]);
  assert.deepEqual(b.run.adjusted, [{ id: 'toy-flat', effect: 0 }, { id: 'toy-rise', effect: 4.5 }]);
  const [all, nonzero] = b.plotExports;
  assert.deepEqual(all.points, b.run.adjusted);
  assert.deepEqual(nonzero.points, [{ id: 'toy-rise', effect: 4.5 }]);
  assert.throws(() => verifyPlotExport(b.run, { ...nonzero, points: [{ id: 'toy-rise', effect: -4.5 }] }), /adjusted table/i);
});

test('S-a71b4169e2efc14f ec2f34 original, offline portion: seeded direction, labels and keyed join', () => {
  const input = contrastFixture();
  let state = 71;
  for (const [, row] of input.rows) for (let i = 0; i < row.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    row[i] += state % 3;
  }
  const result = contrastReceipt({ ...input, labels: [...input.labels].reverse() }, 'right-left');
  assert.ok(result.full[0].effect > 0);
  assert.notEqual(result.full[0].id, result.run.adjusted[0].id);
  const adjustedById = new Map(result.run.adjusted.map(r => [r.id, r.effect]));
  assert.deepEqual(result.full.map(r => [r.id, adjustedById.has(r.id)]), [['toy-rise', true], ['toy-flat', true]]);
  assert.ok(adjustedById.get('toy-rise') > 0);
  const permutation = [5, 0, 4, 1, 3, 2];
  const rows = input.rows.map(([id, row]) => [id, permutation.map(i => row[i])]);
  assert.throws(() => contrastReceipt({ rows, labels: input.labels }, 'right-left'), /labeled sample columns/i);
});

test('S-a71b4169e2efc14f ec2f34 consolidated: independent aliased input and export lineage', () => {
  const input = contrastFixture();
  const labels = input.labels.map(([id, [group]]) => [id, [group, Number(group === 'left')]]);
  assert.throws(() => contrastReceipt({ ...input, labels }, 'right-left'), /aliased/i);
  // The retained block imbalance makes the adjusted and unadjusted rows different.
  const a = contrastReceipt(input, 'right-left');
  const b = contrastReceipt({ ...input, labels: [...input.labels].reverse() }, 'left-right');
  assert.equal(a.run.adjusted[1].effect, 4.5);
  assert.equal(b.run.adjusted[1].effect, -4.5);
  assert.notEqual(b.full[0].effect, b.run.adjusted[1].effect);
  for (const output of b.plotExports) {
    assert.equal(verifyPlotExport(b.run, output), true);
    assert.throws(() => verifyPlotExport(b.run, { ...output, points: b.full }), /adjusted table/i);
    assert.ok(output.points.every(point => b.run.adjusted.some(row => row.id === point.id && row.effect === point.effect)));
  }
});

test('S-b0c90026f3471f80 44638f original: invalid repeated ID and inferred edge', () => {
  const blocks = [0, 0, 1, 1];
  const rows = [['toy-a', [1, 1, 3, 3]], ['toy-b', [2, 2, 6, 6]]];
  assert.throws(() => associationReceipt([rows[0], ['toy-a', rows[1][1]]], blocks), /duplicate feature ID/i);
  assert.deepEqual(associationReceipt(rows, blocks), {
    ids: ['toy-a', 'toy-b'], pooled: 32, within: [0, 0], evidence: 'inferred', interpretation: 'noncausal', status: 'uncertain-confounded',
  });
});

test('S-b0c90026f3471f80 44638f consolidated: retain confounding even for a negative pooled relationship', () => {
  const blocks = [0, 0, 1, 1];
  const rows = [['toy-c', [0, 0, 2, 2]], ['toy-d', [5, 5, 1, 1]]];
  assert.throws(() => associationReceipt([rows[1], rows[1]], blocks), /duplicate feature ID/i);
  const relation = associationReceipt(rows, blocks);
  assert.equal(relation.pooled, -32);
  assert.deepEqual(relation.within, [0, 0]);
  assert.equal(relation.status, 'uncertain-confounded');
  assert.equal(relation.interpretation, 'noncausal');
});

test('S-b0c90026f3471f80 611438 original: permuted trait rows, missing sample and stable module IDs', () => {
  const input = moduleFixture();
  const original = moduleReceipt(input);
  const reordered = moduleReceipt({ ...input, traits: [...input.traits].reverse() });
  assert.deepEqual(reordered, original);
  assert.throws(() => moduleReceipt({ ...input, traits: input.traits.slice(1).reverse() }), /sample ID mismatch/i);
  assert.deepEqual(reordered.summaries, ['toy-bundle-a', 'toy-bundle-b'].map(id => ({ id, traitDifference: 2,
    evidence: 'exploratory', interpretation: 'noncausal' })));
});

test('S-b0c90026f3471f80 611438 consolidated: reordered trait join rather than positional match', () => {
  const input = moduleFixture();
  const { ids } = input;
  const traits = [[ids[3], 0], [ids[0], 1], [ids[2], 0], [ids[1], 1]];
  const result = moduleReceipt({ ...input, traits });
  assert.deepEqual(result.aligned, [1, 1, 0, 0]);
  assert.deepEqual(result.summaries.map(r => [r.traitDifference, r.interpretation]), [[-4, 'noncausal'], [-4, 'noncausal']]);
  assert.throws(() => moduleReceipt({ ...input, traits: traits.slice(0, -1) }), /sample ID mismatch/i);
});

test('S-ba3a3e03811c3962 d84c15 original, offline portion: report orientation, sensitivity, and no validity claim', () => {
  const rows = [['toy-p', -2, -4], ['toy-q', 3, 6], ['toy-r', 1, -4]];
  const result = orientationReceipt(rows, 'toy-r');
  assert.deepEqual(result.oriented, [
    { id: 'toy-p', flipped: true, denominator: 2, numerator: 4 },
    { id: 'toy-q', flipped: false, denominator: 3, numerator: 6 },
    { id: 'toy-r', flipped: false, denominator: 1, numerator: -4 },
  ]);
  assert.equal(result.excludedId, 'toy-r');
  assert.equal(result.withDiscordant, 0);
  assert.equal(result.withoutDiscordant, 2);
  assert.equal(result.diagnostic, 'quiet');
  assert.equal(result.validity, 'not-established');
  assert.equal(result.causalConclusion, null);
});

test('S-ba3a3e03811c3962 d84c15 consolidated: quiet retained diagnostic cannot clear validity', () => {
  const rows = [['toy-r', -4, -8], ['toy-q', -2, 2], ['toy-p', 1, -1]];
  const result = orientationReceipt(rows, 'toy-r');
  assert.deepEqual(result.oriented.map(r => [r.id, r.denominator, r.numerator]), [['toy-r', 4, 8], ['toy-q', 2, -2], ['toy-p', 1, -1]]);
  assert.deepEqual([result.withDiscordant, result.withoutDiscordant], [0, -1]);
  assert.deepEqual([result.diagnostic, result.validity], ['quiet', 'not-established']);
  assert.throws(() => orientationReceipt(rows, 'toy-absent'), /invalid fictional coefficient ledger/i);
});
