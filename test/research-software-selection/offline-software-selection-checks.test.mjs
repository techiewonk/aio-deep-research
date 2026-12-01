import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  dependencyReadiness, resourceShortlist, stageMigration, massReference, libraryAudit,
  checkHeldLibrary, literatureHandoff, measureToyMotion, provenanceTimeline, connectorContract,
} from '../../skills/research-software-selection/scripts/check-software-selection-readiness-and-reference-fixtures.mjs';
import { checkOptionScorecard } from '../../skills/research-software-selection/scripts/check-option-scorecard-sensitivity.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');

test('the accepted fixture boundary flags the exact reverse import in the pinned graph', () => {
  const rule = { id: 'no-reverse-import', accepted: true, graphRevision: 'toy-graph-r1', fromLayer: 'raw-data', toLayer: 'analysis' };
  const graph = { revision: 'toy-graph-r1', modules: [
    { id: 'read-rows', layer: 'raw-data', responsibility: 'read and normalize raw rows' },
    { id: 'summarize', layer: 'analysis', responsibility: 'aggregate normalized rows' },
  ], imports: [['summarize', 'read-rows'], ['read-rows', 'summarize']] };
  assert.deepEqual(dependencyReadiness(rule, graph), {
    decision: 'blocked', revision: 'toy-graph-r1', blockers: [{ rule: 'no-reverse-import', from: 'read-rows', to: 'summarize' }],
  });
  assert.equal(dependencyReadiness(rule, { ...graph, revision: 'toy-graph-r2' }).decision, 'unassessed');
  assert.equal(dependencyReadiness({ ...rule, accepted: false }, graph).decision, 'unassessed');
  assert.equal(dependencyReadiness(rule, { ...graph, imports: [['summarize', 'read-rows']] }).decision, 'no-boundary-blocker');
});

test('catalog rejects a demo whose declared runtime and exact model revision are absent', () => {
  const catalog = { runtimes: ['toy-runtime-1'], resources: [
    { type: 'dataset', id: 'tile-counts' },
    { type: 'model', id: 'tile-counter', revision: 'r1' },
    { type: 'demo', id: 'tile-demo', runtime: 'toy-runtime-2', model: 'tile-counter', modelRevision: 'r2' },
  ] };
  assert.deepEqual(resourceShortlist(catalog), { missingTypes: [],
    demos: [{ id: 'tile-demo', missing: ['runtime', 'model-revision'], decision: 'reject' }] });
  const [dataset, model, demo] = catalog.resources;
  assert.equal(resourceShortlist({ ...catalog, resources: [dataset, model, {
    ...demo, runtime: catalog.runtimes[0], modelRevision: model.revision,
  }] }).demos[0].decision, 'review-only');
});

test('staged proposal requires a compatible export and a parity receipt and defers the active study', () => {
  // Consume a synthetic parity result, not an authorization or an execution hook.
  const activeStudy = Object.freeze({ id: 'toy-study', version: 'toy-old-v1', outputSha256: digest('held study output') });
  const parity = { decision: 'review-only', activeStudy };
  const plan = { exportCompatible: true, rollbackOwner: 'toy study maintainer', noticeDate: '2030-03-01',
    followUp: 'Recheck export and metadata after the active study closes.' };
  assert.deepEqual(stageMigration(parity, plan), { decision: 'propose-staged-cutover', activeStudy,
    activeStudyDisposition: 'defer', rollbackOwner: plan.rollbackOwner, noticeDate: plan.noticeDate,
    followUp: plan.followUp, executed: false });
  assert.equal(stageMigration(parity, { ...plan, exportCompatible: false }).decision, 'hold');
  assert.equal(stageMigration(parity, { ...plan, rollbackOwner: '' }).decision, 'hold');
  assert.deepEqual(stageMigration({ ...parity, decision: 'hold' }, plan), {
    decision: 'hold', activeStudy, activeStudyDisposition: 'defer', rollbackOwner: plan.rollbackOwner,
    noticeDate: plan.noticeDate, followUp: plan.followUp, executed: false,
  });
});

test('finite toy mass agrees with a supplied reference; failed parse has no result', () => {
  const expected = 18.02; // Fixture reference independently specified to two decimal places.
  const tolerance = 0.01;
  const receipt = massReference('H2O', expected, tolerance);
  assert.equal(receipt.parse, 'ok');
  assert.equal(receipt.definition, 'average formula mass using the fixture atomic weights');
  assert.equal(receipt.unit, 'Da');
  assert.equal(receipt.tolerance, tolerance);
  assert.equal(receipt.expected, expected);
  assert.ok(Math.abs(receipt.mass - expected) <= tolerance);
  assert.equal(receipt.withinTolerance, true);
  assert.equal(massReference('H2O', 18.2, tolerance).withinTolerance, false);
  assert.deepEqual(massReference('H2(', expected, tolerance), { input: 'H2(', parse: 'failed',
    definition: receipt.definition, unit: 'Da', tolerance });
});

