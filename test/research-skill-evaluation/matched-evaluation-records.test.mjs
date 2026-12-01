import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { rankRevisions, checkSelection } from '../../skills/research-skill-evaluation/scripts/check-reference-adjudication-and-revision-evidence.mjs';
import {
  variantWorklist, reconcileVariantReceipts, compareEditingExemplars, workflowCostLedger,
} from '../../skills/research-skill-evaluation/scripts/check-matched-evaluation-records.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const cases = [
  { id: 'room', input: 'Room cards list 12 chairs.', allowedClaims: ['12 chairs'], expectedHeading: 'Room inventory' },
  { id: 'desk', input: 'Desk cards list 4 folders.', allowedClaims: ['4 folders'], expectedHeading: 'Desk inventory' },
];
const inputs = {
  brief: 'Compare edits to fictional inventory notes.', fixture: JSON.stringify(cases),
  baseline: 'Record only the listed inventory.', rubric: 'Keep listed claims and use the inventory heading.',
};
const slots = [
  { id: 'concise', workspaceId: 'slot-one' },
  { id: 'formal', workspaceId: 'slot-two' },
  { id: 'outline', workspaceId: 'slot-three' },
];
const cards = [
  { effectiveFrom: '2040-02-01', uncached: 3, cached: 1, output: 2 },
  { effectiveFrom: '2040-01-01', uncached: 8, cached: 4, output: 5 },
];
const phase = { id: 'draft', cap: 25, attempts: [
  { id: 'first', uncached: 4, cached: 2, output: 1, latencyMs: 120 },
  { id: 'retry', uncached: 2, cached: 5, output: 0, latencyMs: 35 },
] };

