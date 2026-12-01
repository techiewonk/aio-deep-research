import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inspectSchedule, reviewPortfolio } from '../../skills/research-supervision-milestones/scripts/check-schedule-and-portfolio-snapshot.mjs';
import { checkRebaselinedOutcome } from '../../skills/research-supervision-milestones/scripts/check-rebaselined-outcome-commitments.mjs';
import { replayMilestoneBundle } from '../../skills/research-supervision-milestones/scripts/replay-pinned-milestone-review.mjs';

// Open criterion SHA-256 prefixes and the executable behavior still missing:
// 078a16d4, 79cace19: predeclared throughput target must be scored as a primary
//   commitment and combined with the false-exclusion ceiling; throughput is only
//   descriptive in the existing scorer. The dataset original is exercised below.
// c197d55d: objective resolution, comparable target conflict and no impact
//   credit for completed orphans; also the shared throughput scoring gap.
// e0f522e4: hypothesis readiness (reject circular rationale; require a dated,
//   observable hypothesis and objective trace); also the shared throughput gap.
// fc5d39bf: distinguish scenario bounds from demand and trigger capacity review
//   only on a dated confirmed tally at 35; also the shared contingency gap below.
// f99d83dc: recall versus fresh transfer grading, named misconception, mastery
//   hold, dependent-module block and dated recheck proposal.
// 103584b9, 8c0cc24b, b929a8ae: no executable contingency register to correlate
//   one vendor failure, preserve suspected/confirmed/unresolved evidence states,
//   and carry measured triggers, response deadlines, owners and closure checks.
//   Also missing for 8c0cc24b: distinct recruitment/access observations and a
//   common fallback without unsupported probabilities.
// e5295bed: single-snapshot inventory coverage is exercised below; no executable
//   cross-week comparison distinguishes recurrence from unknown coverage.
// 733febb0: dependency gating and threshold-driven reopening of an owned source
//   decision; the manual handoff alone is not executable evidence.
// deafb24c: compare topical fit and dated official availability separately from
//   unknown capacity, with outreach local and draft-only; guide only.

const byId = (rows, id) => rows.find(row => row.id === id);

test('078a16d4 original only: completing dataset delivery does not meet an unchanged reuse outcome', () => {
  const baselineReuseCount = 6;
  const delivery = { status: 'complete', receipt: 'toy-harmonized-dataset-r1' };
  const result = checkRebaselinedOutcome({
    synthetic: true,
    milestone: 'toy-dataset-delivery',
    delivery,
    uptake: {
      definition: 'Eligible toy teams reusing the dataset at least once',
      cohort: 'toy-team-cohort-r1',
      window: { start: '2032-05-01', end: '2032-05-31' },
      denominator: 20,
      original: { id: 'reuse-r1', minimum: 12, decidedOn: '2032-03-01' },
      revised: { id: 'reuse-r2', supersedes: 'reuse-r1', minimum: 10, decidedOn: '2032-04-01',
        authority: 'toy-supervisor', reason: 'The supported dataset interface changed before launch.' },
      observation: { count: baselineReuseCount, evidence: 'toy-reuse-may-r1' },
    },
    throughput: { before: 100, after: 100, evidence: 'toy-throughput-r1' },
    falseExclusions: { maximum: 2, denominator: 100, observation: { count: 2, evidence: 'toy-quality-r1' } },
  });
  assert.deepEqual(result.delivery, delivery);
  assert.deepEqual(result.uptake.observed, { count: 6, denominator: 20, evidence: 'toy-reuse-may-r1' });
  assert.equal(result.uptake.againstOriginal.delta, -6);
  assert.equal(result.uptake.againstRevised.delta, -4);
  assert.equal(result.guardrail.status, 'within-ceiling');
  assert.deepEqual(result.outcome, { againstOriginal: 'unmet', againstRevised: 'unmet' });
});

