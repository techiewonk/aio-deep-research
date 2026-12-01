import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const tau = 2 * Math.PI;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const maxError = (values, reference) => Math.max(...values.map((value, j) => Math.abs(value - reference(j / values.length))));

// Midpoint quadrature of a fictional energy curve over a reduced coordinate.
function energyFixture(bias, unit) {
  const reference = { value: 1 / 3, unit: 'eV' };
  const estimate = cells => ({ cells, unit, value: mean(Array.from({ length: cells }, (_, j) => ((j + 0.5) / cells) ** 2 + bias)) });
  const [coarse, fine] = [16, 32].map(estimate);
  const comparable = coarse.unit === reference.unit && fine.unit === reference.unit;
  const resolutionDelta = Math.abs(coarse.value - fine.value);
  const referenceError = comparable ? Math.abs(fine.value - reference.value) : null;
  const convergence = resolutionDelta <= 0.0005 ? 'stable-across-pair' : 'not-stable-across-pair';
  const referenceAgreement = !comparable ? 'dimension-mismatch' : referenceError <= 0.001 ? 'agrees' : 'disagrees';
  return { coarse, fine, reference, resolutionDelta, convergence, referenceError, referenceAgreement,
    benchmark: convergence === 'stable-across-pair' && referenceAgreement === 'agrees' ? 'agrees-at-tested-densities' : 'not-validated',
    experiment: 'not-verified' };
}

function diffuse(cells, dt) {
  const viscosity = 1 / 16;
  const time = 1 / 4;
  const r = viscosity * dt * cells ** 2;
  let values = Array.from({ length: cells }, (_, j) => 1 + Math.cos(tau * j / cells) + 0.001 * Math.cos(8 * tau * j / cells));
  for (let step = 0; step < time / dt; step++) {
    values = values.map((value, j) => value + r * (values[(j + cells - 1) % cells] - 2 * value + values[(j + 1) % cells]));
  }
  const ref = x => 1 + Math.exp(-viscosity * tau ** 2 * time) * Math.cos(tau * x)
    + 0.001 * Math.exp(-viscosity * (8 * tau) ** 2 * time) * Math.cos(8 * tau * x);
  const finite = values.every(Number.isFinite);
  return { cells, dt, time, completed: true, finite, r, referenceError: finite ? maxError(values, ref) : null,
    decision: !finite || r > 0.5 ? 'rejected' : 'stable-timestep' };
}

const metadataKeys = ['scheme', 'cells', 'dt', 'speed', 'seed'];
function resume(checkpoint, metadata, steps) {
  const mismatches = metadataKeys.filter(key => !Object.hasOwn(checkpoint.metadata, key) || !Object.hasOwn(metadata, key)
    || !Object.is(checkpoint.metadata[key], metadata[key]));
  if (mismatches.length) return { status: 'rejected', mismatches };
  const { dt, cells, speed } = metadata;
  let values = checkpoint.values;
  const c = dt * cells * speed;
  for (let step = 0; step < steps; step++) {
    values = values.map((value, j) => (1 - c) * value + c * values[(j + cells - 1) % cells]);
  }
  return { status: 'replayed', values };
}

