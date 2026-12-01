import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chartPriorArt, pin } from '../../skills/research-novelty-challenge/scripts/check-endpoint-overlap-prior-art-and-disclosure-review.mjs';
import { buildPatentClaimMap, buildPatentRegister, replayClassification } from '../../skills/research-novelty-challenge/scripts/check-local-patent-evidence-register.mjs';
import * as historicalRegister from '../../skills/research-novelty-challenge/scripts/check-local-patent-evidence-register.mjs';

test('the v0.2.0 module path preserves the patent register exports', () => {
  assert.deepEqual({ ...historicalRegister }, { buildPatentClaimMap, buildPatentRegister, replayClassification });
});

test('first fragment baseline: a prior-art chart keeps source locators but does not reconcile a register', () => {
  const passage = 'A shelf uses a removable label.';
  const exportRows = ['AX', 'BY'].map(id => ({ id, locator: `${id} claim 1`, passage,
    revisionSha256: pin(passage), publishedOn: '2024-03-01', familyId: 'fixture-family' }));
  const chart = chartPriorArt({ specification: exportRows[0], references: exportRows, alternatives: [{
    id: 'shelf', features: [{ id: 'label', specLocator: 'section 2', implementation: 'detailed',
      evidence: exportRows.map(({ id: sourceId }) => ({ sourceId, stance: 'supports' })) }],
  }] });
  assert.deepEqual(chart.alternatives[0].rows[0].supportIds, ['AX', 'BY']);
  assert.deepEqual(chart.alternatives[0].rows[0].links.map(link => link.source.locator), ['AX claim 1', 'BY claim 1']);
  assert.equal(chart.legalApplicability, 'unassessed');
  for (const key of ['familyCount', 'coverage', 'ownership', 'imageSearch', 'citations']) assert.equal(Object.hasOwn(chart, key), false);
});

const evidence = (sourceId, locator, excerpt) => ({ sourceId, locator, excerpt, revisionSha256: pin(excerpt) });
const observation = (value, sourceId, locator, excerpt = value) => ({ value, evidence: evidence(sourceId, locator, excerpt) });
const ax = 'utility:AX:S17';
const by = 'utility:BY:S17';
const linkedCitation = { from: ax, paperId: 'shelf-note-3', evidence: evidence('register-AX', 'References, item 4', 'Shelf Label Notes, item 3.') };

function exportFixture() {
  return {
    asOf: '2025-04-30',
    records: [['AX', '2025-02-10', 'Published', 'A shelf lip holds a removable label.'],
      ['BY', '2025-03-12', 'Pending', 'A shelf strip slides into a label pocket.']].map(([jurisdiction, capturedOn, value, claim]) => ({
      type: 'utility', jurisdiction, publicationId: 'S17', familyId: 'priority-17', title: 'Shelf Label Holder',
      classifications: jurisdiction === 'AX' ? [observation('SHELF.1', 'register-AX', 'Classification row 4')] : [],
      assignees: [observation(`Fixture Group ${jurisdiction}`, `register-${jurisdiction}`, 'Recorded assignee field')],
      status: { capturedOn, ...observation(value, `register-${jurisdiction}`, `Status on ${capturedOn}`) },
      claims: [{ number: jurisdiction === 'AX' ? 1 : 3, evidence: evidence(`publication-${jurisdiction}`, `Claims, claim ${jurisdiction === 'AX' ? 1 : 3}`, claim) }],
    })),
    citations: [structuredClone(linkedCitation)],
    coverage: {
      register: { from: '2024-01-01', through: '2024-12-31', state: 'incomplete', reason: 'April bulletin missing',
        evidence: evidence('export-notes', 'Window note 1', 'April 2024 bulletin absent.') },
      classification: { state: 'incomplete', reason: 'No BY classification row',
        evidence: evidence('export-notes', 'Class note 2', 'BY class data absent from export.') },
      nonPatentIndex: { state: 'no-gap-recorded', reason: 'No index exception in this export',
        evidence: evidence('export-notes', 'Reference note 3', 'No reference index exception recorded.') },
    },
  };
}

function addSameTitleDesign(input) {
  const design = structuredClone(input.records[0]);
  design.type = 'design';
  design.familyId = 'priority-99';
  design.claims = [];
  input.records.push(design);
}

