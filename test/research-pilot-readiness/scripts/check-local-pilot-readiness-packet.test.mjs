import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewPilotReadiness, ideaLedger, accessibilityReceipt, practiceGate, hardwareReceipt } from
  '../../../skills/research-pilot-readiness/scripts/check-local-pilot-readiness-packet.mjs';

const candidate = (id, extra = {}) => ({ id, task: 'task-a', hypothesis: 'fewer-omissions', revision: 'form-v1',
  protocol: 'plan-v1', source: `idea-${id}`, priorScore: 6, nextTest: 'compare-fixed-sample',
  nearest: { finding: 'distinguished', source: `nearest-${id}` },
  input: { status: 'available-in-record', source: `inventory-${id}` }, ...extra });
const pilot = (candidate, outcome, deviation = null) => ({ id: `run-${candidate}`, candidate, task: 'task-a',
  hypothesis: 'fewer-omissions', revision: 'form-v1', protocol: 'plan-v1', source: `log-${candidate}`, outcome, deviation });
const critique = (candidate, reviewer, finding) => ({ id: `critique-${candidate}-${reviewer}`, candidate,
  reviewer, finding, task: 'task-a', hypothesis: 'fewer-omissions', revision: 'form-v1', source: `note-${candidate}-${reviewer}` });
const run = (id, extra = {}) => ({ id, revision: 'card-v2', stratum: 'standard', batch: `batch-${id}`,
  source: `tally-${id}`, n: 30, beforeMinutes: 20, afterMinutes: 16, beforeOmissions: 2, afterOmissions: 2, ...extra });
const runtimeSha256 = '1'.repeat(64), assetSha256 = '2'.repeat(64), wrongSha256 = '3'.repeat(64);
const executionControl = { runtimeSha256, assetSha256, checkpointRuntimeSha256: runtimeSha256,
  evidencePathAccess: true, ocr: true, deviceCapabilities: [] };
const session = (id, mode, build, attempts) => ({ id, mode, build, attempts,
  consentRef: `fictional-consent-${id}`, accommodations: mode === 'screen-reader' ? ['audio-format'] : [] });
const attempt = (task, status, issue, source) => ({ task, status, issue, source });

const fixture = {
  ideas: {
    candidates: [candidate('duplicate', { nearest: { finding: 'near-duplicate', source: 'work-v4' } }),
      candidate('unavailable', { input: { status: 'unavailable-in-record', source: 'no-physical-copy' } }),
      candidate('negative'), candidate('skipped'), candidate('small-null'), candidate('deviation'), candidate('clean'),
      candidate('revised', { revises: 'negative', task: 'task-b', revision: 'form-v2', nextTest: 'test-task-b' })],
    pilots: [pilot('negative', 'adequate-negative'), pilot('skipped', 'skipped'), pilot('small-null', 'underpowered-null'),
      pilot('deviation', 'adequate-positive', 'changed-sample'), pilot('clean', 'adequate-positive')],
    critiques: [critique('negative', 'reviewer-a', 'objects'), critique('deviation', 'reviewer-a', 'objects'),
      critique('deviation', 'reviewer-b', 'supports')],
  },
  adoption: {
    proposal: { revision: 'card-v2', stratum: 'standard', widerStrata: ['small-group', 'adjacent'], minSize: 20, rollback: 'card-v1' },
    runs: [run('initial'), run('rerun'), run('small', { stratum: 'small-group', n: 5, beforeOmissions: 0, afterOmissions: 2 }),
      run('other-revision', { revision: 'card-v3', afterMinutes: 22, afterOmissions: 4 }),
      run('adjacent', { stratum: 'adjacent', afterOmissions: 5 })],
    holdouts: [run('reused', { batch: 'batch-initial' }), run('wrong-holdout', { revision: 'card-v3', stratum: 'adjacent' })],
  },
  starter: {
    claim: { id: 'exercise-claim', revision: 'exercise-v2', status: 'verified-in-fixture' },
    ledger: { id: 'results-ledger', claim: 'exercise-claim', revision: 'exercise-v2' },
    traces: [{ id: 'found-value', installed: true, claim: 'exercise-claim', revision: 'exercise-v2', ledger: 'results-ledger' },
      { id: 'install-only', installed: true, blocker: 'Setup complete; no results-ledger location was shown.' }],
  },
  environment: {
    required: ['TOY_REGION', 'TOY_PROFILE'], optional: ['TOY_LABEL'], rotationReported: true,
    supplied: { TOY_REGION: 'dummy-region-value', get TOY_MARKER() { throw new Error('Value must never be read.'); } },
  },
  resources: {
    host: { cores: 32, memoryGiB: 64 }, allocation: { allocatedCores: 2, workspaceGiB: 3, reservedGiB: 1, acceleratorGiB: null },
    requirements: { workspacePerWorkerGiB: 1.2, gpuGiB: 1 },
  },
  execution: {
    manifest: { dependencies: { analysisRuntime: { required: true, sha256: runtimeSha256 }, ocr: { required: false } },
      assetSha256, resume: true, requiredCapabilities: [] },
    attempts: [{ id: 'clear', observed: executionControl },
      { id: 'checkpoint-mismatch', observed: { ...executionControl, checkpointRuntimeSha256: wrongSha256 } },
      { id: 'digest-mismatch', observed: { ...executionControl, assetSha256: wrongSha256 } },
      { id: 'unavailable-input', observed: { ...executionControl, assetSha256: null } }],
  },
  hardware: {
    schematic: { revision: 'schematic-v2', source: 'schematic-register', entries: [
      { terminal: 'terminal-a', net: 'channel-a' }, { terminal: 'terminal-b', net: 'channel-b' }] },
    board: { revision: 'board-v2', source: 'board-register', entries: [
      { terminal: 'terminal-a', net: 'channel-b' }, { terminal: 'terminal-b', net: 'channel-b' }] },
    exportRecord: { revision: 'export-v1', source: 'export-register', schematicRevision: 'schematic-v2', boardRevision: 'board-v1' },
  },
  accessibility: {
    baseline: 'survey-v1', revised: 'survey-v2', modes: [{ id: 'keyboard' }, { id: 'screen-reader' }],
    tasks: [{ id: 'submit' }, { id: 'read-intro' }], issues: [
      { id: 'navigation', task: 'submit', impact: 3, source: 'navigation-note', changedOn: 'survey-v2' },
      { id: 'wording', task: 'read-intro', impact: 1, source: 'wording-note', changedOn: null }],
    sessions: [session('baseline-keyboard', 'keyboard', 'survey-v1', [
      attempt('submit', 'blocked', 'navigation', 'keyboard-submit'), attempt('read-intro', 'pass', 'wording', 'keyboard-intro')]),
    session('baseline-reader', 'screen-reader', 'survey-v1', [attempt('submit', 'blocked', 'navigation', 'reader-submit')]),
    session('retest-keyboard', 'keyboard', 'survey-v2', [attempt('submit', 'pass', null, 'keyboard-retest')])],
  },
};

