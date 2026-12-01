// Offline checks over bounded fictional records. No process or tool execution.
import { isDeepStrictEqual as equal } from 'node:util';
import { bytesSha256, reconcilePopulation } from './check-design-population-and-numerical-balance.mjs';

const near = (a, b, tolerance) => [a, b, tolerance].every(Number.isFinite)
  && tolerance >= 0 && Math.abs(a - b) <= tolerance;
const keys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
const differs = (a, b, key) => Object.hasOwn(a, key) !== Object.hasOwn(b, key) || !equal(a[key], b[key]);
const pinned = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const samePin = (a, b) => pinned(a) && a === b;

export function compareLegacy(reference, candidate, plan) {
  const issues = [];
  for (const field of ['inputsSha256', 'environmentSha256']) {
    if (!samePin(reference[field], candidate[field])) issues.push(`pin-mismatch:${field}`);
  }
  for (const [run, pin] of [[reference, plan.referenceCodeSha256], [candidate, plan.candidateCodeSha256]]) {
    if (!samePin(run.codeSha256, pin)) issues.push('code-not-pinned');
  }
  if (!equal(reference.parameters, plan.parameters) || !equal(candidate.parameters, plan.parameters)) {
    issues.push('parameter-mismatch');
  }
  const meanWithinTolerance = near(reference.mean, candidate.mean, plan.tolerance);
  if (!meanWithinTolerance) issues.push('mean-mismatch');
  if (![reference.exclusions, candidate.exclusions].every(n => Number.isSafeInteger(n) && n >= 0)
    || reference.exclusions !== candidate.exclusions) issues.push('exclusion-count-mismatch');
  for (const key of new Set([...plan.requiredAdverseCases, ...keys(reference.adverse, candidate.adverse)])) {
    const a = reference.adverse[key];
    const b = candidate.adverse[key];
    if (!a || !b) issues.push(`missing-adverse-case:${key}`);
    else if (a.kind !== b.kind || a.kind === 'error' && a.code !== b.code) issues.push(`error-behavior:${key}`);
    else if (a.kind === 'serialized' && (typeof a.bytes !== 'string' || a.bytes !== b.bytes)) {
      issues.push(`serialized-result:${key}`);
    } else if (!['error', 'serialized'].includes(a.kind) || a.kind === 'error' && !a.code) {
      issues.push(`unknown-adverse-outcome:${key}`);
    }
  }
  const structuralGoalMet = plan.requiredParameters.length > 0
    && plan.requiredParameters.every(key => candidate.externalParameters.includes(key))
    && Number.isSafeInteger(plan.maximumLayers) && Number.isSafeInteger(candidate.layerCount)
    && candidate.layerCount >= 0 && candidate.layerCount <= plan.maximumLayers;
  if (!structuralGoalMet) issues.push('structural-goal-unmet');
  return { classification: issues.length ? 'not-behavior-preserving' : 'fixture-behavior-preserved',
    meanWithinTolerance, structuralGoalMet, issues };
}

export function reconcileCohort(criteria, reference, rerun) {
  const comparison = reconcilePopulation(criteria, reference, rerun);
  const issues = [...comparison.issues];
  const mappings = [reference.mapping, rerun.mapping];
  if (mappings.some((mapping, index) => !mapping?.locator
      || mapping.field !== [reference.variable, rerun.variable][index])) issues.push('mapping-evidence-missing');
  const counts = [reference, rerun].map(run => {
    const excluded = new Map(run.attrition);
    const steps = [...new Set([...Object.keys(run.reportedExclusions), ...excluded.keys()])];
    return steps.map(step => {
      const reported = Object.hasOwn(run.reportedExclusions, step) ? run.reportedExclusions[step] : null;
      const observed = excluded.get(step)?.length ?? null;
      if (!Number.isSafeInteger(reported) || reported !== observed) issues.push(`reported-count-mismatch:${run.id}:${step}`);
      return { step, reported, observed };
    });
  });
  return { ...comparison, mappings, counts, issues, equivalent: issues.length === 0,
    classification: !issues.length ? 'exact-fixture-match'
      : issues.includes('variable-substitution') ? 'substituted' : 'exploratory' };
}

export function baselineReadiness(plan, observed) {
  const lockDifferences = keys(plan.lock, observed.lock).filter(key => differs(plan.lock, observed.lock, key))
    .map(name => ({ name, expected: plan.lock[name] ?? null, observed: observed.lock[name] ?? null }));
  const missing = Object.keys(plan.metrics).filter(key => !Object.hasOwn(observed.metrics, key));
  const mismatches = Object.keys(plan.metrics).filter(key => !missing.includes(key)
    && !near(plan.metrics[key].value, observed.metrics[key], plan.metrics[key].tolerance));
  return { status: lockDifferences.length || missing.length || mismatches.length ? 'open' : 'fixture-ready',
    lockDifferences, missing, mismatches };
}

