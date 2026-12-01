import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-qualitative-analysis/', import.meta.url);
const bytes = readFileSync(new URL('assets/feedback-scope-and-followup-evidence.md', skill));
assert.ok(bytes.length <= 8192);
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  'b848c0a925da371275261676c33b8cdcedc6feefc5f44ee66f5e18f0ba60c0b9');
const blocks = [...bytes.toString('utf8').matchAll(/^```feedback-scope-and-followup-v1\r?\n([\s\S]*?)\r?\n```$/gm)];
assert.equal(blocks.length, 1);
const fixture = JSON.parse(blocks[0][1]);

// These replays are known-answer checks on the local toy inputs, not a general ingestion API.
function tally(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Object.fromEntries(counts);
}

function attemptCounts(wave, eligibility) {
  const eligible = wave.attempts.filter(([kind]) => kind === eligibility);
  return { failed: eligible.filter(([, result]) => result === 'fail').length, eligible: eligible.length };
}

const pending = 'pending-verification';
const onMissingRetest = retest => retest === null ? pending : 'requires-comparability-check';
function compare(plan, baseline, followup) {
  if (!followup || ['cohort', 'eligibility', 'windowMinutes'].some(key =>
    [baseline, followup].some(wave => wave[key] !== plan[key])) ||
    baseline.change !== 'none' || followup.change !== plan.change) return pending;
  const before = attemptCounts(baseline, plan.eligibility);
  const after = attemptCounts(followup, plan.eligibility);
  if (Math.min(before.eligible, after.eligible) < plan.minEligible) return pending;
  // Compare integer ratios, including the exact threshold, without rounding percentages.
  const meetsRate = 100 * after.failed <= plan.maxFailurePercent * after.eligible;
  const meetsDrop = 100 * (before.failed * after.eligible - after.failed * before.eligible) >=
    plan.minDropPoints * before.eligible * after.eligible;
  return meetsRate && meetsDrop ? 'meets-toy-thresholds' : 'reopen-triage';
}

const bySeverity = rows => [...rows].sort((a, b) => Number(b.severity === 'severe') - Number(a.severity === 'severe'));
const scopedReports = rows => rows.map(([record, , reporter, issue]) => ({ record, reporter, issue }));
const reporters = rows => new Set(rows.map(row => row.reporter).filter(Boolean)).size;

function pageCoverage({ rating, requested, captured }) {
  const pages = captured.map(([page]) => page);
  const missing = requested.filter(page => !pages.includes(page));
  return { rating, requested, pages, missing, capturedRecords: captured.flatMap(([, ids]) => ids).length };
}

test('06e645bd43af original: observed attempts and the prospective thresholds are separate', () => {
  const { plan, baseline, observedFollowup, counterfactuals } = fixture.onboarding;
  assert.equal(baseline.attempts.length, 10);
  assert.deepEqual(attemptCounts(baseline, plan.eligibility), { failed: 4, eligible: 8 });
  assert.equal(observedFollowup, null);
  assert.equal(compare(plan, baseline, observedFollowup), pending);
  const wave = outcomes => ({ ...baseline, change: plan.change,
    attempts: outcomes.map(result => [plan.eligibility, result]) });
  const atThreshold = wave(counterfactuals.atThreshold);
  const aboveThreshold = wave(counterfactuals.aboveThreshold);
  assert.deepEqual(attemptCounts(atThreshold, plan.eligibility), { failed: 2, eligible: 8 });
  assert.equal(compare(plan, baseline, atThreshold), 'meets-toy-thresholds');
  assert.equal(compare(plan, baseline, aboveThreshold), 'reopen-triage');
  // Isolate each numeric gate: a 37.5 point drop ending at 37.5%, and a 12.5 point drop ending at 25%.
  const control = failures => ({ ...wave(Array.from({ length: 8 }, (_, i) => i < failures ? 'fail' : 'pass')), change: 'none' });
  assert.equal(compare(plan, control(6), aboveThreshold), 'reopen-triage');
  assert.equal(compare(plan, control(3), atThreshold), 'reopen-triage');
  for (const override of [{ cohort: 'returning' }, { eligibility: 'all-attempts' }, { windowMinutes: 10 },
    { change: 'instructions-and-layout' }, { attempts: atThreshold.attempts.slice(0, 7) }, { attempts: [] }]) {
    assert.equal(compare(plan, baseline, { ...atThreshold, ...override }), pending);
  }
});