function assertFamilyLinkAndClassGap() {
  const report = buildPatentRegister(exportFixture());
  assert.equal(report.familyCount, 1);
  assert.deepEqual(report.families.map(({ id, members }) => [id, members.map(row => row.id)]), [['priority-17', [ax, by]]]);
  assert.deepEqual(report.citations, [{ from: ax, to: 'paper:shelf-note-3', type: 'patent-to-paper',
    state: 'linked-in-export', evidence: linkedCitation.evidence }]);
  assert.equal(report.coverage.classification.state, 'incomplete');
  assert.equal(report.coverage.classification.evidence.locator, 'Class note 2');
}

function assertDatedPinpointsAndOpenLegalQuestions() {
  const report = buildPatentRegister(exportFixture());
  assert.deepEqual(report.families[0].members.map(row => [row.jurisdiction, row.status.capturedOn, row.status.value,
    row.claims[0].number, row.claims[0].evidence.locator, row.ownership.state, row.applicability]), [
    ['AX', '2025-02-10', 'Published', 1, 'Claims, claim 1', 'unresolved', 'unreviewed'],
    ['BY', '2025-03-12', 'Pending', 3, 'Claims, claim 3', 'unresolved', 'unreviewed'],
  ]);
  assert.equal(report.ownership, 'unresolved');
  assert.equal(report.applicability, 'unreviewed');
}

test('F1 00e59371 original: three records, two families, dated register gap and provenance', () => {
  const input = exportFixture();
  addSameTitleDesign(input);
  const report = buildPatentRegister(input);
  assert.equal(report.familyCount, 2);
  assert.deepEqual(report.families.map(({ id, members }) => [id, members.length]), [['priority-17', 2], ['priority-99', 1]]);
  for (const row of report.families.flatMap(family => family.members)) {
    const original = input.records.find(item => item.type === row.type && item.jurisdiction === row.jurisdiction);
    assert.deepEqual(row.classifications, original.classifications);
    assert.deepEqual(row.assignees, original.assignees);
  }
  assert.deepEqual(report.coverage.register, input.coverage.register);
  assert.equal(report.coverage.register.state, 'incomplete');
});
test('F1 00e59371 consolidated: count national members, keep direction and flag class gap', assertFamilyLinkAndClassGap);

test('F1 029deef6 original: compare jurisdictions, dated statuses and distinct claim text', () => {
  const report = buildPatentRegister(exportFixture());
  const [a, b] = report.families[0].members;
  assert.deepEqual([a.jurisdiction, b.jurisdiction], ['AX', 'BY']);
  assert.deepEqual([a.status.capturedOn, b.status.capturedOn], ['2025-02-10', '2025-03-12']);
  assert.deepEqual([a.claims[0].evidence, b.claims[0].evidence], [
    evidence('publication-AX', 'Claims, claim 1', 'A shelf lip holds a removable label.'),
    evidence('publication-BY', 'Claims, claim 3', 'A shelf strip slides into a label pocket.'),
  ]);
  assert.equal(report.applicability, 'unreviewed');
  assert.equal(report.freedomToOperate, 'not-assessed');
});
test('F1 029deef6 consolidated: separate status and claim pinpoints, no determined ownership', assertDatedPinpointsAndOpenLegalQuestions);

test('F1 2eb5aefc original: same-title design and utility retain separate typed IDs', () => {
  const input = exportFixture();
  addSameTitleDesign(input);
  input.records.splice(1, 1);
  const report = buildPatentRegister(input);
  const rows = report.families.flatMap(({ members }) => members);
  assert.deepEqual(rows.map(row => [row.title, row.id]), [['Shelf Label Holder', ax], ['Shelf Label Holder', 'design:AX:S17']]);
  assert.equal(report.imageSearch, 'unperformed');
});
test('F1 2eb5aefc consolidated: count national members, keep direction and flag class gap', assertFamilyLinkAndClassGap);

test('F1 7f9ef762 original: supplied family and dated statuses do not resolve disputed ownership', () => {
  const input = exportFixture();
  input.records[1].ownershipDispute = observation('Disputed transfer', 'register-BY', 'Recorded dispute, entry 2');
  const report = buildPatentRegister(input);
  assert.equal(report.familyCount, 1);
  assert.equal(report.families[0].id, 'priority-17');
  const [a, b] = report.families[0].members;
  assert.deepEqual([a.status.capturedOn, b.status.capturedOn], ['2025-02-10', '2025-03-12']);
  assert.deepEqual(b.ownership, { state: 'unresolved', dispute: input.records[1].ownershipDispute });
  assert.equal(report.applicability, 'unreviewed');
});
test('F1 7f9ef762 consolidated: separate status and claim pinpoints, no determined ownership', assertDatedPinpointsAndOpenLegalQuestions);