export function checkSpectrum(reference, spectrum) {
  if (!reference.acquisition.axisUnit || !reference.acquisition.signalUnit || !reference.acquisition.revision
    || !equal(reference.acquisition, spectrum.acquisition)) return { issues: ['acquisition-mismatch'], areas: null };
  if (reference.axis.length < 2 || reference.axis.some((x, i) => !Number.isFinite(x) || i > 0 && x <= reference.axis[i - 1])
    || !equal(reference.axis, spectrum.axis)) return { issues: ['reference-axis-mismatch'], areas: null };
  if (spectrum.signal.length !== spectrum.axis.length || !spectrum.signal.every(Number.isFinite)) {
    return { issues: ['invalid-signal'], areas: null };
  }
  const issues = [];
  const areas = reference.windows.map(({ id, start, end, area, tolerance }) => {
    const left = spectrum.axis.indexOf(start);
    const right = spectrum.axis.indexOf(end);
    if (left < 0 || right <= left) {
      issues.push(`window-mismatch:${id}`);
      return { id, signedArea: null };
    }
    let signedArea = 0;
    for (let i = left; i < right; i++) {
      signedArea += (spectrum.signal[i] + spectrum.signal[i + 1]) * (spectrum.axis[i + 1] - spectrum.axis[i]) / 2;
    }
    if (!near(area, signedArea, tolerance)) issues.push(`area-mismatch:${id}`);
    return { id, signedArea };
  });
  return { issues, areas };
}

// Records are in declared dependency order. Bytes here are opaque fictional text, not code to execute.
export function notebookLineage(suite) {
  const results = new Map();
  for (const { id, registration, current, panels, exports, dependsOn, outcome } of suite) {
    if (results.has(id)) throw new Error('duplicate notebook ID');
    const findings = [];
    for (const key of ['input', 'source', 'script']) {
      if (!samePin(registration[key], current[key])) findings.push(`changed:${key}`);
    }
    for (const panel of panels) {
      const rendered = Object.hasOwn(exports, panel) ? exports[panel] : undefined;
      if (!rendered) findings.push(`missing-export:${panel}`);
      else if (['input', 'source', 'script'].some(key => !samePin(rendered[key], current[key]))
        || !samePin(registration.exports[panel], bytesSha256(rendered.bytes))) findings.push(`stale-export:${panel}`);
    }
    const blockedBy = dependsOn.filter(dep => results.get(dep)?.status !== 'recorded-pass');
    if (outcome !== 'pass') findings.push(`recorded-outcome:${outcome}`);
    const status = blockedBy.length ? 'blocked' : outcome === 'failed' ? 'recorded-failure'
      : findings.length ? 'blocked' : 'recorded-pass';
    results.set(id, { id, status, findings, blockedBy });
  }
  return [...results.values()];
}

export function checkTrajectory(plan, frames) {
  const issues = [];
  const times = new Set(frames.map(row => row.time));
  const expected = new Set(plan.times);
  for (const t of expected) if (!times.has(t)) issues.push(`missing-frame:${t}`);
  if (frames.length !== times.size || frames.some((row, i) => !expected.has(row.time)
    || i > 0 && row.time <= frames[i - 1].time)) issues.push('frame-sequence-mismatch');
  for (const [i, row] of frames.entries()) {
    if (!near(row.energy, plan.energy, plan.energyTolerance)) issues.push(`energy-mismatch:${row.time}`);
    if (!Number.isFinite(row.position) || i > 0 && Math.abs(row.position - frames[i - 1].position) > plan.maxStep) {
      issues.push(`position-jump:${row.time}`);
    }
  }
  const variability = !issues.length && frames.length ? { revision: plan.revision,
    range: Math.max(...frames.map(row => row.position)) - Math.min(...frames.map(row => row.position)) } : null;
  return { issues, variability };
}

export function containerReceipt(plan, receipt) {
  return {
    image: samePin(plan.imageSha256, receipt.imageSha256) ? 'matches' : 'mismatch',
    architecture: plan.architectures.includes(receipt.architecture) ? 'supported' : 'unsupported',
    startup: receipt.startup ?? 'not-recorded', health: receipt.health ?? 'not-recorded',
    shutdown: receipt.shutdown ?? 'not-recorded', rerun: 'not-performed', deployment: 'not-performed',
  };
}

export function methodsReadiness(record) {
  const exclusion = typeof record.exclusionRule === 'string' && record.exclusionRule.trim()
    ? 'specified' : 'repairable';
  const dataAccess = record.dataAccess === 'listed-as-accessible' ? 'recorded' : 'blocked';
  return { exclusion, dataAccess, readiness: dataAccess === 'blocked' ? 'blocked'
    : exclusion === 'repairable' ? 'needs-correction' : 'fixture-complete',
  rerun: 'not-performed', transfer: 'not-performed', deposit: 'not-performed' };
}
