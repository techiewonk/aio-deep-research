import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  auditEndpoints, chartPriorArt, inventoryDisclosure, pin, reviewOverlap,
} from '../../../skills/research-novelty-challenge/scripts/check-endpoint-overlap-prior-art-and-disclosure-review.mjs';

const first = 'F-0dd9e31ae60a8c55';
const check = (fragment, unit, original, consolidated) => {
  test(`${fragment} ${unit} original`, original);
  test(`${fragment} ${unit} consolidated`, consolidated);
};
const excerpt = (locator, passage) => ({ locator, passage, revisionSha256: pin(passage) });
const source = (id, publishedOn, locator, passage) => ({ id, publishedOn, ...excerpt(locator, passage) });

const widthStudy = source('width-study', '2025-01-12', 'Results §2', 'We recorded the median width of paper tile stacks.');
const blocked = { id: 'fade-study', access: 'blocked', reason: 'Toy reading room copy unavailable.' };
const endpointInputs = [
  { id: 'width', measure: 'median-width', records: [{ ...widthStudy, access: 'retrieved', eligible: true, measure: 'median-width' }] },
  { id: 'fade', measure: 'fade-days', records: [blocked, { ...widthStudy, access: 'retrieved', eligible: false, measure: 'fade-days' }] },
];
check(first, 'ffca508a', () => {
  const [width, fade] = auditEndpoints(endpointInputs);
  assert.deepEqual(width.matches, [{ ...widthStudy, measure: 'median-width' }]);
  assert.deepEqual(fade.matches, []);
  assert.deepEqual(fade.blocked, [{ id: 'fade-study', reason: blocked.reason }]);
  assert.deepEqual([width, fade].map(r => [r.disposition, r.designPromotion]), [
    ['rejected', 'not-approved'], ['provisional', 'not-approved'],
  ]);
}, () => {
  const binsStudy = source('bins-study', '2025-01-15', 'Table 1', 'We counted the bins occupied by a fixed number of paper tiles.');
  const rows = auditEndpoints([...endpointInputs, { id: 'storage', measure: 'occupied-area',
    records: [{ ...binsStudy, access: 'retrieved', eligible: true, measure: 'bin-count' }] }]);
  assert.deepEqual(rows.map(row => [row.id, row.disposition, row.designPromotion]), [
    ['width', 'rejected', 'not-approved'], ['fade', 'provisional', 'not-approved'], ['storage', 'reconcile-measures', 'not-approved'],
  ]);
  assert.deepEqual(rows[2].incompatible, [{ ...binsStudy, measure: 'bin-count' }]);
});

const roadmapA = source('roadmap-fold', '2025-02-01', 'Q2 entry', 'We plan a folded paper tile index.');
const roadmapB = source('roadmap-color', '2025-02-02', 'Q3 entry', 'We may add color labels to our paper tile index.');
const milestone = source('tile-demo', '2025-02-12', 'Demo notes §1', 'A paper tile index was demonstrated without color labels.');
const recheck = { checkOn: '2025-06-30', event: 'A dated demo note shows a color-labeled paper tile index.' };
const overlapInput = {
  asOf: '2025-02-20', sources: [roadmapA, roadmapB, milestone], scenarios: [
    { id: 'fold', overlap: 'Folded index overlaps our layout.', assumptions: ['The roadmap refers to the demonstrated index.'],
      sourceIds: [roadmapA.id, milestone.id], status: 'plausible', recheck },
    { id: 'color', overlap: 'Color labels overlap our grouping.', assumptions: ['Color labels, if added, are applied to that index.'],
      sourceIds: [roadmapB.id, milestone.id], status: 'possible', recheck },
  ],
};
check(first, '22b97c0f', () => {
  const [fold, color] = reviewOverlap(overlapInput);
  assert.deepEqual(fold, { id: 'fold', overlap: 'Folded index overlaps our layout.', evidence: [roadmapA, milestone],
    assumptions: ['The roadmap refers to the demonstrated index.'], asOf: '2025-02-20', status: 'plausible', recheck });
  assert.deepEqual(color, { id: 'color', overlap: 'Color labels overlap our grouping.', evidence: [roadmapB, milestone],
    assumptions: ['Color labels, if added, are applied to that index.'], asOf: '2025-02-20', status: 'uncertain', recheck });
}, () => {
  const [fold, color] = reviewOverlap(overlapInput);
  assert.deepEqual([fold, color].map(row => [row.evidence.map(ref => ref.publishedOn), row.assumptions.length, row.status]), [
    [['2025-02-01', '2025-02-12'], 1, 'plausible'], [['2025-02-02', '2025-02-12'], 1, 'uncertain'],
  ]);
  assert.deepEqual([fold.recheck, color.recheck], [recheck, recheck]);
  assert.throws(() => reviewOverlap({ ...overlapInput, asOf: '2025-02-05' }), /future scenario source/u);
});

