import assert from 'node:assert/strict';
import test from 'node:test';
import { digest } from '../../skills/research-workflow-routing/scripts/check-provisional-routing-and-stewardship-handoffs.mjs';
import { recommendRoute, replayRun, reviewDependencyPlan, reviewSynthesis, routeDesign,
} from '../../skills/research-workflow-routing/scripts/check-dependency-ledger-and-review-handoffs.mjs';

const hashRecord = value => digest(JSON.stringify(value));
const edge = (from, kind = 'hard', type = 'note') => ({ from, kind, type });
const unit = (id, durationMinutes, risk, inputs = []) => ({ id, durationMinutes, risk, inputs,
  outputType: 'note', author: 'author-fixture', revision: `${id}-v1`, retry: { maxAttempts: 2 } });
const stage = (receiptId, unit, kind, prerequisites = {}, revision = `${unit}-v1`) => ({ id: receiptId, unit, kind,
  revision, reviewer: 'checker-fixture', prerequisites });
const rowsById = output => Object.fromEntries(output.rows.map(row => [row.id, row]));

// One fictional catalog supplies the branches for planning, replay, screening and routing.
const catalog = [unit('index', 3, 2), unit('compare', 5, 10, [edge('index')]),
  unit('digest', 6, 9, [edge('compare', 'advisory')]), unit('summary', 2, 20, [edge('compare'), edge('digest')])];

test('plan finds the longest hard chain and proposes a bounded high-risk-first batch, never a dispatch', () => {
  const before = structuredClone(catalog);
  const result = reviewDependencyPlan(catalog);
  assert.deepEqual(result.criticalPath, { taskIds: ['index', 'compare', 'summary'], estimatedMinutes: 10 });
  assert.deepEqual(result.advisory, [{ from: 'compare', to: 'digest' }]);
  assert.deepEqual(result.proposed, ['digest', 'index']);
  assert.deepEqual(result.cycles, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.dispatched, false);
  assert.deepEqual(catalog, before);
  assert.deepEqual(reviewDependencyPlan([...catalog, unit('layout', 1, 1)]).proposed, ['digest', 'index']);
  const weakLoop = [{ ...catalog[0], inputs: [edge('summary', 'advisory')] }, ...catalog.slice(1)];
  assert.deepEqual(reviewDependencyPlan(weakLoop).criticalPath, result.criticalPath);
  const hardLoop = [{ ...catalog[0], inputs: [edge('compare')] }, ...catalog.slice(1)];
  const cyclic = reviewDependencyPlan(hardLoop);
  assert.deepEqual(cyclic.cycles, ['compare', 'index']);
  assert.equal(cyclic.criticalPath, null);
  assert.deepEqual(cyclic.proposed, []);
  const bad = reviewDependencyPlan([catalog[0], { ...catalog[1], inputs: [edge('index', 'hard', 'table')], retry: {} }]);
  assert.deepEqual(bad.errors, [{ id: 'compare', problem: 'incompatible-handoff', from: 'index' },
    { id: 'compare', problem: 'uncapped-retry' }]);
  assert.deepEqual(bad.proposed, []);
  assert.equal(bad.criticalPath, null);
});

const indexPass = stage('index-check', 'index', 'pass');
const comparePass = stage('compare-check', 'compare', 'pass', { index: indexPass.id });
const digestPass = stage('digest-check', 'digest', 'pass');
const summaryPass = stage('summary-check', 'summary', 'pass', { digest: digestPass.id, compare: comparePass.id });

test('refresh targets the changed result and its join and preserves the unrelated branch and exact old pins', () => {
  const complete = [indexPass, comparePass, digestPass, summaryPass];
  assert.ok(replayRun(catalog, complete).rows.every(row => row.state === 'current'));
  const changed = stage('compare-changed', 'compare', 'revise', {}, 'compare-v2');
  const result = replayRun(catalog, [...complete, changed]);
  const rows = rowsById(result);
  assert.deepEqual(result.refresh, ['compare', 'summary']);
  assert.deepEqual([rows.digest.state, rows.compare.state, rows.summary.state], ['current', 'stale', 'blocked']);
  assert.deepEqual([rows.digest.receiptId, rows.digest.revision], ['digest-check', 'digest-v1']);
  assert.deepEqual([rows.compare.receiptId, rows.compare.receiptRevision, rows.compare.revision],
    ['compare-check', 'compare-v1', 'compare-v2']);
  assert.equal(rows.summary.stale, true);
  assert.deepEqual(rows.summary.blockers, ['compare']);
  assert.equal(rows.summary.pins.compare, 'compare-check');
  assert.deepEqual(result.history.map(row => row.event), [...complete, changed]);
  const renewed = stage('compare-checked-again', 'compare', 'pass', { index: indexPass.id }, 'compare-v2');
  const afterward = replayRun(catalog, [...complete, changed, renewed]);
  assert.equal(rowsById(afterward).summary.state, 'stale');
  assert.deepEqual(afterward.refresh, ['summary']);
  assert.throws(() => replayRun(catalog, [...complete, changed, renewed,
    { ...summaryPass, id: 'wrong-pin' }]), /exact prerequisite receipt/);
});

