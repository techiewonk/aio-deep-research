// Bounded synthetic fixtures only; no external input or dependencies.
function nonlinear(f, derivative, seed) {
  const residualTolerance = 1e-12;
  const stepTolerance = 1e-13;
  const derivativeFloor = 1e-8;
  const trace = [];
  let x = seed;
  let status = 'iteration-budget';
  for (let i = 0; i < 32; i++) {
    const residual = Math.abs(f(x));
    const slope = derivative(x);
    const warning = Math.abs(slope) < derivativeFloor ? 'near-flat-derivative' : null;
    // Fixed gradient step on f(x)^2 / 2, not a division by a tiny slope.
    const next = x - f(x) * slope / 8;
    const step = Math.abs(next - x);
    trace.push({ x, residual, slope, warning, step });
    if (residual <= residualTolerance) { status = 'converged'; break; }
    if (step <= stepTolerance) { status = 'stagnated'; break; }
    x = next;
  }
  return { seed, residualTolerance, stepTolerance, derivativeFloor, status, trace };
}

function bracket(lo, hi, tolerance, budget = 64) {
  const f = x => x * x - 2;
  const trace = [];
  for (let i = 0; i < budget; i++) {
    const x = (lo + hi) / 2;
    const residual = Math.abs(f(x));
    const width = hi - lo;
    trace.push({ lo, hi, x, width, residual });
    if (width <= tolerance && residual <= tolerance) return { tolerance, budget, status: 'converged', trace };
    if (Math.sign(f(x)) === Math.sign(f(lo))) lo = x;
    else hi = x;
  }
  return { tolerance, budget, status: 'iteration-budget', trace };
}

function midpoint(tolerance) {
  // For x^2, the composite midpoint error bound is max |f''| / (24 n^2).
  let panels = 1;
  while (panels < 128 && 2 / (24 * panels ** 2) > tolerance) panels *= 2;
  let sum = 0;
  for (let i = 0; i < panels; i++) sum += ((i + 0.5) / panels) ** 2;
  return { tolerance, panels, estimate: sum / panels };
}

function decay(tolerance) {
  // The excited state's one-step Euler defect is at most 0.75 * 2^2 * h^2 / 2.
  let steps = 2;
  while (steps < 128 && 1.5 / steps ** 2 > tolerance) steps *= 2;
  let excited = 0.75;
  let ground = 0.25;
  let maxNormalizationError = 0;
  const curve = [{ t: 0, excited, ground }];
  for (let i = 1; i <= steps; i++) {
    const transfer = 2 * excited / steps;
    excited -= transfer;
    ground += transfer;
    maxNormalizationError = Math.max(maxNormalizationError, Math.abs(ground + excited - 1));
    curve.push({ t: i / steps, excited, ground });
  }
  const maxCurveError = Math.max(...curve.map(p => Math.abs(p.excited - 0.75 * Math.exp(-2 * p.t))));
  const errorBound = 0.01;
  return { steps, tolerance, curve, maxNormalizationError, maxCurveError, errorBound,
    status: maxCurveError <= errorBound ? 'within-bound' : 'curve-error-bound-exceeded' };
}

function stiff(tolerance) {
  const rhs = (t, y) => -64 * (y - Math.exp(-t)) - Math.exp(-t);
  const euler = (t, y, h) => y + h * rhs(t, y);
  let t = 0;
  let y = 2;
  let h = 0.25;
  const trace = [];
  const budget = 4096;
  const minStep = 2 ** -20;
  for (let i = 0; i < budget && t < 1 && h >= minStep; i++) {
    h = Math.min(h, 1 - t);
    const full = euler(t, y, h);
    const half = euler(t + h / 2, euler(t, y, h / 2), h / 2);
    const errorEstimate = Math.abs(half - full);
    const accepted = errorEstimate <= tolerance;
    trace.push({ t, y, h, trial: half, errorEstimate, accepted });
    if (accepted) {
      t += h;
      y = half;
      if (errorEstimate < tolerance / 4) h *= 2;
    } else h /= 2;
  }
  const status = t === 1 ? 'completed' : h < minStep ? 'step-floor' : 'attempt-budget';
  return { tolerance, status, budget, minStep, t, y, trace };
}

function sensitivity(delta, rhsShift) {
  const matrix = [[1, 1], [1, 1 + delta]];
  const rhs = [2, 2 + delta];
  const perturbedRhs = [rhs[0], rhs[1] + rhsShift];
  const solve = b => {
    const y = (b[1] - b[0]) / delta;
    return [b[0] - y, y];
  };
  const residual = (x, b) => Math.max(...matrix.map((row, i) => Math.abs(row[0] * x[0] + row[1] * x[1] - b[i])));
  const baseline = solve(rhs);
  const perturbed = solve(perturbedRhs);
  const solutionShift = Math.max(...baseline.map((x, i) => Math.abs(x - perturbed[i])));
  const residualBound = 1e-9;
  const sensitivityBound = 1e-3;
  const baselineResidual = residual(baseline, rhs);
  const perturbedResidual = residual(perturbed, perturbedRhs);
  const residualOnOriginalRhs = residual(perturbed, rhs);
  const status = Math.max(baselineResidual, perturbedResidual, residualOnOriginalRhs) > residualBound
    ? 'residual-bound-exceeded' : solutionShift > sensitivityBound ? 'unstable-do-not-aggregate' : 'within-bounds';
  return { matrix, rhs, perturbedRhs, baseline, perturbed,
    baselineResidual, perturbedResidual, residualOnOriginalRhs, solutionShift,
    conditionInfinity: (2 + delta) ** 2 / delta,
    residualBound, sensitivityBound, status };
}

const coarse = 2 ** -5;
const tight = 2 ** -13;
console.log(JSON.stringify({
  nonlinear: {
    known: nonlinear(x => x * x - 2, x => 2 * x, 1.25),
    flat: nonlinear(x => (x - 1) ** 3 + 0.25, x => 3 * (x - 1) ** 2, 1 + 2 ** -22),
  },
  roots: {
    positive: [bracket(1, 2, coarse), bracket(1, 2, tight)],
    negative: [bracket(-2, -1, coarse), bracket(-2, -1, tight)],
    limited: bracket(1, 2, tight, 3),
  },
  quadrature: [midpoint(1e-2), midpoint(5e-4)],
  decay: [decay(0.1), decay(1e-4)],
  stiff: [stiff(2e-3), stiff(2e-5)],
  sensitivity: { well: sensitivity(1, 2 ** -35), near: sensitivity(2 ** -30, 2 ** -35) },
}));
