import assert from 'node:assert/strict';
import test from 'node:test';
import { reportFlipBoundary } from '../../../skills/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.mjs';

const decision = point => point - 1.875 >= 0; // Threshold applied to a continuous toy score.
const fixture = {
  grid: [-1, 0, 1, 2],
  baseline: 0,
  runs: [0, 1, 2].map(point => [point, decision(point)]),
  endpoints: [1.75, 2].map(point => ({ point, decision: decision(point) })),
  tolerance: 0.25,
};

test('sensitivity flip boundary keeps unrun nearer cells and unsampled crossings unknown', () => {
  const report = reportFlipBoundary(fixture);
  assert.equal(report.grid.distance, 2);
  assert.deepEqual(report.grid.cells.find(cell => cell.point === 2), { point: 2, distance: 2, decision: true });
  assert.deepEqual(report.grid.nearer.find(cell => cell.point === -1), { point: -1, distance: 1, decision: null });
  assert.equal(report.grid.minimalWithinGrid, false);
  const { lower, upper, width, tolerance, withinTolerance, unsampledCrossingsOutsideBracket } = report.continuous;
  assert.deepEqual({ lower, upper, width, tolerance, withinTolerance, unsampledCrossingsOutsideBracket }, {
    lower: { point: 1.75, decision: false }, upper: { point: 2, decision: true },
    width: 0.25, tolerance: 0.25, withinTolerance: true, unsampledCrossingsOutsideBracket: 'unknown',
  });
  assert.match(report.continuous.limits, /no extrapolation/);

  const complete = reportFlipBoundary({ ...fixture, runs: [...fixture.runs, [-1, decision(-1)]] });
  assert.equal(complete.grid.minimalWithinGrid, true);
  assert.equal(complete.continuous.unsampledCrossingsOutsideBracket, 'unknown');

  const tighter = reportFlipBoundary({ ...fixture, tolerance: 0.125 }).continuous;
  assert.equal(tighter.withinTolerance, false);
  assert.equal(tighter.width, 0.25);
  assert.equal(tighter.unsampledCrossingsOutsideBracket, 'unknown');
  assert.throws(() => reportFlipBoundary({ ...fixture,
    endpoints: [1.5, 1.75].map(point => ({ point, decision: decision(point) })),
  }), /opposite-decision/);
});