function seededFlow(cells, seed) {
  const metadata = { scheme: 'periodic-upwind-v1', cells, dt: 1 / (2 * cells), speed: 1, seed };
  // Seed picks phase only, so both resolutions solve the same transport problem.
  const phase = ((Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  const initial = x => 1 + 0.25 * Math.cos(tau * (x + phase));
  const values = Array.from({ length: cells }, (_, j) => initial(j / cells));
  const start = { metadata, values };
  const uninterrupted = resume(start, metadata, cells).values;
  const midpoint = { metadata, values: resume(start, metadata, cells / 2).values };
  const continued = resume(midpoint, { ...metadata }, cells / 2);
  const incompatible = resume(midpoint, { ...metadata, dt: metadata.dt / 2 }, cells / 2);
  const meanChange = Math.abs(mean(uninterrupted) - mean(values));
  return { cells, seed, time: cells * metadata.dt, meanChange, massConserved: meanChange <= 1e-12,
    referenceError: maxError(uninterrupted, x => initial(x - 0.5)),
    sameRestart: continued.status === 'replayed' && continued.values.every((value, j) => Object.is(value, uninterrupted[j])), incompatible };
}

export function fragmentOne() {
  return {
    energy: { unbiased: energyFixture(0, 'eV'), biased: energyFixture(1 / 8, 'eV'), wrongDimension: energyFixture(0, 's') },
    diffusion: { coarse: diffuse(16, 1 / 512), fine: diffuse(32, 1 / 512), unstable: diffuse(16, 1 / 16) },
    flow: { coarse: seededFlow(16, 23), fine: seededFlow(32, 23) },
  };
}

// Fixed scalar relaxation fixture; this is not a simulator or a units parser.
function replayDecay(experiment) {
  const { initial, rate, end, steps, tolerance } = experiment;
  if (end.unit !== 's' || rate.unit !== 's^-1') return { status: 'unit-mismatch', comparison: null };
  const dt = end.value / steps;
  let replay = initial;
  for (let step = 0; step < steps; step++) replay -= dt * rate.value * replay;
  const reference = initial * Math.exp(-rate.value * end.value);
  const error = Math.abs(replay - reference);
  return { status: error <= tolerance ? 'within-tolerance' : 'outside-tolerance', comparison: { replay, reference, error, tolerance } };
}

const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');

function preflightCells(cells) {
  return cells.map(({ id, source, execution, output, frozen }) => {
    const sourceSha256 = digest(source);
    const cacheSha256 = frozen?.sourceSha256 ?? null;
    const status = execution === null && frozen !== null && cacheSha256 !== sourceSha256 ? 'stale-frozen-output'
      : execution === null ? 'unexecuted'
      : execution !== sourceSha256 ? 'stale-execution'
      : output === null ? 'missing-expected-output' : 'present';
    return { id, sourceSha256, cacheSha256, status, hasOutput: output !== null };
  });
}

function notebookFixture() {
  const cells = [
    { id: 'changed', source: '2 + 2', execution: null, output: null, frozen: { sourceSha256: digest('1 + 2'), output: 3 } },
    { id: 'never-run', source: '4 + 1', execution: null, output: null, frozen: null },
    { id: 'lost-output', source: '5 + 1', execution: digest('5 + 1'), output: null, frozen: null },
    { id: 'zero', source: '3 - 3', execution: digest('3 - 3'), output: 0, frozen: null },
  ];
  const observations = preflightCells(cells);
  return { stage: 'preflight-only', render: 'not-performed', observations };
}

// This reconciles supplied records only. A permission field is a fixture fact, never granted by this checker.
function coverage(build, required, receipts) {
  const rows = required.map(({ id, environment, applicable, scope, permission }) => {
    const identity = receipts.filter(row => row.id === id && row.environment === environment);
    const current = identity.filter(row => row.build === build);
    const status = applicable === false ? 'not-applicable'
      : applicable !== true ? 'unknown-applicability'
      : scope !== 'recorded' || permission !== 'permitted' ? 'blocked'
      : current.length > 1 ? 'ambiguous-receipt'
      : current.length === 1 ? current[0].outcome
      : identity.length > 0 ? 'old-build' : 'unrun';
    return { id, environment, scope, permission, status };
  });
  const counts = Object.fromEntries(['passed', 'failed', 'blocked', 'unrun', 'unsupported', 'old-build', 'ambiguous-receipt', 'unknown-applicability', 'not-applicable']
    .map(status => [status, rows.filter(row => row.status === status).length]));
  const selected = rows.length - counts['not-applicable'];
  const verdict = selected === 0 ? 'zero-applicable' : counts.passed === selected ? 'clean-pass' : 'not-cleared';
  return { build, selected, counts, verdict, rows };
}

function verificationFixtures() {
  const build = 'fixture-build-2';
  const required = (id, environment = 'A', permission = 'permitted', applicable = true) =>
    ({ id, environment, applicable, scope: 'recorded', permission });
  const receipt = (id, outcome, environment = 'A', revision = build) => ({ id, environment, build: revision, outcome });
  const recovery = coverage(build, [required('recover'), required('recover', 'B', 'denied')],
    [receipt('recover', 'passed')]);
  const journeyManifest = coverage(build, [required('state'), required('enter'), required('retry'), required('unsupported-action'), required('save')],
    [receipt('state', 'passed'), receipt('enter', 'failed'), receipt('unsupported-action', 'unsupported'), receipt('save', 'passed', 'A', 'fixture-build-1'),
      receipt('retry', 'passed', 'B')]);
  const zero = coverage(build, [required('state', 'A', 'permitted', false)], [receipt('state', 'passed')]);
  const mixed = coverage(build, [required('state'), required('constraint'), required('read-only', 'A', 'denied')],
    [receipt('state', 'passed'), receipt('constraint', 'failed'), receipt('read-only', 'passed')]);
  const clean = coverage(build, [required('state')], [receipt('state', 'passed')]);
  const journey = { ...journeyManifest, decision: journeyManifest.counts.failed > 0 ? 'failed' : journeyManifest.verdict };
  return { recovery, journey, zero, mixed, clean };
}

export function fragmentTwo() {
  const experiment = { initial: 3, rate: { value: 0.5, unit: 's^-1' }, end: { value: 2, unit: 's' }, steps: 1024, tolerance: 0.001 };
  return { decay: { experiment, valid: replayDecay(experiment), invalid: replayDecay({ ...experiment, rate: { ...experiment.rate, unit: 's' } }) },
    notebook: notebookFixture(), verification: verificationFixtures() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ fragmentOne: fragmentOne(), fragmentTwo: fragmentTwo() }, null, 2));
}
