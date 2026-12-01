import assert from 'node:assert/strict';
import test from 'node:test';
import { pin } from '../../skills/research-novelty-challenge/scripts/check-endpoint-overlap-prior-art-and-disclosure-review.mjs';
import { buildPatentClaimMap } from '../../skills/research-novelty-challenge/scripts/check-local-patent-evidence-register.mjs';
import {
  assessGapOptions, candidateRevision, compareCandidateReceipts, mapDisclosure, rankGapEntries,
  registerWithUnresolvedPriority, reviewContributions, reviewPositioning,
} from '../../skills/research-novelty-challenge/scripts/check-local-novelty-evidence-records.mjs';

const asOf = '2040-01-31';
const publishedOn = '2040-01-10';
const located = (locator, passage) => ({ locator, passage, revisionSha256: pin(passage) });
const division = 'Sorting paper tabs by placement';
const exact = { task: 'match', mechanism: 'match', evaluation: 'match' };
const taskOnly = { task: 'match', mechanism: 'different', evaluation: 'different' };
const comparison = (id, claimId, citationId, timing, axes, options = {}) => ({
  id, claimId, citationId, timing, axes, access: 'full-text', overlap: 'Same sorting topic', delta: 'Different placement boundary',
  identificationConcern: null, source: { publishedOn, ...located('Results §2', `${id}: recorded placement comparison`) }, ...options,
});

const claims = [division, 'No tab comparison uses width'].map((text, i) => ({
  id: `claim-${i}`, text, revisionSha256: pin(text), primaryReviewer: 'fixture-first', gapCriterion: 'A located comparison',
  search: { id: `search-${i}`, from: '2040-01-01', through: '2040-01-20', completedOn: '2040-01-21',
    queries: [{ query: 'tab placement', status: 'completed' }], exceptions: [] }, secondReview: null,
}));
claims[0].narrowing = { comparisonId: 'earlier', scope: 'Only the untested diagonal layout', reason: 'The horizontal layout is already represented.' };
claims[1].secondReview = { reviewer: 'fixture-second', claimId: claims[1].id, claimRevisionSha256: claims[1].revisionSha256,
  searchId: claims[1].search.id, reviewedOn: '2040-01-22' };
const contributionInput = { asOf, claims, citations: [{ id: 'ref-a', workId: 'work-a' }, { id: 'ref-b', workId: 'work-b' },
  { id: 'ref-b-copy', workId: 'work-b' }], comparisons: [
  comparison('concurrent', 'claim-0', 'ref-a', 'concurrent', taskOnly),
  comparison('earlier', 'claim-0', 'ref-b', 'earlier', exact, { overlap: 'Same horizontal task, mechanism and metric', delta: 'No horizontal delta' }),
  comparison('width-study', 'claim-1', 'ref-a', 'earlier', { ...taskOnly, evaluation: 'match' },
    { overlap: 'Same width outcome only', identificationConcern: 'Paired comparison and unpaired design are not interchangeable.' }),
  comparison('summary', 'claim-1', 'ref-b-copy', 'unknown', exact,
    { access: 'abstract-only', overlap: 'An unsupported exact match', identificationConcern: 'Identification is not described in the held abstract.' }),
] };

test('claim ledger distinguishes crowded proximity, located duplication, and unperformed review', () => {
  const result = reviewContributions(contributionInput);
  const [first, second] = result.claims;
  assert.deepEqual(first.comparisons.map(row => [row.timing, row.proximity]), [['concurrent', 'task-only'], ['earlier', 'direct-duplication']]);
  assert.equal(first.comparisons[1].evidence.locator, 'Results §2');
  assert.deepEqual(first.disposition, { state: 'proposed-narrowing', ...claims[0].narrowing, claimRevisionSha256: claims[0].revisionSha256 });
  assert.equal(first.secondJudgment, 'unperformed');
  assert.equal(first.noveltyVerdict, null);
  assert.equal(second.secondJudgment, 'current'); // Synthetic attestation only.
  assert.equal(second.disposition, null);
  assert.equal(second.noveltyVerdict, null);
  assert.deepEqual(result.unreviewedClaimIds, ['claim-0']);
  assert.deepEqual([result.citationCount, result.uniqueWorkCount, result.uniqueWorkShortfall], [3, 2, 1]);
  assert.match(result.tsv, /\toverlap\tdelta\tidentificationConcern\n/u);
  assert.equal(second.comparisons[0].overlap, 'Same width outcome only');
  assert.equal(second.comparisons[0].proximity, 'adjacent');
  assert.match(second.comparisons[0].identificationConcern, /unpaired/u);
  assert.equal(second.comparisons[1].overlap, 'unknown');
  assert.equal(second.comparisons[1].evidence, null);
  assert.equal(second.comparisons[1].proximity, 'no-established-match');
});