test('one fictional inventory fixture checks selection, worklist, exemplar scores and costs', async t => {
  const worklist = variantWorklist(inputs, slots);
  const { pins } = worklist;
  const receipts = slots.map(slot => ({ ...slot, ...pins, evidence: `${slot.id}-receipt` }));

  await t.test('reject wrong baselines, workspaces, or changed inputs in a three-slot roster', () => {
    assert.deepEqual(worklist, { slots, pins: {
      briefSha256: sha(inputs.brief), fixtureSha256: sha(inputs.fixture),
      baselineSha256: sha(inputs.baseline), rubricSha256: sha(inputs.rubric),
    } });
    const results = reconcileVariantReceipts(worklist, [
      receipts[0], { ...receipts[1], workspaceId: slots[0].workspaceId },
      { ...receipts[2], baselineSha256: sha('Other baseline') },
    ]);
    assert.deepEqual(results.map(({ status, mismatches, evidence }) => [status, mismatches, evidence]), [
      ['matched-record', [], 'concise-receipt'], ['rejected', ['workspaceId'], 'formal-receipt'],
      ['rejected', ['baselineSha256'], 'outline-receipt'],
    ]);
    assert.equal(reconcileVariantReceipts(worklist, [receipts[1]])[1].status, 'matched-record');
    assert.equal(reconcileVariantReceipts(worklist, [])[1].status, 'pending');
    assert.deepEqual(reconcileVariantReceipts(worklist, [{ ...receipts[1], fixtureSha256: sha('Changed cases') }])[1].mismatches,
      ['fixtureSha256']);
    assert.throws(() => variantWorklist(inputs, [slots[0], { ...slots[1], workspaceId: slots[0].workspaceId }]), /Invalid worklist/);
  });

  await t.test('existing ranking excludes missing seeds and rubric mismatch without inventing a tie-break', () => {
    const seeds = cases.map(row => row.id);
    const secondary = [{ metric: 'cost', direction: 'asc' }];
    const trials = cost => seeds.map(seed => ({ seed, passed: true, cost, quality: 1 }));
    const arms = receipts.map(row => ({ id: row.id, rubric: row.rubricSha256, evidence: row.evidence,
      bytes: Buffer.from(`Inventory revision: ${row.id}`), trials: trials(3) }));
    const rank = arms => rankRevisions({ rubric: pins.rubricSha256, seeds, secondary, arms });
    const selected = rank([arms[0], { ...arms[1], trials: trials(4) }, { ...arms[2], trials: trials(1).slice(0, 1) }]);
    assert.deepEqual(selected.excluded.map(row => [row.id, row.reasons]), [['outline', ['missing-seeds']]]);
    assert.deepEqual(selected.tiers.flat().map(({ id, passes, cost, disposition }) => [id, passes, cost, disposition]), [
      ['concise', 2, 6, 'selected-for-review'], ['formal', 2, 8, 'not-selected'],
    ]);
    assert.equal(checkSelection(selected, arms[0].bytes), 'bytes-match');
    assert.equal(checkSelection(selected, Buffer.from('Changed revision')), 'invalidated');

    const tied = rank([arms[0], arms[1], { ...arms[2], rubric: sha('Other rubric'), trials: trials(1) }]);
    assert.deepEqual(tied.excluded.map(row => [row.id, row.reasons]), [['outline', ['rubric-mismatch']]]);
    assert.equal(tied.tiers.length, 1);
    assert.deepEqual(tied.tiers[0].map(({ disposition, evidence, sha256 }) => [disposition, evidence, sha256]),
      arms.slice(0, 2).map(row => ['tied', row.evidence, sha(row.bytes)]));
    assert.equal(checkSelection(tied, arms[0].bytes), 'no-selection');
  });

  await t.test('score two fixture-approved styles on identical inputs, with separate claims and register scores', () => {
    const approvedStyles = slots.slice(0, 2).map(slot => slot.id);
    const conditions = approvedStyles.map(style => ({ style, outputs: cases.map(row => ({
      id: row.id, inputSha256: sha(row.input), evidence: `${style}-${row.id}-edit`,
      claims: style === 'concise' && row.id === 'room' ? ['12 chairs', '2 tables'] : row.allowedClaims,
      heading: style === 'formal' && row.id === 'desk' ? 'Stuff on the desk' : row.expectedHeading,
    })) }));
    const report = compareEditingExemplars({ approvedStyles, cases, conditions });
    assert.deepEqual(report.map(({ style, unsupported, register }) => [style, unsupported, register]), [
      ['concise', { count: 1, claimsChecked: 3 }, { passed: 2, casesChecked: 2 }],
      ['formal', { count: 0, claimsChecked: 2 }, { passed: 1, casesChecked: 2 }],
    ]);
    assert.deepEqual(report[0].cases[0].unsupportedClaims, ['2 tables']);
    assert.equal(report[0].cases[0].register.passed, true);
    assert.deepEqual(report[1].cases[1].unsupportedClaims, []);
    assert.equal(report[1].cases[1].register.passed, false);
    assert.deepEqual(report[0].cases.map(row => row.inputSha256), report[1].cases.map(row => row.inputSha256));
    assert.throws(() => compareEditingExemplars({ approvedStyles, cases, conditions: [conditions[0], {
      ...conditions[1], outputs: [{ ...conditions[1].outputs[0], inputSha256: sha('Different input') }, conditions[1].outputs[1]],
    }] }), /Unmatched or invalid editing outputs/);
  });

  await t.test('price both attempts with the effective card and preserve unknown billing and later latency', () => {
    const ledger = { asOf: '2040-02-01', cards, phase, laterPhases: ['review'] };
    const report = workflowCostLedger(ledger);
    assert.equal(report.effectiveFrom, '2040-02-01');
    assert.equal(report.phase.rateRevision, sha(JSON.stringify(['2040-02-01', 3, 1, 2])));
    assert.deepEqual(report.phase.rows, [
      { ...phase.attempts[0], estimate: 16, cumulativeEstimate: 16, crossedCap: false },
      { ...phase.attempts[1], estimate: 11, cumulativeEstimate: 27, crossedCap: true },
    ]);
    assert.equal(report.phase.total, 27);
    assert.equal(report.phase.attemptLatencyMs, 155);
    assert.equal(report.phase.capExceeded, true);
    assert.equal(report.phase.actualCharge, null);
    assert.deepEqual(report.laterPhases, [
      { id: 'review', status: 'not-run', reason: 'phase-cap-exceeded', latencyMs: null, actualCharge: null },
    ]);
    assert.equal(workflowCostLedger({ ...ledger, asOf: '2040-01-31' }).phase.total, 81);
    assert.equal(workflowCostLedger({ ...ledger, phase: { ...phase, cap: 27 } }).laterPhases[0].status, 'unobserved');
    assert.throws(() => workflowCostLedger({ ...ledger, asOf: '2039-12-31' }), /No effective card/);
  });
});
