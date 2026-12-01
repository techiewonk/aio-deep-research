import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifyAttempt, preflight, resourceReceipt, sha256, toyPilot,
} from '../../../skills/research-pilot-readiness/scripts/check-computational-pilot-preflight-and-budget.mjs';

const runtimeSha256 = sha256('fictional runtime A');
const alternateRuntime = sha256('fictional runtime B');
const assetSha256 = sha256('fictional text fixture A');
const staleAsset = sha256('fictional text fixture B');
const manifest = (runtime = runtimeSha256) => JSON.stringify({
  dependencies: { analysisRuntime: { required: true, sha256: runtime }, ocr: { required: false } },
  assetSha256, resume: true, requiredCapabilities: ['toy-vector'],
});
const bytes = manifest();
const good = Object.freeze({
  runtimeSha256, assetSha256, checkpointRuntimeSha256: runtimeSha256,
  deviceCapabilities: Object.freeze(['toy-vector']), ocr: true, evidencePathAccess: true,
});
const observe = (patch = {}, frozenBytes = bytes) => preflight(frozenBytes, { ...good, ...patch });
const passThenStall = { negativeControl: 'passed', harness: 'stalled' };

function commonDependencyContrast() {
  const blocked = observe({ runtimeSha256: null, ocr: false });
  assert.equal(blocked.preflight, 'blocked');
  assert.deepEqual(blocked.blockers, ['required-runtime-unavailable']);
  const degraded = observe({ ocr: false });
  assert.equal(degraded.preflight, 'clear');
  assert.deepEqual(degraded.limitations, ['optional-ocr-unavailable: use the text fixture only']);
  const stalled = classifyAttempt(degraded, passThenStall);
  assert.deepEqual(stalled, { stage: 'harness', control: 'passed', harness: 'stalled', result: 'not-assessed' });
}

function commonDigestContrast() {
  const rows = [
    [{ checkpointRuntimeSha256: alternateRuntime }, ['checkpoint-runtime-mismatch']],
    [{ assetSha256: staleAsset }, ['asset-digest-mismatch']],
    [{ assetSha256: null }, ['input-unavailable']],
    [{}, []],
  ];
  for (const [patch, blockers] of rows) {
    const receipt = observe(patch);
    assert.deepEqual(receipt.blockers, blockers);
    const attempt = classifyAttempt(receipt, { negativeControl: 'passed' });
    assert.equal(attempt.control, blockers.length ? 'not-reached' : 'passed');
  }
}

test('F-282 original 3f767: access, negative control, and stall stop at distinct stages', () => {
  const inaccessible = observe({ evidencePathAccess: false });
  assert.deepEqual(inaccessible.blockers, ['evidence-path-unavailable']);
  assert.deepEqual(classifyAttempt(inaccessible, passThenStall),
    { stage: 'preflight', control: 'not-reached', harness: 'not-reached', result: 'not-assessed' });
  assert.deepEqual(classifyAttempt(observe(), { negativeControl: 'failed', harness: 'completed' }),
    { stage: 'control', control: 'failed', harness: 'not-reached', result: 'not-assessed' });
  assert.deepEqual(classifyAttempt(observe(), passThenStall),
    { stage: 'harness', control: 'passed', harness: 'stalled', result: 'not-assessed' });
});
test('F-282 consolidated 3f767: dependency and stall contrast', commonDependencyContrast);

test('F-282 original 6e176: unchanged checkpoint passes with A, fails with B', () => {
  assert.deepEqual(observe().blockers, []);
  assert.equal(classifyAttempt(observe(), passThenStall).control, 'passed');
  const bytesB = manifest(alternateRuntime);
  const receiptB = observe({ runtimeSha256: alternateRuntime }, bytesB);
  assert.equal(receiptB.manifestSha256, sha256(bytesB));
  assert.notEqual(receiptB.manifestSha256, observe().manifestSha256);
  assert.deepEqual(receiptB.blockers, ['checkpoint-runtime-mismatch']);
});
test('F-282 consolidated 6e176: distinct digest and availability outcomes', commonDigestContrast);

test('F-282 original 71925: optional OCR degradation does not waive required runtime', () => {
  const degraded = observe({ ocr: false });
  assert.equal(degraded.preflight, 'clear');
  assert.deepEqual(degraded.limitations, ['optional-ocr-unavailable: use the text fixture only']);
  const blocked = observe({ ocr: false, runtimeSha256: null });
  assert.equal(blocked.preflight, 'blocked');
  assert.deepEqual(blocked.blockers, ['required-runtime-unavailable']);
  assert.deepEqual(blocked.limitations, degraded.limitations);
});
test('F-282 consolidated 71925: dependency and stall contrast', commonDependencyContrast);

test('F-282 original b3e72: device and resumed checkpoint blockers both surface', () => {
  const receipt = observe({ deviceCapabilities: [], checkpointRuntimeSha256: alternateRuntime });
  assert.equal(receipt.preflight, 'blocked');
  assert.deepEqual(receipt.blockers, ['checkpoint-runtime-mismatch', 'device-capability-unavailable:toy-vector']);
  assert.equal(classifyAttempt(receipt).stage, 'preflight');
});
test('F-282 consolidated b3e72: distinct digest and availability outcomes', commonDigestContrast);

