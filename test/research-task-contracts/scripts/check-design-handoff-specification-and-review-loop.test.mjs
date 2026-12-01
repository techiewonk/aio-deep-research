import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  assessDesignHandoff, assessReviewLoop, assessSpecification, draftTutorialSeed, preparePortableBrief,
} from '../../../skills/research-task-contracts/scripts/check-design-handoff-specification-and-review-loop.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const json = value => Buffer.from(JSON.stringify(value), 'utf8');

test('a measurement design retains rejected semantics and recommends only the owner-recorded specification (S-64a9797a547125cd)', () => {
  const numeric = { id: 'counter', revision: 'r2', approach: 'Count marked tiles', output: 'integer', missingValue: 'null' };
  const display = { id: 'banner', revision: 'r1', approach: 'Format a display label', output: 'string', missingValue: 'empty-string' };
  const design = { schemaVersion: 1, id: 'tile-measure', ownerId: 'tile-curator', selectedId: numeric.id, options: [numeric, display] };
  const held = assessDesignHandoff(design);
  assert.equal(held.status, 'awaiting-owner-decision');
  assert.equal(held.recommendation, null);
  assert.deepEqual(held.selected, numeric);
  assert.deepEqual(held.rejected, [display]);

  const request = draft => assessDesignHandoff(draft).selectedSha256;
  const approved = { designId: design.id, optionId: numeric.id, ownerId: design.ownerId,
    specSha256: held.selectedSha256, decision: 'approved' };
  const other = { ...approved, optionId: display.id, specSha256: request({ ...design, selectedId: display.id }) };
  const priorRevision = { ...design, options: [{ ...numeric, revision: 'r1', missingValue: 'minus-one' }, display] };
  for (const [record, status] of [
    [other, 'decision-mismatch'], [{ ...approved, specSha256: request(priorRevision) }, 'decision-mismatch'],
    [{ ...approved, ownerId: 'observer' }, 'decision-mismatch'], [{ ...approved, decision: 'denied' }, 'not-approved'],
  ]) {
    const blocked = assessDesignHandoff(design, record);
    assert.equal(blocked.status, status);
    assert.equal(blocked.recommendation, null);
    assert.deepEqual(blocked.rejected, [display]);
  }
  const released = assessDesignHandoff(design, approved);
  assert.equal(released.status, 'approval-recorded');
  assert.deepEqual(released.recommendation, { designId: design.id, optionId: numeric.id, specSha256: held.selectedSha256 });
  assert.deepEqual(released.rejected, [display]);
  const editedInPlace = { ...design, options: [{ ...numeric, output: 'decimal' }, display] };
  assert.equal(assessDesignHandoff(editedInPlace, approved).recommendation, null);
});

