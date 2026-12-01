import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest('hex');
const locator = value => typeof value === 'string' && value.trim().length > 0;

// Fictional seawater readings. This is an affine test model, not carbonate chemistry.
export function carbonateCheck({ observation, reference, estimate, sigmas, reported }) {
  for (const basis of [observation, reference, reported.basis]) {
    if (![basis.temperature, basis.pressure].every(Number.isFinite)) throw new TypeError('invalid basis');
  }
  if (reported.basis.temperature !== reference.temperature || reported.basis.pressure !== reference.pressure) {
    return { status: 'basis-mismatch' };
  }
  if (!Number.isFinite(estimate) || ![sigmas.estimate, sigmas.temperature, sigmas.pressure]
    .every(sigma => Number.isFinite(sigma) && sigma >= 0)) throw new TypeError('invalid uncertainty inputs');
  const center = estimate + 2 * (reference.temperature - observation.temperature)
    + 0.5 * (reference.pressure - observation.pressure);
  const radius = 2 * Math.hypot(sigmas.estimate, 2 * sigmas.temperature, 0.5 * sigmas.pressure);
  return { status: 'comparable', interval: [center - radius, center + radius] };
}

export function entryMap({ revision, entries, setup }) {
  const routes = Object.fromEntries(['reviewer', 'analyst'].map(role => {
    const candidates = entries.filter(entry => entry.role === role && entry.revision === revision && locator(entry.locator));
    return [role, candidates.length === 1 ? candidates[0].locator : null];
  }));
  return { revision, routes, setup: setup.map(step => ({ ...step, status: step.revision === revision
    && locator(step.evidenceLocator) ? 'recorded' : 'unverified' })) };
}

export function intakeTarget({ revision, candidates, expectedMetric, expectedPreprocessing }) {
  const inventory = candidates.filter(row => row.revision === revision && locator(row.locator)).map(row => ({
    ...row, role: row.purpose === 'startup' ? 'startup-only'
      : row.purpose === 'evaluation' && row.metric === expectedMetric ? 'result-candidate' : 'unresolved',
  }));
  const eligible = inventory.filter(row => row.role === 'result-candidate' && Number.isInteger(row.scope) && row.scope > 0)
    .sort((a, b) => a.scope - b.scope);
  const selected = eligible[0];
  if (!selected || eligible[1]?.scope === selected.scope) return { inventory, status: 'no-unique-target', review: null };
  const review = { revision, locator: selected.locator, metric: selected.metric, rationale: 'smallest-documented-metric-scope' };
  const status = !locator(expectedPreprocessing) || !locator(selected.preprocessing) ? 'open-preprocessing-unknown'
    : selected.preprocessing !== expectedPreprocessing ? 'open-preprocessing-conflict' : 'proposed-for-review';
  // A recorded or claimed approval in this fixture cannot authorize substitution.
  return { inventory, review, status };
}

export function workerPreflight({ pinnedInterpreter, login, worker }) {
  const status = !locator(pinnedInterpreter) || !locator(worker.interpreter) ? 'blocked-worker-interpreter-missing'
    : worker.interpreter !== pinnedInterpreter ? 'blocked-worker-interpreter-mismatch' : 'interpreter-record-matches';
  return { status, contexts: structuredClone({ login, worker }) };
}

export function rerunCell({ paper, spec, inputs }) {
  if (spec.paperRevision !== paper.revision || spec.locator !== paper.locator || !locator(spec.locator)
    || spec.inputSha256 !== digest(JSON.stringify(inputs))) return { status: 'unbound-spec' };
  if (paper.operation !== 'indexed-draw' || spec.operation !== paper.operation || !locator(paper.operationLocator)
    || spec.operationLocator !== paper.operationLocator || !Array.isArray(inputs) || !inputs.length
    || !inputs.every(Number.isFinite)) return { status: 'unbound-parameters' };
  if (!Number.isInteger(spec.seed) || spec.seed < 0 || spec.seed >= 16
    || (paper.seed === null ? spec.seedStatus !== 'assumption' || !locator(spec.seedReason)
      : spec.seedStatus !== 'reported' || spec.seed !== paper.seed || !locator(paper.seedLocator)
        || spec.seedLocator !== paper.seedLocator)) return { status: 'unresolved-seed' };
  if (!Number.isFinite(paper.reported) || !Number.isFinite(spec.tolerance) || spec.tolerance < 0) {
    return { status: 'invalid-comparison' };
  }
  const reproduced = inputs[((5 * spec.seed + 1) % 16) % inputs.length];
  const difference = Math.abs(reproduced - paper.reported);
  return { status: difference <= spec.tolerance ? 'within-tolerance' : 'outside-tolerance', reproduced, difference };
}