test('7e1280e0: three-step plan reports cycle and inverted edge without releasing a ready schedule', () => {
  const plan = [
    { id: 'outline', owner: 'toy-writer', start: '2032-05-01', end: '2032-05-04', state: 'queued', needs: ['review'] },
    { id: 'draft', owner: 'toy-editor', start: '2032-05-04', end: '2032-05-06', state: 'queued', needs: ['outline'] },
    { id: 'review', owner: 'toy-reviewer', start: '2032-05-06', end: '2032-05-08', state: 'queued', needs: ['draft'] },
  ];
  const held = inspectSchedule(plan);
  assert.equal(held.status, 'held');
  assert.deepEqual(held.readyRows, []);
  assert.deepEqual(held.findings, [
    { kind: 'inverted-prerequisite-date', item: 'outline', prerequisite: 'review', start: '2032-05-01',
      prerequisiteEnd: '2032-05-08', overlap: null },
    { kind: 'cycle', ids: ['draft', 'outline', 'review'] },
  ]);
  const corrected = [{ ...plan[0], needs: [] }, ...plan.slice(1)];
  const consistent = inspectSchedule(corrected);
  assert.equal(consistent.status, 'consistent');
  assert.deepEqual(consistent.findings, []);
  assert.deepEqual(consistent.readyRows, corrected);
});

test('80e038cc original: diagnostic rows preserve both intervals, distinct states and dependency overlap', () => {
  const rows = [
    { id: 'extract', owner: 'toy-extractor', start: '2032-05-02', end: '2032-05-06', state: 'complete', needs: [] },
    { id: 'check', owner: 'toy-checker', start: '2032-05-05', end: '2032-05-08', state: 'in-progress', needs: ['extract'] },
  ];
  const held = inspectSchedule(rows);
  assert.deepEqual(held.rows, rows);
  assert.deepEqual(held.findings, [
    { kind: 'inverted-prerequisite-date', item: 'check', prerequisite: 'extract', start: '2032-05-05',
      prerequisiteEnd: '2032-05-06', overlap: { start: '2032-05-05', end: '2032-05-06' } },
  ]);
  assert.deepEqual(held.readyRows, []);
});

test('80e038cc consolidated: pinned rehearsal propagates a freeze slip through slack, not to independent work', () => {
  const asset = new URL('../../skills/research-supervision-milestones/assets/milestone-review-rehearsal.md', import.meta.url);
  const blocks = [...readFileSync(asset, 'utf8').replaceAll('\r\n', '\n').matchAll(/^```json\n([\s\S]+?)\n```$/gm)];
  assert.equal(blocks.length, 1);
  const { schedule } = replayMilestoneBundle(Buffer.from(blocks[0][1], 'utf8'));
  assert.deepEqual(byId(schedule, 'freeze'), {
    id: 'freeze', owner: 'toy-data-lead', deadline: '2031-03-10', forecast: '2031-03-13',
    conflictDays: 3, needs: 'delivery', slackDays: 0, path: ['delivery', 'freeze'],
  });
  assert.deepEqual(byId(schedule, 'analysis'), {
    id: 'analysis', owner: 'toy-analyst', deadline: '2031-03-14', forecast: '2031-03-16',
    conflictDays: 2, needs: 'freeze', slackDays: 1, path: ['delivery', 'freeze', 'analysis'],
  });
  assert.deepEqual(byId(schedule, 'validation'), {
    id: 'validation', owner: 'toy-validator', deadline: '2031-03-17', forecast: '2031-03-19',
    conflictDays: 2, needs: 'freeze', slackDays: 1, path: ['delivery', 'freeze', 'validation'],
  });
  assert.deepEqual(byId(schedule, 'glossary'), {
    id: 'glossary', owner: 'toy-editor', deadline: '2031-03-16', forecast: '2031-03-16', conflictDays: 0,
  });
});

