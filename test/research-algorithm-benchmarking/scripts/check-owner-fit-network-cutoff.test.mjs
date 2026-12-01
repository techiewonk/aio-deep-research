import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture, replay } from '../../../skills/research-algorithm-benchmarking/scripts/check-owner-fit-network-cutoff.mjs';
import { graphReceipt } from '../../../skills/research-data-quality-audit/scripts/check-dataset-compatibility-and-fidelity-audit.mjs';

const marks = (svg, pattern) => Object.fromEntries([...svg.matchAll(pattern)].map(([, id, ...value]) => [id, value]));

test('weighted directed network cutoff: round trip, recomputed summary, and frozen SVG layout', () => {
  const { wire, recovered, positions, summary, plots } = replay();
  assert.deepEqual(recovered, fixture);
  assert.deepEqual(graphReceipt(fixture, wire), {
    status: 'preserved', checks: { nodes: true, edges: true, components: true },
    components: [['a', 'b', 'c', 'd'], ['e']],
  });
  const changed = JSON.parse(wire);
  const light = changed[3].find(edge => edge[0] === 'ab-light');
  [light[1], light[2]] = [light[2], light[1]];
  const reversed = graphReceipt(fixture, JSON.stringify(changed));
  assert.equal(reversed.status, 'changed');
  assert.deepEqual(reversed.checks, { nodes: true, edges: false, components: true });

  assert.equal(summary.conditions.seed, 42);
  assert.equal(summary.conditions.cutoff, 3);
  assert.deepEqual(summary.before, {
    edgeCount: 5,
    degree: { a: { in: 0, out: 3 }, b: { in: 2, out: 1 }, c: { in: 2, out: 1 },
      d: { in: 1, out: 0 }, e: { in: 0, out: 0 } },
    isolates: ['e'], distanceFromA: { a: 0, b: 2, c: 5, d: 6, e: null },
  });
  assert.deepEqual(summary.after, {
    edgeCount: 3,
    degree: { a: { in: 0, out: 2 }, b: { in: 1, out: 1 }, c: { in: 2, out: 0 },
      d: { in: 0, out: 0 }, e: { in: 0, out: 0 } },
    isolates: ['d', 'e'], distanceFromA: { a: 0, b: 5, c: 8, d: null, e: null },
  });
  assert.deepEqual(summary.lostEdges, [
    { id: 'ab-light', from: 'a', to: 'b', weight: 2 },
    { id: 'cd', from: 'c', to: 'd', weight: 1 },
  ]);
  assert.deepEqual(summary.preservedIsolates, ['e']);
  assert.deepEqual(summary.newIsolates, ['d']);

  assert.deepEqual(positions, { a: [260, 54], b: [340, 120], c: [200, 206], d: [60, 120], e: [140, 54] });
  const nodeMarks = /<circle data-node="([a-e])" cx="(\d+)" cy="(\d+)"/g;
  const edgeMarks = /<path data-edge="([a-z-]+)" d="(M [\d. ]+ Q [\d. ]+)"[^>]+marker-end="url\(#arrow\)"/g;
  for (const svg of Object.values(plots)) {
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 400 240"/);
    assert.match(svg, /<marker id="arrow"/);
    assert.equal([...svg.matchAll(nodeMarks)].length, 5);
    assert.deepEqual(marks(svg, nodeMarks), Object.fromEntries(Object.entries(positions).map(([id, xy]) => [id, xy.map(String)])));
  }
  const beforeMarks = marks(plots.before, edgeMarks);
  const afterMarks = marks(plots.after, edgeMarks);
  assert.equal([...plots.before.matchAll(edgeMarks)].length, 5);
  assert.equal([...plots.after.matchAll(edgeMarks)].length, 3);
  assert.deepEqual(Object.keys(beforeMarks).sort(), ['ab-heavy', 'ab-light', 'ac', 'bc', 'cd']);
  assert.notDeepEqual(beforeMarks['ab-light'], beforeMarks['ab-heavy']);
  assert.deepEqual(afterMarks, { 'ab-heavy': beforeMarks['ab-heavy'], ac: beforeMarks.ac, bc: beforeMarks.bc });
  assert.deepEqual(replay().plots, plots);
});
