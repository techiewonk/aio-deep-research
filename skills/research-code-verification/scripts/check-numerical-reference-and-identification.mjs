// Fixed synthetic fixtures only; no input parsing or general solver.
const maxAbs = values => Math.max(...values.map(Math.abs));
const sum = values => values.reduce((total, value) => total + value, 0);

function centeredFit(x, y) {
  const dx = x.map(value => value - x[0]);
  const dy = y.map(value => value - y[0]);
  const mx = sum(dx) / dx.length;
  const my = sum(dy) / dy.length;
  const slope = sum(dx.map((value, i) => (value - mx) * (dy[i] - my))) /
    sum(dx.map(value => (value - mx) ** 2));
  const shift = my - slope * mx;
  const sse = sum(dx.map((value, i) => (dy[i] - shift - slope * value) ** 2));
  return [slope, shift, sse];
}

const d = 2 ** -24;
const xOffset = 2 ** 45;
const yOffset = 2 ** 44;
const tolerance = 1e-8;
const regressions = [
  { name: 'tied', x: [1, 1, 3, 3], y: [3, 5, 7, 9], reference: [2, 1, 4] },
  { name: 'nearly-singular', x: [1, 1 + d, 1 + 2 * d, 1 + 3 * d], y: [5, 5, 7, 11],
    reference: [33554432, -1, 4] },
  { name: 'large-offset', x: [0, 1, 2, 3].map(value => xOffset + value),
    y: [3, 7, 5, 13].map(value => yOffset + value), reference: [14 / 5, -1 / 5, 84 / 5] },
].map(fixture => {
  const fit = centeredFit(fixture.x, fixture.y);
  const check = values => {
    const errors = values.map((value, i) => Math.abs(value - fixture.reference[i]));
    return { values, errors, status: maxAbs(errors) <= tolerance ? 'within-tolerance' : 'out-of-tolerance' };
  };
  return { ...fixture, tolerance, clean: check(fit), ...(fixture.name === 'large-offset'
    ? { seeded: check([fit[0] + 0.01, fit[1], fit[2]]) } : {}) };
});

function boundedMinimum(budget) {
  const bounds = [-1, 2];
  const [lower, upper] = bounds;
  const derivative = x => 2 * (x - 0.3);
  const objective = x => 1 + (x - 0.3) ** 2;
  const widthTolerance = 1e-8;
  let lo = lower;
  let hi = upper;
  let iterations = 0;
  while (iterations < budget && hi - lo > widthTolerance) {
    const mid = (lo + hi) / 2;
    if (derivative(mid) < 0) lo = mid;
    else hi = mid;
    iterations++;
  }
  const estimate = (lo + hi) / 2;
  return { bounds, budget, iterations, bracket: [lo, hi], widthTolerance, estimate, objective: objective(estimate),
    status: hi - lo <= widthTolerance ? 'converged' : 'nonconverged' };
}

const fs = 8;
const frequency = 5;
const nyquist = fs / 2;
const folded = Math.abs(frequency - fs * Math.round(frequency / fs));
const samples = f => Array.from({ length: 16 }, (_, i) => Math.cos(2 * Math.PI * f * i / fs));
const observed = samples(frequency);
const comparison = samples(folded);
const signal = { fs, frequency, nyquist, folded, observed, comparison, tolerance: 1e-12,
  maxDifference: maxAbs(observed.map((value, i) => value - comparison[i])),
  status: frequency > nyquist ? 'aliasing' : 'within-band' };

const panels = 16;
const h = 1 / panels;
let weighted = 2; // f(0) + f(1) for f(x) = 2x^4
for (let i = 1; i < panels; i++) weighted += (i % 2 ? 4 : 2) * 2 * (i * h) ** 4;
const estimate = h * weighted / 3;
const integralError = Math.abs(estimate - 2 / 5);
const integralTolerance = 5e-6;
const integral = { panels, estimate, error: integralError, tolerance: integralTolerance,
  status: integralError <= integralTolerance ? 'within-tolerance' : 'out-of-tolerance' };

const residualTolerance = 1e-10;
const massTolerance = 1e-12;
function momentReceipt(target, matrix, candidate, solverSuccess) {
  const residual = maxAbs(matrix.map(([a, b], i) => a * candidate[0] + b * candidate[1] - target[i]));
  const [[a, b], [c, e]] = matrix;
  const identified = a * e - b * c !== 0;
  const status = !solverSuccess ? 'solver-failure' : residual > residualTolerance ? 'residual-failure' :
    identified ? 'verified' : 'underidentified';
  return { solverSuccess, residual, residualTolerance, identified, status,
    preciseParameters: status === 'verified' ? candidate : null };
}
const momentTarget = [6, 2];
const momentMatrix = [[1, 1], [1, -1]];
const momentSolution = [(momentTarget[0] + momentTarget[1]) / 2, (momentTarget[0] - momentTarget[1]) / 2];
const badMoment = [4, 3];
const redundantTarget = [6, 12];
const redundantMatrix = [[1, 1], [2, 2]];
const momentWitnesses = [[4, 2], [1, 5]];
const moments = {
  target: momentTarget, matrix: momentMatrix, known: momentReceipt(momentTarget, momentMatrix, momentSolution, true),
  badCandidate: badMoment, bad: momentReceipt(momentTarget, momentMatrix, badMoment, true),
  redundantTarget, redundantMatrix, witnesses: momentWitnesses,
  redundant: momentWitnesses.map(candidate => momentReceipt(redundantTarget, redundantMatrix, candidate, true)),
};

function equilibriumReceipt(rates, distribution, solverSuccess) {
  const [p, q] = rates;
  const [a, b] = distribution;
  const residual = Math.abs(a * p - b * q);
  const massError = Math.abs(sum(distribution) - 1);
  const validMass = massError <= massTolerance && distribution.every(value => value >= 0);
  const status = !solverSuccess ? 'solver-failure' : residual > residualTolerance ? 'residual-failure' :
    validMass ? 'verified' : 'invalid-distribution';
  return { distribution, solverSuccess, residual, residualTolerance, massError, massTolerance, status };
}
const rates = [1 / 4, 1 / 2];
const ratio = rates[0] / rates[1];
const stationary = [1 / (1 + ratio), ratio / (1 + ratio)];
const rateWitnesses = [rates, [1 / 8, 1 / 4]];
// At fixed stationary shares, flow and normalization give only one independent equation in the rates.
const rateJacobian = [[stationary[0], -stationary[1]], [0, 0]];
const rateFits = rateWitnesses.map(candidate => equilibriumReceipt(candidate, stationary, true));
const rateRank = rateJacobian[0].some(value => value !== 0) ? 1 : 0;
const ratesIdentified = rateRank === rateJacobian[0].length;
const equilibrium = {
  rates, known: equilibriumReceipt(rates, stationary, true),
  badResidual: equilibriumReceipt(rates, [1 / 2, 1 / 2], true),
  badMass: equilibriumReceipt(rates, [1 / 2, 1 / 4], true),
  inverse: { jacobian: rateJacobian, rank: rateRank, witnesses: rateWitnesses, fits: rateFits,
    status: rateFits.every(row => row.status === 'verified') && !ratesIdentified ? 'underidentified' : 'not-verified',
    preciseParameters: null },
};

console.log(JSON.stringify({ regressions, optimizer: [boundedMinimum(40), boundedMinimum(2)], signal, integral,
  moments, equilibrium }));
