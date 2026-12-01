import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { auditDeckRevision, reconcileCampaign } from '../../../skills/research-revision-verification/scripts/check-frozen-campaign-and-deck-revision.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');

test('revision verification closeout preserves coverage gaps and separates source parity from render declarations', () => {
  const index = [
    ['spacing', 'label-spacing'], ['spacing-copy', 'label-spacing'], ['border', 'label-border'],
    ['alignment', 'label-alignment'], ['header', 'label-header']
  ].map(([id, findingKey]) => ({ id, revisionSha256: sha(`fictional label mockup: ${id}`), findingKey }));
  const frozen = sha(JSON.stringify(index));
  const outcome = (offset, outcome, reason, duplicateOf = null) => ({ id: index[offset].id,
    revisionSha256: index[offset].revisionSha256, outcome, reason, evidenceSha256: sha(`fictional check: ${reason}`), duplicateOf });
  const report = [outcome(0, 'closed', 'Spacing mark matches the sample.'),
    outcome(1, 'duplicate', 'Repeats the same spacing finding.', 'spacing'),
    outcome(2, 'unresolved', 'Border mark still differs.'),
    outcome(3, 'closed', 'Alignment mark matches the sample.')];
  const coverage = reconcileCampaign(index, frozen, report);
  assert.equal(coverage.reportStructure, 'valid');
  assert.deepEqual(coverage.counts, { closed: 2, duplicate: 1, unresolved: 1, uninspected: 1 });
  assert.deepEqual(coverage.blockers, ['border', 'header']);
  assert.equal(coverage.rows[1].duplicateOf, 'spacing');
  assert.equal(coverage.rows[2].reason, 'Border mark still differs.');
  assert.equal(coverage.rows[2].evidenceSha256, report[2].evidenceSha256);
  assert.equal(coverage.rows[4].evidenceSha256, null);
  assert.equal(coverage.declaredCoverage, 'blocked');
  assert.equal(coverage.campaignCompletionVerified, false);
  assert.throws(() => reconcileCampaign([...index].reverse(), frozen, report), /index differs/);
  assert.throws(() => reconcileCampaign(index, frozen, [...report, report[0]]), /repeated/);
  assert.throws(() => reconcileCampaign(index, frozen, [report[0], { ...report[1], duplicateOf: 'border' }, ...report.slice(2)]), /matching direct/);
  assert.throws(() => reconcileCampaign(index, frozen, [{ ...report[0], evidenceSha256: null }]), /report row/);
  const accountedFor = reconcileCampaign(index, frozen, [report[0], report[1], { ...report[2], outcome: 'closed' }, report[3],
    outcome(4, 'closed', 'Header mark matches the sample.')]);
  assert.equal(accountedFor.declaredCoverage, 'accounted-for');
  assert.equal(accountedFor.campaignCompletionVerified, false);

  const result = { id: 'labeled-boxes', sourceId: 'mock-paper', revisionSha256: sha('fictional paper v2'),
    locator: 'p. 2, Table 1, row 3', framing: 'association', estimate: '1.24',
    estimand: 'Difference in average label counts', comparator: 'plain-boxes' };
  const sources = [result];
  const slide = (number, id, fields) => ({ number, id, defines: [], claims: [], notes: [], citations: [], evidenceIds: [], ...fields });
  const prior = { sha256: sha('fictional deck v1'), aspect: '16:9', slides: [
    slide(1, 'setup', { defines: ['plain-boxes'] }),
    slide(2, 'result', { claims: [result], notes: ['The check covers the practice set only.'], citations: ['mock-paper-v2'], evidenceIds: ['figure-boxes'] }),
    slide(3, 'appendix', { notes: ['Practice counts only.'], citations: ['mock-paper-v2'], evidenceIds: ['figure-counts'] })
  ] };
  const candidate = { sha256: sha('fictional deck v2'), aspect: '16:9', slides: [
    slide(1, 'setup'),
    slide(2, 'result', { claims: [{ ...result, revisionSha256: sha('fictional paper v1'), locator: 'p. 1, Table 2',
      framing: 'causal', estimate: '1.3', estimand: 'Difference in total label counts' }],
    notes: ['The check covers every set.'], evidenceIds: ['figure-boxes'] }),
    slide(3, 'appendix', { defines: ['plain-boxes'], citations: ['mock-paper-v2'], evidenceIds: ['figure-counts'] })
  ] };
  const intendedView = { width: 1280, height: 720 };
  const declared = (version, id, number, scene, issue, verdict, view = intendedView) => ({
    id, deckSha256: version.sha256, slideId: version.slides[number - 1].id, number, scene, issue, verdict,
    evidenceSha256: sha(`fictional declaration: ${version.sha256}/${id}`), view
  });
  const layout = [
    declared(prior, 'overflow', 3, 'results-table', 'overflow', 'issue-declared'),
    declared(candidate, 'overflow', 3, 'results-table', 'overflow', 'clear-declared'),
    declared(prior, 'label', 2, 'result-figure', 'illegible-label', 'issue-declared'),
    declared(candidate, 'label', 2, 'result-figure', 'illegible-label', 'clear-declared'),
    declared(prior, 'position', 2, 'result-figure', 'misplaced-visual', 'issue-declared'),
    declared(candidate, 'position', 2, 'result-figure', 'misplaced-visual', 'clear-declared'),
    declared(candidate, 'axis', 2, 'result-figure', 'clipped-axis-label', 'issue-declared'),
    declared(candidate, 'truncated', 2, 'result-conclusion', 'truncated-conclusion', 'issue-declared'),
    declared(candidate, 'small-table', 3, 'results-table', 'small-table', 'issue-declared'),
    declared(candidate, 'wrong-view', 3, 'results-table', 'small-table', 'clear-declared', { width: 640, height: 480 }),
    { ...declared(candidate, 'stale', 3, 'results-table', 'small-table', 'clear-declared'), deckSha256: sha('retired projection') }
  ];
  const audit = auditDeckRevision({ prior, candidate, sources, layout, intendedView });
  assert.deepEqual(audit.contentFindings.map(finding => finding.code), ['wrong-source-locator-or-revision', 'framing-mismatch',
    'display-estimate-mismatch', 'estimand-mismatch', 'comparator-not-introduced']);
  for (const finding of audit.contentFindings) {
    assert.deepEqual(finding.slide, { deckSha256: candidate.sha256, slideId: 'result', number: 2, evidenceIds: ['figure-boxes'] });
    assert.deepEqual(finding.expectedSource, { sourceId: 'mock-paper', revisionSha256: result.revisionSha256, locator: result.locator });
    assert.equal(finding.declaredSource.revisionSha256, sha('fictional paper v1'));
  }
  assert.deepEqual(audit.contentFindings.slice(1, 4).map(({ actual, expected }) => [actual, expected]),
    [['causal', 'association'], ['1.3', '1.24'], ['Difference in total label counts', 'Difference in average label counts']]);
  assert.deepEqual(audit.preservationFindings.filter(row => ['notes', 'citations'].includes(row.field))
    .map(row => [row.field, row.candidate.number]), [['notes', 2], ['citations', 2], ['notes', 3]]);
  assert.deepEqual(audit.layoutReplay.map(row => [row.before.id, row.before.number, row.declaration, row.observationStatus]),
    [['overflow', 3, 'correction-declared', 'open'], ['label', 2, 'correction-declared', 'open'], ['position', 2, 'correction-declared', 'open']]);
  assert.equal(audit.layoutReplay[0].after.evidenceSha256, layout[1].evidenceSha256);
  assert.deepEqual(audit.candidateLayoutDeclarations.filter(row => row.verdict === 'issue-declared').map(row => [row.issue, row.number]),
    [['clipped-axis-label', 2], ['truncated-conclusion', 2], ['small-table', 3]]);
  assert.deepEqual(audit.disregardedLayoutDeclarations.map(row => row.id), ['wrong-view', 'stale']);
  assert.equal(audit.layoutOnly, 'blocked');
  assert.equal(audit.renderObservation, 'not-performed');
  assert.equal(audit.accessibilityReview, 'not-performed');
  assert.equal(audit.scientificSupportVerified, false);
  const withoutCurrent = auditDeckRevision({ prior, candidate, sources, layout: [layout[0], { ...layout[1], scene: 'unrelated-table' }], intendedView });
  assert.equal(withoutCurrent.layoutReplay[0].declaration, 'missing-matching-recheck');
  const replayedEvidence = auditDeckRevision({ prior, candidate, sources,
    layout: [layout[0], { ...layout[1], evidenceSha256: layout[0].evidenceSha256 }], intendedView });
  assert.equal(replayedEvidence.layoutReplay[0].declaration, 'missing-matching-recheck');
  const unchanged = auditDeckRevision({ prior, candidate: { ...prior, sha256: candidate.sha256 }, sources, layout: [], intendedView });
  assert.equal(unchanged.layoutOnly, 'unverified');
  assert.deepEqual(unchanged.contentFindings, []);
});