const baselineLibrary = {
  entries: [{ id: 'entry-a', key: 'original-a' }, { id: 'entry-b', key: 'original-b' }],
  collections: ['reading', 'archive'],
  attachments: [{ id: 'pdf-a', path: 'old/a.pdf', digest: digest('toy A') },
    { id: 'pdf-b', path: 'old/b.pdf', digest: digest('toy B') }],
  annotations: [{ id: 'note-a', attachment: 'pdf-a', page: 1 }, { id: 'note-b', attachment: 'pdf-b', page: 2 }],
  addOnVersion: 'toy-addon-r1',
};
const migratedLibrary = {
  entries: [{ id: 'entry-a', key: 'modified-a' }, { id: 'entry-b', key: 'original-b' }],
  collections: ['reading', 'replacement'],
  attachments: [{ id: 'pdf-a', path: 'new/a.pdf', digest: digest('toy A') },
    { id: 'pdf-b', path: 'old/b.pdf', digest: digest('toy B altered') }],
  annotations: [{ id: 'note-b', attachment: 'pdf-b', page: 2 }],
  addOnVersion: 'toy-addon-r2',
};

test('equal bibliography IDs and collection counts hide annotation loss, a missing group and a changed PDF', () => {
  assert.deepEqual(libraryAudit(baselineLibrary, migratedLibrary), {
    equalIds: true, equalCollectionCounts: true, missingGroups: ['archive'],
    changedKeys: [{ id: 'entry-a', before: 'original-a', after: 'modified-a' }],
    moved: ['pdf-a'], changed: ['pdf-b'], missingAttachments: [], lostAnnotations: ['note-a'],
    annotationsOnChangedAttachments: ['note-b'],
  });
});

test('a held rollback export restores the citation key and the add-on pin independently', () => {
  const held = {
    entries: [{ id: 'entry-b', key: 'original-b' }, { id: 'entry-a', key: 'original-a' }],
    collections: ['archive', 'reading'],
    attachments: [{ id: 'pdf-a', path: 'old/a.pdf', digest: digest('toy A') },
      { id: 'pdf-b', path: 'old/b.pdf', digest: digest('toy B') }],
    annotations: [{ id: 'note-a', attachment: 'pdf-a', page: 1 }, { id: 'note-b', attachment: 'pdf-b', page: 2 }],
    addOnVersion: 'toy-addon-r1',
  };
  assert.deepEqual(libraryAudit(baselineLibrary, migratedLibrary).changedKeys,
    [{ id: 'entry-a', before: 'original-a', after: 'modified-a' }]);
  assert.deepEqual(libraryAudit(baselineLibrary, held).changedKeys, []);
  assert.deepEqual(checkHeldLibrary(baselineLibrary, held), { exportMatches: true, addOnMatches: true });
  assert.deepEqual(checkHeldLibrary(baselineLibrary, { ...held, addOnVersion: migratedLibrary.addOnVersion }),
    { exportMatches: true, addOnMatches: false });
  assert.deepEqual(checkHeldLibrary(baselineLibrary, { ...held, entries: migratedLibrary.entries }),
    { exportMatches: false, addOnMatches: true });
});

test('wrong mock retrieval version never reaches extraction; availability remains untested', () => {
  const searchHit = { id: 'toy-paper', version: 'published-r2' };
  const retrieval = { id: 'toy-paper', version: 'draft-r1', kind: 'toy-text' };
  const extraction = { accepts: 'toy-text' };
  assert.deepEqual(literatureHandoff(searchHit, retrieval, extraction), {
    providerAvailability: 'untested', extractionHandedOff: false, reason: 'publication-pin-mismatch',
  });
  assert.deepEqual(literatureHandoff(searchHit, { ...retrieval, version: 'published-r2' }, extraction), {
    providerAvailability: 'untested', extractionHandedOff: true,
    artifact: { id: 'toy-paper', version: 'published-r2', kind: 'toy-text' },
  });
});