test('0abe9fd91b73 original: oversampled strata do not outrank a rare severe issue', () => {
  const { frame, sample } = fixture.oversample;
  const counts = tally(sample.map(([, rating]) => rating));
  const strata = Object.entries(frame).map(([rating, size]) => ({ rating, size, sampled: counts[rating] }));
  assert.deepEqual(strata, [{ rating: 'low', size: 10, sampled: 4 }, { rating: 'other', size: 90, sampled: 2 }]);
  assert.ok(counts.low / frame.low > counts.other / frame.other);
  const evidence = sample.map(([record, rating, theme, severity]) => ({ record, rating, theme, severity }));
  const navigation = evidence.filter(row => row.theme === 'navigation');
  assert.deepEqual(tally(navigation.map(row => row.rating)), { low: 4, other: 1 });
  assert.deepEqual(bySeverity(evidence)[0], { record: 'r06', rating: 'other', theme: 'keyboard-trap', severity: 'severe' });
});

function codeFeedback(rows) {
  return { sentiment: tally(rows.map(([, sentiment]) => sentiment)), themes: tally(rows.flatMap(([, , themes]) => themes)) };
}

test('24e869df3f7a original: independent sentiment and theme totals with a contrary case', () => {
  const rows = fixture.coding;
  const { sentiment, themes } = codeFeedback(rows);
  assert.equal(new Set(rows.map(([id]) => id)).size, 12);
  assert.deepEqual(sentiment, { negative: 5, positive: 5, mixed: 2 });
  assert.deepEqual(themes, { setup: 5, labels: 5, navigation: 5 });
  assert.equal(Object.values(themes).reduce((sum, count) => sum + count, 0), 15);
  const recoded = rows.map(([id, polarity, labels, stance]) => [id, id === 'c04' ? 'mixed' : polarity, labels, stance]);
  assert.deepEqual(codeFeedback(recoded), { sentiment: { negative: 5, positive: 4, mixed: 3 }, themes });
  const setupPriority = coded => {
    const evidence = coded.filter(([, , labels, stance]) => labels.includes('setup') && stance);
    const supporting = evidence.filter(([, , , stance]) => stance === 'support').map(([id]) => id);
    const contrary = evidence.filter(([, , , stance]) => stance === 'contrary').map(([id]) => id);
    const priority = supporting.length < 2 ? 'not-recurring' : contrary.length ? 'investigate-context' : 'review-recurrence';
    return { supporting, contrary, priority };
  };
  const finding = { supporting: ['c01', 'c02', 'c03', 'c09'], contrary: ['c04'], priority: 'investigate-context' };
  assert.deepEqual(setupPriority(rows), finding);
  assert.deepEqual(setupPriority(recoded), finding);
  assert.equal(setupPriority(rows.filter(([id]) => id !== 'c04')).priority, 'review-recurrence');
  assert.equal(setupPriority(rows.filter(([id]) => !finding.supporting.includes(id))).priority, 'not-recurring');
});

test('2bd32bce9c20 original: compare intake bases, escalate severity, require comparable retest', () => {
  const rows = fixture.channelCoverage;
  const observations = rows.flatMap(({ count, ...row }) =>
    Array.from({ length: count }, (_, i) => ({ ...row, id: `${row.source}/${i + 1}` })));
  assert.deepEqual(tally(observations.map(row => `${row.source}/${row.severity}`)), { 'feed/minor': 20, 'pilot/severe': 1 });
  assert.deepEqual(rows.map(({ source, basis, unit }) => [source, basis, unit]), [
    ['feed', 'bounded-comment-capture', 'comment'], ['pilot', 'targeted-keyboard-session', 'observed-finding'],
  ]);
  const [first] = bySeverity(observations);
  assert.deepEqual([first.id, first.issue, first.severity, first.owner, first.nextCheck, onMissingRetest(first.retest)],
    ['pilot/1', 'keyboard-trap', 'severe', 'accessibility-review', 'blockers over eligible keyboard-only attempts', pending]);
});

test('e597f358d2c3 original: filter consent before counting distinct independent reports', () => {
  const { use, rows, proposal } = fixture.consent;
  const allowed = scopedReports(rows.filter(([, channel]) => use[channel] === true));
  assert.deepEqual(allowed.map(row => row.record), ['d01', 'd02']);
  assert.equal(reporters(allowed.filter(row => row.issue === proposal.issue)), 1);
  assert.equal(proposal.change, 'clarify-setup-instructions');
  assert.equal(onMissingRetest(proposal.retest), pending);
  assert.doesNotMatch(JSON.stringify(allowed), /excluded-synthetic-marker|reporter-b|d03/);
  assert.equal(reporters([...allowed, { ...allowed[0], reporter: null }]), 1);
});

