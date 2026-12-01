import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { certaintyCrosswalk, citationSnapshotReport, frozenCorpusTables, traceSubquestions } from '../../../skills/research-evidence-synthesis/scripts/check-subquestion-trace-and-citation-snapshot.mjs';
import { deriveCitationReceipt } from '../../../skills/research-scholarly-search/scripts/check-held-citation-projection.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const anchor = (studyId, result) => ({ sourceSha256: sha(`${studyId}\n${result}`), locator: 'line 2', result });
const finding = (id, searchId, studyId, relationship, result) => ({ id, searchId, studyId, relationship, ...anchor(studyId, result) });
function traceFixture() {
  const completion = 'More puzzles completed without a timer.';
  const enjoyment = 'Enjoyment responses differed by puzzle.';
  const sharedRevision = sha(`Puzzle-A\n${completion}\n${enjoyment}`);
  return {
    questions: [
      { id: 'completion', prompt: 'Do picture clues improve puzzle completion?', status: 'narrowed', conclusion: 'Describe untimed puzzles separately; do not generalize to timed puzzles.' },
      { id: 'enjoyment', prompt: 'Do picture clues change puzzle enjoyment?', status: 'unresolved', conclusion: 'One result does not resolve the question.' },
    ],
    searches: [
      { id: 'broad', questionId: 'completion', round: 1, query: 'picture clues puzzle completion', trigger: null },
      { id: 'enjoy', questionId: 'enjoyment', round: 1, query: 'picture clues enjoyment', trigger: null },
      { id: 'timing', questionId: 'completion', round: 2, query: 'picture clues puzzle completion timed vs untimed', trigger: 'F2' },
    ],
    findings: [
      { ...finding('F1', 'broad', 'Puzzle-A', 'supports', completion), sourceSha256: sharedRevision },
      finding('F2', 'broad', 'Puzzle-B', 'contradicts', 'Fewer puzzles completed in timed sessions.'),
      { ...finding('F3', 'enjoy', 'Puzzle-A', 'unclear', enjoyment), sourceSha256: sharedRevision, locator: 'line 3' },
      finding('F4', 'timing', 'Puzzle-B', 'unclear', 'The timed report has no untimed comparison.'),
    ],
  };
}

const f1 = 'F-c855a5483b68f790';
test(`${f1} eb09e476 original: two subquestions retain coverage and conflicting paths without double counting`, () => {
  const receipt = traceSubquestions(traceFixture());
  assert.deepEqual(receipt.traces.map(row => [row.id, row.studyIds]), [
    ['completion', ['Puzzle-A', 'Puzzle-B']], ['enjoyment', ['Puzzle-A']],
  ]);
  assert.deepEqual(receipt.traces[0].searches[0].findings.map(row => row.relationship), ['supports', 'contradicts']);
  const [completion, enjoyment] = receipt.traces.map(row => row.searches[0].findings[0]);
  assert.equal(completion.sourceSha256, enjoyment.sourceSha256);
  assert.deepEqual([completion.locator, enjoyment.locator], ['line 2', 'line 3']);
  assert.deepEqual(receipt.distinctStudyIds, ['Puzzle-A', 'Puzzle-B']);
  assert.match(receipt.limits, /not independent corroboration/);
});
test(`${f1} eb09e476 consolidated: contradictory anchor leads to a targeted search and narrowed statement`, () => {
  const input = traceFixture();
  const { traces: [completion], distinctStudyIds } = traceSubquestions(input);
  const [initial, followUp] = completion.searches;
  const contradiction = initial.findings.find(row => row.id === followUp.trigger);
  assert.deepEqual(contradiction, { id: 'F2', studyId: 'Puzzle-B', relationship: 'contradicts',
    ...anchor('Puzzle-B', 'Fewer puzzles completed in timed sessions.') });
  assert.equal(followUp.query, 'picture clues puzzle completion timed vs untimed');
  assert.equal(completion.status, 'narrowed');
  assert.match(completion.conclusion, /do not generalize/);
  assert.equal(distinctStudyIds.filter(id => id === 'Puzzle-A').length, 1);
});

const result = (studyId, population, applicability, applicabilityReason, direction, value) =>
  ({ studyId, population, applicability, applicabilityReason, direction, ...anchor(studyId, value) });
