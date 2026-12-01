import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { exclusiveIntersections, parentShares } from '../../../skills/research-figure-audit/scripts/check-plot-threshold-and-set-accounting.mjs';

const bytes = readFileSync(new URL('../../../skills/research-statistical-analysis/assets/windowed-attribution-coverage.md', import.meta.url));
assert.ok(bytes.length <= 4096, 'fixture document exceeds 4 KiB');
const markdown = new TextDecoder('utf-8', { fatal: true }).decode(bytes);

function pinnedBlock(name, sha256) {
  const marker = `\`\`\`${name}\n`;
  const matches = [...markdown.matchAll(new RegExp(`^${marker}([^\`]+)^\`\`\`$`, 'gm'))];
  assert.equal(matches.length, 1, `expected one ${name} block`);
  const body = matches[0][1];
  assert.equal(createHash('sha256').update(body, 'utf8').digest('hex'), sha256, `${name} digest mismatch`);
  return JSON.parse(body);
}

const { windows, rows } = pinnedBlock('windowed-ledger-v1', 'ffa88d65a2f66974f3fa33d0692d8f0ba7ac9436a84756c3021c78fa4b608f29');
const { overlapRow, concurrentChange } = pinnedBlock('windowed-variants-v1', 'c1d2383877c2f2d8cad5917106eb8e4dc394a710aa76975f4a3dd7a37c2ae214');
const feedSet = new Map([['paid', 'A'], ['unpaid', 'B'], ['observed', 'C']]);

function replay(periods, inputRows, changes = []) {
  assert.equal(periods.length, 2);
  const bounds = periods.map(period => {
    for (const feed of feedSet.keys()) assert.deepEqual(period[feed], period.observed, 'feed windows are not aligned');
    assert.ok(period.observed.every(Number.isSafeInteger));
    assert.ok(period.observed[0] < period.observed[1]);
    return period.observed;
  });
  const [[beforeStart, boundary], [afterStart, afterEnd]] = bounds;
  assert.equal(boundary, afterStart, 'windows must be adjacent and non-overlapping');
  assert.equal(boundary - beforeStart, afterEnd - afterStart, 'window lengths differ');
  assert.ok(inputRows.length <= 32 && changes.length <= 1, 'fixture replay exceeds its row bounds');
  assert.ok(inputRows.every(([day, feed, id]) => Number.isSafeInteger(day) && feedSet.has(feed) && /^[a-z][a-z0-9]{0,7}$/.test(id)));

  const blockers = [];
  const summaries = bounds.map(([start, end]) => {
    const inWindow = day => day >= start && day < end;
    const memberships = inputRows.filter(([day]) => inWindow(day)).map(([, feed, id]) => `${feedSet.get(feed)},${id}`);
    const { sourceTotals: { A: paid, B: unpaid, C: observed }, unionTotal, rows: cells } =
      exclusiveIntersections(`set,item\n${memberships.join('\n')}\n`);
    const count = key => cells.find(cell => cell.sets === key).count;
    const overlap = count('A+B+C');
    assert.equal(count('A') + count('B') + count('A+B') + count('C'), 0, 'channel union and observed unit IDs disagree');
    assert.equal(paid + unpaid - overlap, observed, 'unique totals do not reconcile');
    assert.equal(unionTotal, observed);
    if (overlap) blockers.push('attribution-overlap');
    for (const change of changes.filter(({ day }) => inWindow(day))) blockers.push(`concurrent-change:${change.id}`);

    const shares = overlap ? [paid / observed, unpaid / observed] :
      parentShares(`category,count\nParent,${observed}\nPaid,${paid}\nUnpaid,${unpaid}\n`).rows.map(row => row.share);
    return { paid, unpaid, overlap, observed, shares, shareBasis: overlap ? 'marginal' : 'partition' };
  });
  // The windows are observational; a clean reconciliation is not a counterfactual.
  return { summaries, blockers, incrementalLift: { status: 'withheld', estimate: null } };
}

const baseline = [
  { paid: 2, unpaid: 2, overlap: 0, observed: 4, shares: [1 / 2, 1 / 2], shareBasis: 'partition' },
  { paid: 2, unpaid: 4, overlap: 0, observed: 6, shares: [1 / 3, 2 / 3], shareBasis: 'partition' },
];
const withheld = { status: 'withheld', estimate: null };

test('equal windows reconcile deduplicated IDs and paid share falls at fixed paid volume', () => {
  // In each window both channels have repeated rows; two paid IDs recur across windows.
  assert.deepEqual(replay(windows, rows), { summaries: baseline, blockers: [], incrementalLift: withheld });
});

test('attribution overlap preserves observed volumes and marginal shares, not lift', () => {
  assert.deepEqual(replay(windows, [...rows, overlapRow]), {
    summaries: [baseline[0], { paid: 2, unpaid: 5, overlap: 1, observed: 6, shares: [2 / 6, 5 / 6], shareBasis: 'marginal' }],
    blockers: ['attribution-overlap'],
    incrementalLift: withheld,
  });
});

test('a concurrent change alone preserves the baseline counts and shares, not lift', () => {
  assert.deepEqual(replay(windows, rows, [concurrentChange]), {
    summaries: baseline,
    blockers: ['concurrent-change:intake-form-change'],
    incrementalLift: withheld,
  });
});

test('misaligned and unequal windows cannot yield a comparison', () => {
  assert.throws(() => replay([windows[0], { ...windows[1], unpaid: [4, 6] }], rows), /feed windows are not aligned/);
  assert.throws(() => replay([windows[0], { paid: [3, 7], unpaid: [3, 7], observed: [3, 7] }], rows), /window lengths differ/);
});

test('equal counts are insufficient when the channel and observed IDs differ', () => {
  const mismatched = rows.map(row => row[1] === 'observed' && row[2] === 'u4' ? [row[0], row[1], 'other'] : row);
  assert.throws(() => replay(windows, mismatched), /channel union and observed unit IDs disagree/);
});
