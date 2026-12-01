import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Replay declarations only; identifiers refer to fictional inputs, never host paths.
export function preflight(manifestBytes, observed) {
  const manifest = JSON.parse(manifestBytes);
  const runtime = manifest?.dependencies?.analysisRuntime;
  const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  if (runtime?.required !== true || manifest?.dependencies?.ocr?.required !== false ||
      !digest(runtime.sha256) || !digest(manifest.assetSha256) || typeof manifest.resume !== 'boolean' ||
      !Array.isArray(manifest.requiredCapabilities) ||
      !manifest.requiredCapabilities.every(c => typeof c === 'string' && c.length > 0)) {
    throw new TypeError('expected a frozen toy preflight manifest');
  }
  const { runtimeSha256, ocr, evidencePathAccess, assetSha256, checkpointRuntimeSha256, deviceCapabilities } = observed;
  const blockers = [];
  const limitations = [];
  if (runtimeSha256 == null) blockers.push('required-runtime-unavailable');
  else if (runtimeSha256 !== runtime.sha256) blockers.push('runtime-digest-mismatch');
  if (ocr !== true) limitations.push('optional-ocr-unavailable: use the text fixture only');
  if (evidencePathAccess !== true) blockers.push('evidence-path-unavailable');
  if (assetSha256 == null) blockers.push('input-unavailable');
  else if (assetSha256 !== manifest.assetSha256) blockers.push('asset-digest-mismatch');
  if (manifest.resume && checkpointRuntimeSha256 !== runtime.sha256) {
    blockers.push(checkpointRuntimeSha256 == null ? 'checkpoint-unavailable' : 'checkpoint-runtime-mismatch');
  }
  for (const capability of manifest.requiredCapabilities) {
    if (!Array.isArray(deviceCapabilities) || !deviceCapabilities.includes(capability)) {
      blockers.push(`device-capability-unavailable:${capability}`);
    }
  }
  return { manifestSha256: sha256(manifestBytes), blockers, limitations, preflight: blockers.length ? 'blocked' : 'clear' };
}

// Separate independent replay attempts; do not apply downstream observations to a blocked attempt.
export function classifyAttempt(receipt, { negativeControl, harness, result } = {}) {
  const pending = { control: 'not-reached', harness: 'not-reached', result: 'not-assessed' };
  if (receipt.preflight !== 'clear') return { stage: 'preflight', ...pending };
  if (negativeControl !== 'passed') {
    return { stage: 'control', ...pending, control: negativeControl === 'failed' ? 'failed' : 'unobserved' };
  }
  if (harness !== 'completed') {
    return { stage: 'harness', ...pending, control: 'passed', harness: ['stalled', 'failed'].includes(harness) ? harness : 'unobserved' };
  }
  return {
    stage: 'result', control: 'passed', harness: 'completed',
    result: result === 'invalid' ? 'invalid' : 'not-assessed',
  };
}

// Allocated resources only. Host totals are not an input to the decision.
export function resourceReceipt({ allocatedCores, workspaceGiB, reservedGiB, acceleratorGiB },
  { gpuGiB, workspacePerWorkerGiB }) {
  if (!Number.isSafeInteger(allocatedCores) || allocatedCores < 0 ||
      ![workspaceGiB, reservedGiB, gpuGiB, workspacePerWorkerGiB].every(Number.isFinite) ||
      reservedGiB < 0 || workspaceGiB < reservedGiB || gpuGiB <= 0 || workspacePerWorkerGiB <= 0 ||
      (acceleratorGiB !== null && (!Number.isFinite(acceleratorGiB) || acceleratorGiB < 0))) {
    throw new TypeError('expected allocated toy resources and a bounded worker plan');
  }
  const freeWorkspaceGiB = workspaceGiB - reservedGiB;
  const workers = Math.min(allocatedCores, Math.floor(freeWorkspaceGiB / workspacePerWorkerGiB));
  return {
    allocatedCores, workspaceGiB, reservedGiB, freeWorkspaceGiB, workers, acceleratorGiB,
    acceleratorStatus: acceleratorGiB === null ? 'unknown' : acceleratorGiB < gpuGiB ? 'insufficient' : 'sufficient',
    plan: workers === 0 ? 'hold' : acceleratorGiB !== null && acceleratorGiB >= gpuGiB ? 'gpu-candidate' : 'bounded-cpu-fallback',
  };
}

function measureToyUnit(size) {
  const start = performance.now();
  const values = new Uint32Array(size);
  let sum = 0;
  for (let i = 0; i < size; i++) values[i] = i;
  for (const value of values) sum += value;
  // This is the only tracked work buffer, live throughout both loops.
  return { size, sum, elapsedMs: performance.now() - start, peakWorkBufferBytes: values.byteLength };
}

// Only a bounded local arithmetic fixture. Costs are modeled, not milliseconds or money.
export function toyPilot({ sizes, totalCap, buildCap, verificationReserve }) {
  if (!Array.isArray(sizes) || sizes.length !== 2 ||
      !sizes.every(n => Number.isSafeInteger(n) && n > 0 && n <= 65536) || sizes[0] >= sizes[1] ||
      ![totalCap, buildCap, verificationReserve].every(n => Number.isSafeInteger(n) && n >= 0) ||
      verificationReserve > totalCap) {
    throw new TypeError('expected a bounded two-size toy pilot');
  }
  const caps = { setup: 1, build: buildCap, verification: verificationReserve };
  const spent = { setup: 0, build: 0, verification: 0 };
  const entered = [];
  const measurements = [];
  let stop = null;
  const units = [
    ['setup', 'prepare', 1],
    ['build', 'build-small', 2, () => measurements.push(measureToyUnit(sizes[0]))],
    ['build', 'build-large', 2, () => measurements.push(measureToyUnit(sizes[1]))],
    ['verification', 'verify-sums', 2, () => measurements.every(({ size, sum }) => sum === size * (size - 1) / 2)],
  ];
  let fixtureSumsMatch = null;
  for (const [stage, unit, cost, execute] of units) {
    const stageExceeded = spent[stage] + cost > caps[stage];
    const totalExceeded = spent.setup + spent.build + spent.verification + cost +
      (stage === 'verification' ? 0 : verificationReserve) > totalCap;
    if (stageExceeded || totalExceeded) {
      stop = { stage, nextUnit: unit, reason: stageExceeded ? 'stage-cap' : 'total-cap-with-reserve' };
      break;
    }
    spent[stage] += cost;
    entered.push(unit);
    const outcome = execute?.();
    if (stage === 'verification') fixtureSumsMatch = outcome;
  }
  return {
    operator: 'fictional-operator', reviewer: 'fictional-owner-reviewer', caps, totalCap,
    spent, entered, verificationReserveRemaining: verificationReserve - spent.verification,
    stop, measurements, fixtureSumsMatch,
    disposition: stop ? 'held-for-owner-review' : 'toy-run-recorded',
  };
}