function outcomeFixture() {
  return {
    pico: { population: 'Adults in puzzle workshops', intervention: 'Illustrated puzzle instructions', comparator: 'Text-only instructions' },
    outcomes: [
      { id: 'completion', kind: 'benefit', measure: 'Puzzle completion', results: [
        result('Workshop-A', 'Adults in puzzle workshops', 'direct', 'Matches the target population and task.', 'positive', '8 more completions per 100.'),
        result('Workshop-B', 'Adults in puzzle workshops', 'direct', 'Matches the target population and task.', 'null', 'No difference reported.'),
        result('Workshop-C', 'Children in puzzle workshops', 'indirect', 'The age group differs from the adult target.', 'positive', '12 more completions per 100.'),
      ], proposedDowngrades: [
        { domain: 'indirectness', reason: 'The child proxy may not transfer to adults.', refs: ['Workshop-C'] },
        { domain: 'missing-results', reason: 'A registered completion result is unavailable.', refs: ['Gap-A'] },
      ] },
      { id: 'discomfort', kind: 'harm', measure: 'Self-reported wrist discomfort', results: [
        result('Workshop-A', 'Adults in puzzle workshops', 'direct', 'Matches the target population and task.', 'unclear', 'Interval: −6 to +9 reports per 100.'),
      ], proposedDowngrades: [
        { domain: 'imprecision', reason: 'The interval spans both fewer and more reports.', refs: ['Workshop-A'] },
        { domain: 'missing-results', reason: 'A registered discomfort result is unavailable.', refs: ['Gap-B'] },
      ] },
    ],
    registryGaps: [
      { id: 'Gap-A', outcomeId: 'completion', studyId: 'Workshop-D', registry: 'Fictional Workshop Trial Registry', locator: 'Snapshot R1 / record D / completion', status: 'results-unavailable' },
      { id: 'Gap-B', outcomeId: 'discomfort', studyId: 'Workshop-B', registry: 'Fictional Workshop Trial Registry', locator: 'Snapshot R1 / record B / discomfort', status: 'results-unavailable' },
    ],
  };
}

test(`${f1} 65a170c2 original: outcome-specific reasons and registry coverage, not a study-wide score`, () => {
  const receipt = certaintyCrosswalk(outcomeFixture());
  const [benefit, harm] = receipt.outcomes;
  assert.deepEqual(benefit.proposedDowngrades[0], { domain: 'indirectness', reason: 'The child proxy may not transfer to adults.', refs: ['Workshop-C'] });
  assert.deepEqual(harm.proposedDowngrades[0], { domain: 'imprecision', reason: 'The interval spans both fewer and more reports.', refs: ['Workshop-A'] });
  assert.deepEqual(receipt.outcomes.map(row => row.registryGaps.map(gap => gap.id)), [['Gap-A'], ['Gap-B']]);
  assert.equal(Object.hasOwn(receipt, 'score'), false);
  assert.match(receipt.limits, /no certainty grade, study-wide score/);
});
test(`${f1} 8be46604 original: direct adults and pediatric proxy retain unequal applicability`, () => {
  const [benefit] = certaintyCrosswalk(outcomeFixture()).outcomes;
  assert.deepEqual(benefit.results.map(row => [row.studyId, row.applicability, row.applicabilityReason]), [
    ['Workshop-A', 'direct', 'Matches the target population and task.'],
    ['Workshop-B', 'direct', 'Matches the target population and task.'],
    ['Workshop-C', 'indirect', 'The age group differs from the adult target.'],
  ]);
  assert.deepEqual(benefit.proposedDowngrades.filter(row => row.domain === 'indirectness').map(row => row.refs), [['Workshop-C']]);
});
test(`${f1} c0ef4919 original: unavailable results limit the proposal but are not negative observations`, () => {
  const [benefit, harm] = certaintyCrosswalk(outcomeFixture()).outcomes;
  assert.deepEqual(benefit.results.map(row => [row.studyId, row.direction]), [['Workshop-A', 'positive'], ['Workshop-B', 'null'], ['Workshop-C', 'positive']]);
  assert.deepEqual(harm.results.map(row => [row.studyId, row.direction]), [['Workshop-A', 'unclear']]);
  assert.deepEqual(harm.proposedDowngrades[1], { domain: 'missing-results', reason: 'A registered discomfort result is unavailable.', refs: ['Gap-B'] });
  assert.equal(benefit.registryGaps[0].studyId, 'Workshop-D');
  assert.equal(harm.registryGaps[0].studyId, 'Workshop-B');
});
for (const criterion of ['65a170c2', '8be46604', 'c0ef4919']) {
  test(`${f1} ${criterion} consolidated: separate study paths, indirectness, and unavailable registry rows`, () => {
    const input = outcomeFixture();
    const { pico, outcomes: [benefit, harm] } = certaintyCrosswalk(input);
    assert.deepEqual(pico, input.pico);
    assert.deepEqual([benefit.kind, harm.kind], ['benefit', 'harm']);
    assert.deepEqual(benefit.results, input.outcomes[0].results);
    assert.deepEqual(harm.results, input.outcomes[1].results);
    assert.equal(benefit.results.find(row => row.studyId === 'Workshop-C').applicability, 'indirect');
    assert.deepEqual([benefit, harm].map(row => row.registryGaps[0].status), ['results-unavailable', 'results-unavailable']);
    assert.ok([benefit, harm].every(row => row.registryGaps.every(gap => !row.results.some(result => result.studyId === gap.studyId))));
  });
}

