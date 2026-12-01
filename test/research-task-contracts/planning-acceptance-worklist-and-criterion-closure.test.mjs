import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  auditSectionKeys, compareCheckoutFacts, planConfirmedWorklist,
} from '../../skills/research-task-contracts/scripts/check-section-keys-checkout-and-worklist-confirmation.mjs';
import { traceCriterionCoverage } from '../../skills/research-task-contracts/scripts/check-criterion-closure-coverage-trace.mjs';
import { analyzeDeliveryGraph } from '../../skills/research-task-contracts/scripts/delivery-graph-analysis.mjs';
import { reconcileSliceEvidence } from '../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';
import { classifyRecipientEvidence } from '../../skills/research-revision-verification/scripts/check-dependency-and-recipient-retests.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = record => Buffer.from(JSON.stringify(record));

// Open criteria (partial checks below do not close a criterion):
// 068820f6e432a53d46562943b8c18d7a4632b217568042f7ef654165468c070f: no source-bound schema pin/header check holding analysis and naming the resolution owner.
// d285a7e20ff27ba307459dfdc531d58e0ff1a884287cda9db8f332478bf03d1f: no retention conflict gate preserving both authority roles and independent hold for a high-risk requirement with no oracle.
// 0ab6e5de6ad4f0efe2e47ea27c815e2a0a9da12b91a2784954230f412d38f18b: no frozen tie oracle compared to the production observation, named pickup for parity failure, and dependent review deferral for this fixture.
// da9547cbeb2f1abc997b986872527c2e6dd6de5d8a1268301944a7fa448c05d9: trace detects unrun checks, but no joined non-goal conflict by ID, readiness hold, and offline smaller-increment proposal.
// e272e273167358d31d6fc0e4869fd491d9f863c022d7b6c76509dbd95a935177: no paired frozen-holdout option comparison with trade-offs, impacted outputs, and independent verification before selection; no offline smaller-increment proposal gate.
// b84415f88d80f4bef90c63e51d147873faae218ff1230f7862e089e24afff9c6: tooling-brief example has no integrated valid deduplication and malformed ledger-byte oracle tied to exclusion scope and revision-scoped owner sign-off.
// f4c662900f8c85afe36d14071d76eab32d22d5a8aec84670e8e814f153573ca1: existing graph/receipt checks are separate; no pre-dispatch gate consumes a failed current predecessor receipt to block its successor once paths are disjoint.
// 62d29f379b61e5c4f20ee2fca22db4133a0281869d08d18c4e2b3a5e6b43fee8: no executable preview/ask/block classification that keeps external authority separate from the matching record.
// 7f26ea530033439468f00a5ce7c414fe550650940e0d2559b65c31d0a2f4154f: no executable scratch fixture vs. independent canonical review and serialized-writer policy, or integrated authority classification.
// ac96b83c7f4b426561ee662b42520831cfd2ec0eb2c09987793693d10ec594c8: no executable local/restricted/public classification that prevents a matching declaration from clearing the destination boundary.

test('section join audit reports one normalized collision and one orphan, retaining the mapping without edits', () => {
  const entries = [
    { entryId: 'o1', role: 'outline', key: 'counts-v1', locator: 'outline@r1:2' },
    { entryId: 'b1', role: 'brief', key: 'Counts_V1', locator: 'brief@r2:3' },
    { entryId: 'b2', role: 'brief', key: 'counts-v1', locator: 'brief@r2:5' },
    { entryId: 's1', role: 'binding', key: 'counts-v1', locator: 'binding@r1:7' },
    { entryId: 'd1', role: 'draft', key: 'old-counts', locator: 'draft@r3:9' },
  ];
  const proposals = [{ entryId: 'd1', outlineEntryId: 'o1', reason: 'Same count table and scope' }];
  const input = { entries, proposals };
  const before = structuredClone(input);
  assert.deepEqual(auditSectionKeys(input), {
    collisions: [{ role: 'brief', key: 'counts-v1', entries: [before.entries[1], before.entries[2]] }],
    orphans: [before.entries[4]],
    mapping: [{ ...before.proposals[0], status: 'proposed-only' }],
  });
  assert.throws(() => auditSectionKeys({ entries, proposals: [{ ...proposals[0], outlineEntryId: 'b1' }] }), TypeError);
  assert.deepEqual(input, before);
});

