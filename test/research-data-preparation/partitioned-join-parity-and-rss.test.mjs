import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, fstatSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const partitionCount = 16;
const rowCounts = { small: 4, large: 1024 * 1024 };
const capKiB = 112 * 1024;
const keyWidth = 3;
const valueWidth = 8;
const nullKey = Buffer.from('   ');
const lookup = [['001', 'blue'], ['1', 'green']];
const partitionPath = (dir, index) => join(dir, `part-${index}.bin`);

// Each file stores three ASCII key bytes per row, then one little-endian double
// per row. A short key is space-padded; an all-space key is null.
function generate(dir, rows) {
  const partition = Buffer.allocUnsafe(rows * (keyWidth + valueWidth));
  const pair = Buffer.alloc(2 * valueWidth);
  for (let index = 0; index < partitionCount; index++) {
    partition.fill('0011  ', 0, rows * keyWidth, 'ascii');
    if (index === 0) nullKey.copy(partition);
    pair.writeDoubleLE(index % 2 === 0 ? 2 : 7, 0);
    pair.writeDoubleLE(index % 2 === 0 ? 5 : 11, valueWidth);
    partition.fill(pair, rows * keyWidth);
    writeFileSync(partitionPath(dir, index), partition, { flag: 'wx' });
  }
  return partitionCount * partition.length;
}

function readPartition(dir, index, buffer) {
  const fd = openSync(partitionPath(dir, index), 'r');
  try {
    const stat = fstatSync(fd);
    assert.ok(stat.isFile());
    assert.equal(stat.size, buffer.length, 'unexpected partition size');
    for (let offset = 0; offset < buffer.length;) {
      const count = readSync(fd, buffer, offset, buffer.length - offset, offset);
      assert.ok(count > 0, 'partition ended before its declared size');
      offset += count;
    }
  } finally {
    closeSync(fd);
  }
}

function aggregate(dir, rows, plan) {
  const partition = Buffer.allocUnsafe(rows * (keyWidth + valueWidth));
  const keysLength = rows * keyWidth;
  const valuesLength = rows * valueWidth;
  let column;
  if (plan === 'eager') {
    // Real negative control: copy the entire input column before doing any aggregation.
    column = Buffer.allocUnsafe(partitionCount * valuesLength);
    for (let index = 0; index < partitionCount; index++) {
      readPartition(dir, index, partition);
      partition.copy(column, index * valuesLength, keysLength);
    }
  }
  const groups = new Map(lookup.map(([id, group]) => [
    Buffer.from(id.padEnd(keyWidth)).readUIntBE(0, keyWidth),
    { id, group, count: 0, sum: 0, partitions: 0 },
  ]));
  const missing = nullKey.readUIntBE(0, keyWidth);
  let rejectedMissingKey = 0;
  for (let index = 0; index < partitionCount; index++) {
    readPartition(dir, index, partition);
    const values = column ?? partition;
    const valuesStart = column ? index * valuesLength : keysLength;
    const seen = new Set();
    for (let row = 0; row < rows; row++) {
      const key = partition.readUIntBE(row * keyWidth, keyWidth);
      if (key === missing) {
        rejectedMissingKey++;
        continue;
      }
      const group = groups.get(key);
      assert.ok(group, 'unknown non-null lookup key');
      group.count++;
      group.sum += values.readDoubleLE(valuesStart + row * valueWidth);
      seen.add(group);
    }
    for (const group of seen) group.partitions++;
  }
  return { rejectedMissingKey, groups: [...groups.values()] };
}

function worker(plan, size, dir) {
  assert.ok(['partitioned', 'eager'].includes(plan));
  assert.ok(Object.hasOwn(rowCounts, size));
  assert.ok(isAbsolute(dir));
  const result = aggregate(dir, rowCounts[size], plan);
  // OS-reported lifetime peak resident set for this worker, not parent/heap or a sample.
  console.log(JSON.stringify({ result, peakKiB: process.resourceUsage().maxRSS }));
}

function run(plan, size, dir) {
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--worker', plan, size, dir], {
    cwd: dir, encoding: 'utf8', timeout: 30_000, env: { ...process.env, NODE_OPTIONS: '' },
  });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, child.stderr || `worker signal: ${child.signal}`);
  const report = JSON.parse(child.stdout);
  assert.ok(Number.isSafeInteger(report.peakKiB) && report.peakKiB > 0, 'observed peak RSS is required');
  return report;
}

function enforceBudget(report) {
  if (report.peakKiB >= capKiB) throw new Error('worker peak RSS reached or exceeded the declared cap');
}

// Closed-form oracle: eight pairs of partitions, with one omitted 001 amount of 2.
// Does not parse fixture bytes or call the join, reducer or lookup.
function expected(rows) {
  const perId = 8 * rows;
  return {
    rejectedMissingKey: 1,
    groups: [
      { id: '001', group: 'blue', count: perId - 1, sum: 36 * rows - 2, partitions: 16 },
      { id: '1', group: 'green', count: perId, sum: 64 * rows, partitions: 16 },
    ],
  };
}

function fixture(t, size) {
  const root = process.env.AIO_FRAGMENT_SCRATCH;
  assert.ok(root && isAbsolute(root), 'AIO_FRAGMENT_SCRATCH must name an existing absolute scratch directory');
  const dir = mkdtempSync(join(root, 'fragment-07254888b404e9e8-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bytes = generate(dir, rowCounts[size]);
  return { dir, bytes };
}

const optIn = process.env.AIO_RUN_FRAGMENT_07254888B404E9E8 === '1'
  ? {} : { skip: 'set AIO_RUN_FRAGMENT_07254888B404E9E8=1 and AIO_FRAGMENT_SCRATCH to opt in' };

if (process.argv[2] === '--worker') {
  worker(...process.argv.slice(3));
} else {
  test('small eager oracle and partitioned join agree on string IDs, null rejects and cross-file groups under cap', optIn, t => {
    const { dir } = fixture(t, 'small');
    const eager = run('eager', 'small', dir);
    const partitioned = run('partitioned', 'small', dir);
    t.diagnostic(`peak RSS KiB: partitioned=${partitioned.peakKiB}, eager=${eager.peakKiB}, cap=${capKiB}`);
    assert.deepEqual(eager.result, expected(rowCounts.small));
    assert.deepEqual(partitioned.result, eager.result);
    enforceBudget(eager);
    enforceBudget(partitioned);
  });

  test('larger-than-cap table: partitioned result passes; identical result with a full column is rejected', optIn, t => {
    const { dir, bytes } = fixture(t, 'large');
    assert.ok(bytes > capKiB * 1024);
    const partitioned = run('partitioned', 'large', dir);
    const eager = run('eager', 'large', dir);
    t.diagnostic(`table bytes=${bytes}; peak RSS KiB: partitioned=${partitioned.peakKiB}, eager=${eager.peakKiB}, cap=${capKiB}`);
    assert.deepEqual(partitioned.result, expected(rowCounts.large));
    assert.deepEqual(eager.result, partitioned.result);
    enforceBudget(partitioned);
    assert.ok(eager.peakKiB > capKiB, 'negative control must strictly exceed the measured cap');
    assert.throws(() => enforceBudget(eager), /worker peak RSS reached or exceeded the declared cap/);
  });
}
