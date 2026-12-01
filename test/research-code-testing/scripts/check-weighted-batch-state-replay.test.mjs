import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = new URL('../../../skills/research-code-testing/scripts/check-weighted-batch-state-replay.mjs', import.meta.url);
const checkerSha256 = createHash('sha256').update(readFileSync(checker)).digest('hex');

function receipt(name, exitCode) {
  const child = spawnSync(process.execPath, [fileURLToPath(checker), name], {
    encoding: 'utf8', timeout: 5000, maxBuffer: 4096,
  });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.stderr, '');
  assert.equal(child.status, exitCode);
  return JSON.parse(child.stdout);
}

// Hand-derived oracle, not a second call to the replay. The retained values
// are 2 once and 10 three times; c, d and e contribute neither value nor weight.
const totals = { weightSemantics: 'positive integer frequency weights', weightedSum: 32, weightTotal: 4, mean: 8 };
const original = {
  inputSha256: '1e1041cfa13033064b5dce55499c93becbdaa3793ace95be4ef6bc0154aca363',
  status: 'completed',
  result: {
    merge: { matched: ['a', 'b', 'c', 'd', 'e'], leftOnly: ['f'], rightOnly: ['g'] },
    excluded: { missing: ['c', 'd'], nonpositive: ['e'] },
    sample: ['a', 'b'],
    ...totals,
  },
};
const revised = {
  inputSha256: '2ea4eb4df8fea5d1a7ef54781f4587d7481fecf560764eb728dad34629c30927',
  status: 'completed',
  result: {
    merge: { matched: ['p', 'q', 'c', 'd', 'e'], leftOnly: ['f'], rightOnly: ['g'] },
    excluded: { missing: ['c', 'd'], nonpositive: ['e'] },
    sample: ['p', 'q'],
    ...totals,
  },
};

test('original: separately check keyed merge, missing filter, weight arithmetic and log', () => {
  assert.deepEqual(receipt('original', 0), {
    schemaVersion: 1, case: 'original', checkerSha256, runs: [original],
  });
});

test('consolidated: equal means and sample sizes cannot hide different sample IDs', () => {
  assert.deepEqual(receipt('consolidated', 1), {
    schemaVersion: 1, case: 'consolidated', checkerSha256, runs: [original, revised],
    comparison: { sameMean: true, sameSample: false, equivalent: false },
  });
});

test('duplicate key: failed batch has a reason and no estimate', () => {
  assert.deepEqual(receipt('duplicate-key', 1), {
    schemaVersion: 1, case: 'duplicate-key', checkerSha256,
    runs: [{
      inputSha256: '576d57c893c71c07b0fdc90433acf95143d70870d27a90793c9dc142267f2af2',
      status: 'failed', reason: 'duplicate merge key', result: null,
    }],
  });
});

test('invalid selector: accepts neither arbitrary paths nor extra arguments', () => {
  for (const args of [['./input.json'], ['original', './input.json']]) {
    const child = spawnSync(process.execPath, [fileURLToPath(checker), ...args], {
      encoding: 'utf8', timeout: 5000, maxBuffer: 4096,
    });
    assert.ifError(child.error);
    assert.equal(child.signal, null);
    assert.equal(child.status, 2);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /^Usage:/);
  }
});
