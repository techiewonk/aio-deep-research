import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCorpus, samplingTrail, categorizationRecord, cardSortWorksheet, journeyMap } from '../../../skills/research-qualitative-analysis/scripts/check-corpus-lineage-sampling-and-card-sort.mjs';

test('first fragment: exact document-token lineage and alternate multilingual rule', () => {
  const { docs, counts, deltas } = analyzeCorpus();
  assert.deepEqual(Object.fromEntries(docs.map(d => [d.id, d.tokens])), {
    A: ['café', 'café', 'not', 'loud'], B: ['café', 'calm'], C: ['jardín', 'jardín', 'no', 'ruido'],
    D: ['jardín', 'calme'], E: ['café', 'jardín', 'not', 'noisy'],
  });
  assert.deepEqual(counts, { café: 4, jardín: 4, not: 2, loud: 1, no: 1, ruido: 1, calme: 1, calm: 1, noisy: 1 });
  assert.deepEqual(docs.find(d => d.id === 'E').alternate, ['café-jardín', 'not', 'noisy']);
  assert.deepEqual(docs.filter(d => d.id !== 'E').map(d => d.alternate), docs.filter(d => d.id !== 'E').map(d => d.tokens));
  assert.deepEqual(deltas, [{ term: 'café', pinned: 4, alternate: 3 }, { term: 'jardín', pinned: 4, alternate: 3 },
    { term: 'café-jardín', pinned: 0, alternate: 1 }]);
});

test('first fragment: seeded topic changes survive label alignment and replay', () => {
  const data = analyzeCorpus();
  assert.deepEqual(data.vocab, ['café', 'jardín']);
  assert.deepEqual(data.runs, [
    { seed: 0, initialIds: ['A', 'C'], byId: { A: 0, B: 0, C: 1, D: 1, E: 0 } },
    { seed: 2, initialIds: ['D', 'B'], byId: { A: 1, B: 1, C: 0, D: 0, E: 0 } },
  ]);
  assert.deepEqual([data.flipSecond, data.changedIds, data.totalDocuments, data.changedPairs, data.totalPairs], [true, ['E'], 5, 4, 10]);
  assert.deepEqual(analyzeCorpus(), data);
});

test('first fragment: independent ID-based reference error tally', () => {
  const { docs, joined, labels, matrix } = analyzeCorpus();
  const human = { A: 'concern', B: 'okay', C: 'okay', D: 'concern', E: 'concern' };
  const independent = labels.map(() => labels.map(() => 0));
  assert.deepEqual(labels, ['concern', 'okay']);
  for (const { id, text } of docs) {
    const predicted = /\b(?:not|no)\b/i.test(text) ? 'concern' : 'okay';
    independent[labels.indexOf(human[id])][labels.indexOf(predicted)]++;
    assert.deepEqual(joined.filter(row => row.id === id), [{ id, expected: human[id], predicted }]);
  }
  assert.equal(joined.length, docs.length);
  assert.deepEqual(matrix, independent);
  assert.deepEqual(matrix, [[2, 1], [1, 1]]);
});

test('first fragment: rare negative case changes the sampling plan, not the stopping status', () => {
  const trail = samplingTrail();
  assert.match(trail.initialCategory, /All first-time/);
  assert.equal(trail.negativeCase.id, 'S2');
  assert.match(trail.negativeCase.quote, /first visit.*did not get a map/);
  assert.equal(trail.nextSample.firstTime, false);
  assert.equal(trail.nextSample.directions, 'after-corridor-choice');
  assert.equal(trail.nextSample.outcome, null);
  assert.equal(trail.stopping.saturation, 'unestablished');
  assert.match(trail.stopping.criterion, /repeat-visitor contrast/);
  assert.deepEqual(trail.stopping.openChecks, ['late-direction repeat-visitor contrast not observed']);
});

