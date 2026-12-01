import assert from 'node:assert/strict';
import test from 'node:test';
import { compareWorklistDegrees, deriveWorklist, exportCitationGraph, rankLeadRoutes, reconcileNetworkMap } from '../../../skills/research-scholarly-search/scripts/check-held-citation-worklist.mjs';

const f1 = 'F-0d6396bc6eb79a5f';
const observation = (fragment, label, run) => test(`${fragment} ${label}`, run);
const ref = (citing, cited, role = null) => ({ citing, cited, role });
const branch = (source, work, direction = 'forward', status = 'complete', reason = null) => ({ source, work, direction, status, reason });
const fixture = (ids, references, sourceCoverage = [branch('shelf-index', ids[0])]) => ({
  asOfYear: 2026, works: ids.map(id => ({ id, year: 2024, field: 'library-design' })), references, sourceCoverage,
});
const unavailable = id => branch('shelf-index', id, 'forward', 'unavailable', 'index-not-held');
const path = (lead, seed, via, reason) => ({ lead, seed, via, reason });
const shape = ({ citing, cited, type }) => [citing, cited, type];
const degrees = graph => graph.nodes.map(({ id, incoming, outgoing }) => [id, incoming, outgoing]);

observation(f1, '77b5900c original: repeated lead once with both reasons, ranked over single-link lead', () => {
  const routes = [path('Alcove', 'SeedA', 'SeedA', 'references'), path('Bench', 'SeedA', 'SeedA', 'references'),
    path('Bench', 'SeedB', 'SeedB', 'cited-by')];
  assert.deepEqual(rankLeadRoutes(routes), [
    { lead: 'Bench', seedCount: 2, paths: [{ seed: 'SeedA', via: 'SeedA', reason: 'references', row: 2 },
      { seed: 'SeedB', via: 'SeedB', reason: 'cited-by', row: 3 }] },
    { lead: 'Alcove', seedCount: 1, paths: [{ seed: 'SeedA', via: 'SeedA', reason: 'references', row: 1 }] },
  ]);
});

observation(f1, '77b5900c consolidated: preserve paths and rank even with reorder and repeated seed', () => {
  const rows = [path('Zine', 'Second', 'Shelf', 'forward'), path('Atlas', 'First', 'First', 'backward'),
    path('Zine', 'First', 'Display', 'backward'), path('Atlas', 'First', 'Shelf', 'forward'), path('Binder', 'Second', 'Second', 'forward')];
  for (const input of [rows, [...rows].reverse()]) {
    const ranked = rankLeadRoutes(input);
    assert.deepEqual(ranked.map(({ lead, seedCount }) => [lead, seedCount]), [['Zine', 2], ['Atlas', 1], ['Binder', 1]]);
    assert.deepEqual(ranked[0].paths.map(({ seed, via, reason }) => [seed, via, reason]).sort(),
      [['First', 'Display', 'backward'], ['Second', 'Shelf', 'forward']]);
  }
});

observation(f1, '9cb64c6c original: recompute raw degrees for two ages and leave missing field unfilled', () => {
  const input = fixture(['New', 'Old'], [ref('New', 'Old')]);
  input.works[0] = { id: 'New', year: 2025, field: null };
  input.works[1].year = 2018;
  const graph = deriveWorklist(input);
  assert.deepEqual(graph.nodes.map(({ id, age, field }) => [id, age, field]), [['New', 1, null], ['Old', 8, 'library-design']]);
  assert.deepEqual(degrees(graph), [['New', 0, 1], ['Old', 1, 0]]);
  assert.deepEqual(graph.normalization, { value: null, reason: 'no-field-and-age-benchmark' });
});

observation(f1, '9cb64c6c consolidated: duplicate and unresolved rows do not inflate counts; changed coverage blocks trends', () => {
  const before = deriveWorklist(fixture(['A', 'B', 'C'], [ref('A', 'B')]));
  const after = deriveWorklist(fixture(['A', 'B', 'C'], [ref('C', 'B'), ref('C', 'B'), ref('C', 'Unknown')], [unavailable('A')]));
  assert.equal(after.directedEdgeCount, 1);
  assert.deepEqual(degrees(after), [['A', 0, 0], ['B', 1, 0], ['C', 0, 1]]);
  assert.deepEqual(after.exclusions, [
    { row: 2, citing: 'C', cited: 'B', reason: 'duplicate' }, { row: 3, citing: 'C', cited: 'Unknown', reason: 'unresolved-endpoint' },
  ]);
  assert.deepEqual(compareWorklistDegrees(before, after), { status: 'noncomparable', reason: 'coverage-changed', trends: null });
});