test('disclosure ties alternative features to drawing labels and excludes uncleared or unresolved material', () => {
  const source = { id: 'note', publishedOn, ...located('Note §2', 'Base and side tab.') };
  const input = {
    disclosure: located('Disclosure §1', 'A paper card has a base and one of two optional tabs.'),
    core: [{ id: 'base' }], variants: [{ id: 'side', requires: ['base'] }, { id: 'top', requires: ['base', 'undefined-slot'] }], sources: [source],
    drawing: { locator: 'Fig. 1', elements: [
      { id: 'A', featureId: 'side', locator: 'Fig. 1 A', sourceId: 'note' },
      { id: 'B', featureId: 'top', dependencyIds: ['missing-core-feature'], locator: 'Fig. 1 B', sourceId: 'missing-note' },
      { id: 'C', featureId: 'base', locator: 'Fig. 1 C', sourceId: 'note' },
    ] }, alternatives: [
      { id: 'side-card', featureIds: ['base', 'side'], labelIds: ['A'] },
      { id: 'top-card', featureIds: ['base', 'top'], labelIds: ['B'] },
    ],
  };
  assert.deepEqual(mapDisclosure(input).handoffCandidates, []);
  const result = mapDisclosure({ ...input, fixtureClearedIds: ['note', 'base', 'side', 'A', 'B', 'top', 'top-card', 'side-card'] });
  assert.deepEqual(result.variants[0].requires, ['base']);
  assert.deepEqual(result.alternatives[0].features, [{ id: 'base', role: 'necessary' }, { id: 'side', role: 'optional' }]);
  assert.deepEqual(result.alternatives.map(row => row.drawing.map(label => [label.locator, label.featureId])),
    [[['Fig. 1 A', 'side']], [['Fig. 1 B', 'top']]]);
  assert.deepEqual(result.alternatives[1].undefinedDependencies, ['undefined-slot', 'missing-core-feature']);
  assert.equal(result.alternatives[1].status, 'open');
  assert.deepEqual(result.alternatives[1].unsourcedLabels, ['B']);
  assert.deepEqual(result.handoffCandidates.map(row => row.id), ['base', 'side', 'A']);
  assert.deepEqual(result.embodimentCandidates, ['side-card']);
  assert.equal(result.externalDisclosure, 'not-authorized');
  assert.throws(() => mapDisclosure({ ...input, alternatives: [{ id: 'mislabeled', featureIds: ['base'], labelIds: ['A'] }] }), /point to a feature/u);
});

test('a material pivot expires its receipt, inaccessible work is unverified, and the author is not independent', () => {
  const original = { question: 'Do paper tabs sort in order?', population: 'Square tabs', mechanism: 'Color grouping', evaluation: 'Order count' };
  const active = { ...original, population: 'Round tabs' };
  const closestWork = { id: 'toy-work', access: 'held', ...located('§3', 'Square-tab ordering report') };
  const receipt = (candidateId, scope, reviewer) => ({ candidateId, reviewer, candidateRevisionSha256: candidateRevision(scope),
    workId: closestWork.id, workRevisionSha256: closestWork.revisionSha256, workLocator: closestWork.locator });
  const output = compareCandidateReceipts([
    { id: 'pivot', author: 'original-author', scope: active, closestWork, receipt: receipt('pivot', original, 'second-reader') },
    { id: 'blocked', author: 'original-author', scope: active, closestWork: { id: closestWork.id, access: 'inaccessible', reason: 'Not in held export' },
      receipt: receipt('blocked', active, 'second-reader') },
    { id: 'own', author: 'original-author', scope: original, closestWork, receipt: receipt('own', original, 'original-author') },
  ]);
  assert.notEqual(output[0].revisionSha256, candidateRevision(original));
  assert.equal(output[0].receiptStatus, 'stale');
  assert.equal(output[1].receiptStatus, 'unverified');
  assert.equal(output[1].comparison, 'unverified');
  assert.equal(output[2].receiptStatus, 'current-record');
  assert.equal(output[2].independence, 'not-independent');
  assert.ok(output.every(row => row.novelty === 'provisional'));
});

