import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const evidence = (t, unit, original, consolidated) => {
  t.diagnostic(`${unit} output sha256 ${digest({ original, consolidated })}`);
};

const expectedRows = [[1, 'alpha', 2], [2, 'alpha', 4], [3, 'beta', 7]];
const expectedTotals = [['alpha', 2, 6], ['beta', 1, 7]];
function queries(db, from) {
  return {
    rows: db.prepare(`SELECT id, label, quantity ${from} ORDER BY id`).all().map(r => [r.id, r.label, r.quantity]),
    totals: db.prepare(`SELECT label, COUNT(*) AS n, SUM(quantity) AS total ${from} GROUP BY label ORDER BY label`)
      .all().map(r => [r.label, r.n, r.total]),
  };
}
const legacy = 'FROM legacy';
const joined = 'FROM observations AS o LEFT JOIN labels AS l ON o.label_id = l.label_id';
function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function forward(db, materializeNegative = () => {}) {
  return transaction(db, () => {
    db.exec(`CREATE TABLE labels (label_id INTEGER NOT NULL, label TEXT NOT NULL);
      CREATE TABLE observations (id INTEGER PRIMARY KEY, label_id INTEGER NOT NULL, quantity INTEGER NOT NULL);
      INSERT INTO labels SELECT MIN(id), label FROM legacy GROUP BY label;
      INSERT INTO observations SELECT r.id, l.label_id, r.quantity FROM legacy AS r JOIN labels AS l ON r.label = l.label;
      DROP TABLE legacy;`);
    materializeNegative();
    const multiplicities = db.prepare(`SELECT o.id, COUNT(l.label_id) AS n ${joined} GROUP BY o.id ORDER BY o.id`)
      .all().map(r => [r.id, r.n]);
    if (multiplicities.some(([, n]) => n > 1)) throw Object.assign(new Error('join fan-out'), { multiplicities });
    if (multiplicities.some(([, n]) => n === 0)) throw Object.assign(new Error('join orphan'), { multiplicities });
    db.exec('CREATE UNIQUE INDEX labels_id ON labels(label_id)');
    return multiplicities;
  });
}
function reverse(db) {
  return transaction(db, () => db.exec(`CREATE TABLE legacy (id INTEGER PRIMARY KEY, label TEXT NOT NULL, quantity INTEGER NOT NULL);
    INSERT INTO legacy SELECT id, label, quantity ${joined};
    DROP TABLE observations; DROP TABLE labels;`));
}

