// Offline checks on caller-supplied data. No notebook evaluation or adapter calls.
export function independence(candidate, reference) {
  if (!candidate?.complete || !reference?.complete || !Array.isArray(candidate.dependencies) ||
      !Array.isArray(reference.dependencies)) return 'unknown';
  return reference.dependencies.some(id => candidate.dependencies.includes(id)) ? 'shared' : 'independent';
}

export function reconcile(assignments, reviews) {
  return assignments.map(({ id, origin, revision, outcome, inventory }) => {
    const matches = reviews.filter(r => r.id === id && r.revision === revision);
    const review = matches.length === 1 ? matches[0] : null;
    const closed = outcome === 'reported' && !!revision && review?.outcome === 'pass' &&
      independence(inventory, review.inventory) === 'independent';
    return { id, origin, disposition: outcome === 'skipped' ? 'skipped' : closed ? 'closed' : 'unverified' };
  });
}

export function spectrumReceipt({ samples, sampleRateHz, expectedHz, exportRows, axisUnit, toleranceHz }) {
  const magnitudes = Array.from({ length: Math.floor(samples.length / 2) + 1 }, (_, k) => {
    let re = 0, im = 0;
    for (let j = 0; j < samples.length; j++) {
      const angle = 2 * Math.PI * k * j / samples.length;
      re += samples[j] * Math.cos(angle);
      im -= samples[j] * Math.sin(angle);
    }
    return Math.hypot(re, im);
  });
  const referenceHz = magnitudes.indexOf(Math.max(...magnitudes)) * sampleRateHz / samples.length;
  const peak = exportRows.reduce((max, row) => row[1] > max[1] ? row : max);
  const pass = axisUnit === 'Hz' && [referenceHz, peak[0]].every(hz => Math.abs(hz - expectedHz) <= toleranceHz);
  return { referenceHz, exportedHz: peak[0], axisUnit, status: pass ? 'match' : 'discrepant', runtime: 'untested' };
}