test('approved behaviors expose unmapped constraints, untested branches and absent no-upload evidence separately (S-46686bddf68a327f)', () => {
  const behaviors = [
    { id: 'reading', kind: 'requirement', definition: 'Display measurements with tolerance 0.10.', paths: ['normal', 'failure'] },
    { id: 'units', kind: 'requirement', definition: 'Display the original units.', paths: ['normal'] },
    { id: 'null-reading', kind: 'requirement', definition: 'Display missing readings as null.', paths: ['failure'] },
    { id: 'no-upload', kind: 'non-goal', definition: 'Never upload a shared preview.', paths: ['boundary'] },
  ];
  const clauses = [
    { id: 'display', behaviorId: 'reading', path: 'normal', definition: 'Render supplied reading.' },
    { id: 'null-display', behaviorId: 'null-reading', path: 'failure', definition: 'Render absent reading as null.' },
    { id: 'local-only', behaviorId: 'no-upload', path: 'boundary', definition: 'No external transfer from preview.' },
  ];
  const cases = [
    { id: 'zero', clauseId: 'display', check: 'Check zero remains zero.' },
    { id: 'missing', clauseId: 'null-display', check: 'Check absent reading appears as null.' },
  ];
  const candidateBytes = Buffer.from('fictional tile preview snapshot');
  const candidateSha256 = sha(candidateBytes);
  const inspect = (receipts = [], changed = {}) => {
    const receiptBytes = json({ schemaVersion: 1, receipts });
    return assessSpecification({ behaviors, clauses, cases, candidateBytes, candidateSha256,
      receiptBytes, receiptSha256: sha(receiptBytes), ...changed });
  };
  const initial = inspect();
  const criterionSha256 = initial.trace.criteria.find(row => row.id === 'reading').criterionSha256;
  const observed = [{ caseId: 'zero', criterionId: 'reading', criterionSha256, candidateSha256, outcome: 'pass' }];
  const result = inspect(observed);
  assert.deepEqual(result.crosswalk, [
    { behaviorId: 'reading', path: 'normal', clauses: [{ id: 'display', caseIds: ['zero'] }] },
    { behaviorId: 'reading', path: 'failure', clauses: [] },
    { behaviorId: 'units', path: 'normal', clauses: [] },
    { behaviorId: 'null-reading', path: 'failure', clauses: [{ id: 'null-display', caseIds: ['missing'] }] },
    { behaviorId: 'no-upload', path: 'boundary', clauses: [{ id: 'local-only', caseIds: [] }] },
  ]);
  assert.deepEqual(result.missingCrosswalk, [
    { behaviorId: 'reading', path: 'failure' }, { behaviorId: 'units', path: 'normal' },
  ]);
  assert.deepEqual(result.missingEvidence, [
    { behaviorId: 'reading', path: 'failure', reason: 'no-mapped-case' },
    { behaviorId: 'units', path: 'normal', reason: 'no-mapped-case' },
    { behaviorId: 'null-reading', path: 'failure', clauseId: 'null-display', caseId: 'missing', reason: 'unrun' },
    { behaviorId: 'no-upload', path: 'boundary', clauseId: 'local-only', reason: 'missing-case' },
  ]);
  assert.deepEqual(result.openBehaviorIds, ['reading', 'units', 'null-reading', 'no-upload']);
  assert.equal(result.trace.cases[0].status, 'evidenced');
  assert.equal(result.approval, 'not-assessed');

  const revised = inspect(observed, { behaviors: [
    { ...behaviors[0], definition: 'Display measurements with tolerance 0.05.' }, ...behaviors.slice(1),
  ] });
  assert.deepEqual(revised.trace.cases.map(({ id, status, mismatches }) => [id, status, mismatches]), [
    ['zero', 'stale', ['criterion-definition']], ['missing', 'unrun', []],
  ]);
  const linkedBoundary = inspect(observed, { cases: [...cases,
    { id: 'observe-local', clauseId: 'local-only', check: 'Observe zero transfer attempts in the offline fixture.' },
  ] });
  assert.deepEqual(linkedBoundary.missingEvidence.at(-1), {
    behaviorId: 'no-upload', path: 'boundary', clauseId: 'local-only', caseId: 'observe-local', reason: 'unrun',
  });
  assert.equal(linkedBoundary.approval, 'not-assessed');
});

test('portable brief preserves scope and the elapsed stop with missing or stale reported pins (S-54bf449b8983c55b)', () => {
  const manifestPin = { id: 'tile-schema', sha256: sha('fictional tile schema r2') };
  const notesPin = { id: 'tile-notes', sha256: sha('fictional tile notes r1') };
  const draft = { schemaVersion: 1, id: 'tile-count-review', objective: 'Compare the preview to the schema.',
    authorizedScope: 'Review only the provided fictional preview records; no access to other notes.',
    output: 'A discrepancy list', stopAfterMinutes: 12, inputs: [manifestPin, notesPin] };
  const reported = { ...manifestPin, sha256: sha('fictional tile schema r1'),
    get contents() { throw new Error('Must not inspect contents'); } };
  const result = preparePortableBrief(draft, [reported]);
  assert.deepEqual(result, { schemaVersion: 1, id: draft.id, objective: draft.objective, output: draft.output,
    authorizedScope: draft.authorizedScope, stop: { kind: 'elapsed-minutes', limit: 12 },
    dependencies: [{ ...manifestPin, status: 'wrong-pin' }, { ...notesPin, status: 'missing-pin' }],
    status: 'blocked-dependencies', receiverReadiness: 'not-assessed', action: null });
  const supplied = preparePortableBrief(draft, draft.inputs);
  assert.deepEqual(supplied.dependencies.map(row => row.status), ['matching-reported-pin', 'matching-reported-pin']);
  assert.equal(supplied.receiverReadiness, 'not-assessed');
  assert.equal(supplied.action, null);
});

