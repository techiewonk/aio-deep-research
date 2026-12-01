import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  auditSuite, checkFilter, checkRecordRoundTrip, digest, readRecord, renameReplay,
  sameCoverageScope,
} from '../../skills/research-code-testing/scripts/check-change-compatibility-and-suite-audit.mjs';
import { regressionReceipt } from '../../skills/research-code-testing/scripts/check-testing-rules-and-execution-receipts.mjs';

const evidence = (t, group, value) => t.diagnostic(`${group} ${JSON.stringify(value)} sha256 ${digest(value)}`);

test('rename preview reconciles approved calls independently from a quoted exclusion', t => {
  const partial = renameReplay(['a.js', 'b.js']);
  const full = renameReplay(['a.js', 'b.js', 'c.js']);
  const before = { 'a.js': 'oldLabel();', 'b.js': 'oldLabel();', 'c.js': 'oldLabel();', 'note.js': '"oldLabel";' };
  const expectedPartial = { ...before, 'a.js': 'newLabel();', 'b.js': 'newLabel();' };
  for (const [actual, after] of [[partial, expectedPartial], [full, { ...expectedPartial, 'c.js': 'newLabel();' }]]) {
    assert.deepEqual(actual.preview.map(({ file, disposition, proposed }) => [file, disposition, proposed]), [
      ['a.js', 'proposed', 'newLabel();'], ['b.js', 'proposed', 'newLabel();'],
      ['c.js', 'proposed', 'newLabel();'], ['note.js', 'excluded-literal', '"oldLabel";'],
    ]);
    assert.deepEqual(actual.after, after);
    assert.equal(actual.beforeSha256, digest(before));
    assert.equal(actual.afterSha256, digest(after));
    assert.notEqual(actual.afterSha256, actual.beforeSha256);
    assert.deepEqual(actual.excludedLiterals, ['note.js']);
  }
  assert.deepEqual(partial.unresolved, ['c.js']);
  assert.equal(partial.disposition, 'blocked');
  assert.deepEqual(full.unresolved, []);
  assert.equal(full.disposition, 'reconciled');
  assert.throws(() => renameReplay(['note.js']), /outside approved scope/);
  evidence(t, 'S-64e91da3f223753b', { partial, full });
});

test('mixed-version round trip retains receipts and blocks loss of exact revision provenance', t => {
  const v1 = { version: 1, id: 'r-a', revision: 'a-01', value: 4, receipt: 'toy-1', provenance: 'tray A' };
  const v2 = { version: 2, id: 'r-b', revision: 'b-03', value: 7, units: 'items', receipt: 'toy-2', provenance: 'tray B' };
  assert.equal(readRecord(v1, 1).units, 'unknown');
  assert.throws(() => readRecord(v2, 1), /legacy reader cannot read v2/);
  assert.throws(() => readRecord({ ...v2, units: undefined }, 2), /v2 requires units/);
  const records = [v1, v2];
  const beforeSha256 = digest(records);
  const good = checkRecordRoundTrip(records);
  const bad = checkRecordRoundTrip(records, { loseProvenance: true });
  assert.deepEqual(good.canonical.map(r => [r.units, r.receipt, r.provenance]), [
    ['unknown', 'toy-1', 'tray A'], ['items', 'toy-2', 'tray B'],
  ]);
  assert.deepEqual(good.staged.map(r => [r.version, r.units, r.receipt, r.provenance]), [
    [2, 'unknown', 'toy-1', 'tray A'], [2, 'items', 'toy-2', 'tray B'],
  ]);
  assert.equal(good.release, 'eligible-in-fixture');
  assert.deepEqual(good.restored, records);
  assert.equal(readRecord(good.restored[0], 1).receipt, 'toy-1');
  assert.equal(digest(records), beforeSha256);
  assert.equal(bad.release, 'blocked');
  assert.deepEqual(bad.mismatches, [{ id: 'r-a', revision: 'a-01', fields: ['provenance'] }]);
  evidence(t, 'S-67dec878921820c2', { beforeSha256, good, bad });
});

const expectedVisits = [[11, 'p-a', 2], [12, 'p-a', 5], [21, 'p-b', 7]];
const expectedCounts = [['p-a', 2], ['p-b', 1]];
function visitQuery(db, column) {
  // Only called with the two fixed fixture column names.
  return db.prepare(`SELECT v.id, p.label, v.${column} AS measure
    FROM visit v JOIN participant p ON p.id = v.participant_id ORDER BY v.id`)
    .all().map(row => [row.id, row.label, row.measure]);
}
function visitCounts(db) {
  return db.prepare(`SELECT p.label, COUNT(v.id) AS n FROM participant p
    LEFT JOIN visit v ON p.id = v.participant_id GROUP BY p.label ORDER BY p.label`)
    .all().map(row => [row.label, row.n]);
}
function consumer(db, version, column) {
  const field = version === 1 ? 'score' : 'quantity';
  const rows = db.prepare(`SELECT id, ${column} AS ${field} FROM visit ORDER BY id`).all();
  if (!rows.every(row => Number.isInteger(row[field]))) throw new Error(`${field} must be an integer`);
  return rows.map(row => [row.id, row[field]]);
}
function preflight(db, column) {
  if (!db.prepare('PRAGMA table_info(visit)').all().some(row => row.name === column)) {
    throw new Error(`missing referenced column: ${column}`);
  }
  const multiplicities = db.prepare(`SELECT v.id, COUNT(p.id) AS n FROM visit v
    LEFT JOIN participant p ON p.id = v.participant_id GROUP BY v.id ORDER BY v.id`)
    .all().map(row => [row.id, row.n]);
  if (multiplicities.some(([, n]) => n !== 1)) throw Object.assign(new Error('join multiplicity'), { multiplicities });
  return multiplicities;
}
function snapshot(db, column) {
  return { rows: visitQuery(db, column), counts: visitCounts(db),
    schema: db.prepare(`SELECT sql FROM sqlite_schema WHERE type = 'table' ORDER BY name`).all().map(row => row.sql),
    foreignKeyErrors: db.prepare('PRAGMA foreign_key_check').all() };
}