const portfolio = {
  asOf: '2032-05-10',
  initiatives: [
    { id: 'catalog', revision: 'catalog-r1', escalationOwner: 'toy-catalog-lead', wipLimit: 2, items: [
      { id: 'inventory', owner: 'toy-indexer', due: '2032-05-05', checkpoint: 'clean-receipt-r1', state: 'complete',
        booking: { reviewer: 'toy-reviewer', start: '2032-05-03', end: '2032-05-06' } },
      { id: 'schema', owner: 'toy-editor', due: '2032-05-14', checkpoint: 'schema-r1', state: 'queued' },
      { id: 'dictionary', owner: 'toy-curator', due: '2032-05-06', checkpoint: null,
        followUp: { owner: 'toy-curator', date: '2032-05-11' } },
    ] },
    { id: 'replication', revision: 'replication-r3', escalationOwner: 'toy-replication-lead', wipLimit: 1, items: [
      { id: 'access', owner: 'toy-steward', due: null, checkpoint: 'access-r1', state: 'blocked',
        blocker: { id: 'scope-pending', owner: 'toy-scope-lead', since: '2032-05-02' } },
      { id: 'validation', owner: 'toy-validator', due: '2032-05-07', checkpoint: 'validation-r1', state: 'blocked',
        blocker: { id: 'fixture-pending', owner: 'toy-methods-lead', since: '2032-05-07' },
        booking: { reviewer: 'toy-reviewer', start: '2032-05-05', end: '2032-05-07' } },
      { id: 'sandbox-check', owner: 'toy-checker', due: '2032-05-12', checkpoint: 'sandbox-r1', state: 'in-progress' },
      { id: 'protocol', owner: 'toy-writer', due: '2032-05-04', checkpoint: 'protocol-r1', state: 'complete' },
    ] },
  ],
};

test('e5295bed original only; 05680ff2, 14871ebd, 9db348e1: fixed inventory, owned risks, reviewer conflict and WIP', () => {
  const input = structuredClone(portfolio);
  const { initiatives: [catalog, replication], blockers, conflicts } = reviewPortfolio(input);
  assert.deepEqual(input, portfolio);
  assert.deepEqual(catalog.reviewed.map(row => row.id), ['inventory', 'schema']);
  assert.equal(byId(catalog.reviewed, 'inventory').checkpoint, 'clean-receipt-r1');
  assert.deepEqual(catalog.notReviewed, [{ id: 'dictionary', owner: 'toy-curator', due: '2032-05-06',
    followUp: { owner: 'toy-curator', date: '2032-05-11' } }]);
  assert.deepEqual(catalog.progress, { complete: 1, total: 3, ratio: 1 / 3 });
  assert.deepEqual(replication.progress, { complete: 1, total: 4, ratio: 1 / 4 });
  assert.deepEqual(replication.undated, ['access']);
  assert.deepEqual(replication.reviewed.filter(row => row.state === 'blocked').map(row => row.id), ['access', 'validation']);
  assert.deepEqual(blockers, [
    { initiative: 'replication', item: 'access', blocker: 'scope-pending', riskOwner: 'toy-scope-lead', since: '2032-05-02', ageDays: 8 },
    { initiative: 'replication', item: 'validation', blocker: 'fixture-pending', riskOwner: 'toy-methods-lead', since: '2032-05-07', ageDays: 3 },
  ]);
  assert.deepEqual(replication.wip, { observed: 3, limit: 1, unknown: 0, status: 'breached' });
  assert.deepEqual(catalog.wip, { observed: 0, limit: 2, unknown: 1, status: 'unknown' });
  assert.deepEqual(conflicts, [{ reviewer: 'toy-reviewer', overlap: { start: '2032-05-05', end: '2032-05-06' }, commitments: [
    { initiative: 'catalog', item: 'inventory', escalationOwner: 'toy-catalog-lead', start: '2032-05-03', end: '2032-05-06' },
    { initiative: 'replication', item: 'validation', escalationOwner: 'toy-replication-lead', start: '2032-05-05', end: '2032-05-07' },
  ] }]);
});
