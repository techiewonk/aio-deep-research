import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  assessCohortCloseout, digest, replayIntakeCues, replayPracticeForm, reviewIdeaStage, summarizeFrozenTask, summarizeSyntheticVariants,
} from '../../skills/research-pilot-readiness/scripts/check-workshop-pilot-replay.mjs';

const readinessPath = fileURLToPath(new URL('../../skills/research-pilot-readiness/scripts/check-readiness.mjs', import.meta.url));
const formCriterion = { id: 'resume-and-correct', criterion: 'Retain the draft and finish without repeating entry or redoing the page.' };
function practiceFormReceipt(config, result) {
  const pins = { fixtureSha256: digest(config), protocolSha256: digest(formCriterion) };
  const observation = { id: config.revision, checkId: formCriterion.id, ...pins,
    status: result.completed && !result.issues.length ? 'passed' : 'failed',
    detail: result.trace.map(({ outcome }) => outcome).join('; '), retestOf: null, retestReason: null };
  const record = { kind: 'pilot-dry-run', schemaVersion: 1,
    plan: { ...pins, requiredChecks: [formCriterion] }, observations: [observation] };
  const processResult = spawnSync(process.execPath, [readinessPath], { input: JSON.stringify(record), encoding: 'utf8' });
  assert.ifError(processResult.error);
  assert.equal(processResult.stderr, '');
  return { status: processResult.status, receipt: JSON.parse(processResult.stdout) };
}

function ideaFixture() {
  const asOf = '2029-06-30';
  const definitions = [
    { id: 'overlap', overlap: true },
    { id: 'held-up', access: 'blocked-in-fixture' },
    { id: 'negative', outcome: 'negative', sample: 12, power: 0.45 },
    { id: 'survivor', outcome: 'positive', sample: 36, power: 0.8 },
    { id: 'incomplete', outcome: 'incomplete' },
    { id: 'revised', staleReview: true, information: 3 },
    { id: 'feasible', information: 1 },
    { id: 'stale-input', outcome: 'positive', staleInput: true, information: 4 },
    { id: 'excluded', exclusion: 'Requested display cannot fit the fixed notice board dimensions.' },
  ];
  const claims = [];
  const candidates = definitions.map(({ id, overlap, access, outcome, sample = 14, power = 0.5, staleReview,
    staleInput, information = 0, exclusion = null }) => {
    const claimText = `Workshop sign-up layout proposal ${id}, revision ${staleReview ? 2 : 1}.`;
    // The neighboring checker pins raw claim text and passage bytes, not JSON-encoded strings.
    const revisionSha256 = rawSha(claimText);
    const passage = overlap ? 'The same card layout is used for workshop enrollment and assessed by first-choice accuracy.' :
      'The example evaluates printed reminder slips rather than sign-up cards.';
    const source = { id: `${id}-catalog`, publishedOn: '2029-05-12', locator: 'record 1, sentence 1',
      passage, revisionSha256: rawSha(passage) };
    const search = { id: `${id}-search`, from: '2029-05-01', through: '2029-05-31', completedOn: '2029-06-01',
      queries: [{ query: 'fictional workshop enrollment layouts', status: 'completed' }], exceptions: [] };
    claims.push({ id, text: claimText, revisionSha256, primaryReviewer: 'role-editor', gapCriterion: 'Test a distinct layout mechanism.',
      snapshots: [{ search, comparisons: [{ source, axes: { task: 'match', mechanism: overlap ? 'match' : 'different',
        evaluation: overlap ? 'match' : 'different' }, basis: overlap ? 'Same task, layout and accuracy measure.' :
        'Novelty warning: task overlaps; compare the mechanism and measure before differentiating.',
      datasetIds: [], meetsGapCriterion: false, corroborates: null }],
      secondReview: { reviewer: 'role-critic', claimId: id, reviewedOn: '2029-06-04', searchId: search.id,
        claimRevisionSha256: staleReview ? rawSha('Earlier workshop sign-up layout proposal.') : revisionSha256 } }] });
    const inputRevision = staleInput ? 'material-v2' : 'material-v1';
    return { id, ideaSha256: revisionSha256, inputRevision, objectiveExclusion: exclusion, access: access ?? 'held-in-fixture',
      pilot: outcome ? { id: `${id}-receipt`, ideaSha256: revisionSha256, inputRevision: 'material-v1', metric: 'target-first-choice',
        population: 'practice records', sample, plannedPower: power, outcome } : null,
      probe: { information, question: 'Is action ambiguity due to label or placement?', rationale: staleInput ?
        'Vary only the label on the revised material, distinguishing label and placement explanations in one slot.' :
        'Check a baseline layout; it narrows fewer explanations than the revised material probe.' } };
  });
  return { novelty: { asOf, claims }, candidates, slots: 1 };
}