test('participant/visit preflight, compatibility, forward queries and explicit reversal', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  const scratch = new DatabaseSync(':memory:');
  try {
    db.exec(`PRAGMA foreign_keys = ON;
      CREATE TABLE participant (id INTEGER PRIMARY KEY, label TEXT NOT NULL);
      CREATE TABLE visit (id INTEGER PRIMARY KEY, participant_id INTEGER NOT NULL REFERENCES participant(id), score INTEGER NOT NULL);
      INSERT INTO participant VALUES (1, 'p-a'), (2, 'p-b');
      INSERT INTO visit VALUES (11, 1, 2), (12, 1, 5), (21, 2, 7);`);
    const before = snapshot(db, 'score');
    const beforeSha256 = digest(before);
    assert.deepEqual(before.rows, expectedVisits);
    assert.deepEqual(before.counts, expectedCounts);
    assert.deepEqual(before.foreignKeyErrors, []);
    assert.deepEqual(consumer(db, 1, 'score'), [[11, 2], [12, 5], [21, 7]]);
    // Stage fault candidates separately: no migration of the approved database yet.
    scratch.exec(`CREATE TABLE participant (id INTEGER, label TEXT);
      INSERT INTO participant VALUES (1, 'p-a'), (1, 'p-a'), (2, 'p-b');
      CREATE TABLE visit (id INTEGER PRIMARY KEY, participant_id INTEGER, score INTEGER);
      INSERT INTO visit VALUES (11, 1, 2), (12, 1, 5), (21, 2, 7);`);
    let duplicate;
    assert.throws(() => preflight(scratch, 'score'), error => {
      assert.equal(error.message, 'join multiplicity');
      duplicate = error.multiplicities;
      assert.deepEqual(duplicate, [[11, 2], [12, 2], [21, 1]]);
      return true;
    });
    scratch.exec(`DELETE FROM participant WHERE rowid = 2;
      ALTER TABLE visit DROP COLUMN score;`);
    assert.throws(() => preflight(scratch, 'score'), /missing referenced column: score/);
    scratch.exec(`ALTER TABLE visit ADD COLUMN quantity TEXT NOT NULL DEFAULT '2';`);
    assert.deepEqual(preflight(scratch, 'quantity'), [[11, 1], [12, 1], [21, 1]]);
    assert.throws(() => consumer(scratch, 1, 'quantity'), /score must be an integer/);
    assert.throws(() => consumer(scratch, 2, 'quantity'), /quantity must be an integer/);
    assert.equal(digest(snapshot(db, 'score')), beforeSha256);

    db.exec('ALTER TABLE visit RENAME COLUMN score TO quantity');
    const multiplicities = preflight(db, 'quantity');
    const after = snapshot(db, 'quantity');
    assert.deepEqual(multiplicities, [[11, 1], [12, 1], [21, 1]]);
    assert.deepEqual(after.rows, before.rows);
    assert.deepEqual(after.counts, before.counts);
    assert.deepEqual(after.foreignKeyErrors, []);
    assert.throws(() => db.exec('INSERT INTO visit VALUES (99, 99, 0)'), /FOREIGN KEY constraint failed/);
    for (const reader of [1, 2]) assert.deepEqual(consumer(db, reader, 'quantity'), [[11, 2], [12, 5], [21, 7]]);
    db.exec('ALTER TABLE visit RENAME COLUMN quantity TO score');
    const reversed = snapshot(db, 'score');
    // SQLite may quote the renamed column even after reversing the rename. Bind the logical schema and data.
    const logical = ({ schema, ...rest }) => ({ ...rest, schema: schema.map(sql => sql.replace(/"score"/g, 'score')) });
    assert.deepEqual(preflight(db, 'score'), multiplicities);
    assert.deepEqual(logical(reversed), logical(before));
    const logicalBeforeSha256 = digest(logical(before));
    const logicalReversedSha256 = digest(logical(reversed));
    assert.equal(logicalReversedSha256, logicalBeforeSha256);
    evidence(t, 'S-419d06f1530f2135', { duplicate, droppedColumn: 'blocked', typeChange: 'both readers blocked',
      multiplicities, after, reversed, logicalBeforeSha256, logicalReversedSha256 });
  } finally {
    scratch.close();
    db.close();
  }
});