test('F1 safeguards: reject duplicate IDs, altered excerpts and impossible or future dates', () => {
  const duplicate = exportFixture();
  duplicate.records.push(duplicate.records[0]);
  assert.throws(() => buildPatentRegister(duplicate), /Duplicate typed patent ID/);
  const changed = exportFixture();
  changed.records[0].claims[0].evidence.excerpt = 'An edited shelf claim.';
  assert.throws(() => buildPatentRegister(changed), /invalid excerpt pin/);
  for (const capturedOn of ['2025-02-29', '2025-05-01']) {
    const badDate = exportFixture();
    badDate.records[0].status.capturedOn = capturedOn;
    assert.throws(() => buildPatentRegister(badDate), /Invalid register capture date/);
  }
});

test('second fragment baseline: source chart maps declared evidence but does not expose class traversal or directed citations', () => {
  const input = exportFixture();
  const references = input.records.map((row, i) => ({ id: i === 0 ? ax : by,
    locator: row.claims[0].evidence.locator, passage: row.claims[0].evidence.excerpt,
    revisionSha256: row.claims[0].evidence.revisionSha256, publishedOn: '2024-02-01' }));
  const chart = chartPriorArt({ specification: references[0], references, alternatives: [{ id: 'shelf', features: [
    { id: 'lip', specLocator: 'shelf lip', implementation: 'detailed', evidence: [{ sourceId: ax, stance: 'supports' }] },
    { id: 'hinge', specLocator: 'shelf hinge', implementation: 'detailed', evidence: [] },
  ] }] });
  assert.deepEqual(chart.alternatives[0].rows.map(row => row.mapping), ['mapped', 'unmapped']);
  assert.equal(chart.alternatives[0].coverage, 'incomplete');
  for (const key of ['families', 'traversal', 'citations', 'freedomToOperate']) assert.equal(Object.hasOwn(chart, key), false);
});

const sentinel = { id: 'shelf-label-sentinel', eligible: true,
  evidence: evidence('screening-export', 'Row 8', 'Retained local screen: adjacent shelf-label record eligible.') };
const classFixture = () => ({
  rootId: 'SHELF.1', neighborIds: ['SHELF.2'],
  classes: [['SHELF.1', null, []], ['SHELF.1a', 'SHELF.1', []], ['SHELF.1b', 'SHELF.1', []],
    ['SHELF.2', null, [sentinel, { id: 'unrelated-card', eligible: false,
      evidence: evidence('screening-export', 'Row 9', 'Retained local screen: unrelated card ineligible.') }]]]
    .map(([id, parentId, records]) => ({ id, parentId, records, evidence: evidence('class-export', id, `Class ${id}`) })),
});

function featureFixture() {
  const input = exportFixture();
  addSameTitleDesign(input);
  return [input, [{ id: 'lip', matches: [{ memberId: ax, claimNumber: 1 }] },
    { id: 'sliding-strip', matches: [{ memberId: by, claimNumber: 3 }] }, { id: 'hinge', matches: [] }]];
}

test('F2 9ed2e909 original: traverse parent and both children; expose excluded eligible sentinel', () => {
  const input = classFixture();
  const report = replayClassification(input);
  assert.equal(report.rootId, 'SHELF.1');
  assert.deepEqual(report.traversal, input.classes.slice(0, 3));
  assert.deepEqual(report.excludedNeighbors, [{ id: 'SHELF.2', parentId: null, evidence: input.classes[3].evidence,
    reason: 'outside-selected-subtree', eligibleRecords: [sentinel] }]);
});
test('F2 9ed2e909 consolidated: count national members, keep direction and flag class gap', assertFamilyLinkAndClassGap);