const rawSha = value => createHash('sha256').update(value).digest('hex');

test('shared workshop pilot fixture preserves local failures and withholds real-world decisions', () => {
  const before = { revision: 'practice-v1', repeatEntry: true, preserveOnTimeout: false, correctInPlace: false };
  const after = { revision: 'practice-v2', repeatEntry: false, preserveOnTimeout: true, correctInPlace: true };
  const baseline = replayPracticeForm(before);
  const retest = replayPracticeForm(after);
  assert.deepEqual(baseline.issues, ['repeated-age-band', 'correction-requires-restart', 'timeout-loses-input']);
  assert.deepEqual(baseline.afterResume, {});
  assert.deepEqual(baseline.trace.slice(-3).map(row => row.outcome), ['restart-required', 'draft-lost', 'recovery-failed-in-model']);
  assert.deepEqual(retest.afterResume, { ageBand: 'practice-band', code: 'INVALID' });
  assert.deepEqual(retest.issues, []);
  assert.equal(retest.completed, true);
  assert.equal(retest.actualObservation, 'open');
  const failed = practiceFormReceipt(before, baseline);
  const fresh = practiceFormReceipt(after, retest);
  assert.equal(failed.status, 1);
  assert.equal(failed.receipt.blockers[0].reason, 'failed');
  assert.equal(fresh.status, 0);
  assert.equal(fresh.receipt.status, 'declared-checks-passed');
  assert.notEqual(failed.receipt.plan.fixtureSha256, fresh.receipt.plan.fixtureSha256);

  const task = { task: 'You would like to join a workshop. Show where you would start.', revision: 'intake-v1',
    target: { left: 20, right: 80, top: 10, bottom: 50 }, hesitateAtMs: 3000, windowMs: 8000 };
  const frozen = digest(task);
  const clicks = { taskSha256: frozen, trials: [
    { id: 'pointer-a', observedMs: 900, click: { x: 20, y: 10, atMs: 900 } },
    { id: 'pointer-b', observedMs: 3000, click: { x: 80, y: 40, atMs: 3000 } },
    { id: 'pointer-c', observedMs: 8000, click: null },
  ] };
  const notes = replayIntakeCues({ revision: task.revision, tabOrder: ['help', 'start'],
    heading: { appearance: 'link', activates: false }, action: { appearance: 'plain', focusedAppearance: 'plain', activates: true } });
  assert.deepEqual(replayIntakeCues({ revision: 'intake-v2', tabOrder: ['help', 'start'],
    heading: { appearance: 'plain', activates: false }, action: { appearance: 'plain', focusedAppearance: 'outlined', activates: true } }), []);
  const clickReport = summarizeFrozenTask(task, frozen, clicks, notes);
  assert.deepEqual(clickReport.totals, { hit: 1, miss: 1, 'non-click': 1, hesitatedBeforeClick: 1 });
  assert.deepEqual(clickReport.trials.map(row => row.hesitated), [false, true, null]);
  assert.deepEqual(clickReport.notes.map(row => row.classification), ['modeled-completion-blocker', 'minor-expert-observation']);
  assert.deepEqual(clickReport.notes[1].steps, notes[1].steps);
  assert.equal(clickReport.actualObservation, 'open');
  assert.throws(() => summarizeFrozenTask({ ...task, hesitateAtMs: 3300 }, frozen, clicks, notes), /frozen/);
  assert.throws(() => summarizeFrozenTask(task, frozen, { ...clicks, trials: [{ ...clicks.trials[2], observedMs: 7999 }] }, notes), /full observation/);

  const ideas = reviewIdeaStage(ideaFixture());
  const row = id => ideas.rows.find(item => item.id === id);
  assert.deepEqual(['overlap', 'held-up', 'negative', 'excluded'].map(id => row(id).disposition),
    ['near-duplicate', 'access-blocked', 'negative-pilot', 'objective-exclusion']);
  assert.equal(row('incomplete').disposition, 'provisional');
  assert.equal(row('revised').pilotState, 'unpiloted');
  assert.equal(row('revised').differentiation, 'not-established');
  assert.equal(row('revised').critique[0].review.status, 'stale');
  assert.match(row('negative').critique[0].findings[0].basis, /Novelty warning/);
  assert.deepEqual(ideas.comparable, [{ ids: ['negative', 'survivor'], status: 'noncomparable', differences: ['sample', 'plannedPower'] }]);
  assert.deepEqual(ideas.boundedEvidence, ['survivor']);
  assert.deepEqual(ideas.verifiedRanking, []);
  assert.equal(ideas.pastPilotRanking, 'not-produced');
  assert.equal(ideas.actualAccess, 'open');
  assert.equal(row('stale-input').pilot.inputRevision, 'material-v1');
  assert.equal(row('stale-input').pilotState, 'stale');
  assert.deepEqual(ideas.budget, { slots: 1, selected: ['stale-input'], deferred: [
    { id: 'revised', reason: 'budget-not-run' }, { id: 'feasible', reason: 'budget-not-run' },
  ] });
  assert.deepEqual(ideas.proposals, [{ id: 'stale-input', ideaSha256: row('stale-input').ideaSha256,
    inputRevision: 'material-v2', probe: row('stale-input').probe, state: 'proposed-only', experimentContract: 'not-cleared' }]);
  assert.ok(row('stale-input').probe.information > row('revised').probe.information);
  assert.match(ideas.proposals[0].probe.rationale, /distinguishing label and placement/);

  const simulation = { taskId: 'workshop-intake', itemIds: ['location', 'session'], variants: [
    { id: 'card', provenance: 'synthetic', answers: { location: 'Room A', session: null } },
    { id: 'list', provenance: 'synthetic', answers: { location: 'Room A', session: null } },
  ] };
  assert.deepEqual(summarizeSyntheticVariants(simulation), { taskId: 'workshop-intake', coverage: [
    { id: 'card', answered: 1, expected: 2, missing: ['session'] },
    { id: 'list', answered: 1, expected: 2, missing: ['session'] },
  ], participantSampleAdded: 0, evidenceSynthesisAdded: 0, scope: 'simulation-coverage-only' });
  assert.throws(() => summarizeSyntheticVariants({ ...simulation, variants: [simulation.variants[0],
    { ...simulation.variants[1], provenance: 'participant' }] }), /synthetic variant/);

  const revision = 'cohort-v1';
  const plan = { revision, minCompleters: 10, maxLosses: 2, maxOpenBlockers: 0, requiredRoles: ['scheduler', 'auditor'] };
  const recruits = Array.from({ length: 12 }, (_, i) => ({ id: `fixture-${i + 1}`,
    role: i === 11 ? 'auditor' : 'scheduler', status: i < 8 ? 'complete' : 'lost' }));
  const feedback = [
    { id: 'directory', date: '2029-06-02', topic: 'search', note: 'Cannot locate the workshop by alternate name.', severity: 'blocker',
      state: 'open', nextAction: 'Replay alternate-name lookup before extension review.', conflictsWith: null },
    { id: 'positive', date: '2029-06-03', topic: 'search', note: 'Exact workshop name worked.', severity: 'minor',
      state: 'resolved', nextAction: 'Preserve the positive report without closing alternate-name lookup.', conflictsWith: 'directory' },
    { id: 'report', date: '2029-06-04', topic: 'summary', note: 'Summary omits the workshop identifier.', severity: 'blocker',
      state: 'open', nextAction: 'Recheck the identifier and fill the auditor role.', conflictsWith: null },
  ];
  const cohort = assessCohortCloseout({ revision, built: true, plan, recruits, feedback });
  assert.deepEqual([cohort.recruited, cohort.completed, cohort.losses], [12, 8, 4]);
  assert.deepEqual(cohort.unfilledRoles, ['auditor']);
  assert.deepEqual(cohort.blockers, ['directory', 'report']);
  assert.deepEqual(cohort.failures, ['minimum-completers', 'loss-ceiling', 'required-role-coverage', 'open-blocker-ceiling']);
  assert.deepEqual(cohort.feedback, feedback);
  assert.equal(cohort.recommendation, 'extend');
  assert.equal(cohort.built, true);
  assert.deepEqual([cohort.notice.state, cohort.notice.sent, cohort.graduation.state, cohort.graduation.performed],
    ['pending-scoped-human-approval', false, 'pending-scoped-human-approval', false]);
});