test('state-based filter assertion detects a stale cache in either order', t => {
  const oldTest = { wait: 'fixed', cache: 'shared-between-cases' };
  const flags = [oldTest.wait === 'fixed' && 'fixed-wait', oldTest.cache === 'shared-between-cases' && 'shared-state'];
  assert.deepEqual(flags, ['fixed-wait', 'shared-state']);
  const orders = [['stone', 'wood'], ['wood', 'stone']];
  const reports = orders.map(order => ({ order, broken: checkFilter(order, true), isolated: checkFilter(order, false) }));
  for (const { order, broken, isolated } of reports) {
    assert.equal(broken.build, 'pass');
    assert.equal(broken.unwiredIntegration, 'untested');
    assert.deepEqual(broken.checks.map(check => check.match), [true, false]);
    assert.deepEqual(broken.checks[1].observed, order[0] === 'stone' ? ['a'] : ['b']);
    assert.deepEqual(isolated.checks.map(check => check.match), [true, true]);
  }
  evidence(t, 'S-f32cd18716363104', { flags, reports });
});

test('suite audit requires same-behavior fault detection before removing a duplicate', t => {
  const baseline = { loaded: true, result: { value: 2 }, lineage: 'tray A' };
  const faults = { shape: { ...baseline, result: {} }, lineage: { ...baseline, lineage: null },
    calculation: { ...baseline, result: { value: 5 } } };
  const shape = row => Number.isInteger(row.result.value);
  const tests = [
    { id: 'load-only', behavior: 'calculation', path: 'view', weakness: 'load-only', assert: r => r.loaded },
    { id: 'calculate', behavior: 'calculation', path: 'unit', assert: r => r.result.value === 2 },
    { id: 'shape-primary', behavior: 'shape', path: 'response', assert: shape },
    { id: 'shape-duplicate', behavior: 'shape', path: 'response', duplicateOf: 'shape-primary', assert: shape },
    { id: 'lineage-only', behavior: 'lineage', path: 'response', assert: r => r.lineage === 'tray A' },
  ];
  const attempts = [[false, 'ordered'], [true, 'retry']].map(([ready, mode]) => ({ mode,
    status: ready && shape(baseline) ? 'pass' : 'fail' }));
  const retry = regressionReceipt([], attempts);
  assert.equal(retry.verdict, 'unstable');
  assert.deepEqual(retry.attempts.map(r => r.status), ['fail', 'pass']);
  tests.push({ id: 'retry-only', behavior: 'shape', path: 'response', duplicateOf: 'shape-primary',
    weakness: 'retry-only-pass', assert: shape });

  const audit = auditSuite(tests, baseline, faults);
  assert.deepEqual(audit.map(r => [r.id, r.disposition, r.catchesFault, r.survivor]), [
    ['load-only', 'replace', false, null], ['calculate', 'keep', true, null],
    ['shape-primary', 'keep', true, null], ['shape-duplicate', 'remove', true, 'shape-primary'],
    ['lineage-only', 'keep', true, null], ['retry-only', 'replace', true, null],
  ]);
  const inadequate = tests.map(r => r.id === 'shape-primary' ? { ...r, assert: v => v.loaded } : r);
  assert.equal(auditSuite(inadequate, baseline, faults).find(r => r.id === 'shape-duplicate').disposition, 'keep');
  assert.equal(auditSuite(tests, baseline, {}).find(r => r.id === 'shape-duplicate').disposition, 'keep');

  // Toy executable body has one line; explicit hit marker models line reach, not native coverage.
  const scope = { revision: 'toy-1', fixture: 'missing-v1', instrumentation: 'one-line-marker', selection: 'same-cases' };
  function missingCase(bug, checkMissing, scope) {
    const hits = new Set();
    const calculate = value => (hits.add('body'), value === undefined ? (bug ? 0 : 'unknown') : value * 2);
    const present = calculate(2);
    const absent = calculate(undefined);
    return { scope, lines: hits.size, totalLines: 1, absent, passes: present === 4 && (!checkMissing || absent === 'unknown') };
  }
  const weak = missingCase(true, false, scope);
  const strengthened = missingCase(true, true, { ...scope });
  const healthy = missingCase(false, true, { ...scope, revision: 'toy-2' });
  assert.equal(sameCoverageScope(weak.scope, strengthened.scope), true);
  assert.equal(sameCoverageScope(weak.scope, healthy.scope), false);
  assert.deepEqual([weak.lines, weak.totalLines, weak.passes], [1, 1, true]);
  assert.deepEqual([strengthened.lines, strengthened.totalLines, strengthened.passes, strengthened.absent], [1, 1, false, 0]);
  assert.deepEqual([healthy.passes, healthy.absent], [true, 'unknown']);
  evidence(t, 'S-874eecd7e7508807', { audit, retry, weak, strengthened, requiredAssertion: 'absent input returns unknown' });
});