test('two synthetic frames recover reference velocity and reject a flat window', () => {
  const first = [
    [0, 0, 0, 0, 0, 0],
    [0, 1, 2, 0, 0, 0],
    [0, 3, 4, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
  ];
  const second = [
    [0, 0, 1, 2, 0, 0],
    [0, 0, 3, 4, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0],
  ];
  const dt = 0.25, tolerance = 1e-9, referenceDisplacement = [1, -1];
  const tracked = measureToyMotion(first, second, { x: 1, y: 1 }, dt);
  assert.equal(tracked.confidence, 'unique-exact-match');
  assert.equal(tracked.unit, 'px/s');
  assert.deepEqual(tracked.displacement, referenceDisplacement);
  assert.equal(tracked.velocity.length, 2);
  tracked.velocity.forEach((v, i) => assert.ok(Math.abs(v - referenceDisplacement[i] / dt) <= tolerance));
  assert.deepEqual(measureToyMotion(first, second, { x: 4, y: 3 }, dt), { confidence: 'low', reason: 'flat-region' });
});

test('reuse the scorecard to reverse the runtime-maintainability rank without admitting a vetoed option', () => {
  const exportContract = { format: 'toy-row', tokens: ['tile-count'] };
  const option = (id, runtime, maintainability, snapshot) => ({ id, revision: `toy:${id}-r1`,
    observations: [[runtime, `toy:${id}-synthetic-runtime`], [maintainability, `toy:${id}-maintainability`]],
    charges: [], export: snapshot, replay: [0, 'toy:no-performed-replays'] });
  const board = { kind: 'toy-option-scorecard-v1', scope: 'tool-tradeoff', basis: 'toy:tile-fixture-r1',
    metrics: [{ id: 'runtime', unit: 'seconds', direction: 'min', ref: 100, input: 'observation' },
      { id: 'maintainability', unit: 'points', direction: 'max', ref: 100, input: 'observation' }],
    weights: [80, 20], floors: [], exportContract,
    options: [option('swift', 20, 30, exportContract), option('steady', 60, 90, exportContract),
      option('lossy', 0, 100, { format: 'toy-row', tokens: [] })],
    cases: [{ id: 'maintainability-emphasis', change: { kind: 'weights', weights: [20, 80] } }],
  };
  const { primary, cases: [changed] } = checkOptionScorecard(Buffer.from(JSON.stringify(board)));
  assert.deepEqual(primary.weights, [80, 20]);
  assert.deepEqual(changed.weights, [20, 80]);
  assert.deepEqual(primary.tiers, [['swift'], ['steady']]);
  assert.deepEqual(changed.tiers, [['steady'], ['swift']]);
  for (const outcome of [primary, changed]) {
    const lossy = outcome.rows.find(row => row.id === 'lossy');
    assert.equal(lossy.rawScore, '1/1');
    assert.equal(lossy.status, 'vetoed');
    assert.deepEqual(lossy.vetoes, ['lossy-export']);
  }
});

test('supplied alias joins tags and releases; uncovered dates remain unknown', () => {
  const project = { name: 'toy-grid', aliases: ['toy-tiles'] };
  const timeline = provenanceTimeline(project, {
    tags: [{ name: 'toy-tiles', version: 'r1', date: '2030-01-01' }, { name: 'toy-grid', version: 'r2', date: '2030-06-01' },
      { name: 'other-project', version: 'r1', date: '2030-01-01' }],
    releases: [{ name: 'toy-grid', version: 'r1', date: '2030-01-02' }, { name: 'toy-grid', version: 'r2', date: '2030-06-02' }],
    uncovered: [{ from: '2030-02-01', to: '2030-05-31' }],
  });
  assert.deepEqual(timeline, { events: [
    { project: 'toy-grid', version: 'r1', tag: { date: '2030-01-01', name: 'toy-tiles' }, release: { date: '2030-01-02', name: 'toy-grid' } },
    { project: 'toy-grid', version: 'r2', tag: { date: '2030-06-01', name: 'toy-grid' }, release: { date: '2030-06-02', name: 'toy-grid' } },
  ], uncovered: [{ from: '2030-02-01', to: '2030-05-31', status: 'unknown' }] });
});

test('connector metadata rejects return shape and undeclared mutation independently', () => {
  const contract = { returnFields: { id: 'string', title: 'string' }, operations: ['lookup'] };
  const declaration = { returnFields: { id: 'number', title: 'string' }, operations: ['lookup', 'write'] };
  assert.deepEqual(connectorContract(contract, declaration), {
    decision: 'reject', failures: ['return-shape', 'undeclared-operation'], undeclared: ['write'],
  });
  assert.deepEqual(connectorContract(contract, { ...declaration, returnFields: contract.returnFields }).failures,
    ['undeclared-operation']);
  assert.deepEqual(connectorContract(contract, { ...declaration, operations: contract.operations }).failures,
    ['return-shape']);
  assert.equal(connectorContract(contract, contract).decision, 'contract-match');
});