observation(f1, '960e31ee original: A and B share two, C shares one; role is supplied and forward coverage unavailable', () => {
  const graph = deriveWorklist(fixture(['A', 'B', 'C', 'R1', 'R2'], [ref('A', 'R1', 'method'), ref('A', 'R2'),
    ref('B', 'R1', 'contrast'), ref('B', 'R2'), ref('C', 'R1')], [unavailable('A')]));
  assert.deepEqual(graph.sharedReferences, [
    { works: ['A', 'B'], weight: 2, via: ['R1', 'R2'] }, { works: ['A', 'C'], weight: 1, via: ['R1'] },
    { works: ['B', 'C'], weight: 1, via: ['R1'] },
  ]);
  assert.deepEqual(graph.edges.map(edge => edge.evidence[0].role), ['method', null, 'contrast', null, null]);
  assert.deepEqual(graph.coverage, [{ ...unavailable('A'), row: 1 }]);
  assert.equal(graph.scientificSupport, 'not-assessed');
});

observation(f1, '960e31ee consolidated: reverse direction remains distinct and duplicate does not alter ranked weights', () => {
  const graph = deriveWorklist(fixture(['A', 'B', 'C', 'X', 'Y'], [ref('A', 'X'), ref('C', 'X'), ref('C', 'Y'), ref('A', 'X'),
    ref('B', 'X'), ref('B', 'Y'), ref('X', 'A')], [unavailable('C')]));
  assert.equal(graph.directedEdgeCount, 6);
  assert.deepEqual(graph.edges.filter(edge => edge.citing === 'X' || edge.cited === 'A').map(shape), [['X', 'A', 'citation']]);
  assert.deepEqual(graph.edges[0].evidence.map(row => row.row), [1, 4]);
  assert.deepEqual(graph.sharedReferences.map(({ works, weight }) => [...works, weight]), [['B', 'C', 2], ['A', 'B', 1], ['A', 'C', 1]]);
  assert.deepEqual(graph.coverage, [{ ...unavailable('C'), row: 1 }]);
});

observation(f1, 'd1c9afeb original: one oriented five-node JSON export with shared neighbors and incomplete branch', () => {
  const graph = deriveWorklist(fixture(['N', 'O', 'P', 'Q', 'R'], [ref('N', 'P'), ref('N', 'Q'), ref('O', 'P'), ref('O', 'Q'),
    ref('O', 'Q'), ref('O', 'R')], [branch('catalog', 'O', 'forward', 'partial', 'page-missing')]));
  const exported = JSON.parse(JSON.stringify(graph));
  assert.equal(exported.directed, true);
  assert.equal(exported.schemaVersion, 1);
  assert.equal(exported.nodes.length, 5);
  assert.deepEqual(exported.edges.map(shape), [['N', 'P', 'citation'], ['N', 'Q', 'citation'], ['O', 'P', 'citation'], ['O', 'Q', 'citation'], ['O', 'R', 'citation']]);
  assert.deepEqual(exported.sharedReferences, [{ works: ['N', 'O'], weight: 2, via: ['P', 'Q'] }]);
  assert.deepEqual(exported.coverage, [{ ...branch('catalog', 'O', 'forward', 'partial', 'page-missing'), row: 1 }]);
});

observation(f1, 'd1c9afeb consolidated: dedup oriented rows preserves rank and explicit forward limit', () => {
  const graph = deriveWorklist(fixture(['J', 'K', 'L', 'M', 'N'], [ref('J', 'M'), ref('K', 'M'), ref('K', 'M'), ref('L', 'M'),
    ref('J', 'N'), ref('L', 'N')], [unavailable('L')]));
  assert.equal(graph.edges.length, 5);
  assert.deepEqual(graph.exclusions.map(({ row, reason }) => [row, reason]), [[3, 'duplicate']]);
  assert.deepEqual(graph.sharedReferences.map(({ works, weight }) => [...works, weight]), [['J', 'L', 2], ['J', 'K', 1], ['K', 'L', 1]]);
  assert.deepEqual(graph.coverage, [{ ...unavailable('L'), row: 1 }]);
});