test('grouped pilot-readiness evidence distinguishes local dispositions without granting clearance', () => {
  const receipt = reviewPilotReadiness(fixture);
  const idea = name => receipt.ideas.ranked.find(r => r.candidate.id === name);
  assert.equal(idea('duplicate').disposition, 'novelty-objection');
  assert.equal(idea('unavailable').disposition, 'objective-exclusion');
  assert.equal(idea('negative').disposition, 'informative-negative');
  assert.deepEqual(receipt.ideas.ranked.filter(r => r.score !== r.candidate.priorScore).map(r => r.candidate.id), ['negative']);
  assert.equal(idea('skipped').pilots[0].outcome, 'skipped');
  assert.equal(idea('small-null').pilots[0].outcome, 'underpowered-null');
  assert.equal(idea('negative').pilots[0].outcome, 'adequate-negative');
  assert.equal(idea('revised').taskChanged, true);
  assert.equal(idea('revised').needsNewTest, true);
  assert.equal(idea('revised').candidate.nextTest, 'test-task-b');
  assert.equal(idea('revised').inheritedContext.pilots[0].task, 'task-a');
  assert.equal(idea('revised').inheritedContext.pilots[0].outcome, 'adequate-negative');
  assert.equal(idea('revised').inheritedContext.critiques[0].source, 'note-negative-reviewer-a');
  assert.deepEqual(receipt.ideas.verifiedRank, ['clean']);
  assert.equal(idea('deviation').candidate.priorScore, idea('clean').candidate.priorScore);
  assert.deepEqual(idea('deviation').findings, ['protocol-deviation', 'conflicting-critique']);
  assert.equal(idea('deviation').pilots[0].source, 'log-deviation');
  assert.deepEqual(idea('deviation').critiques.map(c => c.source), ['note-deviation-reviewer-a', 'note-deviation-reviewer-b']);
  assert.equal(receipt.ideas.handoff.disposition, 'conditional');
  assert.equal(receipt.ideas.handoff.selected, null);
  assert.equal(receipt.ideas.authority, 'open');
  const staleTaskResult = ideaLedger({ ...fixture.ideas, pilots: [...fixture.ideas.pilots,
    { ...pilot('revised', 'adequate-positive'), revision: 'form-v2' }] }).ranked.find(r => r.candidate.id === 'revised');
  assert.equal(staleTaskResult.pilots[0].comparable, false);
  assert.equal(staleTaskResult.verified, false);
  assert.equal(staleTaskResult.needsNewTest, true);

  assert.equal(receipt.adoption.disposition, 'bounded-trial-only');
  assert.deepEqual(receipt.adoption.applicability, { revision: 'card-v2', stratum: 'standard', rollback: 'card-v1' });
  assert.deepEqual(receipt.adoption.observed.filter(r => r.speedGain && r.stratum === 'standard').map(r => r.id), ['initial', 'rerun']);
  assert.deepEqual(receipt.adoption.counterexamples, ['small', 'other-revision', 'adjacent']);
  assert.deepEqual(receipt.adoption.outOfScope.map(r => [r.id, r.revision, r.deterioration]), [
    ['small', 'card-v2', true], ['other-revision', 'card-v3', true], ['adjacent', 'card-v2', true],
  ]);
  assert.deepEqual(receipt.adoption.holdoutRequired, ['standard', 'small-group', 'adjacent']);
  assert.equal(receipt.adoption.holdouts[0].independentBatch, false);
  const [initial, rerun] = fixture.adoption.runs;
  assert.equal(practiceGate({ ...fixture.adoption, runs: [initial, { ...rerun, batch: initial.batch }] }).disposition, 'hold');

  assert.deepEqual(receipt.starter, { hostInvocation: 'not assessed', humanOutcome: 'open', traces: [
    { id: 'found-value', reached: true, blocker: null },
    { id: 'install-only', reached: false, blocker: 'Setup complete; no results-ledger location was shown.' },
  ] });
  assert.deepEqual(receipt.environment, { absent: ['TOY_PROFILE'], undeclared: ['TOY_MARKER'], rotation: 'reported-unverified', disclosure: 'open' });
  assert.doesNotMatch(JSON.stringify(receipt), /dummy-region-value/);
  assert.equal(receipt.resources.workers, 1);
  assert.equal(receipt.resources.freeWorkspaceGiB, 2);
  assert.equal(receipt.resources.acceleratorStatus, 'unknown');
  assert.deepEqual(receipt.execution.map(r => [r.id, r.preflight, r.blockers]), [
    ['clear', 'clear', []], ['checkpoint-mismatch', 'blocked', ['checkpoint-runtime-mismatch']],
    ['digest-mismatch', 'blocked', ['asset-digest-mismatch']], ['unavailable-input', 'blocked', ['input-unavailable']],
  ]);
  assert.equal(new Set(receipt.execution.map(r => r.manifestSha256)).size, 1);
  assert.deepEqual(receipt.hardware.mismatches, [{ terminal: 'terminal-a', schematic: 'channel-a', board: 'channel-b' }]);
  assert.equal(receipt.hardware.staleExport, true);
  assert.equal(receipt.hardware.disposition, 'withhold-readiness');
  assert.equal(receipt.hardware.nativeVerification, 'open');
  const { schematic, board, exportRecord } = fixture.hardware;
  const withoutStaleness = hardwareReceipt({ schematic, board, exportRecord: { ...exportRecord, boardRevision: board.revision } });
  assert.equal(withoutStaleness.staleExport, false);
  assert.equal(withoutStaleness.disposition, 'withhold-readiness');
  const withoutMismatch = hardwareReceipt({ schematic, board: { ...board, entries: schematic.entries }, exportRecord });
  assert.deepEqual(withoutMismatch.mismatches, []);
  assert.equal(withoutMismatch.disposition, 'withhold-readiness');

  const { matrix, issues, sessions } = receipt.accessibility;
  assert.deepEqual(issues.map(i => [i.id, i.recurrence, i.fixtureDisposition]), [['navigation', 2, 'open'], ['wording', 1, 'open']]);
  assert.deepEqual(matrix.filter(r => r.build === 'survey-v1').map(r => [r.task, r.mode, r.status]), [
    ['submit', 'keyboard', 'blocked'], ['submit', 'screen-reader', 'blocked'],
    ['read-intro', 'keyboard', 'pass'], ['read-intro', 'screen-reader', 'untested'],
  ]);
  assert.deepEqual(matrix.filter(r => r.build === 'survey-v2' && r.status !== 'untested').map(r => [r.task, r.mode, r.status]),
    [['submit', 'keyboard', 'pass']]);
  assert.equal(sessions[1].consentRef, 'fictional-consent-baseline-reader');
  assert.deepEqual(sessions[1].accommodations, ['audio-format']);
  const withExactRetest = accessibilityReceipt({ ...fixture.accessibility, sessions: [...fixture.accessibility.sessions,
    session('retest-reader', 'screen-reader', 'survey-v2', [attempt('submit', 'pass', null, 'reader-retest')])] });
  assert.deepEqual(withExactRetest.issues.map(i => [i.id, i.fixtureDisposition, i.observedDisposition]), [
    ['navigation', 'retest-passed-in-fixture', 'open'], ['wording', 'open', 'open'],
  ]);
  assert.equal(withExactRetest.humanOrBrowserVerification, 'open');
});