test('7750b821626b original: a missing rating page withholds the full-sample conclusion', () => {
  const coverage = fixture.pages.map(pageCoverage);
  assert.deepEqual(coverage, [
    { rating: 'low', requested: [1, 2], pages: [1], missing: [2], capturedRecords: 2 },
    { rating: 'other', requested: [1, 2], pages: [1, 2], missing: [], capturedRecords: 2 },
  ]);
  const complete = rows => rows.every(row => row.missing.length === 0);
  const conclusionScope = rows => complete(rows) ? 'captured-sample-only' : 'partial-capture-only';
  assert.equal(conclusionScope(coverage), 'partial-capture-only');
  const recoveredEmpty = pageCoverage({ ...fixture.pages[0], captured: [...fixture.pages[0].captured, [2, []]] });
  assert.equal(conclusionScope([recoveredEmpty, coverage[1]]), 'captured-sample-only');
  assert.equal(recoveredEmpty.capturedRecords, coverage[0].capturedRecords);
});

test('6075d01347a3 original: a positive mention aggregate cannot supply a record denominator', () => {
  const { polarity, unit, reported, recordDenominator, rawRecords } = fixture.summary;
  // This branch reports what the summary says, never a numerator of unique users.
  const receipt = { polarity, unit, reported, recordDenominator, auditedRawCount: rawRecords?.length ?? null,
    userPrevalence: null, scope: 'reported-aggregate-only' };
  assert.deepEqual(receipt, { polarity: 'positive', unit: 'mention', reported: 15, recordDenominator: null,
    auditedRawCount: null, userPrevalence: null, scope: 'reported-aggregate-only' });
});

test('d3cbb15e60d4 original: permission and exposure are separate and evidence stays in scope', () => {
  const { scopes, rows, proposal } = fixture.exposure;
  assert.deepEqual(scopes.map(({ audience, unit, observed, permittedUse }) => [audience, unit, observed, permittedUse]), [
    ['public', 'listing-views', 120, ['internal', 'public']], ['restricted', 'pilot-invitations', 5, ['internal']],
  ]);
  const allowed = use => rows.filter(([, scope]) => scopes.find(row => row.id === scope)?.permittedUse.includes(use));
  assert.deepEqual(scopedReports(allowed('internal')).map(row => row.record), ['e01', 'e02', 'e03']);
  assert.deepEqual(scopedReports(allowed('public')).map(row => row.record), ['e01', 'e02']);
  const supporting = scopedReports(allowed('public').filter(([, scope, , issue]) => scope === proposal.scope && issue === proposal.issue));
  assert.deepEqual(supporting.map(row => row.record), ['e01', 'e02']);
  assert.equal(reporters(supporting), 2);
  assert.deepEqual([proposal.owner, proposal.nextCheck, onMissingRetest(proposal.retest)],
    ['onboarding-review', 'compare failures per eligible first onboarding attempt', pending]);
});

test('shared consolidated: run the existing checker on its separate pinned triage corpus', () => {
  const checker = fileURLToPath(new URL('scripts/check-feedback-triage-handoff.mjs', skill));
  const result = spawnSync(process.execPath, [checker], { encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.evidenceSha256, '6ca0daccda8968834a8fbc46f169dc5d1fbda47de9c99b6c11d729b8d7b37688');
  assert.equal(receipt.worklistSha256, '3163a16c156bd3e5c8e0846b40ecaeae8ab378f6171a73623907d386aef15f09');
  const { sample, items, scope } = receipt;
  assert.deepEqual([sample.records, sample.codedMentions, sample.confirmedDistinctUnits, sample.unlinkedRecords], [10, 11, 8, 1]);
  assert.equal(items.reduce((sum, item) => sum + item.frequency.mentions, 0), sample.codedMentions);
  const [blocker, labels] = items;
  assert.equal(blocker.issue, 'keyboard-blocker');
  assert.equal(blocker.evidence[0].reportedSeverity, 'severe');
  assert.equal(blocker.frequency.confirmedDistinctSupportingUnits, 1);
  assert.ok(blocker.frequency.mentions < labels.frequency.mentions);
  assert.equal(blocker.ownerRole, 'accessibility-review');
  assert.match(blocker.nextCheck, /eligible keyboard-only export attempts.*Keep open without comparable follow-up/);
  assert.equal(labels.issue, 'export-label');
  assert.equal(labels.conflictingEvidence, true);
  assert.deepEqual(labels.evidence.filter(row => row.stance === 'contrary').map(row => row.locator), ['toy:survey/02']);
  assert.match(sample.samplingLimit, /No sampling frame or eligible-user denominator/);
  assert.match(scope, /No population prevalence or verified fix/);
  assert.ok(items.every(item => item.status === 'proposed-unverified'));
});