const f2 = 'F-64eef3fb9b9c6357';
const method = { name: 'weak-components', revision: 'r2' };
const heldEdge = (citing, cited, provider = 'shelf-index') => ({ citing, cited, provider });
const release = (input, asOfYear) => ({ ...input, asOfYear });

observation(f2, '41125790 original: changed source set blocks trend despite recomputed raw degrees', () => {
  const old = fixture(['Atlas', 'Shelf', 'Zine'], [ref('Atlas', 'Shelf')], [branch('first-index', 'Atlas')]);
  const next = release(fixture(['Atlas', 'Shelf', 'Zine'], [ref('Atlas', 'Shelf'), ref('Zine', 'Shelf')],
    [branch('first-index', 'Atlas'), branch('second-index', 'Shelf', 'backward')]), 2027);
  const before = deriveWorklist(old);
  const after = deriveWorklist(next);
  assert.deepEqual(degrees(before), [['Atlas', 0, 1], ['Shelf', 1, 0], ['Zine', 0, 0]]);
  assert.deepEqual(degrees(after), [['Atlas', 0, 1], ['Shelf', 2, 0], ['Zine', 0, 1]]);
  assert.deepEqual(compareWorklistDegrees(before, after), { status: 'noncomparable', reason: 'coverage-changed', trends: null });
  assert.deepEqual(compareWorklistDegrees(before, deriveWorklist({ ...next, sourceCoverage: old.sourceCoverage })), {
    status: 'comparable', trends: [{ id: 'Atlas', incoming: 0, outgoing: 0 },
      { id: 'Shelf', incoming: 1, outgoing: 0 }, { id: 'Zine', incoming: 0, outgoing: 1 }],
  });
});

observation(f2, '41125790 consolidated: recompute duplicate and unresolved exclusions without reporting a blocked trend', () => {
  const before = deriveWorklist(fixture(['G', 'H'], [ref('H', 'G')]));
  const after = deriveWorklist(fixture(['H', 'G'], [ref('G', 'H'), ref('Lost', 'H'), ref('G', 'H')], [unavailable('G')]));
  assert.equal(after.directedEdgeCount, 1);
  assert.deepEqual(degrees(after), [['G', 0, 1], ['H', 1, 0]]);
  assert.deepEqual(after.exclusions.map(({ row, reason }) => [row, reason]), [[2, 'unresolved-endpoint'], [3, 'duplicate']]);
  assert.deepEqual(compareWorklistDegrees(before, after), { status: 'noncomparable', reason: 'coverage-changed', trends: null });
});

observation(f2, '4f2e6365 original: typed seed map carries cluster method revision and missing index', () => {
  const input = { ...fixture(['Seed', 'Bench', 'Lamp'], [ref('Seed', 'Bench')], [unavailable('Seed')]), similarity: [['Seed', 'Lamp']] };
  const map = reconcileNetworkMap(input, { seed: 'Seed', held: [heldEdge('Seed', 'Bench')], clusterMethod: method });
  assert.equal(map.seed, 'Seed');
  assert.deepEqual(map.graph.edges.map(shape), [['Seed', 'Bench', 'citation']]);
  assert.deepEqual(map.graph.similarityOnly, [{ works: ['Lamp', 'Seed'], type: 'similarity-only' }]);
  assert.deepEqual(map.clusterMethod, { ...method, status: 'recorded-not-run' });
  assert.deepEqual(map.graph.coverage, [{ ...unavailable('Seed'), row: 1 }]);
});

observation(f2, '4f2e6365 consolidated: reverse claim corrected from reference with missing coverage and typed similarity intact', () => {
  const input = { ...fixture(['Z', 'Y', 'X'], [ref('Z', 'Y')], [unavailable('Y')]), similarity: [['X', 'Z']] };
  const map = reconcileNetworkMap(input, { seed: 'Z', held: [heldEdge('Y', 'Z')], clusterMethod: method });
  assert.deepEqual(map.reconciliation, [{ row: 1, provider: 'shelf-index', declared: { citing: 'Y', cited: 'Z' },
    status: 'reversed-rejected', sourceEdge: { citing: 'Z', cited: 'Y', referenceRows: [1] } }]);
  assert.deepEqual(map.graph.edges.map(shape), [['Z', 'Y', 'citation']]);
  assert.deepEqual(map.graph.similarityOnly, [{ works: ['X', 'Z'], type: 'similarity-only' }]);
  assert.deepEqual(map.graph.coverage, [{ ...unavailable('Y'), row: 1 }]);
});

