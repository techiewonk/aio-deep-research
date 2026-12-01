import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL(
  '../../../skills/research-study-design/scripts/check-fractional-factorial-alias-map.mjs', import.meta.url,
));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

function receipt() {
  const result = run();
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

const expectedBlocks = [
  { id: 'B1', contrast: -1, runIds: ['R2', 'R4', 'R5', 'R7'] },
  { id: 'B2', contrast: 1, runIds: ['R1', 'R3', 'R6', 'R8'] },
];

test('hands off exactly eight typed four-factor runs and the declared randomization boundaries', () => {
  const { design } = receipt();
  assert.deepEqual(design, {
    fixture: 'synthetic-four-factor-fraction-v1',
    boundaries: {
      maxRuns: 8,
      augmentationAllowed: false,
      randomizationScope: 'within-declared-blocks-only',
      executionAuthorized: false,
    },
    fraction: { generator: 'D = ABC', definingRelation: 'I = ABCD' },
    factors: [...'ABCD'].map(id => ({ id, type: 'two-level', levels: [-1, 1] })),
    blocks: expectedBlocks,
    runs: [
      ['R1', 'B2', -1, -1, -1, -1],
      ['R2', 'B1', 1, -1, -1, 1],
      ['R3', 'B2', -1, 1, -1, 1],
      ['R4', 'B1', 1, 1, -1, -1],
      ['R5', 'B1', -1, -1, 1, 1],
      ['R6', 'B2', 1, -1, 1, -1],
      ['R7', 'B1', -1, 1, 1, -1],
      ['R8', 'B2', 1, 1, 1, 1],
    ].map(([id, block, A, B, C, D]) => ({ id, block, levels: { A, B, C, D } })),
    request: { effect: 'AB', separateEstimateRequired: true },
  });
  for (const { levels: { A, B, C, D } } of design.runs) assert.equal(A * B * C * D, 1);
});

test('derives AB/CD aliasing and rejects a separate AB estimate after accounting for blocks', () => {
  const { design, aliasClasses, blockAliases, decision } = receipt();
  assert.deepEqual(aliasClasses, [
    ['I', 'ABCD'], ['A', 'BCD'], ['B', 'ACD'], ['C', 'ABD'], ['D', 'ABC'],
    ['AB', 'CD'], ['AC', 'BD'], ['AD', 'BC'],
  ]);
  assert.deepEqual(blockAliases, ['AC', 'BD']);

  const blockContrast = new Map(expectedBlocks.map(({ id, contrast }) => [id, contrast]));
  const intercept = design.runs.map(() => 1);
  const block = design.runs.map(run => blockContrast.get(run.block));
  const ab = design.runs.map(({ levels: { A, B } }) => A * B);
  const cd = design.runs.map(({ levels: { C, D } }) => C * D);
  assert.deepEqual(block, [1, -1, 1, -1, -1, 1, -1, 1]);
  assert.deepEqual(ab, [1, -1, -1, 1, 1, -1, -1, 1]);
  assert.deepEqual(cd, ab);

  // Three orthogonal nonzero columns, plus a duplicate: exact rank 3 of 4.
  const columns = [intercept, block, ab, cd];
  assert.deepEqual(columns.map(x => columns.map(y => x.reduce((sum, v, i) => sum + v * y[i], 0))), [
    [8, 0, 0, 0], [0, 8, 0, 0], [0, 0, 8, 8], [0, 0, 8, 8],
  ]);
  assert.deepEqual(decision, {
    effect: 'AB', status: 'not-separately-estimable', aliasedWith: ['CD'], separateEstimate: null, covered: false,
  });
});

test('does not accept arguments that could override the fixed cap or the request', () => {
  const result = run('--max-runs=16');
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr.trim(), 'This checker accepts no arguments');
});