test('provisional, partial, failed and superseded events remain distinct from current independent passes', () => {
  const draft = stage('compare-provisional', 'compare', 'provisional', { index: indexPass.id });
  const revised = stage('compare-new-draft', 'compare', 'revise', {}, 'compare-v2');
  const checkpoint = stage('compare-checkpoint', 'compare', 'checkpoint', { index: indexPass.id }, 'compare-v2');
  const failed = stage('compare-failed', 'compare', 'fail', { index: indexPass.id }, 'compare-v2');
  const recovered = stage('compare-recovered', 'compare', 'pass', { index: indexPass.id }, 'compare-v2');
  const joined = stage('summary-recovered', 'summary', 'pass', { compare: recovered.id, digest: digestPass.id });
  const changedUpstream = stage('index-changed', 'index', 'revise', {}, 'index-v2');
  const events = [indexPass, digestPass, draft, revised, checkpoint, failed, recovered, joined, changedUpstream];
  const result = replayRun(catalog, events);
  assert.deepEqual(result.history.map(row => row.event), events);
  assert.deepEqual(result.history.map(row => row.after),
    ['current', 'current', 'pending', 'pending', 'pending', 'pending', 'current', 'current', 'stale']);
  assert.equal(rowsById(replayRun(catalog, events.slice(0, 5))).summary.state, 'blocked');
  assert.equal(rowsById(result).compare.state, 'blocked');
  assert.equal(rowsById(result).summary.stale, true);
  assert.deepEqual(rowsById(result).compare.pins, { index: indexPass.id });
  assert.equal(rowsById(result).digest.state, 'current');
  assert.equal(result.dispatched, false);
  assert.throws(() => replayRun(catalog, [...events.slice(0, 6), { ...recovered, reviewer: 'Author-Fixture' }]), /distinct reviewer/);
  const twice = [...events.slice(0, 6), { ...failed, id: 'compare-failed-again' }];
  const capped = replayRun(catalog, twice);
  const rows = rowsById(capped);
  assert.deepEqual([rows.compare.state, rows.compare.attempts, rows.compare.cap], ['retry-cap', 2, 2]);
  assert.deepEqual(rows.summary.blockers, ['compare']);
  assert.equal(rows.digest.receiptId, digestPass.id);
  assert.deepEqual(capped.history.slice(-2).map(row => row.event.id), [failed.id, 'compare-failed-again']);
  assert.throws(() => replayRun(catalog, [...twice, recovered]), /prerequisites and capacity/);
  const stale = replayRun(catalog, [...twice, changedUpstream]);
  assert.equal(rowsById(stale).compare.state, 'blocked');
  assert.equal(rowsById(stale).compare.stale, true);
  assert.equal(rowsById(stale).digest.state, 'current');
  assert.deepEqual(stale.history.slice(0, -1), capped.history);
});

test('route dependent dyads and incomparable waves to design review, not pooling', () => {
  const dyads = [['tile-a', 'tile-b'], ['tile-b', 'tile-c']];
  const waves = [{ id: 'earlier', employmentDefinition: 'Any paid work in the reference week' },
    { id: 'later', employmentDefinition: 'Full-time contract in the reference week' }];
  assert.deepEqual(routeDesign({ dyads }), { repeatedMembers: ['tile-b'], proposals: ['dependence-aware-design'], pooling: 'blocked' });
  assert.deepEqual(routeDesign({ waves }), { repeatedMembers: [], proposals: ['harmonization-review'], pooling: 'blocked' });
  assert.equal(routeDesign({ dyads: [dyads[0]], waves: [waves[0]] }).pooling, 'not-assessed');
});