observation(f2, '6f8df0b3 original: reject a reversed link and separate unverified provider evidence', () => {
  const input = fixture(['Oak', 'Pine', 'Birch'], [ref('Oak', 'Pine')]);
  const map = reconcileNetworkMap(input, { seed: 'Oak', held: [heldEdge('Pine', 'Oak'), heldEdge('Birch', 'Pine', 'other-index')], clusterMethod: method });
  assert.deepEqual(map.reconciliation, [
    { row: 1, provider: 'shelf-index', declared: { citing: 'Pine', cited: 'Oak' }, status: 'reversed-rejected', sourceEdge: { citing: 'Oak', cited: 'Pine', referenceRows: [1] } },
    { row: 2, provider: 'other-index', declared: { citing: 'Birch', cited: 'Pine' }, status: 'provider-only', sourceEdge: null },
  ]);
  assert.deepEqual(map.graph.edges.map(shape), [['Oak', 'Pine', 'citation']]);
  assert.deepEqual(degrees(map.graph), [['Birch', 0, 0], ['Oak', 0, 1], ['Pine', 1, 0]]);
});

observation(f2, '6f8df0b3 consolidated: source direction and similarity are not interchangeable; keep missing index', () => {
  const input = { ...fixture(['A', 'B', 'C'], [ref('B', 'C'), ref('A', 'B')], [unavailable('A')]), similarity: [['A', 'C']] };
  const map = reconcileNetworkMap(input, { seed: 'A', held: [heldEdge('C', 'B'), heldEdge('A', 'B')], clusterMethod: method });
  assert.deepEqual(map.reconciliation.map(({ status, sourceEdge }) => [status, sourceEdge]), [
    ['reversed-rejected', { citing: 'B', cited: 'C', referenceRows: [1] }], ['source-matched', { citing: 'A', cited: 'B', referenceRows: [2] }],
  ]);
  assert.deepEqual(map.graph.edges.map(shape), [['A', 'B', 'citation'], ['B', 'C', 'citation']]);
  assert.deepEqual(map.graph.similarityOnly, [{ works: ['A', 'C'], type: 'similarity-only' }]);
  assert.deepEqual(map.graph.coverage, [{ ...unavailable('A'), row: 1 }]);
});

observation(f2, '708e5ae3 original: reproducible edge counts and exclusions in local node-link export', () => {
  const input = fixture(['F', 'G', 'H'], [ref('F', 'G'), ref('F', 'G'), ref('H', 'Lost'), ref('G', 'G'), ref('G', 'F')]);
  const graph = deriveWorklist(input);
  const json = exportCitationGraph(graph);
  const wire = JSON.parse(json);
  assert.equal(json, exportCitationGraph(deriveWorklist(input)));
  assert.equal(wire.directed, true);
  assert.equal(wire.multigraph, false);
  assert.equal(wire.graph.directedEdgeCount, 2);
  assert.deepEqual(wire.nodes.map(({ id }) => id), ['F', 'G', 'H']);
  assert.deepEqual(wire.edges.map(({ source, target }) => [source, target]), [['F', 'G'], ['G', 'F']]);
  assert.deepEqual(wire.graph.exclusions, [
    { row: 2, citing: 'F', cited: 'G', reason: 'duplicate' }, { row: 3, citing: 'H', cited: 'Lost', reason: 'unresolved-endpoint' },
    { row: 4, citing: 'G', cited: 'G', reason: 'self-loop' },
  ]);
});

observation(f2, '708e5ae3 consolidated: recompute counts but do not compare changed branch coverage', () => {
  const old = fixture(['K', 'L', 'M'], [ref('K', 'L')]);
  const next = fixture(['K', 'L', 'M'], [ref('K', 'M'), ref('K', 'M'), ref('L', 'M'), ref('K', 'Unresolved')],
    [branch('shelf-index', 'K', 'forward', 'partial', 'page-missing')]);
  const newGraph = deriveWorklist(next);
  assert.equal(newGraph.directedEdgeCount, 2);
  assert.deepEqual(degrees(newGraph), [['K', 0, 1], ['L', 0, 1], ['M', 2, 0]]);
  assert.deepEqual(newGraph.exclusions.map(({ row, reason }) => [row, reason]), [[2, 'duplicate'], [4, 'unresolved-endpoint']]);
  assert.deepEqual(compareWorklistDegrees(deriveWorklist(old), newGraph), { status: 'noncomparable', reason: 'coverage-changed', trends: null });
});