test(`${f1} rejects a cross-question trigger, a cross-outcome link and relabeling unavailable as negative`, () => {
  const trace = traceFixture();
  trace.searches[2].questionId = 'enjoyment';
  assert.throws(() => traceSubquestions(trace), /earlier contradictory finding on the same subquestion/);
  const crosswalk = outcomeFixture();
  crosswalk.outcomes[1].proposedDowngrades[1].refs = ['Gap-A'];
  assert.throws(() => certaintyCrosswalk(crosswalk), /matching evidence for this outcome/);
  const unavailable = outcomeFixture();
  unavailable.outcomes[1].results.push({ ...unavailable.outcomes[1].results[0], studyId: 'Workshop-B', direction: 'negative' });
  assert.throws(() => certaintyCrosswalk(unavailable), /cannot also be counted/);
});

const f2 = 'F-e6653957e4195f78';
const snapshot = (id, inclusionPolicy, counts, metadata = {}) => ({ id, inclusionPolicy, counts,
  capturedOn: '2025-01-10', provider: 'Fictional Puzzle Index', coverage: 'complete', ...metadata });
const policies = () => [snapshot('A', 'Journal articles only', [9, 3, 5, 1]),
  snapshot('B', 'Journal articles and proceedings', [7, 1, 2, 0])];
function corpusFixture() {
  return { snapshotId: 'puzzles-2025-01', capturedOn: '2025-01-10', yearWindow: [2020, 2024],
    yearCoverage: [{ year: 2020, status: 'complete' }, { year: 2021, status: 'unavailable' },
      { year: 2022, status: 'complete' }, { year: 2023, status: 'complete' }],
    papers: [
      { id: 'C1', year: 2022, journalCandidates: ['Puzzle Letters'] },
      { id: 'C2', year: 2023, journalCandidates: ['Puzzle Letters'] },
      { id: 'R1', year: 2020, journalCandidates: ['Game Notes'] },
      { id: 'R2', year: 2020, journalCandidates: ['Game Notes'] },
      { id: 'P5', year: null, journalCandidates: ['Puzzle Letters'] },
      { id: 'P6', year: 2022, journalCandidates: ['Puzzle Letters', 'Game Notes'] },
    ],
  };
}

test(`${f2} 8802137e original: exact h-indices under different inclusion policies, no ranking`, () => {
  const receipt = citationSnapshotReport(policies());
  assert.deepEqual(receipt.metrics.map(row => [row.id, row.heldHIndex, row.inclusionPolicy]), [
    ['A', 3, 'Journal articles only'], ['B', 2, 'Journal articles and proceedings'],
  ]);
  assert.deepEqual(receipt.comparison, { status: 'withheld', reasons: ['different-inclusion-policies'] });
  assert.deepEqual(Object.keys(receipt.comparison).sort(), ['reasons', 'status']);
});
test(`${f2} c4b94d84 original: six papers reconcile with missing year and ambiguous journal bins`, () => {
  const receipt = frozenCorpusTables(corpusFixture());
  assert.equal(receipt.totalWorks, 6);
  assert.deepEqual(receipt.yearBins.map(row => [row.year, row.heldCount]), [[2020, 2], [2021, 0], [2022, 2], [2023, 1], [2024, 0], [null, 1]]);
  assert.deepEqual(receipt.journalBins, [{ journal: null, heldCount: 1 }, { journal: 'Puzzle Letters', heldCount: 3 }, { journal: 'Game Notes', heldCount: 2 }]);
  assert.equal(receipt.ambiguousJournals, 1);
});
for (const criterion of ['8802137e', 'c4b94d84']) {
  test(`${f2} ${criterion} consolidated: reconcile both tables and withhold a mismatched-policy comparison`, () => {
    const { totalWorks, yearBins, journalBins } = frozenCorpusTables(corpusFixture());
    for (const bins of [yearBins, journalBins]) assert.equal(bins.reduce((sum, row) => sum + row.heldCount, 0), totalWorks);
    assert.deepEqual(yearBins.at(-1), { year: null, heldCount: 1, coverage: 'unknown-year' });
    assert.deepEqual(journalBins[0], { journal: null, heldCount: 1 });
    assert.deepEqual(citationSnapshotReport(policies()).comparison, { status: 'withheld', reasons: ['different-inclusion-policies'] });
  });
}