export function notebookInputs(cells, permitted, frozenFiles) {
  const out = [];
  cells.forEach((cell, i) => {
    if (cell.cell_type !== 'code') return;
    const source = Array.isArray(cell.source) ? cell.source.join('') : cell.source;
    source.split(/\r?\n/).forEach((line, j) => {
      if (!/^\s*pd\.read_csv\s*\(/.test(line)) return;
      const literal = /^\s*pd\.read_csv\(\s*(['"])([a-zA-Z0-9_.\/-]+)\1\s*\)\s*$/.exec(line)?.[2];
      const bounded = literal && literal.split('/').every(segment => segment && !['.', '..'].includes(segment));
      out.push({ cell: i + 1, line: j + 1, path: literal ?? null, status: !literal ? 'unresolved' :
        !bounded || !permitted.includes(literal) ? 'out-of-scope' : frozenFiles.includes(literal) ? 'available' : 'missing' });
    });
  });
  return out;
}

export function refinement(levels, reference) {
  const errors = levels.map(row => Math.abs(row.value - reference));
  const withheld = { errors, observedOrder: null, extrapolatedUncertainty: 'withheld' };
  if (levels.length !== 3 || !levels.every(({ h }) => Number.isFinite(h) && h > 0) ||
      !errors.every(e => Number.isFinite(e) && e > 0) || !(errors[0] > errors[1] && errors[1] > errors[2]) ||
      !levels.every(({ value }) => Math.sign(value - reference) === Math.sign(levels[0].value - reference))) return withheld;
  const ratio = levels[0].h / levels[1].h;
  if (!Number.isFinite(ratio) || ratio <= 1 || ratio !== levels[1].h / levels[2].h) return withheld;
  const orders = [0, 1].map(i => Math.log(errors[i] / errors[i + 1]) / Math.log(ratio));
  return { ...withheld, observedOrder: orders.every(Number.isFinite) && Math.abs(orders[0] - orders[1]) <= 1e-10 ? orders[1] : null };
}

export function earlyStop({ loads, capacity, termination }, { arrival, service }) {
  const residuals = [...loads.map(load => -load), loads.reduce((a, b) => a + b, 0) - capacity];
  return { residuals, feasible: residuals.every(r => r <= 0), termination, optimality: 'not-established',
    queue: { utilization: arrival / service, stable: service > 0 && arrival >= 0 && arrival < service } };
}

export function downstream(producer, consumer, goal) {
  return { reportedExit: producer.exit, producer, consumer, goal,
    status: producer.value === goal && consumer.value === goal ? 'match' : 'discrepant' };
}

export function adapterReceipt({ attemptedWrite, primaryFailure, cleanupFailure, expectedDigest, readbackDigest }) {
  const integrity = !expectedDigest || !readbackDigest ? 'uninspected' :
    readbackDigest === expectedDigest ? 'match' : 'mismatch';
  return { attemptedWrite, primaryFailure, cleanupFailure, integrity,
    disposition: integrity === 'mismatch' ? 'blocked' : 'inspection-required', output: 'unknown' };
}

export function crosswalk(claims, records, covered) {
  return claims.map(({ id, manuscript, output }) => {
    const matching = records.filter(row => row.output === output);
    const candidates = matching.filter(row => covered.includes(row.file));
    const outsideCoverage = matching.filter(row => !covered.includes(row.file)).map(({ file }) => file);
    return { id, manuscript, output, coverage: [...covered], candidates, outsideCoverage,
      status: candidates.length > 1 ? 'ambiguous' : candidates[0]?.exact ? 'matched' : candidates.length ? 'unresolved' : 'not-found' };
  });
}

export function simulationIntegrity({ axis, expectedAxis, values, tolerance, reference }) {
  const converged = values.length >= 3 && values.slice(1).every((x, i) => Math.abs(x - values[i]) <= tolerance);
  const dimension = axis === expectedAxis ? 'match' : 'mismatch';
  const referenceStatus = reference == null ? 'missing' : Math.abs(values.at(-1) - reference) <= tolerance ? 'match' : 'disagreement';
  return { dimension, converged, referenceStatus,
    validated: dimension === 'match' && converged && referenceStatus === 'match' };
}

// Periodic heat-mode replay; finish and check stability independently.
export function heatMode(cells, steps) {
  const ratio = cells ** 2 / (64 * steps);
  let amplitude = 1;
  const gain = 1 - 4 * ratio * Math.sin(Math.PI / cells) ** 2;
  for (let step = 0; step < steps; step++) amplitude *= gain;
  return { completed: true, ratio, stable: ratio <= 0.5, error: Math.abs(amplitude - Math.exp(-(Math.PI ** 2) / 16)) };
}

export function bellProbabilities(flipChance) {
  const a = Math.SQRT1_2;
  const afterH = [a, 0, a, 0];
  const afterControlledFlip = [afterH[0], afterH[1], afterH[3], afterH[2]];
  const noiseless = afterControlledFlip.map(x => x ** 2);
  return noiseless.map((p, i) => (1 - flipChance) * p + flipChance * noiseless[i ^ 1]);
}

function toyRandom(seed) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / (2 ** 32);
}

export function bellReplay(seed, shots, flipChance) {
  const next = toyRandom(seed);
  const probabilities = bellProbabilities(flipChance);
  const cumulative = probabilities.map((_, i) => probabilities.slice(0, i + 1).reduce((a, b) => a + b));
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < shots; i++) {
    const draw = next();
    const bin = cumulative.findIndex(p => draw < p);
    counts[bin < 0 ? 3 : bin]++;
  }
  return { seed, counts, hardware: 'untested' };
}

// Two real amplitudes, an Euler step for a unit-frequency rotation, and the density trace.
export function rotationReceipt(endTime, steps, tolerance) {
  const dt = endTime / steps;
  let x = 1, y = 0;
  for (let i = 0; i < steps; i++) [x, y] = [x - dt * y, y + dt * x];
  const trace = x ** 2 + y ** 2;
  const norm = Math.hypot(x, y);
  const error = Math.max(Math.abs(trace - 1), Math.abs(norm - 1),
    Math.abs(x - Math.cos(endTime)), Math.abs(y - Math.sin(endTime)));
  return { trace, norm, steps, tolerance, pass: error <= tolerance, hardware: 'untested' };
}

export function variationalReplay(seed, transitions) {
  const next = toyRandom(seed);
  let angle = (next() - 0.5) * Math.PI;
  const trace = [];
  for (let i = 0; i <= transitions; i++) {
    trace.push(Math.sin(angle / 2) ** 2);
    angle -= 0.5 * Math.sin(angle);
  }
  return { seed, trace, simulatedBest: trace.at(-1), hardware: 'untested' };
}
