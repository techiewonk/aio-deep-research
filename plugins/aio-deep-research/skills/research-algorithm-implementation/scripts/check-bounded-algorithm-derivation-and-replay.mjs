import { isDeepStrictEqual } from 'node:util';

function initialize(seed) {
  return seed;
}

function iterate(x, multiplier) {
  return multiplier * x;
}

function classify(x, tolerance, updates, budget) {
  if (Math.abs(x) <= tolerance) return 'converged';
  return updates === budget ? 'nonconverged' : 'continue';
}

export const solverImplementation = Object.freeze({ initialize, iterate, classify });
const stepSymbols = ['initialize', 'iterate', 'classify'];

export function auditSolverMapping(implementation = solverImplementation) {
  return stepSymbols.map((symbol, index) => ({
    step: index + 1,
    symbol,
    mapped: Object.hasOwn(implementation, symbol) && typeof implementation[symbol] === 'function',
  }));
}

// Bounded classroom example: x* = 0 is known, so the stopping check uses exact error here.
export function runSolver({ seed = 1, multiplier = 0.5, tolerance = 0.125, budget = 8 } = {}) {
  if (!Number.isSafeInteger(seed) || Math.abs(seed) > 1024 ||
      ![0.5, -0.5, -1].includes(multiplier) || !Number.isFinite(tolerance) || tolerance <= 0 ||
      !Number.isInteger(budget) || budget < 0 || budget > 16) {
    throw new RangeError('unsupported toy solver settings');
  }
  let x = solverImplementation.initialize(seed);
  const states = [x];
  for (let updates = 0; updates <= budget; updates += 1) {
    const status = solverImplementation.classify(x, tolerance, updates, budget);
    if (status !== 'continue') return { status, updates, error: Math.abs(x), states };
    x = solverImplementation.iterate(x, multiplier);
    states.push(x);
  }
  throw new Error('solver exceeded its update budget');
}

export function traceSort(seed) {
  if (!Array.isArray(seed) || seed.length !== 3 || !Array.from(seed).every(Number.isSafeInteger)) {
    throw new TypeError('expected three safe integers');
  }
  const values = [...seed];
  const transitions = [{ step: 0, swap: null, values: [...values] }];
  for (let end = values.length - 1; end > 0; end -= 1) {
    for (let i = 0; i < end; i += 1) {
      const j = i + 1;
      if (values[i] <= values[j]) continue;
      [values[i], values[j]] = [values[j], values[i]];
      transitions.push({ step: transitions.length, swap: [i, j], values: [...values] });
    }
  }
  return { kind: 'sort', transitions, final: values };
}

const nodes = ['A', 'B', 'C', 'D'];

export function traceTraversal(adjacency) {
  if (!adjacency || Object.keys(adjacency).length !== nodes.length || nodes.some(node => {
    if (!Object.hasOwn(adjacency, node)) return true;
    const neighbors = adjacency[node];
    return !Array.isArray(neighbors) || neighbors.length > nodes.length ||
      Array.from(neighbors).some(neighbor => !nodes.includes(neighbor));
  })) {
    throw new TypeError('expected adjacency lists for A through D');
  }
  const frontier = ['A'];
  const discovered = new Set(frontier);
  const visited = [];
  const transitions = [{ step: 0, expanded: null, frontier: [...frontier], visited: [] }];
  while (frontier.length > 0) {
    const expanded = frontier.shift();
    visited.push(expanded);
    for (const neighbor of [...adjacency[expanded]].sort()) {
      if (discovered.has(neighbor)) continue;
      discovered.add(neighbor);
      frontier.push(neighbor);
    }
    transitions.push({ step: transitions.length, expanded, frontier: [...frontier], visited: [...visited] });
  }
  return { kind: 'traversal', transitions, final: visited };
}

// Plain-text replay; step numbers and intermediate states survive export to a text view.
export function renderTrace(trace) {
  return trace.transitions.map(row => {
    if (trace.kind === 'sort') {
      const action = row.swap ? `swap ${row.swap.join(',')}` : 'start';
      return `${row.step}: ${action} | values=[${row.values.join(',')}]`;
    }
    const action = row.expanded ? `expand ${row.expanded}` : 'start';
    return `${row.step}: ${action} | frontier=[${row.frontier.join(',')}] | visited=[${row.visited.join(',')}]`;
  }).join('\n');
}

// held must come from the declared input or an independently saved expected trace,
// not from the export under review. Report the first differing position (step 0 = initial state).
export function checkTrace(held, candidate) {
  if (candidate?.kind !== held.kind || !Array.isArray(candidate.transitions)) {
    return { ok: false, reason: 'invalid-trace' };
  }
  for (let step = 0; step < Math.max(held.transitions.length, candidate.transitions.length); step += 1) {
    const expected = held.transitions[step];
    const actual = candidate.transitions[step];
    if (step >= candidate.transitions.length) return { ok: false, reason: 'missing-transition', step };
    if (step >= held.transitions.length) return { ok: false, reason: 'extra-transition', step };
    if (!isDeepStrictEqual(expected, actual)) {
      return { ok: false, reason: 'transition-mismatch', step, expected, actual };
    }
  }
  if (!isDeepStrictEqual(held.final, candidate.final)) return { ok: false, reason: 'final-mismatch' };
  return { ok: true };
}
