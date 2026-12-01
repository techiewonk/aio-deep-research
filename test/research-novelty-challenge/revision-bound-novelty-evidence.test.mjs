import assert from 'node:assert/strict';
import test from 'node:test';
import { replayClosestWork, preparePriorArtReview } from '../../skills/research-novelty-challenge/scripts/check-revision-bound-novelty-evidence.mjs';
import { pin } from '../../skills/research-novelty-challenge/scripts/check-endpoint-overlap-prior-art-and-disclosure-review.mjs';
import { buildPatentRegister } from '../../skills/research-novelty-challenge/scripts/check-local-patent-evidence-register.mjs';

const excerpt = (locator, passage) => ({ locator, passage, revisionSha256: pin(passage) });
const asOf = '2025-05-01';
const search = { id: 'shelf-scope', corpus: 'fictional shelf note cards', from: '2023-01-01', through: '2024-12-31',
  completedOn: '2025-04-20', queries: [{ query: '"corner marker" AND shelf', status: 'completed' }], exceptions: [] };
const corner = { id: 'note-a', publishedOn: '2023-07-03', ...excerpt('Note A, §2', 'A corner marker flags the shelf end.') };
const tab = { id: 'note-b', publishedOn: '2024-02-12', ...excerpt('Note B, §3', 'A blank tab is folded and taped to the insert.') };
const available = { id: 'marker-leader', claim: 'Corner markers make shelf ends easier to find.', population: 'small shelf samples',
  originalAuthor: 'role-author', primaryReviewer: 'role-primary', gapCriterion: 'same task and evaluation', access: 'available', search,
  comparisons: [{ source: corner, axes: { task: 'match', mechanism: 'match', evaluation: 'unknown' },
    basis: 'No evaluation was recorded on the note card.', datasetIds: [], meetsGapCriterion: false, corroborates: null }], receipt: null };
const blocked = { ...available, id: 'tab-leader', access: 'blocked', blockedReason: 'Local note packet unavailable',
  search: null, comparisons: [] };
const closest = (...leaders) => replayClosestWork({ asOf, leaders });

function assertProvisional(report) {
  assert.equal(report.novelty, 'provisional');
  assert.equal(report.reviewerIdentity, 'not-authenticated');
}

test('closest-work declarations reject self-review and become stale on revised scope or changed comparison bytes', () => {
  const initial = closest(available, blocked);
  const [{ revisionSha256, checkSha256 }] = initial.candidates;
  const receipt = { reviewer: 'role-second', claimId: available.id, claimRevisionSha256: revisionSha256,
    checkSha256, searchId: search.id, reviewedOn: '2025-04-21' };
  const withReceipt = patch => closest({ ...available, receipt, ...patch }, blocked);
  assert.equal(withReceipt({}).candidates[0].review, 'current-declaration-only');
  const self = withReceipt({ receipt: { ...receipt, reviewer: available.originalAuthor, independent: true } });
  assert.equal(self.candidates[0].review, 'not-independent');
  const amended = withReceipt({ population: 'wide shelf samples' });
  assert.notEqual(amended.candidates[0].revisionSha256, revisionSha256);
  assert.equal(amended.candidates[0].review, 'stale');
  assert.equal(amended.candidates[1].check, 'unverified');
  const changedSource = { ...corner, ...excerpt(corner.locator, `${corner.passage} `) };
  const changed = withReceipt({ comparisons: [{ ...available.comparisons[0], source: changedSource }] });
  assert.notEqual(changed.candidates[0].checkSha256, checkSha256);
  assert.equal(changed.candidates[0].review, 'stale');
  const changedQuery = withReceipt({ search: { ...search, queries: [{ query: 'folded tab', status: 'completed' }] } });
  assert.equal(changedQuery.candidates[0].review, 'stale');
  assert.equal(initial.candidates[0].review, 'missing');
  [initial, self, amended, changed, changedQuery].forEach(assertProvisional);
});

test('only the locally checked leader enters the checked list, with its exact scoped search', () => {
  const report = closest(blocked, available);
  assert.deepEqual(report.checkedIds, [available.id]);
  assert.deepEqual(report.candidates[1].search, { ...search, status: 'no-recorded-exceptions' });
  assert.equal(report.candidates[1].check, 'checked-locally');
  assert.equal(report.candidates[0].check, 'unverified');
  assert.equal(report.candidates[0].blockedReason, blocked.blockedReason);
  assert.equal(report.candidates[0].search, undefined);
  assert.throws(() => closest({ ...blocked, search }), /cannot carry a completed check/);
  assert.deepEqual(closest({ ...available, search: { ...search, exceptions: ['Missing box B'] } }).checkedIds, []);
  assertProvisional(report);
});

const feature = (id, sourceId) => ({ id, specLocator: `Spec, ${id}`, implementation: 'detailed',
  evidence: sourceId ? [{ sourceId, stance: 'supports' }] : [] });
