import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skills = new URL('../../../skills/', import.meta.url);
const stat = new URL('research-statistical-analysis/', skills);
const file = (relative, root = stat) => fileURLToPath(new URL(relative, root));
const asset = file('assets/sparse-contrast-and-family-replay.md');
const replay = file('scripts/check-sparse-contrast-and-family-replay.mjs');
const runner = file('research-experiment-execution/scripts/paired-run.mjs', skills);
const summary = file('scripts/paired-summary.mjs');
const randomized = file('scripts/paired-randomization.mjs');
const pairedTable = file('research-statistical-tables/scripts/paired-table.mjs', skills);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const doc = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
const fixtureLine = /\n```json\n([^\n]+)\n```\n/u.exec(doc)[1];
const fixture = JSON.parse(fixtureLine);

function run(tool, ...args) {
  const child = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', timeout: 5_000, maxBuffer: 32 * 1024 });
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  return child;
}
function output(child) {
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stderr, '');
  return child.stdout;
}
function rejects(child, error) {
  assert.equal(child.status, 1, child.stderr);
  assert.equal(child.stdout, '', 'failure must not emit a result or fall back silently');
  assert.match(child.stderr, error);
}
function scratch(t) {
  const dir = mkdtempSync(join(process.env.SPARSE_REPLAY_TMPDIR || tmpdir(), 'sparse-family-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (name, bytes) => {
    const dest = join(dir, name);
    writeFileSync(dest, bytes);
    return dest;
  };
}
const variant = change => {
  const value = structuredClone(fixture);
  change(value);
  return doc.replace(fixtureLine, () => JSON.stringify(value));
};

// Independent references: enumerate whole event placements, not the checker's
// count-by-cell recursion. Sparse weights [15,12,1]; equal/moderate weights
// [5,50,100,50,5]; strong weights [1,36,225,400,225,36,1].
// The decimal endpoint was evaluated at 60-digit precision before rounding.
const interval = {
  level: [95, 100], method: 'Bonferroni difference of two 97.5% Clopper–Pearson intervals',
  exactPp: ['100*((1/80)^(1/2)+(1/80)^(1/6)-1)', '100'],
  decimalPp: ['-40.645035912551', '100.000000000000'],
};
const rows = [
  ['sparse', { a: 2, nA: 2, b: 0, nB: 6 }, [100, 1], [1, 28], null, interval],
  ['equal', { a: 2, nA: 5, b: 2, nB: 5 }, [0, 1], [210, 210], [1, 1], null],
  ['moderate', { a: 0, nA: 5, b: 4, nB: 5 }, [-80, 1], [10, 210], [2, 21], null],
  ['strong', { a: 6, nA: 6, b: 0, nB: 6 }, [100, 1], [2, 924], [1, 154], null],
];
const fisher = 'Fisher exact (two-sided probability ordering)';
const expected = {
  schemaVersion: 1, kind: 'synthetic-independent-results',
  fixtureSha256: 'dd234428aab503ed8c098e0e379cbba7c604fe5e92a5b280e5971ff4e2116b8c',
  unitRowsSha256: '5c00ba3bf1e81e08eba04638cd5399ee2a5d9da6e6afbb5db58f2254a783b61c',
  analysisUnit: 'independent synthetic unit', effectUnit: 'pp',
  sparseGate: { method: 'Pearson chi-square', minimumExpected: 5, expected: [[1, 2], [3, 2], [3, 2], [9, 2]], passed: false },
  family: { resultIds: ['equal', 'moderate', 'strong'], method: 'Holm', alpha: [1, 20] },
  results: rows.map(([resultId, counts, effectPp, rawP, adjustedP, interval]) =>
    ({ resultId, method: fisher, counts, effectPp, rawP, adjustedP, interval })),
};
const replayIndependent = path => JSON.parse(output(run(replay, 'independent', path)));

test('sparse fallback reports the failed gate, exact effect and interval', () => {
  const { ledger, table } = replayIndependent(asset);
  assert.deepEqual(ledger.sparseGate, expected.sparseGate);
  assert.deepEqual(ledger.results[0], expected.results[0]);
  assert.deepEqual(table[0].interval, interval);
});

test('the separate full Holm family retains the null and all raw and adjusted references', () => {
  const { ledger, table } = replayIndependent(asset);
  assert.deepEqual(ledger.family, expected.family);
  assert.deepEqual(ledger.results.slice(1), expected.results.slice(1));
  assert.deepEqual(table.slice(1).map(row => row.resultId), expected.family.resultIds);
  assert.deepEqual(doc.split('\n').filter(line => /^\| (sparse|equal|moderate|strong) \|/u.test(line)), [
    '| sparse | 2/2 | 0/6 | +100 | 1/28 | Not in family |',
    '| equal | 2/5 | 2/5 | 0 | 210/210 | 1/1 |',
    '| moderate | 0/5 | 4/5 | −80 | 10/210 | 2/21 |',
    '| strong | 6/6 | 0/6 | +100 | 2/924 | 1/154 |',
  ]);
});

test('every table row resolves to its exact ledger bytes and keeps units and denominators', () => {
  const { ledger, table } = replayIndependent(asset);
  assert.deepEqual(ledger, expected);
  const bytes = `${JSON.stringify(ledger)}\n`;
  const expectedBytes = `${JSON.stringify(expected)}\n`;
  assert.equal(bytes, expectedBytes);
  const expectedHash = sha(expectedBytes);
  assert.deepEqual(table, expected.results.map(row => ({ ...row, effectUnit: 'pp', ledgerSha256: expectedHash })));
  assert.equal(new Set(table.map(row => row.resultId)).size, 4);
});

test('step-down adjustment is monotone and tied raw values give tied adjusted values', t => {
  const save = scratch(t);
  const path = save('tied.md', variant(value => { value.family[2] = ['strong', 5, 4, 5, 0]; }).replace(/\n/g, '\r\n'));
  const { ledger } = replayIndependent(path);
  assert.deepEqual(ledger.results.slice(1).map(({ rawP, adjustedP }) => [rawP, adjustedP]), [
    [[210, 210], [1, 1]], [[10, 210], [1, 7]], [[10, 210], [1, 7]],
  ]);
});

test('the distinct paired branch uses keyed alignment and the local paired checkers', t => {
  const save = scratch(t);
  const pair = JSON.parse(output(run(replay, 'paired', asset)));
  const method = 'two-sided absolute paired sum';
  const pairs = [
    { key: 'p1', baseline: 4, candidate: 5 }, { key: 'p2', baseline: 7, candidate: 9 }, { key: 'p3', baseline: 9, candidate: 12 },
  ];
  assert.deepEqual(pair, {
    fixtureSha256: '5ee8da8942074b7b5ba8488ba490504a8909cf222570c7307eec1f5420819eee',
    method, input: { schemaVersion: 1, pairs },
  });
  assert.notEqual(method, replayIndependent(asset).ledger.results[0].method);
  const input = save('paired.json', JSON.stringify(pair.input));
  const receiptBytes = output(run(runner, 'run', input));
  const receipt = save('run.json', receiptBytes);
  const verified = JSON.parse(output(run(runner, 'verify', input, receipt)));
  assert.equal(verified.status, 'verified');
  assert.equal(verified.inputSha256, sha(readFileSync(input)));
  const summaryBytes = output(run(summary, input, receipt));
  const checked = JSON.parse(summaryBytes);
  assert.equal(checked.runSha256, sha(receiptBytes));
  assert.equal(checked.inputSha256, verified.inputSha256);
  assert.deepEqual(checked.differences, [1, 2, 3]);
  assert.deepEqual(checked.result, { pairCount: 3, totalDifference: 6, meanDifference: 2, sampleSD: 1 });
  const ledger = save('summary.json', summaryBytes);
  const hash = sha(summaryBytes);
  const stat = JSON.parse(output(run(randomized, ledger, hash)));
  const { summarySha256, pairCount, observedSum, tailAssignments, assignmentCount, pValue } = stat;
  assert.deepEqual([summarySha256, stat.method, pairCount, observedSum, tailAssignments, assignmentCount, pValue],
    [hash, method, 3, 6, 2, 8, 1 / 4]);
  assert.equal(output(run(pairedTable, ledger)).replace(/\r\n/g, '\n'), [
    'metric,value,unit,ledger_sha256', `pair_count,3,pairs,${hash}`, `total_difference,6,fixture units,${hash}`,
    `mean_difference,2,fixture units,${hash}`, `sample_sd,1,fixture units,${hash}`, '',
  ].join('\n'));
});

test('one corrupted pairing key blocks paired output without changing independent bytes', t => {
  const save = scratch(t);
  const corrupt = save('corrupt.md', variant(value => { value.paired.candidate[2][0] = 'p4'; }));
  rejects(run(replay, 'paired', corrupt), /Pairing key sets differ; paired analysis blocked/u);
  assert.equal(output(run(replay, 'independent', corrupt)), output(run(replay, 'independent', asset)));
  const missing = save('missing.md', variant(value => { value.paired.candidate.pop(); }));
  rejects(run(replay, 'paired', missing), /Pairing key sets differ/u);
  const duplicate = save('duplicate.md', variant(value => { value.paired.candidate[2][0] = 'p1'; }));
  rejects(run(replay, 'paired', duplicate), /Invalid or duplicate pairing key/u);
});

test('unexpected sparse and missing-family cases fail instead of emitting partial results', t => {
  const save = scratch(t);
  const dense = save('dense.md', variant(value => { value.sparse = ['sparse', 12, 12, 12, 0]; }));
  rejects(run(replay, 'independent', dense), /fallback was not triggered/u);
  const nonboundary = save('nonboundary.md', variant(value => { value.sparse[2] = 1; }));
  rejects(run(replay, 'independent', nonboundary), /interval supports only/u);
  const missingNull = save('missing-null.md', variant(value => { value.family.shift(); }));
  rejects(run(replay, 'independent', missingNull), /full three-comparison family/u);
  const replacedNull = save('replaced-null.md', variant(value => { value.family[0][0] = 'extra'; }));
  rejects(run(replay, 'independent', replacedNull), /Expected contrast equal/u);
});

test('fixture parser refuses aliases, duplicate keys, extra fields and unbounded input', t => {
  const save = scratch(t);
  for (const [name, replacement] of [
    ['alias', '"se\\u0065d":17029'], ['duplicate', '"seed":1,"seed":17029'], ['unknown', '"seed":17029,"extra":0'],
    ['negative-zero', '"seed":-0'],
  ]) {
    const path = save(`${name}.md`, doc.replace('"seed":17029', () => replacement));
    rejects(run(replay, 'independent', path), /Expected canonical version 1 fixture JSON/u);
  }
  rejects(run(replay, 'independent', save('extra-block.md', `${doc}\n\`\`\`json\n{}\n\`\`\`\n`)), /one single-line JSON/u);
  rejects(run(replay, 'independent', save('large.md', doc + 'a'.repeat(8192))), /bounded regular fixture/u);
  rejects(run(replay, 'independent', save('invalid-utf8.md', Buffer.concat([Buffer.from(doc), Buffer.from([0xff])]))), /UTF-8/u);
});