const refA = source('tile-a', '2024-01-05', 'Fig. 1 legend', 'A paper tile has a blue corner and a square tab.');
const refB = source('tile-b', '2024-03-09', 'Example 3', 'A paper tile has a spiral mark and a square tab; the tab is fixed.');
const specification = excerpt('Tile spec §1–4', 'Blue corner, square tab, spiral mark, and a reversible tab.');
const part = (id, specLocator, sourceIds, implementation = 'detailed') => ({ id, specLocator, implementation,
  evidence: sourceIds.map(sourceId => ({ sourceId, stance: 'supports' })) });
const corner = part('corner', '§1', [refA.id]);
const square = part('square', '§2', [refA.id, refB.id]);
const spiral = part('spiral', '§3', [refB.id]);
const reversible = part('reversible', '§4, line 2', [], 'described-only');
const alternative = (id, ...features) => ({ id, features });
const chart = (...alternatives) => chartPriorArt({ specification, references: [refA, refB], alternatives });
function checkToyChart() {
  const result = chart(alternative('full', corner, square, spiral), alternative('compact', corner, square),
    alternative('missing', corner, reversible));
  assert.deepEqual(result.alternatives.map(row => [row.id, row.coverage, row.singleSourceIds]), [
    ['full', 'distributed', []], ['compact', 'single-source', ['tile-a']], ['missing', 'incomplete', []],
  ]);
  assert.equal(result.alternatives[2].rows[1].mapping, 'unmapped');
  assert.deepEqual(result.alternatives[0].rows.map(row => row.links.map(({ source }) =>
    [source.id, source.publishedOn, source.locator])), [
    [['tile-a', '2024-01-05', 'Fig. 1 legend']],
    [['tile-a', '2024-01-05', 'Fig. 1 legend'], ['tile-b', '2024-03-09', 'Example 3']],
    [['tile-b', '2024-03-09', 'Example 3']],
  ]);
  assert.equal(result.specialistReview, 'pending');
}
check(first, '109f2a14', () => {
  const alternatives = [alternative('missing', reversible)];
  const initial = chart(...alternatives);
  const amended = excerpt('Tile spec rev 2 §4', 'Reverse the tab by turning the paper tile over; both faces have a matching slot.');
  const rechecked = chartPriorArt({ specification: amended, references: [refA, refB],
    alternatives: [alternative('missing', part('reversible', '§4, line 1', []))] });
  const [oldRow] = initial.alternatives[0].rows;
  const [newRow] = rechecked.alternatives[0].rows;
  assert.deepEqual([oldRow.specLocator, oldRow.specificationFinding], ['§4, line 2', 'open-missing-detail']);
  assert.deepEqual([newRow.specLocator, newRow.specificationFinding, newRow.mapping], ['§4, line 1', 'detail-recorded', 'unmapped']);
  assert.equal(initial.specification.revisionSha256, specification.revisionSha256);
  assert.equal(rechecked.specification.revisionSha256, amended.revisionSha256);
  assert.notEqual(initial.specification.revisionSha256, rechecked.specification.revisionSha256);
  assert.throws(() => chartPriorArt({ specification: { ...specification, passage: amended.passage }, references: [], alternatives }), /revision pin/u);
}, checkToyChart);

check(first, '1ef5aa2c', () => {
  const result = chart(alternative('full', corner, square, spiral));
  const [full] = result.alternatives;
  assert.deepEqual(full.rows.map(row => [row.id, row.supportIds]), [
    ['corner', ['tile-a']], ['square', ['tile-a', 'tile-b']], ['spiral', ['tile-b']],
  ]);
  assert.deepEqual(full.rows.map(row => row.links.map(link => link.source)), [[refA], [refA, refB], [refB]]);
  assert.deepEqual([full.coverage, full.singleSourceIds, result.jurisdiction, result.legalApplicability],
    ['distributed', [], 'unverified', 'unassessed']);
  assert.equal(Object.hasOwn(result, 'legalVerdict'), false);
}, checkToyChart);

const second = 'F-6a01ab52c9ae2c5b';
check(second, 'a343feda', () => {
  const inconsistent = { ...reversible, evidence: [{ sourceId: refB.id, stance: 'contradicts' }] };
  const result = chart(alternative('review', corner, inconsistent));
  const [supported, contradicted] = result.alternatives[0].rows;
  assert.equal(supported.specLocator, '§1');
  assert.deepEqual(supported.links, [{ source: refA, stance: 'supports' }]);
  assert.equal(contradicted.specLocator, '§4, line 2');
  assert.deepEqual(contradicted.links, [{ source: refB, stance: 'contradicts' }]);
  assert.deepEqual([contradicted.mapping, result.specialistReview], ['unmapped', 'pending']);
}, checkToyChart);

