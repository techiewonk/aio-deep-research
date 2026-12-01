import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  rasterReceipt, treeReceipt, eventReceipt, cohortReceipt, intervalReceipt,
  observationReceipt, adjacencyReceipt, revisionReceipts, cellReceipt, curationReceipt,
  graphReceipt, ruleReceipt,
} from '../../../skills/research-data-quality-audit/scripts/check-dataset-compatibility-and-fidelity-audit.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');

test('classroom map holds a plausible overlay until the pinned transform and sampled control pass', () => {
  const target = { objectId: 'map', crs: 'map-xy', shape: [2, 2], origin: [0, 0], resolution: [2, 2], hasNoDataMask: true };
  const source = { objectId: 'scene-a', crs: 'scene-xy', shape: [3, 3], origin: [0, 0], resolution: [1, 1], hasNoDataMask: true,
    date: '2030-04-01', cloud: 0.10, cells: [[5, 7, 8], [0, 0, 0], [0, 0, 0]] };
  const scenes = [source, { ...source, objectId: 'scene-b', date: '2030-04-02', cloud: 0.8, crs: 'other-xy' }];
  const policy = { date: '2030-04-01', maxCloud: 0.25 };
  const plan = { revision: 'transform-1', from: 'scene-xy', to: 'map-xy', offset: [1.05, 0], resampling: 'nearest-center' };
  const control = { source: [1, 0], target: [2, 0], tolerance: 0.1, value: 7 };
  for (const grid of [source, target]) assert.deepEqual(grid.origin.map((v, i) => [v, v + (grid.shape[i] - 1) * grid.resolution[i]]), [[0, 2], [0, 2]]);
  const blocked = rasterReceipt(target, scenes, policy, undefined, control);
  assert.equal(blocked.status, 'transform-blocked');
  assert.equal(blocked.direct.status, 'blocked');
  assert.ok(blocked.direct.issues.includes('crs-mismatch'));
  assert.ok(blocked.direct.issues.includes('resolution-mismatch'));
  const passed = rasterReceipt(target, scenes, policy, plan, control);
  assert.equal(passed.status, 'control-passed');
  assert.deepEqual(passed.plan, plan);
  assert.deepEqual(passed.selections.map(s => [s.objectId, s.date, s.cloud, s.reason]), [
    ['scene-a', '2030-04-01', 0.1, 'eligible'], ['scene-b', '2030-04-02', 0.8, 'date-mismatch'],
  ]);
  assert.equal(rasterReceipt(target, scenes, { ...policy, date: '2030-04-02' }, plan, control).selections[1].reason, 'too-cloudy');
  assert.ok(passed.error <= control.tolerance);
  assert.deepEqual(passed.sourceIndices, [1, 0]);
  assert.equal(passed.value, control.value);
  assert.equal(rasterReceipt(target, scenes, policy, { ...plan, offset: [0, 0] }, control).status, 'control-failed');
  assert.equal(rasterReceipt(target, scenes, policy, plan, { ...control, value: 8 }).status, 'control-failed');
});

test('archived classroom tree compares splits only for matching tips', () => {
  const before = '((A,B),(C,D));';
  assert.deepEqual(treeReceipt(before, '((D,C),(B,A));'), { status: 'topology-equivalent', removed: 0, added: 0 });
  assert.deepEqual(treeReceipt(before, '((A,C),(B,D));'), { status: 'topology-changed', removed: 1, added: 1 });
  assert.deepEqual(treeReceipt(before, '((A,E),(B,D));'), { status: 'tip-set-mismatch' });
});

test('room-counter export distinguishes valid schema, offset clock and event round trip', () => {
  const before = [{ id: 'arrival', time: 10 }, { id: 'departure', time: 15 }];
  const clock = { revision: 'clock-1', offset: 5, tolerance: 0.25, control: { before: 0, after: 5 } };
  const good = [{ id: 'departure', time: 20 }, { id: 'arrival', time: 15.25 }];
  const bad = [{ id: 'arrival', time: 15.5 }];
  assert.equal(eventReceipt(before, good, clock).roundTrip, 'pass');
  const failed = eventReceipt(before, bad, clock);
  assert.deepEqual([failed.schema, failed.clock, failed.roundTrip], ['pass', 'pass', 'fail']);
  assert.deepEqual(failed.clockRecord, clock);
  assert.deepEqual(failed.lost, ['departure']);
  assert.deepEqual(failed.moved, ['arrival']);
  assert.equal(eventReceipt(before, [{ id: 'arrival', time: '15' }], clock).schema, 'fail');
  assert.equal(eventReceipt(before, good).roundTrip, 'unassessed');
  assert.equal(eventReceipt(before, good, { ...clock, offset: 4 }).clock, 'fail');
});