test('confirmed worklist pins destination, batches only confirmed items and admits only approved definitions', () => {
  const approved = {
    id: 'count', definition: 'Count records', tiers: [
      { id: 'short', definition: 'Integer count' }, { id: 'full', definition: 'Integer count with scope' },
    ],
  };
  const item = { id: 'item-a', revision: 'r1' };
  const confirmation = { worklistId: 'wl1', destination: 'scratch-review', batchSize: 1,
    items: [item], fields: [approved] };
  const candidate = { id: 'wl1', destination: 'scratch-review', items: [
    { id: 'item-b', revision: 'r1', suggestedOn: '2025-01-04' }, { ...item },
  ], fields: [
    { ...structuredClone(approved), locale: 'en', label: 'Count' },
    { id: 'note', definition: 'Reviewer note', tiers: [{ id: 'short', definition: 'One sentence' }] },
  ] };
  const report = planConfirmedWorklist({ candidate, confirmation });
  assert.deepEqual(report, {
    outline: { worklistId: 'wl1', destination: 'scratch-review', held: false, batchSize: 1, items: [
      { id: 'item-a', status: 'confirmed', batch: 1, suggestedOn: null },
      { id: 'item-b', status: 'provisional', batch: null, suggestedOn: '2025-01-04' },
    ] },
    fields: { worklistId: 'wl1', rows: [
      { id: 'count', status: 'confirmed', tierIds: ['full', 'short'] },
      { id: 'note', status: 'proposed', tierIds: ['short'] },
    ], confirmedIds: ['count'], reserved: { id: 'uncertainty', states: ['unknown', 'not-checked', 'conflict'] } },
  });

  const translated = structuredClone(candidate);
  Object.assign(translated.fields[0], { locale: 'es', label: 'Recuento' });
  translated.fields[0].tiers.reverse();
  Object.assign(translated.fields[0].tiers[0], { label: 'Detalle' });
  Object.assign(translated.fields[0].tiers[1], { label: 'Breve' });
  assert.deepEqual(planConfirmedWorklist({ candidate: translated, confirmation }), report);

  const changed = structuredClone(candidate);
  changed.fields[0].tiers[1].definition = 'Integer count without scope';
  const changedReport = planConfirmedWorklist({ candidate: changed, confirmation });
  assert.equal(changedReport.fields.rows[0].status, 'changed');
  assert.deepEqual(changedReport.fields.confirmedIds, []);

  const redirected = planConfirmedWorklist({ candidate: { ...candidate, destination: 'other-scratch' }, confirmation });
  assert.equal(redirected.outline.held, true);
  assert.equal(redirected.outline.destination, 'scratch-review');
  assert.deepEqual(redirected.outline.items.map(({ status, batch }) => [status, batch]), [
    ['worklist-held', null], ['worklist-held', null],
  ]);
  assert.deepEqual(redirected.fields.rows.map(row => row.status), ['worklist-held', 'worklist-held']);
  assert.deepEqual(redirected.fields.confirmedIds, []);
});

test('checkout preflight matches only the assigned clean facts and retains independent findings', () => {
  const expected = { root: '/toy/assigned', branch: 'research', head: 'rev-a', baselineId: 'baseline' };
  const assigned = { root: expected.root, branch: expected.branch, head: expected.head, dirty: false,
    baseline: { id: 'baseline', head: 'rev-a', outcome: 'pass', evidence: 'check@rev-a:1' } };
  const check = (observed, mode = 'write') => compareCheckoutFacts({ mode, expected, observed });
  assert.equal(check(assigned).status, 'matches-held-facts');
  const different = { ...assigned, root: '/toy/other', branch: 'other-branch', head: 'rev-b', dirty: true,
    baseline: { ...assigned.baseline, head: 'rev-b' } };
  assert.deepEqual(check(different), {
    status: 'hold', findings: [
      { field: 'root', expected: '/toy/assigned', observed: '/toy/other' },
      { field: 'branch', expected: 'research', observed: 'other-branch' },
      { field: 'head', expected: 'rev-a', observed: 'rev-b' },
      { field: 'dirty', expected: false, observed: true },
    ], observed: { root: '/toy/other', branch: 'other-branch', head: 'rev-b', dirty: true, baseline: 'pass' },
  });
  assert.equal(check({ ...assigned, root: different.root }).status, 'hold');
  assert.deepEqual(check(different, 'read-only'), { status: 'exempt', findings: [] });

  // Held observation: the assigned checkout contains one untracked toy file.
  assert.deepEqual(check({ ...assigned, dirty: true,
    baseline: { ...assigned.baseline, outcome: 'fail', evidence: 'toy baseline: tally test failed' } }), {
    status: 'hold', findings: [
      { field: 'dirty', expected: false, observed: true },
      { field: 'baseline', expected: 'baseline', observed: 'fail', evidence: 'toy baseline: tally test failed' },
    ], observed: { root: '/toy/assigned', branch: 'research', head: 'rev-a', dirty: true, baseline: 'fail' },
  });
});

