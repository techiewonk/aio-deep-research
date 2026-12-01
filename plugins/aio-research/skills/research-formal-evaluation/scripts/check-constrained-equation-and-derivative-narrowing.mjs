// Bounded synthetic fixtures only; no expression parser or external solver.
const divide = (numerator, denominator) => denominator === 0 ? null : numerator / denominator;

function monicIntegerRoots(b, c) {
  // For these fixtures any integer root divides the nonzero constant term.
  return Array.from({ length: 2 * Math.abs(c) + 1 }, (_, i) => i - Math.abs(c))
    .filter(x => x * x + b * x + c === 0);
}

export function constrainedEquation() {
  // sqrt(x-1)/(x-1) = (x-3)/(x-1), x > 1.
  const candidates = monicIntegerRoots(-7, 10); // (x-2)(x-5); complete over R.
  const substitute = x => {
    if (x <= 1) return { x, status: 'outside-domain' };
    const lhs = Math.sqrt(x - 1);
    if (!Number.isInteger(lhs) || lhs * lhs !== x - 1) throw Error('fixture requires a perfect square');
    const rhs = x - 3;
    return { x, lhsNumerator: lhs, rhsNumerator: rhs, denominator: x - 1,
      status: lhs === rhs ? 'valid' : 'extraneous' };
  };
  const exact = candidates.map(substitute);
  const tolerance = 1e-12;
  const numeric = candidates.map(x => {
    const residual = Math.sqrt(x - 1) / (x - 1) - (x - 3) / (x - 1);
    return { x, residual, withinTolerance: Math.abs(residual) <= tolerance };
  });
  return { boundary: substitute(1), exact, numeric, tolerance };
}

export function polynomialFixture(domain) {
  // x² - 2 = 0 implies x = ±sqrt(2) over R. Over Z, 1 < sqrt(2) < 2.
  if (domain !== 'Z' && domain !== 'R') return { status: 'unsupported' };
  if (domain === 'Z') {
    const solutions = monicIntegerRoots(0, -2);
    return { status: solutions.length ? 'solved' : 'empty', solutions };
  }
  // Represent a*sqrt(d) exactly; substitute its square a²d into x²-2.
  return { status: 'solved', solutions: [-1, 1].map(a => {
    const d = 2;
    return { a, d, exactSubstitution: a * a * d - 2 };
  }) };
}

export function derivativeFixture() {
  const f = x => divide(x * x - 1, (x - 1) ** 2);
  // Quotient rule on (x+1)/(x-1): ((x-1)-(x+1))/(x-1)^2.
  const derivative = x => divide(-2, (x - 1) ** 2);
  const step = 1e-5;
  const tolerance = 1e-8;
  return { expression: '-2/(x-1)^2', boundary: { x: 1, value: f(1), derivative: derivative(1) },
    step, tolerance, rows: [-1, 0, 3].map(x => ({ x, exactDerivative: derivative(x),
      finiteDifference: (f(x + step) - f(x - step)) / (2 * step) })) };
}

export function seededExport() {
  const seed = 7;
  const k = (5 * seed + 1) % 16;
  const target = k + 3;
  const original = x => divide(x * x - k * k, x - k);
  // Clearing the denominator yields (x-k)(x-3)=0. Do not cancel the guard.
  const substitutions = monicIntegerRoots(-(k + 3), 3 * k).map(x => {
    const numerator = x * x - k * k;
    const denominator = x - k;
    return { x, numerator, denominator, status: denominator === 0 ? 'excluded' :
      numerator === target * denominator ? 'valid' : 'extraneous' };
  });
  const exported = JSON.stringify([0, 3, 5, k].map(x => ({ x, value: x === k ? null : x + k })));
  return { seed, k, target, substitutions, exported,
    originalValues: [0, 3, 5, k].map(x => ({ x, value: original(x) })) };
}

// Coefficients of the two-variable affine substitution c + a*u + b*v.
function squareAffine([c, a, b]) {
  return [c * c, 2 * c * a, 2 * c * b, a * a, 2 * a * b, b * b];
}

export function narrowedProofs() {
  const [a, b] = [-2, -1];
  // Compare exact coefficients in the basis 1,u,v,u²,uv,v².
  const aSquared = squareAffine([0, 1, 0]);
  const monotoneDifference = squareAffine([0, 1, 1]).map((n, i) => n - aSquared[i]);
  const shiftedX = [1, 1, 0];
  const shiftedDifference = squareAffine(shiftedX).map((n, i) => n - (shiftedX[i] ?? 0));
  const [p, q] = [1, 2]; // x=p/q. Compare q²x²=p² to q²x=pq.
  return {
    monotonicity: { originalStatus: 'unproved-refuted',
      witness: { a, b, ordered: a <= b, squares: [a * a, b * b] }, coefficients: monotoneDifference },
    selfBound: { originalStatus: 'unproved-refuted',
      witness: { p, q, scaledLeft: p * p, scaledRight: p * q }, coefficients: shiftedDifference },
  };
}

export function structuralAudit() {
  const domain = [0, 1, 2];
  const image = x => Math.floor(x / 2);
  const pairs = domain.flatMap(x => domain.map(y => [x, y]));
  const joining = {
    naturalJoin: Math.max,
    rotatedJoin: (x, y) => x === 2 ? y : y === 2 ? x : Math.max(x, y),
  };
  const orderPreserved = pairs.every(([x, y]) => x > y || image(x) <= image(y));
  const collision = pairs.find(([x, y]) => x < y && image(x) === image(y));
  const candidates = Object.entries(joining).filter(([, op]) => pairs.every(([x, y]) =>
    image(Math.max(x, y)) === op(image(x), image(y)))).map(([name]) => name);
  return {
    pairsChecked: pairs.length, orderPreserved,
    equality: { status: collision ? 'not-reflected' : 'reflected', witness: collision,
      images: collision?.map(image) },
    operations: [
      { source: 'max', status: 'ambiguous', candidates,
        distinction: { inputs: [0, 2], targetResults: Object.values(joining).map(op => op(0, 2)) } },
      { source: 'cyclic successor', status: 'unknown', candidates: [] },
    ],
    equivalence: 'no-verdict',
  };
}