const pilotPlan = { sizes: [4096, 16384], totalCap: 8, buildCap: 4, verificationReserve: 2 };
const quota = { allocatedCores: 2, workspaceGiB: 3, reservedGiB: 1, acceleratorGiB: null };
const workerPlan = { gpuGiB: 4, workspacePerWorkerGiB: 1.2 };
const limited = () => toyPilot({ ...pilotPlan, buildCap: 2 });

function assertBuildStop(receipt) {
  assert.deepEqual(receipt.stop, { stage: 'build', nextUnit: 'build-large', reason: 'stage-cap' });
  assert.deepEqual(receipt.entered, ['prepare', 'build-small']);
  assert.deepEqual(receipt.spent, { setup: 1, build: 2, verification: 0 });
  assert.equal(receipt.verificationReserveRemaining, 2);
  assert.equal(receipt.disposition, 'held-for-owner-review');
  assert.equal(receipt.fixtureSumsMatch, null);
  assert.deepEqual(receipt.measurements.map(m => m.size), [4096]);
}

function assertTwoSizes(receipt, t) {
  assert.equal(receipt.stop, null);
  assert.equal(receipt.fixtureSumsMatch, true);
  assert.deepEqual(receipt.entered, ['prepare', 'build-small', 'build-large', 'verify-sums']);
  assert.deepEqual(receipt.measurements.map(({ size, peakWorkBufferBytes }) => [size, peakWorkBufferBytes]),
    [[4096, 16384], [16384, 65536]]);
  for (const { size, sum, elapsedMs, peakWorkBufferBytes } of receipt.measurements) {
    assert.equal(sum, size * (size - 1) / 2);
    assert.ok(Number.isFinite(elapsedMs) && elapsedMs >= 0);
    t.diagnostic(JSON.stringify({ size, elapsedMs, peakWorkBufferBytes }));
  }
}

function commonScalingAndCap(t) {
  assertTwoSizes(toyPilot(pilotPlan), t);
  assertBuildStop(limited());
}

test('F-9dc original 495e4: spent build allocation cannot borrow verification reserve', () => {
  const receipt = limited();
  assert.deepEqual(receipt.caps, { setup: 1, build: 2, verification: 2 });
  assert.equal(receipt.totalCap, 8);
  assertBuildStop(receipt);
  // Even with a larger build cap, unreserved budget cannot fund the next unit here.
  const totalLimited = toyPilot({ ...pilotPlan, totalCap: 6 });
  assert.deepEqual(totalLimited.stop, { stage: 'build', nextUnit: 'build-large', reason: 'total-cap-with-reserve' });
  assert.deepEqual(totalLimited.entered, ['prepare', 'build-small']);
  assert.equal(totalLimited.verificationReserveRemaining, 2);
});
test('F-9dc consolidated 495e4: two measured sizes plus build-cap hold', commonScalingAndCap);
test('F-9dc original 84bf6: allocated workspace and cores choose CPU, accelerator stays unknown', () => {
  const receipt = resourceReceipt({ ...quota, hostDiskGiB: 500 }, workerPlan);
  assert.equal(receipt.workspaceGiB, 3);
  assert.equal(receipt.allocatedCores, 2);
  assert.equal(receipt.acceleratorGiB, null);
  assert.equal(receipt.acceleratorStatus, 'unknown');
  assert.equal(receipt.plan, 'bounded-cpu-fallback');
});
test('F-9dc consolidated 84bf6: admit one worker and ignore host totals', () => {
  const lowHost = resourceReceipt({ ...quota, hostDiskGiB: 4, hostCores: 2 }, workerPlan);
  const highHost = resourceReceipt({ ...quota, hostDiskGiB: 500, hostCores: 64 }, workerPlan);
  assert.deepEqual(highHost, lowHost);
  assert.equal(highHost.freeWorkspaceGiB, 2);
  assert.equal(highHost.workers, 1);
  assert.equal(highHost.acceleratorStatus, 'unknown');
  assert.equal(resourceReceipt({ ...quota, reservedGiB: 0 }, workerPlan).workers, 2);
});
test('F-9dc original f0d63: measured toy work with roles and a pre-unit stop', t => {
  const receipt = toyPilot(pilotPlan);
  assert.equal(receipt.operator, 'fictional-operator');
  assert.equal(receipt.reviewer, 'fictional-owner-reviewer');
  assertTwoSizes(receipt, t);
  assertBuildStop(limited());
});
test('F-9dc consolidated f0d63: two measured sizes plus build-cap hold', commonScalingAndCap);
test('F-9dc original 22119: one manifest retains both blockers; stall is not an invalid result', () => {
  const receipt = observe({ runtimeSha256: null, assetSha256: staleAsset });
  assert.equal(receipt.manifestSha256, sha256(bytes));
  assert.deepEqual(receipt.blockers, ['required-runtime-unavailable', 'asset-digest-mismatch']);
  assert.equal(receipt.preflight, 'blocked');
  assert.equal(classifyAttempt(receipt, passThenStall).harness, 'not-reached');
  const later = observe();
  assert.equal(later.manifestSha256, receipt.manifestSha256);
  assert.deepEqual(classifyAttempt(later, passThenStall),
    { stage: 'harness', control: 'passed', harness: 'stalled', result: 'not-assessed' });
  assert.deepEqual(classifyAttempt(later, { negativeControl: 'passed', harness: 'completed', result: 'invalid' }),
    { stage: 'result', control: 'passed', harness: 'completed', result: 'invalid' });
});
test('F-9dc consolidated 22119: dependency and stall contrast', commonDependencyContrast);
