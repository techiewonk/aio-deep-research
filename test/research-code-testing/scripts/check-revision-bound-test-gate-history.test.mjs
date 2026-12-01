import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-code-testing/scripts/check-revision-bound-test-gate-history.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], {
  encoding: 'utf8', timeout: 10000, maxBuffer: 16384, windowsHide: true,
});
const candidate = 'synthetic-candidate-r2';

function inspect(name, pin) {
  const child = run(name);
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.stderr, '');
  assert.equal(child.status, 0);
  const report = JSON.parse(child.stdout);
  assert.equal(report.case, name);
  assert.equal(report.inputSha256, pin);
  return report;
}

function assertDefinition(row, definition) {
  assert.deepEqual(row.definition, definition);
  assert.equal(row.definitionSha256, createHash('sha256').update(JSON.stringify(definition)).digest('hex'));
  assert.equal(row.candidate, candidate);
}

const summary = report => report.rows.map(({ definition, state, verified, reason }) =>
  [definition.id, state, verified, reason ?? null]);

const assertRetiredAndScanner = report => {
  assert.equal(report.gate, 'open');
  assert.deepEqual(summary(report), [
    ['regression', 'open', false, 'retired-without-replacement'], ['scanner', 'open', false, 'setup-failed'],
  ]);
  const [regression, scanner] = report.rows;
  assert.equal(regression.bound.length, 1);
  assert.equal(regression.bound[0].state, 'retired');
  assert.equal(regression.bound[0].replacement, null);
  assert.equal(scanner.bound.length, 1);
  assert.equal(scanner.bound[0].state, 'setup-failed');
  assert.equal(scanner.bound[0].run, 'not-run');
  assert.equal(scanner.bound[0].findings, null);
};

test('original: separate queue, setup, and run, retaining the recurring failure and excluding the cache mismatch from savings', () => {
  const report = inspect('job-history', '1301bd82cfac8ff4b7f42a5cebe5a3482eaf6612c0084dedbf2863052f17b644');
  assert.equal(report.timeUnit, 'seconds');
  assert.deepEqual(report.runs.map(({ id, queue, setup, run }) => [id, queue, setup, run]), [
    ['before-warm', 7, 5, 30], ['after-warm', 3, 4, 20], ['before-cold', 5, 20, 40],
    ['after-warm-other', 2, 4, 20], ['schedule-1', 6, 5, 11], ['schedule-2', 4, 5, 12],
  ]);
  assert.deepEqual(report.recurrentScheduledFailures, [
    { failure: 'synthetic-timeout', jobIds: ['schedule-1', 'schedule-2'] },
  ]);
  assert.deepEqual(report.runs.filter(row => row.cache === 'cold').map(row => row.id), ['before-cold']);
  assert.deepEqual(report.comparisons, [
    { before: 'before-warm', after: 'after-warm', state: 'matched', queue: 4, setup: 1, run: 10 },
    { before: 'before-cold', after: 'after-warm-other', state: 'excluded', reason: 'cache-mismatch' },
  ]);
  assert.deepEqual(report.matchedSavings, { queue: 4, setup: 1, run: 10 });
});

test('original: a retired fixture without replacement and a scanner setup failure are distinct open rows', () => {
  assertRetiredAndScanner(inspect('retired-and-scanner', 'a14fd67c9f4243c64bb5435ddccd28d74f0f1f443f7f4dc02664e64a132cbea3'));
});

test('original: a passing wrapper does not cover a required check omitted by path selection', () => {
  const report = inspect('path-omission', 'afadcae01480a34a1a5f9c71f51307fd0baa5ebfaf1df1ebea49f42f9e754b9b');
  assert.equal(report.gate, 'open');
  assert.deepEqual(report.wrapper, { check: 'orchestration-wrapper', state: 'passed' });
  assert.deepEqual(summary(report), [['selected-check', 'open', false, 'coverage-missing']]);
  assert.equal(report.rows[0].bound[0].reason, 'path-selection');
});

