import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const asset = new URL('../../../skills/research-code-verification/assets/fixed-grid-convergence-control.md', import.meta.url);
const byteView = readFileSync(asset, 'latin1');
assert.ok(byteView.length <= 8192);

function fixture(label, pin) {
  const blocks = [...byteView.matchAll(new RegExp(`^\x60{3}${label}\n([^\r\n]+\n)\x60{3}$`, 'gm'))];
  assert.equal(blocks.length, 1, `expected one ${label}`);
  const bytes = Buffer.from(blocks[0][1], 'latin1');
  assert.ok(bytes.length <= 2048);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), pin, `${label}: changed exact fixture bytes`);
  return JSON.parse(bytes.toString('utf8'));
}

function compare(flow, run) {
  const { endTime, viscosity, mean, amplitude } = flow;
  const { cells, timeStep, steps, completed, observedEndTime, u } = run;
  assert.equal(completed, true);
  assert.equal(observedEndTime, endTime);
  assert.ok(Number.isInteger(cells) && cells >= 2 && cells <= 16);
  assert.ok(Number.isInteger(steps) && steps >= 1 && steps <= 32);
  assert.ok(timeStep > 0 && viscosity > 0);
  assert.equal(steps * timeStep, endTime);
  assert.ok(viscosity * timeStep * cells ** 2 <= 0.5, 'diffusion stability limit');
  assert.equal(u.length, cells, 'every node must be reported');
  assert.ok(u.every(Number.isFinite));

  // The continuum solution follows by substitution in the diffusion equation.
  // It uses neither the producer stencil nor the reported profiles as input.
  const decay = Math.exp(-4 * Math.PI ** 2 * viscosity * endTime);
  const maxReferenceError = Math.max(...u.map((value, j) => {
    const exact = mean + amplitude * decay * Math.sin(2 * Math.PI * j / cells);
    return Math.abs(value - exact);
  }));
  const absoluteMeanChange = Math.abs(u.reduce((sum, value) => sum + value, 0) / cells - mean);
  return { completed, maxReferenceError, absoluteMeanChange };
}

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= 1e-13, `expected ${actual} close to ${expected}`);
}

test('original: compare two grids to a fixed reference and reject a same-grid timestep change', t => {
  const f = fixture('original-fixture', '18a4495fffde95fcb628f242ff56e1cd45b56407268f867a5dd96ebdbc25277c');
  const { coarse, fine, changedTimestep, referenceTolerance } = f;
  assert.deepEqual([coarse.cells, fine.cells, changedTimestep.cells], [12, 16, 16]);
  assert.deepEqual([coarse.timeStep, fine.timeStep, changedTimestep.timeStep], [1 / 32, 1 / 32, 1 / 8]);
  assert.equal(referenceTolerance, 0.005);
  const results = [coarse, fine, changedTimestep].map(run => compare(f, run));
  const errors = results.map(r => r.maxReferenceError);
  [0.00445032586924, 0.00108989762561, 0.00885144287134].forEach((expected, i) => near(errors[i], expected));
  assert.ok(errors[1] < errors[0], 'fine-grid error must decrease');
  const decisions = errors.map(error => error <= referenceTolerance ? 'within-tolerance' : 'rejected');
  assert.deepEqual(decisions, ['within-tolerance', 'within-tolerance', 'rejected']);
  t.diagnostic(JSON.stringify({ coarse: results[0], fine: results[1], changedTimestep: results[2], referenceTolerance, decisions }));
});

test('consolidated: flag a completed coarse conservation failure and report fine reference error separately', t => {
  const f = fixture('consolidated-fixture', '14d43608c4a2e3b45f989d01ac727c4c035f74dba8443a5def8689240814b5b3');
  const { conservationTolerance } = f;
  assert.deepEqual([f.coarse.cells, f.fine.cells], [8, 16]);
  assert.equal(f.coarse.timeStep, f.fine.timeStep);
  assert.equal(conservationTolerance, 1e-12);
  const coarse = compare(f, f.coarse);
  const fine = compare(f, f.fine);
  near(coarse.absoluteMeanChange, 0.002);
  const violations = Object.entries({ coarse, fine })
    .filter(([, result]) => result.absoluteMeanChange > conservationTolerance)
    .map(([name]) => name);
  assert.deepEqual(violations, ['coarse']);
  near(fine.maxReferenceError, 0.000370726758141);
  t.diagnostic(JSON.stringify({ coarseCompleted: coarse.completed, coarseAbsoluteMeanChange: coarse.absoluteMeanChange,
    fineAbsoluteMeanChange: fine.absoluteMeanChange, conservationTolerance, conservationViolations: violations,
    fineMaxReferenceError: fine.maxReferenceError }));
});