const marker = feature('marker', corner.id);
const fold = feature('fold', tab.id);
const tape = feature('tape', tab.id);
const baseSpec = excerpt('Layout draft §1', 'Mark an end, fold the tab, then tape it onto the insert.');
const newSpec = excerpt('Layout draft §1', `${baseSpec.passage} Add a printed dot to the insert.`);
const abstract = excerpt('Layout summary §1', 'Private toy summary: shelf insert with a marker.');
const priorArt = (specification = newSpec, extraFeatures = [feature('printed-dot', null)], references = [corner, tab]) => {
  const distributed = [marker, fold, tape];
  return preparePriorArtReview({ earlierThan: '2025-04-01',
    chartInput: { specification, references, alternatives: [
      { id: 'base', features: distributed }, { id: 'folded-tab', features: [fold, tape] },
      { id: 'current', features: [...distributed, ...extraFeatures] },
    ] },
    jurisdictionQuestion: 'Which fictional jurisdiction, if any, should be considered for this revision?',
    disagreement: { alternativeId: 'base', featureId: 'fold', question: 'Does the note refer to the same fold direction?' },
    sensitiveAbstract: abstract,
  });
};

function assertChartScope({ chart, handoff }) {
  const [distributed, single, current] = chart.alternatives;
  assert.equal(distributed.coverage, 'distributed');
  assert.deepEqual(distributed.singleSourceIds, []);
  assert.equal(single.coverage, 'single-source');
  assert.deepEqual(single.singleSourceIds, [tab.id]);
  assert.equal(current.coverage, 'incomplete');
  assert.equal(current.rows.find(row => row.id === 'printed-dot').mapping, 'unmapped');
  assert.equal(chart.specialistReview, 'pending');
  assert.equal(chart.legalApplicability, 'unassessed');
  assert.equal(handoff.patentability, 'not-assessed');
}

test('three distributed elements retain separate dated passages and a pending disagreement', () => {
  const result = priorArt();
  assertChartScope(result);
  assert.deepEqual(result.chart.alternatives[0].rows.map(row => row.links[0].source), [corner, tab, tab]);
  assert.deepEqual(result.handoff.disagreement, { alternativeId: 'base', featureId: 'fold',
    question: 'Does the note refer to the same fold direction?', status: 'pending' });
});

test('an exact earlier passage maps one feature, while the sensitive abstract stays in internal review', () => {
  const result = priorArt();
  assertChartScope(result);
  assert.deepEqual(result.chart.alternatives[2].rows[0].links, [{ source: corner, stance: 'supports' }]);
  assert.throws(() => priorArt(newSpec, [], [{ ...corner, publishedOn: '2025-04-01' }, tab]), /earlier than/);
  assert.deepEqual(result.handoff.abstract, { locator: abstract.locator, revisionSha256: abstract.revisionSha256,
    route: 'internal-review-pending' });
  assert.equal(result.handoff.externalDisclosure, 'not-authorized');
  assert.ok(!JSON.stringify(result).includes(abstract.passage));
});

test('an amended limitation stays open on its own pinned revision for jurisdiction review', () => {
  const original = priorArt(baseSpec, []);
  const amended = priorArt();
  assert.equal(original.chart.alternatives[2].coverage, 'distributed');
  assertChartScope(amended);
  assert.equal(original.handoff.specificationRevisionSha256, baseSpec.revisionSha256);
  assert.equal(amended.handoff.specificationRevisionSha256, newSpec.revisionSha256);
  assert.notEqual(amended.handoff.specificationRevisionSha256, original.handoff.specificationRevisionSha256);
  assert.equal(amended.chart.jurisdiction, 'unverified');
  assert.match(amended.handoff.jurisdictionQuestion, /fictional jurisdiction/);
});

test('related publications count once and retain separate jurisdiction observations without resolving a conflict', () => {
  const note = (id, locator, excerpt) => ({ sourceId: id, locator, excerpt, revisionSha256: pin(excerpt) });
  const axStatus = { capturedOn: '2025-03-01', value: 'listed pending',
    evidence: note('export-ax', 'Status cell 2', 'Listed pending on capture date.') };
  const byStatus = { capturedOn: '2025-03-05', value: 'listed closed',
    evidence: note('export-by', 'Status cell 7', 'Listed closed on capture date.') };
  const member = (jurisdiction, status) => ({ type: 'utility', jurisdiction, publicationId: 'TOY-5',
    familyId: 'toy-folded-tab', title: 'Folded shelf tab', classifications: [], assignees: [], claims: [], status });
  const incomplete = { state: 'incomplete', reason: 'Only fictional excerpts supplied',
    evidence: note('toy-export', 'Scope note', 'Two members only.') };
  const result = buildPatentRegister({ asOf, records: [member('AX', axStatus), member('BY', byStatus)],
    coverage: { register: { ...incomplete, from: '2024-01-01', through: '2025-03-05' },
      classification: incomplete, nonPatentIndex: incomplete }, citations: [] });
  assert.equal(result.familyCount, 1);
  assert.deepEqual(result.families[0].members.map(({ jurisdiction, status }) => ({ jurisdiction, status })),
    [{ jurisdiction: 'AX', status: axStatus }, { jurisdiction: 'BY', status: byStatus }]);
  assert.equal(result.applicability, 'unreviewed');
  assert.equal(result.freedomToOperate, 'not-assessed');
  assertChartScope(priorArt());
});
