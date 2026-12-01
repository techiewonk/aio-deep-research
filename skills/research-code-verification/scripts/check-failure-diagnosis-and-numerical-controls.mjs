const loc = 'fixture:parse-record';

function probeParse(text, parse) {
  if (!parse) return { status: 'dependency-unavailable', locator: loc };
  try {
    return { status: 'parsed', record: parse(text), locator: loc };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { status: 'malformed-input', trace: error.stack, locator: loc };
  }
}

export function diagnose(record) {
  const baseline = probeParse(record.malformed, JSON.parse);
  const control = probeParse(record.valid, JSON.parse);
  const noDependency = probeParse(record.valid, null);
  const ruledOut = baseline.status === 'malformed-input' && control.status === 'parsed'
    && noDependency.status === 'dependency-unavailable';
  return {
    evidence: { baseline, control, noDependency },
    hypothesis: ruledOut ? 'missing-parser-ruled-out-for-fixture' : 'open',
    proposedRepair: ruledOut ? 'validate JSON before consuming it; preserve rejected inputs' : null,
    edit: 'blocked-read-only-fixture',
  };
}

export function replayChecks({ record, actualLocale, expectedLocale, checks }) {
  const preflight = {
    'fixture-present': record !== null,
    'locale-matches': actualLocale === expectedLocale,
  };
  const blockedBy = Object.keys(preflight).filter(key => !preflight[key]);
  return {
    preflight,
    rows: checks.map(({ id, field, expected }) => {
      if (blockedBy.length) return { id, status: 'blocked-unobserved', blockedBy, next: 'rerun-after-preflight' };
      const actual = record[field];
      return { id, status: Object.is(actual, expected) ? 'passed' : 'failed', actual, expected };
    }),
  };
}

export function retryDecision(attempts, discriminatingTest) {
  const [previous, last] = attempts.slice(-2);
  const stop = previous?.status === 'failed' && last?.status === 'failed'
    && previous.evidenceKey === last.evidenceKey;
  return { attempts: [...attempts], decision: stop ? 'stop-changes' : 'review-evidence', next: stop ? discriminatingTest : null };
}

export function conformance(requirements, observations) {
  const byId = new Map(requirements.map(requirement => [requirement.id, requirement]));
  const evidence = new Map(observations.filter(row => byId.has(row.requirement)).map(row => [row.requirement, row]));
  const rows = requirements.map(({ id, locator, expected }) => {
    const seen = evidence.get(id);
    const status = !seen || seen.kind === 'blocked' ? 'blocked'
      : seen.kind === 'absent' ? 'unimplemented'
      : Object.is(seen.actual, expected) ? 'enforced' : 'contradicted';
    return { id, status, requirementLocator: locator, observationLocator: seen?.locator ?? null,
      detail: seen?.reason ?? null };
  });
  const undocumented = observations.filter(row => !byId.has(row.requirement)).map(({ id, locator, kind }) => ({
    id, status: kind === 'promise' ? 'uncited-promise' : 'undocumented', requirementLocator: null,
    observationLocator: kind === 'promise' ? null : locator,
    ...(kind === 'promise' ? { promiseLocator: locator } : {}),
  }));
  return [...rows, ...undocumented];
}

// Replay the compact third mesh for the existing fixed periodic diffusion case.
// Each discrete Fourier mode is multiplied by its stencil eigenvalue per step.
export function thirdHeatMesh() {
  const cells = 8;
  const dt = 1 / 512;
  const time = 1 / 4;
  const diffusivity = 1 / 16;
  const r = diffusivity * dt * cells ** 2;
  const modes = [[1, 1], [8, 0.001]];
  const errors = Array.from({ length: cells }, (_, j) => {
    const x = j / cells;
    const estimate = modes.reduce((sum, [k, a]) => sum + a * Math.cos(2 * Math.PI * k * x)
      * (1 - 4 * r * Math.sin(Math.PI * k / cells) ** 2) ** (time / dt), 1);
    const reference = modes.reduce((sum, [k, a]) => sum + a * Math.cos(2 * Math.PI * k * x)
      * Math.exp(-diffusivity * (2 * Math.PI * k) ** 2 * time), 1);
    return Math.abs(estimate - reference);
  });
  return { cells, dt, time, completed: true, r, referenceError: Math.max(...errors) };
}

// Synthetic discharge curve on a dimensionless axis; no device is modeled.
export function cutoffReplay(step, solver) {
  if (![1, 0.5].includes(step) || !['interpolate', 'sample'].includes(solver)) throw new RangeError('fixture variant');
  const cutoff = 2.75;
  const signal = t => 4 - t;
  const cutoffTime = 1.25;
  const fixedReference = cutoffTime ** 2;
  for (let t = step; t <= 4; t += step) {
    if (signal(t) > cutoff) continue;
    const previous = t - step;
    const fraction = solver === 'interpolate' ? (signal(previous) - cutoff) / (signal(previous) - signal(t)) : 1;
    const eventTime = previous + fraction * step;
    const response = previous ** 2 + fraction * (t ** 2 - previous ** 2);
    return {
      step, solver, eventTime, terminated: true,
      terminationCorrect: Math.abs(eventTime - cutoffTime) <= 1e-12 && Math.abs(signal(eventTime) - cutoff) <= 1e-12,
      referenceResidual: Math.abs(response - fixedReference),
    };
  }
  throw new Error('fixture did not bracket cutoff');
}

const lengthInMm = new Map([['mm', 1], ['cm', 10]]);

export function compareMaterial({ coarse, fine, reference, solverStatus }) {
  const mm = entry => lengthInMm.has(entry?.unit) && Number.isFinite(entry?.value)
    ? entry.value * lengthInMm.get(entry.unit) : null;
  const coarseMm = mm(coarse);
  const fineMm = mm(fine);
  const refMm = mm(reference);
  const compatibleRuns = coarseMm !== null && fineMm !== null;
  const solved = solverStatus === 'completed';
  const convergence = !solved ? 'not-assessed' : !compatibleRuns ? 'dimension-mismatch'
    : Math.abs(coarseMm - fineMm) <= 0.01 ? 'stable-across-pair' : 'not-stable';
  let agreement = 'not-assessed';
  let referenceErrorMm = null;
  if (!reference) agreement = 'missing-reference';
  else if (solved && (!compatibleRuns || refMm === null)) agreement = 'dimension-mismatch';
  else if (solved) {
    referenceErrorMm = Math.abs(fineMm - refMm);
    agreement = referenceErrorMm <= 0.01 ? 'agrees' : 'disagrees';
  }
  return { solverStatus, convergence, agreement, referenceErrorMm,
    decision: convergence === 'stable-across-pair' && agreement === 'agrees' ? 'within-fixture-bounds' : 'not-validated' };
}
