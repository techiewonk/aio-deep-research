import { checkAssumptionCounterexampleTrace } from './check-assumption-counterexample-trace.mjs';

export function identificationCase() {
  const observed = [1, 0, 1, null, null];
  const missing = observed.filter(y => y === null).length;
  const observedN = observed.length - missing;
  const observedOnes = observed.reduce((n, y) => n + (y ?? 0), 0);
  const completions = [0, 1].flatMap(a => [0, 1].map(b => {
    const values = [a, b];
    let j = 0;
    const full = observed.map(y => y ?? values[j++]);
    return {
      projected: full.map((y, i) => observed[i] === null ? null : y),
      ones: full.reduce((sum, y) => sum + y, 0),
      equalObservedAndMissingMeans: (a + b) * observedN === observedOnes * missing,
    };
  }));
  return {
    estimand: 'Mean binary outcome in the fixed five-record roster',
    observed,
    completions,
    failedAssumption: 'The missing-record mean equals the observed-record mean',
    missingProofStep: 'Replace the missing-record mean in the full mean by the observed mean',
    status: 'set-identified',
    compatibleNumerators: [...new Set(completions.map(row => row.ones))],
    bound: { lowerNumerator: observedOnes, upperNumerator: observedOnes + missing, denominator: observed.length },
    point: null,
  };
}

export function estimatorCase() {
  // Independent Bernoulli outcomes with probabilities p and p²; both outcomes have sum 1.
  const outcomes = [[1, 0], [0, 1]];
  const rows = [[1, 2], [1, 3]].map(([a, b]) => ({
    parameter: [a, b],
    likelihoodNumerators: [a * (b * b - a * a), (b - a) * a * a],
    denominator: b ** 3,
  }));
  const [u, v] = rows.map(r => r.likelihoodNumerators);
  const unequal = u[0] * v[1] !== v[0] * u[1];
  // For X = 2^k with mass 3/4^k, each included term contributes 3 to E[X²].
  const momentPrefixes = [1, 2, 4, 8].map(k => ({ k,
    truncatedSecondMoment: Array.from({ length: k }, (_, i) => {
      const x = 2 ** (i + 1);
      return x * x * (3 / (x * x));
    }).reduce((a, b) => a + b, 0),
  }));
  return {
    outcomes, statistic: outcomes.map(([x, y]) => x + y), rows,
    sufficiency: unequal ? 'refuted-by-likelihood-ratio' : 'not-refuted-by-these-rows',
    momentPrefixes,
    momentEvidence: 'finite prefix checks, not proof of divergence or a limit law',
    secondMoment: 'infinite by the series with constant positive terms',
    rootNLimitVariance: 'open: finite-second-moment CLT not applicable',
  };
}

export function scopedNegationCase() {
  const { fixture, rows } = checkAssumptionCounterexampleTrace();
  const failures = rows.filter(row => !row.I).map(row => row.x);
  const x = failures[0];
  return {
    locator: `${fixture.id}#I`,
    claim: 'For every x in D, 2x >= x',
    negation: 'There exists x in D such that 2x < x',
    witness: { x, inDomain: fixture.domain.includes(x), lhs: 2 * x, rhs: x },
    deleteWitness: { rationale: 'remove only the exhibited witness', remainingFailures: failures.slice(1),
      status: 'rejected' },
    guarded: { rule: 'x >= 0', justification: '2x - x = x',
      inputs: rows.filter(row => row.A).map(row => row.x),
      failures: rows.filter(row => row.A && !row.I).map(row => row.x),
      status: 'conditional only' },
  };
}

export function rotationCase(gradientSign = 1) {
  const theta = Math.PI / 6;
  const tolerance = 1e-12;
  const z = angle => Math.cos(angle / 2) ** 2 - Math.sin(angle / 2) ** 2;
  const expectation = z(theta);
  const derivative = gradientSign * (z(theta + Math.PI / 2) - z(theta - Math.PI / 2)) / 2;
  const reference = { expectation: Math.sqrt(3) / 2, derivative: -1 / 2 };
  const errors = { expectation: Math.abs(expectation - reference.expectation), derivative: Math.abs(derivative - reference.derivative) };
  return { theta, tolerance, expectation, derivative, reference, errors,
    accepted: Object.values(errors).every(error => error <= tolerance) };
}
