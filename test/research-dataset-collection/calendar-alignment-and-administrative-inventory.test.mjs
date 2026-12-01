import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkCalendarAlignment,
  reconcileAdministrativeInventory,
} from '../../skills/research-dataset-collection/scripts/check-calendar-alignment-and-administrative-inventory.mjs';

function pin(value) {
  const bytes = Buffer.from(JSON.stringify(value), 'utf8');
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}

const initial = '2032-07-01';
const revised = '2032-08-01';
const vintages = [initial, revised];
const series = {
  kind: 'toy-economic-series', schemaVersion: 1, source: 'COUNTER-BUREAU', revision: 'R1',
  indicator: 'TICKET-COUNT', economy: 'ELM', unit: 'TICKETS', measure: 'additive-flow',
  coverage: 'complete-as-recorded', vintages,
};
const months = ['2032-01', '2032-02', '2032-03', '2032-04', '2032-05', '2032-06'];
const quarters = ['2032-Q1', '2032-Q2'];
const row = (period, asOf, value) => ({ period, asOf, value });
const monthly = { ...series, frequency: 'monthly', periods: months, rows: [
  row(months[0], initial, 0), row(months[1], initial, 3), row(months[2], initial, 4),
  row(months[3], initial, 10), row(months[5], initial, null),
  row(months[0], revised, 9), row(months[1], revised, 3), row(months[2], revised, 4),
  row(months[3], revised, 10), row(months[4], revised, 3), row(months[5], revised, 4),
] };
const quarterly = { ...series, source: 'COUNTER-ARCHIVE', revision: 'Q2', frequency: 'quarterly', periods: quarters, rows: [
  row(quarters[0], initial, 7), row(quarters[1], initial, 17), row(quarters[0], revised, 16), row(quarters[1], revised, 17),
] };
const monthlyPin = pin(monthly);
const quarterlyPin = pin(quarterly);
const rule = 'sum-complete-calendar-months';

