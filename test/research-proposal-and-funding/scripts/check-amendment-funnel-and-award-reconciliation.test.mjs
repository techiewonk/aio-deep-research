import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { forecastLedger, proposalFunnel, reconcileAwards, reviewDraft, traceJustification } from '../../../skills/research-proposal-and-funding/scripts/check-amendment-funnel-and-award-reconciliation.mjs';

const asset = readFileSync(new URL('../../../skills/research-proposal-and-funding/assets/amendment-funnel-and-award-reconciliation.md', import.meta.url), 'utf8');
function fixture(label) {
  const start = '```json ' + label;
  const lines = asset.split(/\r?\n/);
  assert.equal(lines.filter(line => line === start).length, 1, label);
  const first = lines.indexOf(start) + 1;
  const end = lines.indexOf('```', first);
  assert.ok(end > first, label);
  return JSON.parse(lines.slice(first, end).join('\n'));
}

const preflight = fixture('proposal-preflight');
const paperMap = () => ({ ...structuredClone(preflight), review: { comments: [] } });

test('first fragment: partner amendment reopens only the changed role and its costs, not scoring criteria', () => {
  const packet = paperMap();
  const before = reviewDraft({ ...packet, call: { ...packet.call, ...packet.prior } });
  assert.deepEqual(before.roles, []);
  const report = reviewDraft(packet);
  assert.equal(report.status, 'unsent');
  assert.deepEqual(report.roles, [{ role: 'club', status: 'reopen', costs: ['C-print'],
    before: 'paper-map-call@1#2.1', after: 'paper-map-call@2#2.1' }]);
  assert.deepEqual(report.criteria.map(({ id, source }) => [id, source]), [
    ['merit', 'paper-map-call@2#5.1'], ['impacts', 'paper-map-call@2#5.2'],
  ]);
});

test('first fragment: separate merit and impacts evidence does not supply a required timeline', () => {
  const packet = paperMap();
  const report = reviewDraft(packet);
  assert.deepEqual(report.criteria.map(({ id, evidence }) => [id, evidence]), [['merit', ['E-merit']], ['impacts', ['E-impacts']]]);
  assert.ok(packet.draft.costs.length > 0);
  assert.deepEqual(report.sections, [{ missing: 'timeline', source: 'paper-map-call@2#4.3' }]);
  packet.draft.sections.push('timeline');
  assert.deepEqual(reviewDraft(packet).sections, []);
});

test('first fragment: expense, scored evidence gap and unanswered comment retain separate exact sources', () => {
  const packet = paperMap();
  packet.call.criteria.push(packet.scoringGap.criterion);
  packet.draft.costs.push(packet.scoringGap.cost);
  packet.review = packet.scoringGap.review;
  const report = reviewDraft(packet);
  assert.deepEqual(report.costs, [{ cost: 'C-gift', code: 'ineligible-in-fixture', source: 'paper-map-call@2#3.4' }]);
  assert.deepEqual(report.criteria.find(row => row.id === 'significance'), { id: 'significance', source: 'paper-map-call@2#5.3', evidence: [] });
  assert.deepEqual(report.comments, [{ id: 'R1', source: 'map-review@1#R1', criterion: 'significance', status: 'unaddressed' }]);
});

test('first fragment: neither prose nor a stale link supports the claimed fix in the pinned draft', () => {
  const packet = paperMap();
  packet.review = packet.claimedFix.review;
  packet.draft.responses.push(packet.claimedFix.response);
  packet.draft.evidence.push(...packet.claimedFix.evidence);
  const report = reviewDraft(packet);
  assert.equal(report.draft, 'map-application@3');
  assert.equal(report.criteria.length, 2);
  assert.deepEqual(report.comments, [{ id: 'R2', source: 'map-review@2#R2', criterion: 'impacts', status: 'unsupported-claim' }]);
  packet.draft.responses[0].evidence.push('E-merit'); // Wrong criterion.
  assert.equal(reviewDraft(packet).comments[0].status, 'unsupported-claim');
  packet.draft.responses[0].evidence.push('E-impacts');
  assert.equal(reviewDraft(packet).comments[0].status, 'supported-in-fixture');
});

test('second fragment original: a cost has a method and aim but cannot stand in for significance evidence', () => {
  const { call, criterion, method, cost, claim } = fixture('cost-justification');
  const packet = paperMap();
  packet.call.pin = call;
  packet.call.criteria[1] = criterion;
  packet.draft.methods = [method];
  packet.draft.costs.find(row => row.id === cost).method = method.id;
  packet.draft.evidence.push(claim);
  assert.deepEqual(reviewDraft(packet).criteria.map(row => row.id), ['merit', 'significance']);
  const request = { cost, claim: claim.id, criterion: criterion.id };
  assert.deepEqual(traceJustification(packet, request), {
    revision: 'map-application@3', trace: ['C-rent', 'M-read', 'A1'], claim: 'E-queue',
    source: 'map-method-call@1#5.2', status: 'unsupported-claim',
  });
  method.aim = 'absent-aim';
  assert.equal(traceJustification(packet, request).trace, null);
});