const observation = (id, kind, measure, extra = {}) => ({ id, kind, access: 'full-text', eligible: true, publishedOn,
  measure, datasetId: null, ...located('Archive §2', `${id}: ${kind} for paper tabs`), ...extra });
const gap = (id, observations, extra = {}) => ({ id, measure: 'tab-width', scope: 'Round paper tabs only', observations,
  coverage: { mode: 'targeted-local-search', locator: 'Query note 3', query: 'round tab width', limitation: 'Only the held toy archive was queried',
    nextEvidence: 'Find a located study with the same measure in the round-tab group.' }, ...extra });

test('scoped gaps separate incomplete coverage, positive need, incompatible measures and a closing result', () => {
  const missing = gap('missing-cell', [{ id: 'unavailable', kind: 'counterexample', access: 'unavailable', reason: 'Missing pages', datasetId: null }]);
  missing.coverage.mode = 'incomplete-index';
  const gaps = [missing,
    gap('need', [observation('need-note', 'unmet-need', 'tab-width')]),
    gap('conflict', [observation('conflicting-study', 'measure-conflict', 'area-bin')]),
    gap('closed', [observation('exact-study', 'counterexample', 'tab-width'), observation('abstract', 'counterexample', 'tab-width',
      { access: 'abstract-only' }), observation('index-note', 'coverage', 'tab-width')]),
  ];
  const [coverage, need, conflict, closed] = assessGapOptions(gaps);
  assert.deepEqual([coverage.action, need.action, conflict.action, closed.action],
    ['verify-coverage', 'investigate-measurement-need', 'reconcile-measures', 'close-scoped-absence']);
  assert.equal(coverage.endpoint.disposition, 'provisional');
  assert.equal(coverage.endpoint.blocked[0].reason, 'Missing pages');
  assert.match(coverage.coverage.nextEvidence, /same measure/u);
  assert.equal(need.positiveNeed[0].id, 'need-note');
  assert.equal(conflict.endpoint.incompatible[0].measure, 'area-bin');
  assert.equal(closed.endpoint.matches[0].id, 'exact-study');
  assert.equal(closed.coverage.locator, 'Query note 3');
  assert.deepEqual(closed.clusters.counterexample.map(row => row.confidence), ['located', 'lower']);
  assert.equal(closed.clusters.coverage[0].id, 'index-note');
  const [abstractOnly] = assessGapOptions([gap('not-closed', [gaps[3].observations[1]])]);
  assert.equal(abstractOnly.endpoint.disposition, 'provisional');
});

test('entry ranking does not confuse five publications with five independent datasets', () => {
  const validation = (id, datasetId) => observation(id, 'validation', 'tab-width', { datasetId });
  const popular = gap('popular', Array.from({ length: 5 }, (_, i) => validation(`paper-${i}`, 'one-dataset')));
  const sparse = gap('sparse', [validation('study-a', 'set-a'), validation('study-b', 'set-b')]);
  const results = rankGapEntries([popular, sparse]);
  assert.deepEqual(results.map(row => [row.id, row.validationCount, row.datasetCount]), [['sparse', 2, 2], ['popular', 5, 1]]);
  assert.match(results[1].rationale, /not publication volume/u);
});

const patentEvidence = (sourceId, locator, excerpt) => ({ sourceId, locator, excerpt, revisionSha256: pin(excerpt) });
const publication = (jurisdiction, publicationId, familyId) => ({
  type: 'utility', jurisdiction, publicationId, familyId, title: 'Paper tab card', classifications: [], assignees: [],
  status: { value: 'Listed', capturedOn: publishedOn, evidence: patentEvidence(publicationId, 'Register row 1', 'Listed') }, claims: [
    { number: 1, evidence: patentEvidence(publicationId, 'Claim 1', 'A paper card with a fold.') },
    { number: 4, evidence: patentEvidence(publicationId, 'Claim 4', 'A paper card with a colored tab.') },
  ],
});
const patentInput = {
  asOf, records: [publication('AX', 'T01', 'priority-a'), publication('BY', 'T09', 'priority-a'), publication('AX', 'T22', 'priority-b')],
  coverage: {
    register: { from: '2040-01-01', through: publishedOn, state: 'no-gap-recorded', reason: 'Toy export', evidence: patentEvidence('export', 'Header', 'January extract') },
    classification: { state: 'incomplete', reason: 'Neighbor class omitted', evidence: patentEvidence('export', 'Coverage §2', 'Neighbor absent') },
    nonPatentIndex: { state: 'no-gap-recorded', reason: 'One cited paper appears', evidence: patentEvidence('export', 'References §1', 'Paper entry') },
  }, citations: [{ from: 'utility:AX:T01', paperId: 'paper-tab', evidence: patentEvidence('T01', 'References item 1', 'Paper entry') }],
};