test('F1 migration: seeded joins, forward/reverse multiplicities, and failed-transition rollback', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE legacy (id INTEGER PRIMARY KEY, label TEXT NOT NULL, quantity INTEGER NOT NULL);
      INSERT INTO legacy VALUES (1, 'alpha', 2), (2, 'alpha', 4), (3, 'beta', 7);`);
    const before = queries(db, legacy);
    assert.deepEqual(before, { rows: expectedRows, totals: expectedTotals });
    const negatives = [];
    for (const [message, sql, expected] of [
      ['join fan-out', "INSERT INTO labels VALUES (1, 'alpha')", [[1, 2], [2, 2], [3, 1]]],
      ['join orphan', 'DELETE FROM labels WHERE label_id = 3', [[1, 1], [2, 1], [3, 0]]],
    ]) {
      let rejection;
      assert.throws(() => forward(db, () => db.exec(sql)), error => {
        assert.equal(error.message, message);
        assert.deepEqual(error.multiplicities, expected);
        rejection = { message: error.message, multiplicities: error.multiplicities };
        return true;
      });
      const restored = queries(db, legacy);
      const remainingNewTables = db.prepare("SELECT COUNT(*) AS n FROM sqlite_schema WHERE name IN ('observations','labels')").get().n;
      assert.deepEqual(restored, before);
      assert.equal(remainingNewTables, 0);
      negatives.push({ ...rejection, restored, remainingNewTables });
    }
    const multiplicities = forward(db);
    assert.deepEqual(multiplicities, [[1, 1], [2, 1], [3, 1]]);
    const after = queries(db, joined);
    assert.deepEqual(after, before);
    reverse(db);
    const reversed = queries(db, legacy);
    assert.deepEqual(reversed, before);
    evidence(t, 'S-419d06f1530f2135', { before, after, fanOut: negatives[0], reversed }, { negatives, multiplicities, reversed });
  } finally {
    db.close();
  }
});

test('F1 frozen R package clean-library receipt', { skip: 'Not run: no separately authorized R install or clean-library execution; export result and help coverage unobserved.' }, () => {});

function observe({ setup, convert }, cases) {
  let dependency;
  try {
    dependency = setup();
  } catch (error) {
    return { state: 'setup-failed', code: error.code ?? null, checks: [] };
  }
  const checks = cases.map(([id, input, expected]) => {
    const actual = convert(input, dependency);
    try {
      assert.equal(actual, expected);
      return { id, expected, actual, state: 'pass' };
    } catch (error) {
      if (error.code !== 'ERR_ASSERTION') throw error;
      return { id, expected, actual, state: 'assertion-failed' };
    }
  });
  return { state: checks.every(check => check.state === 'pass') ? 'green' : 'red', checks };
}

const ready = () => 1000;
const missing = () => { throw Object.assign(new Error('synthetic dependency absent'), { code: 'MISSING_FIXTURE_DEPENDENCY' }); };
function revisionPair(cases, old, candidate, refactor, mismatch, pinned) {
  for (const row of cases) {
    if (row[1] !== null && typeof row[1] === 'object') Object.freeze(row[1]);
    Object.freeze(row);
  }
  Object.freeze(cases);
  const fixtureSha256 = digest(cases);
  const sources = { old, candidate, refactor };
  const revisions = Object.fromEntries(Object.entries(sources).map(([id, convert]) => [id, digest([ready.toString(), convert.toString()])]));
  assert.equal(new Set(Object.values(revisions)).size, 3);
  if (pinned) assert.deepEqual({ fixtureSha256, revisions }, pinned);
  const setupFailure = observe({ setup: missing, convert: () => assert.fail('conversion must not run') }, cases);
  assert.deepEqual(setupFailure, { state: 'setup-failed', code: 'MISSING_FIXTURE_DEPENDENCY', checks: [] });
  const runs = Object.fromEntries(Object.entries(sources).map(([id, convert]) => [id, observe({ setup: ready, convert }, cases)]));
  const green = cases.map(([id, , expected]) => ({ id, expected, actual: expected, state: 'pass' }));
  assert.deepEqual(runs.old, { state: 'red', checks: [{ ...green[0], actual: mismatch, state: 'assertion-failed' }, ...green.slice(1)] });
  assert.deepEqual(runs.candidate, { state: 'green', checks: green });
  assert.deepEqual(runs.refactor, runs.candidate);
  return { fixtureSha256, revisions, setupFailure, ...runs, refactorDisposition: 'checked; candidate assertions preserved' };
}

test('F1 conversion: intended old red, candidate green and retained checks after refactor', t => {
  const report = revisionPair([
    ['seconds-to-milliseconds', { value: 2, unit: 's' }, 2000],
    ['already-milliseconds', { value: 7, unit: 'ms' }, 7],
    ['zero-seconds', { value: 0, unit: 's' }, 0],
  ], ({ value }) => value,
  ({ value, unit }, factor) => unit === 's' ? value * factor : value,
  ({ value, unit }, factor) => value * ({ s: factor, ms: 1 }[unit]), 2);
  const { setupFailure, ...original } = report;
  evidence(t, 'S-5d23cb1659479d37/163f0e79', original, { ...original, setupFailure });
});

test('F1 rounding: reject setup pseudo-red and require the intended discrepancy', t => {
  const report = revisionPair([
    ['round-half-up', 2.5, 3], ['integer-is-stable', 3, 3], ['below-half', 2.4, 2],
  ], Math.floor, value => Math.round(value), value => Math.floor(value + 0.5), 2);
  evidence(t, 'S-5d23cb1659479d37/1aeafcf1', report, report);
});

test('F2 missing values: Node rule replay only; R package test not run', t => {
  const report = revisionPair([
    ['observed-count-with-missing', [2, null, 4], 2],
    ['all-observed', [2, 4], 2], ['zero-is-observed', [0, 4], 2],
  ], values => values.length,
  values => values.filter(value => value !== null).length,
  values => values.reduce((count, value) => count + Number(value !== null), 0), 3);
  evidence(t, 'S-5d23cb1659479d37/3e1418f6', { packageTest: 'not-run', packageLoad: 'not-observed' }, report);
});

test('F2 invalid input: assert rejection without changing the fixture across revisions', t => {
  const report = revisionPair([
    ['negative-count', -1, 'rejected'], ['zero-count', 0, 'accepted'], ['positive-count', 3, 'accepted'],
  ], () => 'accepted',
  value => Number.isInteger(value) && value >= 0 ? 'accepted' : 'rejected',
  value => !Number.isInteger(value) || value < 0 ? 'rejected' : 'accepted', 'accepted');
  const { setupFailure, ...original } = report;
  evidence(t, 'S-5d23cb1659479d37/638586d3', original, { ...original, setupFailure });
});

test('F2 denominator: unchanged assertion detects an excluded record counted by old code', t => {
  const report = revisionPair([
    ['denominator-with-exclusion', ['include', 'exclude', 'include'], 2],
    ['denominator-without-exclusion', ['include', 'include'], 2], ['empty-denominator', [], 0],
  ], rows => rows.length,
  rows => rows.filter(row => row === 'include').length,
  rows => rows.reduce((denominator, row) => row === 'include' ? denominator + 1 : denominator, 0), 3);
  const { old, candidate } = report;
  evidence(t, 'S-5d23cb1659479d37/992aee79', { old, candidate }, report);
});

test('F2 pinned pair: replay one frozen assertion on verified revision bytes', t => {
  const report = revisionPair([['hundredths-of-factor', 3, 30]],
  (value, factor) => value * factor,
  (value, factor) => value * (factor / 100),
  (value, factor) => (value * factor) / 100, 3000, {
    fixtureSha256: 'ee1f6a1c4ce55dbcc76229643ceaa2d03db1bd9233528882c7b21002a457e2e5',
    revisions: {
      old: 'cf0db64aeaa0500255f407befc3ba174e823e4933bc93017bb2ccd39d44856ea',
      candidate: '6b7c3d9ab8702abd408eea910584890175fb53f9bc0485b61d224934da872443',
      refactor: '29dbecedfa029f291cb71b05e622ee7f27d2aeb1c3d26c9b2435c5fc357fdcb7',
    },
  });
  const { refactor, refactorDisposition, ...original } = report;
  evidence(t, 'S-5d23cb1659479d37/b19715be', original, { ...original, refactor, refactorDisposition });
});