// Exercise the existing local fixture checker rather than adding a second pagination implementation.
test('held pages reconcile, preserve vintages and reject a differently-grained fallback', () => {
  const request = { series: 'SYNTH-TICKETS', country: 'X-ELM', frequency: 'annual',
    periods: ['2030', '2031'], asOf: vintages, fallbackFrequency: 'quarterly' };
  const page = (n, rows) => pin({ kind: 'synthetic-economic-series-page', schemaVersion: 1,
    page: n, pageCount: 2, totalRows: 3, request, rows });
  const obs = (period, asOf, value) => ({ entity: 'X-ELM', aggregate: false, period, asOf, value });
  const p1 = page(1, [obs('2030', initial, 10)]);
  const p2 = page(2, [obs('2030', revised, 12), obs('2031', revised, 0)]);
  const checker = fileURLToPath(new URL('../../skills/research-dataset-collection/scripts/check-held-economic-series-pages.mjs', import.meta.url));
  const replay = input => {
    const result = spawnSync(process.execPath, [checker, p1.sha256, p2.sha256], { input, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.stderr, '');
    return { exit: result.status, receipt: JSON.parse(result.stdout) };
  };
  const full = replay(Buffer.concat([p1.bytes, Buffer.from('\n'), p2.bytes]));
  assert.equal(full.exit, 0);
  assert.equal(full.receipt.pagination.status, 'complete');
  assert.deepEqual(full.receipt.vintages.map(v => v.missingPeriods), [['2031'], []]);
  assert.deepEqual(full.receipt.observations.map(v => [v.asOf, v.value]), [[initial, 10], [revised, 12], [revised, 0]]);
  assert.equal(full.receipt.fallback.status, 'rejected-frequency-mismatch');
  const partial = replay(p1.bytes);
  assert.equal(partial.exit, 1);
  assert.equal(partial.receipt.pagination.status, 'incomplete');
  assert.deepEqual(partial.receipt.vintages.map(v => v.missingPeriods), [null, null]);
});

test('mixed-frequency alignment requires an explicit rule and retains both snapshots and revisions', () => {
  const denied = checkCalendarAlignment(monthlyPin, quarterlyPin, { asOf: initial });
  assert.equal(denied.status, 'alignment-withheld');
  assert.equal(denied.reason, 'frequency-rule-required');
  assert.deepEqual(denied.quarters, []);
  assert.deepEqual([denied.left.indicator, denied.left.economy, denied.left.unit, denied.left.frequency],
    ['TICKET-COUNT', 'ELM', 'TICKETS', 'monthly']);
  assert.equal(denied.right.source, 'COUNTER-ARCHIVE');
  const first = checkCalendarAlignment(monthlyPin, quarterlyPin, { asOf: initial, rule });
  assert.equal(first.status, 'partial-alignment');
  assert.equal(first.rule, rule);
  assert.deepEqual([first.left.sha256, first.right.sha256], [monthlyPin.sha256, quarterlyPin.sha256]);
  assert.deepEqual(first.left.vintages, [{ asOf: initial, missingPeriods: [months[4]] }, { asOf: revised, missingPeriods: [] }]);
  const [q1, q2] = first.quarters;
  assert.equal(q1.monthlySum, 7);
  assert.equal(q1.inputs[0].value, 0);
  assert.equal(q1.inputs[0].pointer, '/rows/0/value');
  assert.equal(q1.target.value, 7);
  assert.equal(q2.status, 'incomplete-quarter');
  assert.deepEqual(q2.missingMonths, [months[4]]);
  assert.deepEqual(q2.nullMonths, [months[5]]);
  assert.equal(q2.monthlySum, null);
  assert.equal(q2.target.value, 17);
  const second = checkCalendarAlignment(monthlyPin, quarterlyPin, { asOf: revised, rule });
  assert.equal(second.status, 'paired-as-recorded');
  assert.deepEqual(second.quarters.map(q => q.monthlySum), [16, 17]);
  assert.deepEqual(second.left.observations.filter(o => o.period === months[0]).map(o => [o.asOf, o.value]), [[initial, 0], [revised, 9]]);
  assert.equal(checkCalendarAlignment(monthlyPin, quarterlyPin, { asOf: '2032-07-02', rule }).reason, 'requested-vintage-unavailable');
});

test('different economies retain their native periods; partial bytes and nonadditive totals stay blocked', () => {
  const annual = pin({ ...series, economy: 'ASH', frequency: 'annual', periods: ['2031', '2032'],
    rows: [row('2031', initial, 42), row('2031', revised, 42), row('2032', revised, 50)] });
  const native = checkCalendarAlignment(annual, quarterlyPin, { asOf: initial });
  assert.equal(native.reason, 'frequency-rule-required');
  assert.deepEqual([native.left.economy, native.right.economy], ['ASH', 'ELM']);
  assert.deepEqual([native.left.periods, native.right.periods], [['2031', '2032'], quarters]);
  assert.deepEqual(native.left.vintages[0].missingPeriods, ['2032']);
  assert.equal(checkCalendarAlignment(annual, quarterlyPin, { asOf: initial, rule }).reason, 'resampling-not-supported');
  const partial = checkCalendarAlignment(pin({ ...monthly, coverage: 'incomplete' }), quarterlyPin, { asOf: initial, rule });
  assert.equal(partial.reason, 'incomplete-snapshot');
  assert.equal(partial.left.vintages[0].missingPeriods, null);
  assert.deepEqual(partial.quarters, []);
  const other = checkCalendarAlignment(pin({ ...monthly, measure: 'other' }), pin({ ...quarterly, measure: 'other' }), { asOf: initial, rule });
  assert.equal(other.reason, 'resampling-not-supported');
  assert.throws(() => checkCalendarAlignment({ ...monthlyPin, sha256: quarterlyPin.sha256 }, quarterlyPin, { asOf: initial, rule }), /SHA-256 mismatch/u);
});

const workspace = 'ART-ROOM';
const inventory = { kind: 'toy-equipment-inventory', schemaVersion: 1, source: 'EQUIPMENT-LIST', revision: 'I2', workspace, rows: [
  { id: 'EASEL', revision: 'R1', notebook: { id: 'LOANS', revision: 'N1' } },
  { id: 'EASEL', revision: 'R1', notebook: { id: 'LOANS', revision: 'N2' } },
  { id: 'STOOL', revision: null, notebook: { id: 'STOOL-CARD', revision: 'N1' } },
  { id: 'DESK', revision: 'R1', notebook: { id: 'DESK-CARD', revision: 'N1' } },
  { id: 'BOARD', revision: 'R1', notebook: { id: 'BOARD-CARD', revision: 'N1' } },
] };
const notebooks = { kind: 'toy-administrative-notebooks', schemaVersion: 1, source: 'LOAN-INDEX', revision: 'N8', workspace, rows: [
  { id: 'LOANS', revision: 'N1', itemId: 'EASEL', text: 'DO NOT ECHO THIS INVENTED NOTE' },
  { id: 'LOANS', revision: 'N3', itemId: 'EASEL' },
  { id: 'STOOL-CARD', revision: 'N1', itemId: 'DESK' },
  { id: 'RACK-CARD', revision: 'N1', itemId: 'RACK' },
  { id: 'BOARD-CARD', revision: 'N1', itemId: 'BOARD' },
] };

test('administrative reconciliation keeps conflicts, missing links and exact source refs without note text', () => {
  const i = pin(inventory);
  const n = pin(notebooks);
  const scope = { workspace, expectedItems: ['EASEL', 'STOOL', 'DESK', 'RACK', 'BOARD'] };
  const receipt = reconcileAdministrativeInventory(i, n, scope);
  assert.equal(receipt.status, 'reconciliation-open');
  assert.equal(receipt.workspace, workspace);
  assert.deepEqual(receipt.inputs, [
    { source: 'EQUIPMENT-LIST', revision: 'I2', sha256: i.sha256 },
    { source: 'LOAN-INDEX', revision: 'N8', sha256: n.sha256 },
  ]);
  const [easel, stool, desk, rack, board] = receipt.items;
  assert.deepEqual(easel.issues, ['conflicting-duplicate-id', 'notebook-revision-mismatch']);
  assert.deepEqual(easel.links.map(link => [link.notebook.revision, link.inventoryRef.pointer]), [['N1', '/rows/0'], ['N2', '/rows/1']]);
  assert.deepEqual(easel.links[1].candidates.map(c => [c.revision, c.ref.pointer]), [['N1', '/rows/0'], ['N3', '/rows/1']]);
  assert.deepEqual(stool.issues, ['missing-inventory-revision', 'notebook-item-mismatch']);
  assert.deepEqual(stool.links[0].candidates[0].ref, { ...receipt.inputs[1], pointer: '/rows/2' });
  assert.deepEqual(desk.issues, ['missing-notebook-link']);
  assert.deepEqual(desk.links[0].inventoryRef, { ...receipt.inputs[0], pointer: '/rows/3' });
  assert.deepEqual(desk.links[0].candidates, []);
  assert.deepEqual(rack.issues, ['missing-inventory-entry']);
  assert.deepEqual(rack.reverseReferences, [{ id: 'RACK-CARD', revision: 'N1', ref: { ...receipt.inputs[1], pointer: '/rows/3' } }]);
  assert.deepEqual(board.issues, []);
  assert.equal(JSON.stringify(receipt).includes('DO NOT ECHO'), false);
  assert.throws(() => reconcileAdministrativeInventory(i, pin({ ...notebooks, workspace: 'OTHER-ROOM' }), scope), /requested scope/u);
  assert.throws(() => reconcileAdministrativeInventory({ ...i, bytes: pin({ ...inventory, revision: 'I3' }).bytes }, n, scope), /SHA-256 mismatch/u);
});