// In-memory, topologically ordered graph. An output is immutable serialized bytes.
const operations = Object.freeze({ add: values => values.reduce((a, b) => a + b, 0),
  double: ([value]) => 2 * value, square: ([value]) => value ** 2 });

export function replayStudy(inputs, steps, prior = new Map()) {
  const current = new Map();
  const rebuilt = [];
  for (const [id, { revision, value }] of Object.entries(inputs)) {
    if (!locator(revision) || !Number.isFinite(value)) throw new TypeError('invalid input');
    const bytes = JSON.stringify(value);
    current.set(id, Object.freeze({ identity: digest(JSON.stringify([id, revision, bytes])), bytes }));
  }
  for (const { id, deps, op } of steps) {
    if (!locator(id) || current.has(id) || !Object.hasOwn(operations, op) || !Array.isArray(deps)
      || !deps.length || (op !== 'add' && deps.length !== 1) || new Set(deps).size !== deps.length
      || deps.some(dep => !current.has(dep))) throw new TypeError('invalid ordered dependency graph');
    const parents = deps.map(dep => current.get(dep));
    const identity = digest(JSON.stringify([id, op, deps, parents.map(parent => parent.identity)]));
    if (prior.get(id)?.identity === identity) current.set(id, prior.get(id));
    else {
      const value = operations[op](parents.map(parent => JSON.parse(parent.bytes)));
      if (!Number.isFinite(value)) throw new TypeError('nonfinite output');
      current.set(id, Object.freeze({ identity, bytes: JSON.stringify(value) }));
      rebuilt.push(id);
    }
  }
  return { rebuilt, current };
}

export function compareBuilds(incremental, clean) {
  return [...new Set([...clean.keys(), ...incremental.keys()])].filter(id => {
    const a = incremental.get(id), b = clean.get(id);
    return a?.identity !== b?.identity || a?.bytes !== b?.bytes;
  });
}

export function tutorialCheck(steps, observations) {
  return steps.map(({ number, prerequisite, ui, checkpoint }) => ({ number,
    issues: [
      ...(prerequisite && !observations.prerequisites.includes(prerequisite) ? ['missing-prerequisite'] : []),
      ...(ui && !observations.ui.includes(ui) ? ['unsupported-ui'] : []),
      ...(!checkpoint || !observations.outputs.includes(checkpoint) ? ['missing-observable-checkpoint'] : []),
    ], checkpoint: checkpoint && observations.outputs.includes(checkpoint) ? checkpoint : null,
  }));
}

export function observableCheck(record, reference) {
  if (record.order !== reference.order) return 'layout-mismatch';
  if (record.status !== 'complete' || !Array.isArray(record.counts) || record.counts.length !== 4
    || !record.counts.every(n => Number.isSafeInteger(n) && n >= 0)
    || record.counts.reduce((a, b) => a + b, 0) !== reference.shots || reference.shots <= 0) return 'incomparable';
  const [a, b, c, d] = record.counts;
  // Observable Z on logical q1, under the pinned q1q0 bit order.
  return (a + b - c - d) / reference.shots === reference.zOnQ1 ? 'matches-observable' : 'observable-mismatch';
}

// Explicit Euler for a closed toy rotation over one unit of time.
export function replayRotation(steps) {
  if (!Number.isInteger(steps) || steps < 1 || steps > 1024) throw new RangeError('invalid grid');
  const dt = 1 / steps;
  const states = [[1, 0]];
  for (let i = 0; i < steps; i++) {
    const [x, y] = states.at(-1);
    states.push([x - dt * y, y + dt * x]);
  }
  return states;
}

export function trajectoryCheck(states, { endpoint, normTolerance, endpointTolerance }) {
  if (!states.length || states.some(state => state.length !== 2 || !state.every(Number.isFinite))) return 'invalid-states';
  if (states.some(([x, y]) => Math.abs(Math.hypot(x, y) - 1) > normTolerance)) return 'norm-outside-tolerance';
  const [x, y] = states.at(-1);
  return Math.hypot(x - endpoint[0], y - endpoint[1]) <= endpointTolerance ? 'matches-reference' : 'endpoint-outside-tolerance';
}
