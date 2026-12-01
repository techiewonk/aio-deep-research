import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { reviewIntegrity, reviewObjective, reviewComparability, comparePlans, chronologyInput, reviewPreflight, reviewHandoff }
  from '../../../skills/research-protocol-review/scripts/check-preflight-handoff.mjs';

const asset = new URL('../../../skills/research-protocol-review/assets/integrity-and-proposal-preflight-fixture.md', import.meta.url);
const chronologyChecker = fileURLToPath(new URL('../../../skills/research-preregistration/scripts/check-chronology.mjs', import.meta.url));
const sha = row => createHash('sha256').update(JSON.stringify(row)).digest('hex');
const find = (findings, id) => findings.find(row => row.id === id);

test('grouped protocol desk review preserves evidence, blocks unsupported handoffs and confers no authority', () => {
  const fixture = JSON.parse(readFileSync(asset, 'utf8').match(/^```json protocol-review-4-v1\r?\n([\s\S]*?)^```$/m)[1]);
  const { integrity, objective, comparability, comparison, preflight, handoff } = fixture;

  const routed = reviewIntegrity(integrity);
  assert.deepEqual(Object.keys(routed), ['findings']);
  assert.deepEqual(routed.findings.map(({ id, owner, status }) => [id, owner, status]), [
    ['consent-scope', 'consent steward', 'open'], ['coder-disagreement', 'coding lead', 'open'],
    ['selective-exclusions', 'analysis lead', 'open'],
  ]);
  assert.deepEqual(routed.findings.map(row => row.evidence.map(({ path, value, sha256 }) => [path, value, sha256])), [
    [['/state', integrity.consent.state, sha(integrity.consent)], ['/note', integrity.consent.note, sha(integrity.consent)]],
    [['/item', integrity.coding.item, sha(integrity.coding)], ...integrity.coding.judgments.map((value, i) => [`/judgments/${i}`, value, sha(integrity.coding)])],
    [['/rule', integrity.exclusions.rule, sha(integrity.exclusions)], ['/rows/0', integrity.exclusions.rows[0], sha(integrity.exclusions)]],
  ]);

  const crosswalk = reviewObjective(objective);
  assert.deepEqual(crosswalk.findings.map(row => row.id), ['endpoint-objective-mismatch', 'missing-progression-rule']);
  const [mismatch, missingRule] = crosswalk.findings;
  assert.deepEqual(mismatch.evidence.map(({ path, value }) => [path, value]), [
    ['/endpointKind', 'safety'], ['/stage', 'early'], ['/objective', 'Early safety objective'], ['/endpoint', objective.protocol.endpoint],
  ]);
  assert.deepEqual(missingRule.evidence, [{ id: objective.protocol.id, revision: '2', sha256: sha(objective.protocol), path: '/progressionRule', value: null }]);
  assert.equal(crosswalk.progression, 'undecided');
  const filled = structuredClone(objective);
  filled.protocol.endpoint.kind = 'safety';
  filled.protocol.progressionRule = 'See fictional decision card.';
  assert.deepEqual(reviewObjective(filled), { findings: [], progression: 'undecided' });

  const comparable = reviewComparability(comparability);
  const pairs = list => list.map(row => row.map(({ path, value }) => [path, value]));
  assert.equal(comparable.summary.comparison, 'held');
  assert.deepEqual(pairs(comparable.summary.findings), [
    [['/coordinateRelease', 'map-A'], ['/coordinateRelease', 'map-B']], [['/coverage', 'partial']],
  ]);
  assert.deepEqual(comparable.summary.sharedSignal.map(row => row.value), ['marker 7', 'marker 7']);
  assert.equal(comparable.summary.causalMediation, 'not-established');
  assert.deepEqual(pairs(comparable.report.findings), [[['/dictionary', 'event-index-A'], ['/dictionary', 'event-index-B']]]);
  assert.deepEqual(pairs(comparable.report.counts), [[['/raw', 48], ['/deduplicated', 43]], [['/raw', 37], ['/deduplicated', 29]]]);
  assert.equal(comparable.report.pooling, 'blocked');
  assert.equal(comparable.report.interpretation, 'signals-only');
  assert.equal(comparable.report.incidenceWording, 'withheld');
  const otherDenominator = structuredClone(comparability);
  otherDenominator.reports[1].dictionary = otherDenominator.reports[0].dictionary;
  otherDenominator.reports[1].denominator = 'eligible reports';
  const denominatorReview = reviewComparability(otherDenominator).report;
  assert.deepEqual(pairs(denominatorReview.findings), [[['/denominator', 'reports received'], ['/denominator', 'eligible reports']]]);
  assert.equal(denominatorReview.pooling, 'blocked');
  assert.equal(denominatorReview.incidenceWording, 'withheld');

  const frozenPlans = comparePlans(comparison);
  assert.deepEqual(frozenPlans.plans.map(row => row.sha256), comparison.plans.map(sha));
  assert.equal(frozenPlans.findings.length, 1);
  assert.equal(frozenPlans.findings[0].id, 'missing-leakage-control');
  assert.deepEqual(frozenPlans.findings[0].evidence.map(({ id, path, value }) => [id, path, value]), [
    ['plan-rubric', '/leakage', comparison.rubric.leakage], ['plan-B', '/methods/splitGuard', null],
  ]);
  assert.deepEqual(frozenPlans.dissent, comparison.dissent);
  assert.deepEqual(frozenPlans.recordedRevisions, comparison.revisions);
  assert.equal(frozenPlans.revisions, 'stopped-at-cap');
  assert.equal(frozenPlans.permission, 'not-granted');
  assert.throws(() => comparePlans({ ...comparison, revisions: [...comparison.revisions, { number: 2 }] }), /history or cap/);

  const input = JSON.stringify(chronologyInput(preflight));
  const chronology = spawnSync(process.execPath, [chronologyChecker], { input, encoding: 'utf8', timeout: 5000 });
  assert.equal(chronology.status, 0, chronology.stderr || String(chronology.error ?? ''));
  const receipt = JSON.parse(chronology.stdout);
  assert.deepEqual(receipt.decisions.map(({ timing, disposition }) => [timing, disposition]), [
    ['post-access', 'exploratory-only'], ['post-access', 'exploratory-only'],
  ]);
  const readiness = reviewPreflight(preflight, receipt);
  assert.deepEqual(readiness.findings.map(row => row.id), ['late-registration', 'power-unit-mismatch',
    'missing-multiplicity-rule', 'missing-attrition-rule', 'missing-registered-primary', 'undefined-secondary-family']);
  assert.deepEqual(find(readiness.findings, 'power-unit-mismatch').evidence.map(row => row.value), [8, 'cluster', 'individual']);
  assert.deepEqual(find(readiness.findings, 'missing-registered-primary').evidence.map(({ revision, path, value }) => [revision, path, value]),
    [['reg-1', '/outcomes/1', preflight.registry.outcomes[1]], ['pap-7', '/primaryOutcomes', ['accuracy']]]);
  assert.deepEqual(find(readiness.findings, 'undefined-secondary-family').evidence.map(row => row.value), preflight.pap.secondaryTests);
  assert.deepEqual([readiness.registry.sha256, readiness.pap.sha256], [sha(preflight.registry), sha(preflight.pap)]);
  assert.equal(readiness.readiness, 'withheld');
  assert.equal(readiness.accessVerified, false);
  assert.throws(() => reviewPreflight({ ...preflight, outcomeAccessAt: 'unknown' }, receipt), /does not match/);

  const candidate = structuredClone(handoff.prior);
  candidate.revision = '8';
  candidate.methods.description = 'Compare a single queue using matched reporting blocks.';
  delete candidate.claims[0].baseline;
  delete candidate.stop;
  const revised = reviewHandoff({ ...handoff, candidate });
  assert.equal(revised.approvedProblemSha256, sha(handoff.prior.problem));
  assert.equal(revised.problemSha256, revised.approvedProblemSha256);
  assert.deepEqual(revised.decisions.map(({ subject, decision, applicability }) => [subject, decision, applicability]), [
    ['problem', 'approved', 'retained'], ['framework', 'approved', 'retained'], ['methods', 'approved-with-condition', 'stale'],
  ]);
  assert.equal(revised.decisions[2].condition, handoff.reviews[2].condition);
  assert.deepEqual(revised.decisions[2].checks, ['match snapshots', 'verify comparator']);
  assert.equal(revised.decisions[2].appliesTo.sha256, sha(handoff.prior));
  assert.equal(revised.claims[0].disposition, 'open-missing-baseline');
  assert.equal(revised.claims[0].missingComparison, 'unmodified queue');
  assert.ok(revised.blockers.includes('missing-stop-condition'));
  assert.equal(revised.handoff, 'withheld');
  assert.deepEqual(revised.planned.map(row => [row.id, row.claimId]), [['trial-main', 'Q-1'], ['trial-count', 'Q-2']]);
  assert.deepEqual(revised.deferred.map(row => [row.id, row.claimId]), [['trial-time', 'Q-3']]);
  assert.deepEqual(revised.claims.map(row => row.id), ['Q-1', 'Q-2', 'Q-3']);
  assert.equal(revised.claims[2].disposition, 'unsupported-by-planned-evidence');
  assert.equal(revised.permission, 'not-granted');

  const simpler = structuredClone(candidate);
  simpler.claims[0].baseline = handoff.prior.claims[0].baseline;
  const proposed = { ...simpler, problem: handoff.alternatives[0].proposal };
  const shifted = reviewHandoff({ ...handoff, candidate: proposed });
  assert.deepEqual(shifted.drift.map(row => row.id), ['problem-drift']);
  assert.equal(shifted.drift[0].evidence[1].value, handoff.alternatives[0].proposal);
  assert.equal(shifted.alternatives[0].decision, 'rejected');
  const retained = reviewHandoff({ ...handoff, candidate: simpler, alternatives: shifted.alternatives });
  assert.equal(retained.problemSha256, revised.approvedProblemSha256);
  assert.deepEqual(retained.alternatives, handoff.alternatives);
  assert.equal(retained.claims[0].disposition, 'planned-only');
  assert.equal(retained.claims[0].requirement.value.minimumTest, retained.planned[0].test);
  assert.deepEqual(retained.claims[0].plannedRunIds, ['trial-main']);
  assert.equal(retained.claims[0].qualifyingRunId, 'trial-main');

  const proxy = structuredClone(candidate);
  proxy.outcome = 'opening screen visits';
  proxy.methods.components.push({ id: 'dashboard-stage' });
  const drift = reviewHandoff({ ...handoff, candidate: proxy });
  assert.deepEqual(drift.drift.map(row => row.id), ['outcome-proxy-drift']);
  assert.deepEqual(drift.drift[0].evidence.map(({ path, value }) => [path, value]),
    [['/outcome', handoff.prior.outcome], ['/outcome', proxy.outcome]]);
  assert.equal(drift.rationale[0].path, '/methods/components/1');
  assert.ok(drift.blockers.includes('unresolved-component-rationale'));
  assert.deepEqual(drift.alternatives, handoff.alternatives);

  const priorTwo = { ...handoff.prior, claims: handoff.prior.claims.slice(0, 2) };
  const candidateTwo = { ...simpler, claims: simpler.claims.slice(0, 2) };
  const cheaper = { ...handoff.runs[2], id: 'cheap-notes', test: 'count summary columns', baseline: 'none recorded' };
  const blocked = reviewHandoff({ ...handoff, prior: priorTwo, candidate: candidateTwo, runs: [cheaper, handoff.runs[1]] });
  assert.deepEqual(blocked.claims.map(row => [row.id, row.disposition]), [
    ['Q-1', 'blocked-missing-comparison'], ['Q-2', 'planned-only'],
  ]);
  assert.equal(blocked.claims[0].missingComparison, 'unmodified queue');
  assert.deepEqual(blocked.claims[0].plannedRunIds, ['cheap-notes']);
  assert.equal(blocked.handoff, 'withheld');
});