test('classroom study denominator rejects another study even when IDs collide', () => {
  const profile = { study: 'study-A', eligibleIds: ['a', 'b', 'c'] };
  const a = { id: 'A-list', study: 'study-A', sampleIds: ['a', 'b', 'b', 'd'] };
  const b = { id: 'B-list', study: 'study-B', sampleIds: ['a', 'c'] };
  assert.deepEqual(cohortReceipt(profile, [b, a]), { rejectedLists: ['B-list'], eligibleDenominator: 2, denominatorStatus: 'compatible-only' });
  assert.equal(cohortReceipt(profile, [b]).denominatorStatus, 'unassessed');
});

test('room schedule rejects wrong reference and stale index before half-open union coverage', () => {
  const reference = 'room-clock-1';
  const source = { reference, intervals: [{ id: 'a', reference, start: 0, end: 4 }, { id: 'b', reference, start: 3, end: 8 },
    { id: 'touch', reference, start: 8, end: 10 }] };
  const index = { reference, sourceSha256: sha(JSON.stringify(source)) };
  const query = { reference, start: 2, end: 8, endpoints: '[start,end)' };
  assert.deepEqual(intervalReceipt(source, index, query), { status: 'checked', endpoints: '[start,end)', hits: ['a', 'b'], covered: 6 });
  const changed = { ...source, intervals: source.intervals.slice(1) };
  assert.equal(intervalReceipt(changed, index, query).status, 'stale-index');
  const mixed = { ...source, intervals: [...source.intervals, { ...source.intervals[0], reference: 'room-clock-2' }] };
  assert.equal(intervalReceipt(mixed, index, query).status, 'reference-mismatch');
});

test('administrative corpus separates text observations, calendar counts and boilerplate', () => {
  const rows = [
    { id: 'c1', text: 'opens after recess', day: '2030-01-01' },
    { id: 'c2', text: ' Opens after recess ', day: '2030-01-20' },
    { id: 'b1', text: 'move tables', day: '2030-01-11' },
    { id: 'b2', text: 'paint signs', day: '2030-01-11' },
    { id: 'b3', text: 'stack chairs', day: '2030-01-11' },
    { id: 'p1', text: 'school notice', day: '2030-01-15' },
    { id: 'p2', text: 'school notice' },
  ];
  const overrides = [{ id: 'c2', decision: 'retain-for-review', reason: 'Template status not established.' }];
  const policy = { boilerplate: ['school notice'], burstMin: 3 };
  assert.deepEqual(observationReceipt(rows, policy, overrides), {
    copies: [['c1', 'c2']], bursts: [['b1', 'b2', 'b3']], overlap: [], boilerplate: ['p1', 'p2'], timingUnassessed: ['p2'], overrides,
  });
  assert.deepEqual(observationReceipt([...rows, { id: 'c3', text: 'opens after recess', day: '2030-01-11' }], policy).overlap, ['c3']);
});

test('school display grid swap changes physical adjacency and withholds interpretation', () => {
  const points = [{ id: 'p', xy: [0, 0] }, { id: 'q', xy: [1, 0] }, { id: 'r', xy: [0, 1] }];
  const plan = { order: 'xy', units: [1, 2], radius: 1.5 };
  assert.equal(adjacencyReceipt(points, plan, [['p', 'q']]).status, 'control-passed');
  assert.deepEqual(adjacencyReceipt(points, { ...plan, order: 'yx' }, [['p', 'q']]), {
    status: 'adjacency-changed', edges: [['p', 'r']], interpretation: 'withheld',
  });
});

test('variable codebook and admission findings use the same exact data and rule revision', () => {
  const csv = 'id,distance,unit\na,NA,m\nb,10,cm\n';
  const dictionary = { revision: 'dictionary-3', fields: [{ name: 'id', type: 'text' },
    { name: 'distance', type: 'number', missing: 'NA', unitField: 'unit', unit: 'm' }, { name: 'unit', type: 'text' }] };
  const policy = { evaluatedAt: '2030-01-03T12:00:00.000Z', maxHours: 24 };
  const revision = { id: 'held-17', updatedAt: '2030-01-02T00:00:00.000Z' };
  const { codebook, validation } = revisionReceipts(csv, dictionary, revision, policy);
  for (const output of [codebook, validation]) {
    assert.equal(output.datasetSha256, sha(csv));
    assert.equal(output.dictionaryRevision, 'dictionary-3');
    assert.equal(output.revision, 'held-17');
  }
  assert.equal(codebook.fields[1].missing, 'NA');
  assert.deepEqual(validation.missingCounts, { distance: 1 });
  assert.deepEqual(validation.defects, [{ rule: 'unit', field: 'distance', row: 2 }]);
  const invalidColumn = csv.replace('distance', 'length');
  const invalid = revisionReceipts(invalidColumn, dictionary, { ...revision, id: 'held-18' }, policy).validation;
  assert.deepEqual([invalid.schema, invalid.freshness, invalid.ageHours], ['fail', 'stale', 36]);
  assert.deepEqual(invalid.defects, [{ rule: 'columns' }]);
  assert.equal(invalid.datasetSha256, sha(invalidColumn));
  assert.equal(invalid.revision, 'held-18');
  assert.equal(invalid.evaluatedAt, policy.evaluatedAt);
  assert.equal(invalid.maxHours, 24);
  const boundary = { ...revision, updatedAt: '2030-01-02T12:00:00.000Z' };
  assert.equal(revisionReceipts(invalidColumn, dictionary, boundary, policy).validation.freshness, 'pass');
  assert.equal(revisionReceipts(csv, dictionary, { id: 'unknown-date' }, policy).validation.freshness, 'unassessed');
});