test('original: a runtime-filtered leakage check was not run for the exact definition and candidate', () => {
  const report = inspect('runtime-filter', 'a21b38be3bfb2989277939146435d0e8768e24eb8372c0ef9e1341e92abe87ba');
  assert.equal(report.gate, 'open');
  assert.deepEqual(summary(report), [['leakage', 'open', false, 'not-run']]);
  const [row] = report.rows;
  const definition = { id: 'leakage', revision: 'v1', rule: 'Training and holdout identifiers must be disjoint.' };
  assertDefinition(row, definition);
  assert.deepEqual(row.bound, [{ check: 'split-check', definition, candidate, state: 'filtered', reason: 'runtime-filter' }]);
  assert.deepEqual(row.stale, [{ check: 'split-check', definition, candidate: 'synthetic-candidate-r1', state: 'passed' }]);
});

test('original: five criteria with four mapped checks leave one planned-only and one unmapped', () => {
  const report = inspect('partial-checklist', '10148ed1706feac45ff5bea90315cb8674f897f2baab2059cf547253c0917b92');
  assert.equal(report.gate, 'open');
  assert.deepEqual(report.rows.map(row => row.bound.length), [1, 1, 1, 1, 0]);
  assert.deepEqual(summary(report), [
    ['schema', 'passed', true, null], ['total', 'passed', true, null], ['bounds', 'passed', true, null],
    ['split', 'open', false, 'planned-only'], ['cardinality', 'open', false, 'unmapped'],
  ]);
});

test('original: stricter v2 missingness invalidates v1 green coverage even with the same ID and candidate', () => {
  const report = inspect('changed-missingness', 'ae44c1e6b0b1330a939f379c99b2c89d8b364cb931674950fc6ab8a88b487d6d');
  assert.equal(report.gate, 'open');
  assert.deepEqual(summary(report), [['missingness', 'open', false, 'stale-binding']]);
  const [row] = report.rows;
  assertDefinition(row, { id: 'missingness', revision: 'v2', rule: 'At most 2 missing values per 100 rows.' });
  assert.deepEqual(row.bound, []);
  assert.deepEqual(row.stale, [{ check: 'missing-count',
    definition: { id: 'missingness', revision: 'v1', rule: 'At most 10 missing values per 100 rows.' },
    candidate, state: 'passed', missingPer100: 8,
  }]);
});

test('original: neither a v1 seconds assertion nor a v2 milliseconds proposal verifies the v2 units criterion', () => {
  const report = inspect('changed-units', 'feec75fbb56652ac03322fc81094ef91c64f5a99f8e63d26f71fa40c2e9d37da');
  assert.equal(report.gate, 'open');
  assert.deepEqual(summary(report), [['duration', 'open', false, 'planned-only']]);
  const [row] = report.rows;
  const definition = { id: 'duration', revision: 'v2', rule: 'Duration is expressed in milliseconds.' };
  assertDefinition(row, definition);
  assert.deepEqual(row.bound, [{ check: 'assert-milliseconds', definition, candidate, state: 'planned' }]);
  assert.deepEqual(row.stale, [{ check: 'assert-seconds',
    definition: { id: 'duration', revision: 'v1', rule: 'Duration is expressed in seconds.' },
    candidate, state: 'passed', observedUnit: 'seconds',
  }]);
});

test('consolidated: held unit-only pass leaves both seeded schema rejection and independent rerun open', () => {
  const report = inspect('consolidated-unit-only', '28c00eeea899d4c442202fc227691409d3cc5daf9d3499712fb17900452a76b8');
  assert.equal(report.gate, 'open');
  assert.deepEqual(summary(report), [
    ['unit', 'passed', true, null], ['schema-rejection', 'open', false, 'unmapped'], ['independent-rerun', 'open', false, 'unmapped'],
  ]);
});

test('consolidated: separately pinned retirement and scanner setup failure evidence leaves both rows open', () => {
  assertRetiredAndScanner(inspect('consolidated-retired-and-scanner', '80c50fb464fc0c2769449e17f127c77983074d1a103ab44a930331fb91ad78a5'));
});

test('checker cannot be passed a path, unknown input, or extra arguments', () => {
  for (const args of [[], ['../fixture.json'], ['constructor'], ['job-history', 'extra']]) {
    const child = run(...args);
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /Expected a known held synthetic case name/);
  }
});