test('matching local bytes do not establish recipient access or delivery', () => {
  const bytes = Buffer.from('reviewed toy tally\n');
  const expectedSha256 = sha(bytes);
  const recipient = 'reviewer-a';
  const direct = { kind: 'direct-read', recipient, sha256: expectedSha256, permitted: true, checked: true };
  for (const [observation, reason] of [
    [null, 'missing-observation'],
    [{ ...direct, kind: 'relay' }, 'relay-only'],
    [{ ...direct, recipient: 'reviewer-b' }, 'recipient-mismatch'],
    [{ ...direct, sha256: sha(Buffer.from('prior tally')) }, 'revision-mismatch'],
    [{ ...direct, permitted: false }, 'observation-not-permitted-or-unchecked'],
    [{ ...direct, checked: false }, 'observation-not-permitted-or-unchecked'],
    [direct, null],
  ]) {
    assert.deepEqual(classifyRecipientEvidence({ bytes, expectedSha256, recipient, observation }), {
      sha256: expectedSha256, localCopy: 'verified', intendedRecipient: recipient, observation,
      currentAccess: reason ? 'unverified' : 'matching-fixture-observation', delivery: 'unconfirmed', reason,
    });
  }
});

test('partial: an unrun local verification check leaves its criterion open', () => {
  const candidateBytes = Buffer.from('toy local tally\n');
  const planBytes = json({ schemaVersion: 1, criteria: [{ id: 'ac-count', definition: 'Counts are 2, 0, 1' }],
    cases: [{ id: 'tally', criterionId: 'ac-count' }] });
  const receiptBytes = json({ schemaVersion: 1, receipts: [] });
  const report = traceCriterionCoverage({ planBytes, planSha256: sha(planBytes), candidateBytes,
    candidateSha256: sha(candidateBytes), receiptBytes, receiptSha256: sha(receiptBytes) });
  assert.deepEqual(report.openCriterionIds, ['ac-count']);
  assert.equal(report.cases[0].status, 'unrun');
});

test('partial: normalized ownership conflicts and revision-bound failed checks are observable separately', () => {
  const task = (path, prerequisites = []) => ({ durationMinutes: 1, writePaths: [path], prerequisites });
  const tasks = new Map([
    ['Prepare', task('toy/Count.txt')], ['Annotate', task('toy/count.txt')],
    ['Summarize', task('toy/summary.txt', ['Prepare'])],
  ]);
  const order = ['Prepare', 'Annotate', 'Summarize'];
  const graph = { status: 'order-suggested', unknownPrerequisites: [], cycleBlockedTaskIds: [] };
  const together = analyzeDeliveryGraph(tasks, order, graph);
  assert.equal(together.status, 'blocked');
  assert.equal(together.suggestedWaves, null);
  assert.deepEqual(together.writeConflicts, [{ taskIds: ['Annotate', 'Prepare'],
    writePaths: ['toy/count.txt', 'toy/Count.txt'] }]);
  tasks.set('Annotate', task('toy/note.txt'));
  const disjoint = analyzeDeliveryGraph(tasks, order, graph);
  assert.deepEqual(disjoint.writeConflicts, []);
  assert.deepEqual(disjoint.suggestedWaves, [['Annotate', 'Prepare'], ['Summarize']]);

  const pins = { revision: 'rev-a', subjectSha256: sha(Buffer.from('toy counts')), check: 'check-counts' };
  const plan = json({ schemaVersion: 1, slices: [{ id: 'prepare', owner: 'prepare-owner', ...pins }],
    requirements: [{ id: 'counts-ready', slice: 'prepare' }] });
  const receipts = json({ schemaVersion: 1, receipts: [{ id: 'result-a', slice: 'prepare', ...pins, outcome: 'fail' }] });
  const report = reconcileSliceEvidence(plan, sha(plan), receipts, sha(receipts));
  assert.deepEqual(report.currentPassingSliceIds, []);
  assert.deepEqual(report.staleReceiptIds, []);
  assert.deepEqual(report.mismatchedReceiptIds, []);
  assert.deepEqual(report.coverage, [{ requirement: 'counts-ready', slice: 'prepare', owner: 'prepare-owner',
    state: 'unverified', receipt: null }]);
});