test('second fragment original: two economics ideas carry their identities and questions into the funnel', () => {
  const input = fixture('proposal-funnel');
  const output = proposalFunnel(input);
  assert.deepEqual(output.map(({ id, question }) => [id, question]), [
    ['fee', 'Do posted stall fees reduce short-run stall turnover?'],
    ['timing', 'Does staggered posting of delivery-window prices shift booking times?'],
  ]);
  assert.deepEqual(output.map(row => row.status), ['rejected', 'provisional']);
});

test('second fragment consolidated: contrary prior work and both open dependencies survive the funnel', () => {
  const input = fixture('proposal-funnel');
  const [rejected, provisional] = proposalFunnel(input);
  assert.equal(rejected.status, 'rejected');
  assert.deepEqual(rejected.contrary, {
    pin: 'toy-market-note@1#2',
    finding: 'Fictional prior comparison found no turnover reduction in the same window and already addressed the proposed question.',
  });
  assert.equal(provisional.status, 'provisional');
  assert.deepEqual(provisional.open, [
    { kind: 'data', check: 'Obtain time-stamped booking and price-posting logs with comparable coverage before and after posting.', status: 'open' },
    { kind: 'identification', check: 'Check pre-trends and rule out simultaneous capacity changes across early and late sites.', status: 'open' },
  ]);
  delete input.ideas[1].dependencies.identification;
  assert.throws(() => proposalFunnel(input), /Missing identification dependency/);
});

test('second fragment original: dated award coverage, funding sources and unknown program stay visible', () => {
  const report = reconcileAwards(fixture('award-exports'));
  assert.deepEqual(report.coverage, [
    { pin: 'award-export@1', exported: '2031-04-05', scope: 'Q1 close: two fictional listed awards', rows: 2 },
    { pin: 'award-export@2', exported: '2031-07-07', scope: 'Q2 listing plus one late-carried Q1 row', rows: 2 },
  ]);
  assert.deepEqual(report.distinct.map(({ id, funder }) => [id, funder]), [
    ['AW-1', 'Paper Council'], ['AW-2', 'Tile Trust'], ['AW-3', 'Tile Trust'],
  ]);
  assert.deepEqual(report.unknownProgram, [{ id: 'AW-2', period: '2031-Q1', program: null, funder: 'Tile Trust', sources: ['award-export@1#2'] }]);
  assert.ok(report.programs.every(program => !program.ids.includes('AW-2')));
});

test('second fragment consolidated: duplicate awards reconcile to distinct period and program counts with provenance', () => {
  const input = fixture('award-exports');
  const report = reconcileAwards(input);
  assert.deepEqual(report.distinct.map(({ id, sources }) => [id, sources]), [
    ['AW-1', ['award-export@1#1', 'award-export@2#1']], ['AW-2', ['award-export@1#2']], ['AW-3', ['award-export@2#2']],
  ]);
  assert.deepEqual(report.periods, [
    { period: '2031-Q1', ids: ['AW-1', 'AW-2'], count: 2 }, { period: '2031-Q2', ids: ['AW-3'], count: 1 },
  ]);
  assert.equal(report.programDenominator, 2);
  assert.deepEqual(report.programs, [
    { program: 'Maps', ids: ['AW-1'], count: 1, share: 0.5 }, { program: 'Signs', ids: ['AW-3'], count: 1, share: 0.5 },
  ]);
  assert.equal(report.programDenominator + report.unknownProgram.length, report.distinct.length);
  input[1].rows[0].program = 'Signs';
  assert.throws(() => reconcileAwards(input), /Conflicting award records for AW-1/);
});

test('second fragment original: two milestones carry paid actuals and unpaid commitments separately', () => {
  const { ledger, firstBreach } = forecastLedger(fixture('budget-variance'));
  assert.deepEqual(ledger.flatMap(row => row.lines.map(line => [row.month, line.milestone, line.paid, line.committedUnpaid])), [
    ['2031-01', 'draft-map', 40, 5], ['2031-02', 'readability-review', 45, 10], ['2031-03', 'readability-review', 2, 12],
  ]);
  assert.deepEqual(ledger.map(row => [row.actual, row.committedUnpaid]), [[40, 5], [45, 10], [2, 12]]);
  assert.equal(firstBreach, '2031-03');
});

test('second fragment consolidated: exact cap is not a breach and incomplete actuals do not imply improvement', () => {
  const input = fixture('budget-variance');
  const { ledger, cap, firstBreach } = forecastLedger(input);
  assert.deepEqual(ledger.map(row => row.cumulative), [45, 100, 120]);
  assert.equal(cap, ledger[1].cumulative);
  assert.equal(firstBreach, '2031-03');
  assert.deepEqual(ledger.map(row => [row.observedVariance, row.comparison]), [
    [5, 'closed-month'], [5, 'closed-month'], [null, 'incomplete-do-not-compare'],
  ]);
  assert.equal(forecastLedger({ ...input, months: input.months.slice(0, 2) }).firstBreach, null);
});