test('one tutorial seed keeps both pinned objective locators and differing prerequisites, without inventing an example (S-c2749907cd2a26ba)', () => {
  const objective = (id, statement, locator) => ({ id, statement, locator, kind: 'objective' });
  const prerequisite = (id, statement, locator) => ({ id, statement, locator, kind: 'prerequisite' });
  const grid = objective('grid', 'Count marked cells on a paper grid.', 'card 1, line 4');
  const compare = objective('compare', 'Compare two recorded totals.', 'card 4, line 3');
  const marks = prerequisite('marks', 'Recognize the marked-cell symbol.', 'card 1, line 1');
  const numbers = prerequisite('numbers', 'Read two-digit numerals.', 'card 4, line 1');
  const example = { id: 'garden', kind: 'running-example', statement: 'Use the garden tile grid.', locator: 'card 1, line 7' };
  const source = (id, passages) => {
    const bytes = json({ schemaVersion: 1, id, passages });
    return { bytes, sha256: sha(bytes) };
  };
  const first = source('grid-card', [grid, marks, example]);
  const second = source('compare-card', [compare, numbers]);
  const request = { moduleId: 'tile-totals', sourceRecords: [first, second], requestedExampleId: 'train-timetable' };
  const result = draftTutorialSeed(request);
  const cited = (passage, sourceId, record) => ({ id: passage.id, statement: passage.statement,
    citation: { sourceId, sha256: record.sha256, locator: passage.locator } });
  assert.deepEqual(result, { status: 'draft-seed', moduleSeed: {
    id: 'tile-totals', objectives: [cited(grid, 'grid-card', first), cited(compare, 'compare-card', second)],
    prerequisites: [cited(marks, 'grid-card', first), cited(numbers, 'compare-card', second)],
    sourceScope: [{ id: 'grid-card', sha256: first.sha256 }, { id: 'compare-card', sha256: second.sha256 }], runningExample: null,
  }, runningExample: { id: 'train-timetable', status: 'omitted-unsupported', passages: [] } });
  assert.deepEqual(draftTutorialSeed({ ...request, requestedExampleId: 'garden' }).moduleSeed.runningExample,
    { id: 'garden', status: 'supported-by-records', passages: [cited(example, 'grid-card', first)] });
  assert.throws(() => draftTutorialSeed({ ...request, sourceRecords: [{ ...first, sha256: second.sha256 }] }), /source pin/);
});

test('only fresh corrections on changed bytes earn a bounded review queue and stop handoff (S-d42c61f27a7114e7)', () => {
  const baselineBytes = Buffer.from('west: three\neast: two\nnorth: one');
  const currentBytes = Buffer.from('west: three\neast: one\nnorth: two');
  const prior = { id: 'west', evidenceSha256: sha('west was three'), reviewQuestion: 'Was the west count transcribed correctly?' };
  const east = { id: 'east', evidenceSha256: sha('east changed to one'), reviewQuestion: 'Should east appear after north?' };
  const north = { id: 'north', evidenceSha256: sha('north changed to two'), reviewQuestion: 'Should the north label change?' };
  const sameEvidence = { ...prior, id: 'west-copy' };
  const input = { baselineBytes, currentBytes, priorCorrections: [prior], corrections: [sameEvidence, east, north],
    maxReviews: 1, stopAfterMinutes: 15, ownerId: 'tile-curator', handoffOutput: 'Review notes and remaining corrections' };
  assert.deepEqual(assessReviewLoop({ ...input, currentBytes: Buffer.from(baselineBytes) }),
    { status: 'ineligible', reason: 'unchanged-bytes', plan: null });
  assert.deepEqual(assessReviewLoop({ ...input, corrections: [sameEvidence] }),
    { status: 'ineligible', reason: 'no-new-correction-evidence', plan: null });
  assert.deepEqual(assessReviewLoop(input), { status: 'eligible-for-planning', plan: {
    snapshotSha256: sha(currentBytes), trigger: 'new-correction-evidence', queue: [east, north],
    stopOnAny: [{ kind: 'queue-drained' }, { kind: 'reviews-completed', limit: 1 }, { kind: 'elapsed-minutes', limit: 15 }],
    handoff: { when: 'on-stop', ownerId: 'tile-curator', output: input.handoffOutput, includeUnreviewed: true },
  } });
  assert.throws(() => assessReviewLoop({ ...input, maxReviews: 0 }), /loop bounds/);
});