test('F2 ae4ff141 original: one family preserves dated status and link provenance without FTO', () => {
  const report = buildPatentRegister(exportFixture());
  assert.equal(report.familyCount, 1);
  assert.deepEqual(report.families[0].members.map(({ id, status }) => [id, status.capturedOn, status.value, status.evidence]), [
    [ax, '2025-02-10', 'Published', evidence('register-AX', 'Status on 2025-02-10', 'Published')],
    [by, '2025-03-12', 'Pending', evidence('register-BY', 'Status on 2025-03-12', 'Pending')],
  ]);
  assert.deepEqual(report.citations[0], { from: ax, to: 'paper:shelf-note-3', type: 'patent-to-paper',
    state: 'linked-in-export', evidence: linkedCitation.evidence });
  assert.equal(report.freedomToOperate, 'not-assessed');
});
test('F2 ae4ff141 consolidated: count national members, keep direction and flag class gap', assertFamilyLinkAndClassGap);

test('F2 b024de1e original: two exact claim mappings and an unresolved feature; paper is not a family member', () => {
  const [input, features] = featureFixture();
  const report = buildPatentClaimMap(input, features);
  assert.deepEqual(report.register.families.map(({ id, members }) => [id, members.map(row => row.id)]),
    [['priority-17', [ax, by]], ['priority-99', ['design:AX:S17']]]);
  assert.equal(report.register.familyCount, 2);
  assert.deepEqual(report.features, [
    { id: 'lip', state: 'mapped-in-export', claims: [{ memberId: ax, claimNumber: 1, evidence: input.records[0].claims[0].evidence }] },
    { id: 'sliding-strip', state: 'mapped-in-export', claims: [{ memberId: by, claimNumber: 3, evidence: input.records[1].claims[0].evidence }] },
    { id: 'hinge', state: 'unresolved', claims: [] },
  ]);
  assert.deepEqual(report.register.citations, [{ from: ax, to: 'paper:shelf-note-3', type: 'patent-to-paper',
    state: 'linked-in-export', evidence: linkedCitation.evidence }]);
  assert.equal(report.register.freedomToOperate, 'not-assessed');
});
test('F2 b024de1e consolidated: same-title outsider stays separate and unmatched feature stays open', () => {
  const [input] = featureFixture();
  const { register, features } = buildPatentClaimMap(input, [{ id: 'hinge', matches: [] }]);
  assert.deepEqual(register.families.map(({ id, members }) => [id, members.map(row => [row.id, row.title])]), [
    ['priority-17', [[ax, 'Shelf Label Holder'], [by, 'Shelf Label Holder']]],
    ['priority-99', [['design:AX:S17', 'Shelf Label Holder']]],
  ]);
  assert.deepEqual(features, [{ id: 'hinge', state: 'unresolved', claims: [] }]);
});

test('F2 c7e9f468 original: retain directed link, unresolved citation and missing index coverage', () => {
  const input = exportFixture();
  const unresolved = evidence('register-BY', 'References, item 2', 'Untitled shelf-label worksheet, no ID.');
  input.citations.push({ from: by, paperId: null, evidence: unresolved });
  input.coverage.nonPatentIndex = { state: 'incomplete', reason: 'Worksheet index absent',
    evidence: evidence('export-notes', 'Index note 5', 'Worksheet index absent in this batch.') };
  const report = buildPatentRegister(input);
  assert.deepEqual(report.citations, [
    { from: ax, to: 'paper:shelf-note-3', type: 'patent-to-paper', state: 'linked-in-export', evidence: linkedCitation.evidence },
    { from: by, to: null, type: 'patent-to-paper', state: 'unresolved', evidence: unresolved },
  ]);
  assert.equal(report.coverage.nonPatentIndex.state, 'incomplete');
  assert.equal(report.coverage.nonPatentIndex.evidence.locator, 'Index note 5');
});
test('F2 c7e9f468 consolidated: count national members, keep direction and flag class gap', assertFamilyLinkAndClassGap);

test('F2 safeguards: reject traversed neighbors, class cycles, unknown numbered claims and reversed links', () => {
  const badBoundary = classFixture();
  badBoundary.neighborIds = ['SHELF.1b'];
  assert.throws(() => replayClassification(badBoundary), /outside traversal/);
  const loop = classFixture();
  loop.classes[0].parentId = 'SHELF.1b';
  assert.throws(() => replayClassification(loop), /Cyclic class hierarchy/);
  const input = exportFixture();
  assert.throws(() => buildPatentClaimMap(input, [{ id: 'lip', matches: [{ memberId: by, claimNumber: 1 }] }]), /exact member and numbered claim/);
  input.citations[0].from = 'paper:shelf-note-3';
  input.citations[0].paperId = ax;
  assert.throws(() => buildPatentRegister(input), /Invalid patent-to-paper reference/);
});