test('second fragment: contrast distinguishes the two boundaries without an observed result', () => {
  const { supportingCase, negativeCase, boundaries, nextSample, stopping } = samplingTrail();
  assert.match(supportingCase.quote, /direction sign only after/);
  assert.match(negativeCase.quote, /sign at the entrance/);
  assert.deepEqual(boundaries.map(b => [b.id, b.proposedCasePrediction]), [['B1', 'no-map'], ['B2', 'map']]);
  assert.match(boundaries[0].rule, /first-time and directions appear after/);
  assert.match(boundaries[1].rule, /regardless of visit history/);
  assert.match(nextSample.rationale, /Hold late directions constant.*vary first-time status/);
  assert.equal(nextSample.status, 'proposed');
  assert.equal(nextSample.outcome, null);
  assert.equal(stopping.saturation, 'unestablished');
});

test('second fragment: mock labels retain exact evidence and reject the fabricated metric', () => {
  const data = categorizationRecord();
  const locations = items => items.map(item => [item.label, item.evidence.map(row => row.id)]);
  assert.equal(data.review, 'supplied-mock-decisions');
  assert.deepEqual(locations(data.accepted), [['hours discoverability', ['R1', 'R2']], ['room identification', ['R3']]]);
  assert.deepEqual(locations(data.rejected), [['staff hostility', ['R2']]]);
  assert.match(data.rejected[0].rationale, /does not mention staff/);
  for (const item of [...data.accepted, ...data.rejected]) {
    for (const excerpt of item.evidence) assert.deepEqual(excerpt, data.rows.find(row => row.id === excerpt.id));
  }
  assert.deepEqual(data.excludedFields, [{ field: 'metric', reason: 'No outcome measurements in the source rows.' }]);
  assert.doesNotMatch(JSON.stringify(data), /estimated booking uplift|0\.32/);
});

test('second fragment: pair-wise card denominators exclude the omission and keep label test pending', () => {
  const data = cardSortWorksheet();
  assert.deepEqual(data.sorts.map(({ id, groups }) => [id, ['A', 'B', 'C'].filter(card => !groups.flat().includes(card))]), [
    ['T1', []], ['T2', []], ['T3', []], ['T4', ['A']],
  ]);
  assert.deepEqual(data.pairs.map(row => [row.cards.join(''), row.together, row.eligible, row.fraction]), [
    ['AB', 0, 3, [0, 3]], ['AC', 2, 3, [2, 3]], ['BC', 2, 4, [2, 4]],
  ]);
  assert.deepEqual(data.ambiguous, [{ card: 'C', placements: [
    { sortId: 'T1', anchor: 'A' }, { sortId: 'T2', anchor: 'A' }, { sortId: 'T3', anchor: 'B' }, { sortId: 'T4', anchor: 'B' },
  ] }]);
  assert.equal(data.labelValidation.status, 'pending');
  assert.equal(data.labelValidation.result, null);
  assert.match(data.labelValidation.separateTest, /new group/);
});

test('second fragment: three journey excerpts distinguish lost confirmation, gaps, motives and remedies', () => {
  const data = journeyMap();
  const [task, workaround, unmet, missing] = data.stages;
  assert.deepEqual(data.stages.map(s => [s.stage, s.evidence.map(e => e.id)]), [
    ['task', ['J1']], ['workaround', ['J2']], ['unmet-outcome', ['J3']], ['room-pickup', []],
  ]);
  assert.deepEqual([task.evidence[0], workaround.evidence[0], unmet.evidence[0]], data.excerpts);
  assert.match(workaround.evidence[0].text, /confirmation vanished.*notebook/);
  assert.match(unmet.summary, /booking status itself was not verified/);
  assert.equal(missing.status, 'missing-evidence');
  assert.equal(missing.summary, null);
  assert.deepEqual(data.hypotheses.map(h => [h.type, h.status, h.supportingEvidence]), [['social-motive', 'unconfirmed', []]]);
  assert.deepEqual(data.proposedRemedies.map(r => [r.status, r.motivatedBy, r.outcome]), [['proposed-unverified', ['J2', 'J3'], null]]);
});