test(`${f2} c7fd96b7 original: pinned co-citation counts two witnesses despite one repeated edge; year coverage stays partial`, () => {
  const corpus = corpusFixture();
  const works = corpus.papers.map(paper => paper.id);
  const hold = Buffer.from(JSON.stringify([2, works, [], works.map(work => [work, 'complete'])]));
  const edges = Buffer.from('citing\tcited\nC1\tR1\nC1\tR2\nC2\tR1\nC2\tR2\nC1\tR1\n');
  const edgePin = sha(edges);
  const receipt = deriveCitationReceipt(hold, sha(hold), edges, edgePin);
  assert.equal(receipt.directedEdgeCount, 4);
  assert.equal(receipt.coCitation.length, 1);
  const [pair] = receipt.coCitation;
  assert.deepEqual([pair.works, pair.weight, pair.via], [['R1', 'R2'], 2, ['C1', 'C2']]);
  assert.deepEqual(pair.witnesses[0].edges[0].locators, [{ sha256: edgePin, line: 2 }, { sha256: edgePin, line: 6 }]);
  assert.deepEqual(frozenCorpusTables(corpus).yearBins.filter(row => row.year !== null && row.coverage !== 'complete'), [
    { year: 2021, heldCount: 0, coverage: 'unavailable' }, { year: 2024, heldCount: 0, coverage: 'unqueried' },
  ]);
});
test(`${f2} c7fd96b7 consolidated: held counts 8,4,3,1 yield h=3, undated partial snapshot is withheld`, () => {
  const receipt = citationSnapshotReport([snapshot('held', 'Articles', [8, 4, 3, 1]),
    snapshot('partial', 'Articles', [10, 7], { capturedOn: null, coverage: 'partial' })]);
  assert.equal(receipt.metrics[0].heldHIndex, 3);
  assert.deepEqual(receipt.comparison, { status: 'withheld', reasons: ['undated-snapshot', 'partial-coverage'] });
});

function laterTraceFixture() {
  const input = traceFixture();
  input.questions[0] = { ...input.questions[0], status: 'unresolved', conclusion: 'The held searches do not resolve the timed-versus-untimed difference.' };
  input.searches[2] = { ...input.searches[2], round: 3, query: 'timed puzzle picture clues matched untimed control' };
  input.searches.reverse();
  return input;
}
test(`${f2} 0e76c00c original: initial search and contradictory finding lead to later query and explicit unresolved state`, () => {
  const { traces: [trace] } = traceSubquestions(laterTraceFixture());
  const [initial, later] = trace.searches;
  assert.deepEqual([initial.id, initial.round, initial.query], ['broad', 1, 'picture clues puzzle completion']);
  assert.equal(initial.findings.find(row => row.id === later.trigger).relationship, 'contradicts');
  assert.deepEqual([later.round, later.query], [3, 'timed puzzle picture clues matched untimed control']);
  assert.deepEqual([trace.status, trace.conclusion], ['unresolved', 'The held searches do not resolve the timed-versus-untimed difference.']);
});
test(`${f2} 0e76c00c consolidated: retained trigger and unresolved conclusion do not inflate shared study coverage`, () => {
  const receipt = traceSubquestions(laterTraceFixture());
  const [trace, other] = receipt.traces;
  assert.deepEqual(trace.studyIds, ['Puzzle-A', 'Puzzle-B']);
  assert.deepEqual(other.studyIds, ['Puzzle-A']);
  assert.deepEqual(receipt.distinctStudyIds, ['Puzzle-A', 'Puzzle-B']);
  assert.deepEqual([trace.searches[1].trigger, trace.status], ['F2', 'unresolved']);
});

test(`${f2} duplicate metadata rows fold only when they agree; invalid counts are not silently discarded`, () => {
  const corpus = corpusFixture();
  corpus.papers.push({ ...corpus.papers[0] });
  const duplicate = frozenCorpusTables(corpus);
  assert.equal(duplicate.totalWorks, 6);
  assert.deepEqual(duplicate.duplicateRows, [{ id: 'C1', firstIndex: 0, duplicateIndex: 6 }]);
  corpus.papers.at(-1).year = 2024;
  assert.throws(() => frozenCorpusTables(corpus), /conflicting metadata/);
  const inputs = policies();
  inputs[1].counts.push(-1);
  assert.throws(() => citationSnapshotReport(inputs), /invalid or duplicate citation snapshot/i);
});
