import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  compareCohorts, compareFeatureEvidence, fixture, revisionLedger,
} from '../../../skills/research-data-preparation/scripts/check-evidence-revision-feature-and-cohort-ledger.mjs';

const group = 'S-8ca434d384237150';
const grades = '296de1db206bf351449a97b63732928b6a84c1388a551cab51cee188ec7bc3c9';
const features = '4a7f0cd953b371a78cb7b51fc3fbce72092132e5a99768c73fde7f8ab4d851ae';
const cohorts = '777ab6d1a332dc16ccf5b1f5be56601bc273cff969a4b7b69578fd9c56fdb940';
const dispositions = 'ad898fad39fff2fc812682b3f6ce8e8795369ab3d29a8955d29ed5f06ed5881f';
const coverage = 'e826a95ac110e270a51d2668ac6c808c857b27d9635fcb2eb25f92ff8505f073';

const original = (id, description, fn) => test(`${group} ${id} original: ${description}`, fn);
const consolidated = (id, description, fn) => test(`${group} ${id} consolidated: ${description}`, fn);

original(grades, 'keep submitted grades and caveats verbatim without recommendation', () => {
  const { snapshotRevision, revisions } = fixture();
  revisions[0].recommendation = 'fixture text outside the ledger schema';
  const bytes = JSON.stringify({ snapshotRevision, revisions });
  const report = revisionLedger(snapshotRevision, revisions);
  assert.equal(report.snapshotRevision, 'snapshot-demo-1');
  assert.equal(report.inputSha256, createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(report.rows.map(row => [row.grade, row.caveat, row.scoreVersion]), [
    ['Tier: Blue', 'Only the first panel was reviewed.', 'scale-1'],
    ['Tier: Amber', 'The layout label was not supplied.', null],
  ]);
  assert.deepEqual(Object.keys(report).sort(), ['conflicts', 'inputSha256', 'rows', 'snapshotRevision']);
  assert.ok(report.rows.every(row => !Object.hasOwn(row, 'recommendation')));
  assert.equal(JSON.stringify({ snapshotRevision, revisions }), bytes);
});

original(features, 'shared identifier does not merge expression and association across releases', () => {
  const { expression, association } = fixture();
  const report = compareFeatureEvidence(expression, association);
  assert.equal(report.expression.geneId, 'toy:feature-01');
  assert.equal(report.association.geneId, 'toy:feature-01');
  assert.deepEqual(report.expression, { kind: 'tissue-expression', geneId: 'toy:feature-01',
    geneRelease: 'index-1', tissue: 'zone-blue', bins: [1, 3] });
  assert.equal(report.association.kind, 'curated-association');
  assert.deepEqual(report.join, { pair: null, issue: 'geneRelease-mismatch' });
  const compatible = compareFeatureEvidence(expression, { ...association, geneRelease: 'index-1' });
  assert.equal(compatible.join.issue, null);
  assert.deepEqual(compatible.join.pair.map(row => row.kind), ['tissue-expression', 'curated-association']);
});

original(cohorts, 'same display label is not a cross-build match; counts and fractions differ', () => {
  const { cohorts: [left, right] } = fixture();
  const report = compareCohorts(left, right);
  assert.deepEqual(report.rows.map(row => [row.variantLabel, row.assembly, row.cohort]), [
    ['toy:mark-01', 'layout-a', 'cohort-blue'], ['toy:mark-01', 'layout-b', 'cohort-amber'],
  ]);
  assert.deepEqual(report.join, { pair: null, issue: 'assembly-mismatch' });
  assert.deepEqual(report.rows.map(row => [row.alleleCount, row.alleleNumber, row.alleleFrequency]), [
    [3, 12, 0.25], [4, 32, 0.125],
  ]);
  assert.equal(compareCohorts(left, { ...right, assembly: 'layout-a' }).join.pair.length, 2);
  assert.deepEqual(compareCohorts(left, { ...right, assembly: null }).join,
    { pair: null, issue: 'assembly-unresolved' });
});

original(dispositions, 'retain dispositions and gaps without resolving a diagnosis', () => {
  const { snapshotRevision, revisions } = fixture();
  revisions[1].diagnosticClassification = 'untrusted fixture field';
  const report = revisionLedger(snapshotRevision, revisions);
  assert.deepEqual(report.rows.map(row => ({ grade: row.grade, disposition: row.disposition,
    issues: row.issues, fields: Object.keys(row).sort() })), [
    { grade: 'Tier: Blue', disposition: 'retained with caveat', issues: [],
      fields: ['accession', 'assembly', 'caveat', 'disposition', 'grade', 'issues', 'revision', 'scoreVersion', 'submitter'] },
    { grade: 'Tier: Amber', disposition: 'unresolved', issues: ['absent-score-version', 'unresolved-assembly'],
      fields: ['accession', 'assembly', 'caveat', 'disposition', 'grade', 'issues', 'revision', 'scoreVersion', 'submitter'] },
  ]);
  assert.ok(!Object.hasOwn(report, 'diagnosticClassification'));
});

original(coverage, 'preserve curated scope without claiming full coverage', () => {
  const { expression, association } = fixture();
  const report = compareFeatureEvidence(expression, association);
  assert.deepEqual(report.association, { kind: 'curated-association', geneId: 'toy:feature-01',
    geneRelease: 'index-2', study: 'toy:study-01', trait: 'panel shade', ancestry: 'fixture-cohort-red',
    summaryStatisticsFile: null });
  assert.deepEqual(report.coverage, { status: 'missing-summary-statistics', fullCoverage: false });
  assert.deepEqual(compareFeatureEvidence(expression, { ...association,
    summaryStatisticsFile: 'toy:attachment-01' }).coverage,
    { status: 'declared-file-not-verified', fullCoverage: null });
});

for (const id of [grades, dispositions]) {
  consolidated(id, 'preserve both revisions, surface a conflict, and flag gaps separately', () => {
    const { snapshotRevision, revisions: [blue, amber] } = fixture();
    // Split the two gaps across rows; neither can serve as a proxy for the other.
    const report = revisionLedger(snapshotRevision, [
      { ...amber, scoreVersion: 'scale-2' }, { ...blue, scoreVersion: null },
    ]);
    assert.deepEqual(report.rows.map(row => [row.submitter, row.revision, row.grade, row.issues]), [
      ['desk-b', 'rev-7', 'Tier: Amber', ['unresolved-assembly']],
      ['desk-a', 'rev-2', 'Tier: Blue', ['absent-score-version']],
    ]);
    assert.deepEqual(report.conflicts, [{ accession: 'toy:item-01', grades: ['Tier: Amber', 'Tier: Blue'] }]);
    assert.deepEqual(revisionLedger(snapshotRevision, [blue, { ...amber, grade: blue.grade }]).conflicts, []);
    assert.throws(() => revisionLedger(snapshotRevision, [blue, { ...blue, grade: amber.grade }]),
      /Duplicate submitter revision/);
  });
}

for (const id of [features, cohorts, coverage]) {
  consolidated(id, 'block release mismatch, separate counts from frequency, and expose missing coverage', () => {
    const { expression, association, cohorts: [left, right] } = fixture();
    const aggregate = compareCohorts(left, { ...right, assembly: left.assembly, release: 'table-2',
      alleleCount: 0, alleleNumber: 0 });
    assert.deepEqual(aggregate.join, { pair: null, issue: 'release-mismatch' });
    assert.deepEqual(aggregate.rows.map(row => [row.alleleCount, row.alleleFrequency]), [[3, 0.25], [0, null]]);
    const matched = compareFeatureEvidence(expression, { ...association, geneRelease: expression.geneRelease });
    assert.equal(matched.join.issue, null);
    assert.deepEqual(matched.coverage, { status: 'missing-summary-statistics', fullCoverage: false });
    assert.deepEqual(compareFeatureEvidence(expression, { ...association, geneRelease: null }).join,
      { pair: null, issue: 'geneRelease-unresolved' });
    assert.throws(() => compareCohorts(left, { ...right, alleleCount: 33 }), /Invalid fixture counts/);
  });
}