check(second, 'cf73c5fd', () => {
  const familyA = { ...refA, familyId: 'toy-family-7' };
  const familyB = { ...source('tile-a-peer', '2024-02-14', 'Claim 2', 'A paper tile has a blue corner.'), familyId: 'toy-family-7' };
  const distinct = { ...refB, familyId: 'toy-family-9' };
  const sharedCorner = part('corner', '§1', [familyA.id, familyB.id]);
  const result = chartPriorArt({ specification, references: [familyA, familyB, distinct],
    alternatives: [alternative('family-overlap', sharedCorner, square, spiral)] });
  const [full] = result.alternatives;
  assert.deepEqual(full.rows[0].links.map(({ source }) => [source.id, source.familyId, source.publishedOn, source.locator]), [
    ['tile-a', 'toy-family-7', '2024-01-05', 'Fig. 1 legend'], ['tile-a-peer', 'toy-family-7', '2024-02-14', 'Claim 2'],
  ]);
  assert.deepEqual(full.rows[2].links, [{ source: distinct, stance: 'supports' }]);
  assert.deepEqual([full.coverage, full.singleSourceIds, result.jurisdiction], ['distributed', [], 'unverified']);
}, checkToyChart);

check(second, 'd8d1a528', () => {
  const result = chart(alternative('compact', corner, square), alternative('full', corner, square, spiral));
  const [compact, full] = result.alternatives;
  assert.deepEqual([compact.coverage, compact.singleSourceIds, full.coverage, full.singleSourceIds],
    ['single-source', ['tile-a'], 'distributed', []]);
  assert.deepEqual(compact.rows.map(({ specLocator, links }) => [specLocator, links[0].source.locator]),
    [['§1', 'Fig. 1 legend'], ['§2', 'Fig. 1 legend']]);
  assert.deepEqual(full.rows.map(({ specLocator, links }) => [specLocator, links.map(({ source }) => source.locator)]),
    [['§1', ['Fig. 1 legend']], ['§2', ['Fig. 1 legend', 'Example 3']], ['§3', ['Example 3']]]);
  assert.equal(result.legalApplicability, 'unassessed');
}, checkToyChart);

const disclosure = excerpt('Local tile note §1', 'A square paper tile may have a blue corner or an insert for a pocket.');
const disclosureInput = {
  disclosure, core: [{ id: 'square-tile' }], sources: [refA],
  variants: [{ id: 'colored', requires: ['square-tile'] }, { id: 'insert', requires: ['colored', 'pocket'] }],
  drawing: { locator: 'Sketch 1', elements: [
    { id: 'drawn-corner', locator: 'Sketch 1, label A', sourceId: refA.id },
    { id: 'drawn-pocket', locator: 'Sketch 1, label B', sourceId: 'no-such-source' },
  ] },
};
check(second, '0dabbd73', () => {
  const result = inventoryDisclosure(disclosureInput);
  assert.deepEqual(result.disclosure, { locator: 'Local tile note §1', revisionSha256: disclosure.revisionSha256, mode: 'local-only' });
  assert.deepEqual(result.coreIds, ['square-tile']);
  assert.deepEqual(result.variants, [
    { id: 'colored', requires: ['square-tile'], undefinedDependencies: [], status: 'defined' },
    { id: 'insert', requires: ['colored', 'pocket'], undefinedDependencies: ['pocket'], status: 'open' },
  ]);
  assert.equal(result.drawing.locator, 'Sketch 1');
  assert.deepEqual(result.handoffCandidates, []);
  assert.equal(result.externalDisclosure, 'not-authorized');
}, () => {
  const result = inventoryDisclosure({ ...disclosureInput, fixtureClearedIds: ['square-tile', 'insert', 'drawn-pocket'] });
  assert.deepEqual(result.variants[1].undefinedDependencies, ['pocket']);
  assert.deepEqual(result.drawing.elements, [
    { id: 'drawn-corner', locator: 'Sketch 1, label A', sourceId: refA.id, source: refA, status: 'sourced' },
    { id: 'drawn-pocket', locator: 'Sketch 1, label B', sourceId: 'no-such-source', source: null, status: 'open-unsourced' },
  ]);
  assert.deepEqual(result.handoffCandidates, [{ kind: 'core', id: 'square-tile' }]);
  assert.equal(result.externalDisclosure, 'not-authorized');
});