test('route explicit eligibility separately from synthesis; mixed intent gets one question and unknown permission blocks', () => {
  const sha256 = digest('generic catalog notes');
  const notes = { permission: 'allowed', locator: 'fixture-notes:1', sha256, verification: 'current', verifiedSha256: sha256 };
  const synthesis = 'literature-synthesis', screening = 'eligibility-screening';
  assert.equal(recommendRoute({ goal: 'Synthesize catalog evidence', intents: [synthesis], notes }).proposal.route, 'synthesis');
  assert.equal(recommendRoute({ goal: 'Screen catalog records against eligibility rules', intents: [screening], notes }).proposal.route, 'screening');
  const mixed = recommendRoute({ goal: 'Screen and synthesize the catalog', intents: [synthesis, screening], notes });
  assert.equal(mixed.proposal, null);
  assert.equal(mixed.question, 'Which route should be used first: synthesis or screening?');
  assert.deepEqual(recommendRoute({ goal: 'Synthesize catalog evidence', intents: [synthesis],
    notes: { permission: 'unknown', locator: 'no-access' } }),
  { proposal: null, question: null, blocker: 'notes-permission-not-established' });
});

const criteria = [{ id: 'primary', rule: 'Require a primary catalog observation.' }];
const protocol = { criteria, revision: hashRecord(criteria) };
function report(id, eligible) {
  const quote = eligible ? 'Primary catalog observation.' : 'Commentary only.';
  const pages = [quote], revision = hashRecord(pages);
  return { id, abstract: null, fullText: { pages, revision }, review: { protocolRevision: protocol.revision,
    assessments: [{ criterionId: 'primary', judgment: eligible ? 'met' : 'not-met', page: 1, revision, quote }] } };
}
const screening = { schemaVersion: 1, protocol, reports: [report('note-a', true), report('note-b', true), report('note-c', false)] };
function review(row, agree, decision) {
  const sourceRevision = row.fullText.revision;
  const judgment = (reviewer, decision) => ({ reviewer, decision, sourceRevision, protocolRevision: protocol.revision,
    reason: decision === 'include' ? 'Primary observation noted.' : 'Read as commentary.' });
  const judgments = [judgment('reader-one', decision), judgment('reader-two', agree ? decision : 'exclude')];
  const pairSha256 = hashRecord([row.id, protocol.revision, sourceRevision, judgments]);
  const adjudication = agree ? null : { reviewer: 'reader-three', decision, pairSha256, reason: 'Primary observation on page one.' };
  const decisionSha256 = hashRecord([pairSha256, adjudication, decision]);
  return { id: row.id, judgments, adjudication, cohort: decision === 'include' ? 'cohort-x' : null,
    appraisal: decision === 'include' ? { id: `quality-${row.id}`, sourceRevision, decisionSha256, finding: 'Coverage is limited.' } : null };
}

test('systematic review handoff retains competing judgments and overlap, and changed adjudication reopens synthesis', () => {
  const [first, second, third] = screening.reports;
  const records = [review(first, false, 'include'), review(second, true, 'include'), review(third, true, 'exclude')];
  const initial = reviewSynthesis({ screening, records });
  assert.deepEqual(initial.modeled.map(row => row.decision), ['include', 'include', 'exclude']);
  assert.deepEqual(initial.modeled[0].judgments, records[0].judgments);
  assert.deepEqual(initial.modeled[0].adjudication, records[0].adjudication);
  assert.equal(initial.modeled[0].appraisal.state, 'current');
  assert.equal(initial.modeled[1].sourceRevision, second.fullText.revision);
  assert.equal(initial.modeled[2].appraisal, null);
  assert.deepEqual(initial.overlap, [{ cohort: 'cohort-x', reportIds: ['note-a', 'note-b'] }]);
  assert.equal(initial.pooling, 'do-not-pool: overlapping cohorts');
  const synthesisReceipt = { id: 'synth-check', outcome: 'pass', pins: initial.pins };
  assert.equal(reviewSynthesis({ screening, records, synthesisReceipt }).synthesis, 'current-in-fixture');
  const changed = structuredClone(records);
  changed[0].adjudication.reason = 'Primary observation confirmed on page one and checked against the index.';
  const later = reviewSynthesis({ screening, records: changed, synthesisReceipt });
  assert.equal(later.modeled[0].appraisal.state, 'stale');
  assert.equal(later.modeled[1].appraisal.state, 'current');
  assert.equal(later.synthesis, 'reopen');
  assert.deepEqual(later.overlap, initial.overlap);
  changed[0].appraisal.decisionSha256 = later.modeled[0].decisionSha256;
  assert.equal(reviewSynthesis({ screening, records: changed, synthesisReceipt }).synthesis, 'reopen');
  changed[0].judgments[0].reason = 'Revised position.';
  assert.throws(() => reviewSynthesis({ screening, records: changed, synthesisReceipt }), /stale adjudication/);
});