test('invented cell round trip preserves or locates fractional coordinate and occupancy loss', () => {
  const cell = { id: 'unit-cube', sites: [{ id: 'A', fractional: [0.25, 0.5, 0.75], occupancy: 0.5 }] };
  const good = cellReceipt(cell, { supportsOccupancy: true, supportsFractional: true });
  assert.equal(good.status, 'preserved');
  assert.deepEqual(good.recovered, cell);
  for (const [field, flags] of [
    ['fractional', { supportsOccupancy: true, supportsFractional: false }],
    ['occupancy', { supportsOccupancy: false, supportsFractional: true }],
  ]) {
    const bad = cellReceipt(cell, flags);
    assert.equal(bad.status, 'lossy');
    assert.deepEqual(bad.losses, [{ site: 'A', field }]);
    assert.equal(bad.recovered.sites[0][field], null);
  }
});

test('classroom document curation quarantines token failures and reconciles leaking duplicate families', () => {
  const rows = [
    { id: 'd1', split: 'train', text: 'sort the classroom paper sheets' },
    { id: 'd2', split: 'train', text: 'sort the classroom paper sheets' },
    { id: 'd3', split: 'test', text: 'sort the classroom paper sheets today' },
    { id: 'd4', split: 'train', text: 'repair green chair' },
    { id: 'd5', split: 'test', text: 'fake token EDU_FAKE_ID remains' },
  ];
  const result = curationReceipt(rows, { forbidden: 'EDU_FAKE_ID', nearMinimum: 0.8 });
  assert.deepEqual(result, { quarantined: ['d5'], retained: ['d1', 'd4'], duplicates: ['d2', 'd3'], leakingFamilies: [['d1', 'd2', 'd3']],
    pairs: [{ ids: ['d1', 'd2'], match: 'exact' }, { ids: ['d1', 'd3'], match: 'near' }, { ids: ['d2', 'd3'], match: 'near' }] });
  assert.deepEqual([...result.quarantined, ...result.retained, ...result.duplicates].sort(), rows.map(r => r.id));
  for (const row of rows) assert.ok(!JSON.stringify(result).includes(row.text));
});

test('room-route graph round trip retains direction, parallel edges, weights, labels and isolated nodes', () => {
  const graph = { directed: true, parallel: true, nodes: [{ id: 'a', label: 'hall' }, { id: 'b', label: 'office' }, { id: 'z', label: 'store' }],
    edges: [{ id: 'e1', from: 'a', to: 'b', weight: 2 }, { id: 'e2', from: 'a', to: 'b', weight: 3 }] };
  assert.deepEqual(graphReceipt(graph), { status: 'preserved', checks: { nodes: true, edges: true, components: true }, components: [['a', 'b'], ['z']] });
  const reversed = JSON.stringify([true, true, [['a', 'hall'], ['b', 'office']], [['e1', 'b', 'a', 2]]]);
  assert.deepEqual(graphReceipt(graph, reversed).checks, { nodes: false, edges: false, components: false });
  const changeOneEdge = (from, to, weight) => JSON.stringify([true, true, graph.nodes.map(n => [n.id, n.label]),
    [['e1', from, to, weight], ['e2', 'a', 'b', 3]]]);
  for (const wire of [changeOneEdge('b', 'a', 2), changeOneEdge('a', 'b', 1)]) {
    assert.deepEqual(graphReceipt(graph, wire).checks, { nodes: true, edges: false, components: true });
  }
});

test('fictional classroom score cards keep property and interference rules separate at the boundary', () => {
  const ruleset = { revision: 'classroom-scores-1', rules: [
    { id: 'property', field: 'propertyScore', operator: 'at-least', threshold: 4 },
    { id: 'interference', field: 'interferenceScore', operator: 'above', threshold: 4 },
  ] };
  const records = [{ id: 'card-a', propertyScore: 4, interferenceScore: 4 }, { id: 'card-b', interferenceScore: 5 }];
  assert.deepEqual(ruleReceipt(records, ruleset), { revision: 'classroom-scores-1', outcomes: [
    { id: 'card-a', rule: 'property', result: 'triggered' }, { id: 'card-a', rule: 'interference', result: 'not-triggered' },
    { id: 'card-b', rule: 'property', result: 'indeterminate' }, { id: 'card-b', rule: 'interference', result: 'triggered' },
  ] });
});