test('existing patent claim mapping groups supplied families and leaves unmatched features unresolved', () => {
  const { register, features } = buildPatentClaimMap(patentInput, [
    { id: 'fold', matches: [{ memberId: 'utility:AX:T01', claimNumber: 1 }] },
    { id: 'color', matches: [{ memberId: 'utility:BY:T09', claimNumber: 4 }] }, { id: 'slot', matches: [] },
  ]);
  assert.equal(register.familyCount, 2);
  assert.deepEqual(register.families.map(family => [family.id, family.members.length]), [['priority-a', 2], ['priority-b', 1]]);
  assert.ok(register.families.flatMap(family => family.members).every(row => row.title === 'Paper tab card'));
  assert.deepEqual(features.map(row => row.claims.map(claim => claim.evidence.locator)), [['Claim 1'], ['Claim 4'], []]);
  assert.equal(features[2].state, 'unresolved');
  assert.equal(register.freedomToOperate, 'not-assessed');
});

test('unresolved priority stays outside resolved counts without losing jurisdictions or directed references', () => {
  const result = registerWithUnresolvedPriority(patentInput, [{ id: 'utility:CZ:T99', reason: 'Two possible parent entries',
    evidence: located('Export row 4', 'Priority: T01 or T22') }]);
  assert.equal(result.resolvedPublicationCount, 3);
  assert.equal(result.familyCount, 2);
  assert.deepEqual(result.families[0].members.map(row => row.jurisdiction), ['AX', 'BY']);
  assert.equal(result.unresolvedPriority[0].state, 'unresolved');
  assert.deepEqual(result.citations.map(row => [row.from, row.type, row.to]), [['utility:AX:T01', 'patent-to-paper', 'paper:paper-tab']]);
  assert.equal(result.coverage.classification.state, 'incomplete');
  assert.throws(() => registerWithUnresolvedPriority(patentInput, [{ id: 'utility:AX:T01', reason: 'Conflict', evidence: located('Row 1', 'Repeated') }]), /distinct typed publication/u);
});

test('related work narrows the introduction claim and separates omission from key errors', () => {
  const positioned = reviewPositioning({ introduction: located('Intro ¶3', 'No paper tab format has been measured.'),
    section: located('Related work §2', 'Widths [wide] and colors [color]. See [curvee].'), bibliographyKeys: ['wide', 'color', 'curve'],
    comparators: [
      { key: 'wide', role: 'counterexample', evidence: located('Width report §2', 'Widths for square tabs.'), contribution: 'Reports square-tab widths', reason: 'Direct width precedent', decision: 'include', locator: 'Related work §2 ¶1' },
      { key: 'color', role: 'counterexample', evidence: located('Color report §4', 'Color bins for square tabs.'), contribution: 'Reports color groups', reason: 'Independent scope counterexample', decision: 'include', locator: 'Related work §2 ¶1' },
      { key: 'curve', role: 'plausible-comparator', evidence: located('Curved-tab note §1', 'Sketch of round tabs.'), contribution: 'Describes a curved format', reason: 'Add as task-adjacent; sketch has no width measurement', decision: 'include', locator: 'Related work §2 ¶2' },
    ], citations: [ { id: 'a', key: 'wide', locator: 'Related work §2 ¶1' }, { id: 'b', key: 'color', locator: 'Related work §2 ¶1' },
      { id: 'c', key: 'curvee', locator: 'Related work §2 ¶3' } ],
    proposal: { scope: 'Round-tab width under the stated fixture only', introNote: 'Replace the universal gap at Intro ¶3.' },
  });
  assert.deepEqual(positioned.position.counterexampleKeys, ['wide', 'color']);
  assert.equal(positioned.position.scope, 'Round-tab width under the stated fixture only');
  assert.deepEqual(positioned.comparisons.slice(0, 2).map(row => row.contribution), ['Reports square-tab widths', 'Reports color groups']);
  assert.deepEqual(positioned.omitted.map(row => [row.key, row.locator, row.decision, row.reason]),
    [['curve', 'Related work §2 ¶2', 'include', 'Add as task-adjacent; sketch has no width measurement']]);
  assert.deepEqual(positioned.miskeyed.map(row => [row.key, row.locator]), [['curvee', 'Related work §2 ¶3']]);
});
