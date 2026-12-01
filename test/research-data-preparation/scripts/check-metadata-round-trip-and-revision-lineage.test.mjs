import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  annotationReceipt, gridReceipt, intervalReceipt, revisionLedger, treeReceipt,
} from '../../../skills/research-data-preparation/scripts/check-metadata-round-trip-and-revision-lineage.mjs';

const json = JSON.stringify;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const cube = (fractional, occupancy = 1) => ({
  metric: 'unit-cubic', declaredOperations: 48, sites: [{ species: 'tile-A', fractional, occupancy }],
});

test('S-f357fb09daabcbb4 original (partial): generic grid transform and occupancy-weighted composition', () => {
  const source = cube([0, 0, 0]);
  assert.deepEqual(gridReceipt(source, cube([1, -1, 2])), {
    equivalent: true, compositionChanged: false, occupancyIssue: false,
  });
  assert.deepEqual(gridReceipt(source, cube([1, -1, 2], 0.75)), {
    equivalent: false, compositionChanged: true, occupancyIssue: true,
  });
});

test('S-f357fb09daabcbb4 consolidated: accept a translated grid and flag occupancy corruption', () => {
  const source = cube([0.5, 0.5, 0.5]);
  assert.equal(gridReceipt(source, cube([0.5, 1.5, -0.5])).equivalent, true);
  const bad = gridReceipt(source, cube([0.5, 1.5, -0.5], 0.5));
  assert.equal(bad.occupancyIssue, true);
  assert.equal(bad.equivalent, false);
  assert.equal(gridReceipt(source, cube([0, 0, 0])).equivalent, false);
});

test('S-6bc0004774f376d6 original: local round-trip flags off-by-one inclusion and omitted tag', () => {
  const rows = [{ id: 'R1', offset: 8, tag: 'blue' }, { id: 'R2', offset: 9, tag: 'green' }];
  const source = { start: 6, end: 9, rows };
  assert.deepEqual(intervalReceipt(source, json(rows.slice(0, 1))), {
    convention: 'zero-based-half-open', matched: ['R1'], observed: ['R1'], issues: [],
  });
  assert.deepEqual(intervalReceipt(source, json([{ id: 'R1', offset: 8 }, rows[1]])), {
    convention: 'zero-based-half-open', matched: ['R1'], observed: ['R1', 'R2'], issues: [
      { kind: 'tag-lost', id: 'R1', tag: 'blue' }, { kind: 'unexpected-match', id: 'R2', offset: 9 },
    ],
  });
});

test('S-6bc0004774f376d6 consolidated: adjacent offsets and one lost tag after export and reread', () => {
  const inside = { id: 'inside', offset: 21, tag: 'amber' };
  const outside = { id: 'outside', offset: 22, tag: 'white' };
  const source = { start: 20, end: 22, rows: [outside, inside] };
  assert.equal(outside.offset - inside.offset, 1);
  assert.deepEqual(intervalReceipt(source, json([inside])).issues, []);
  assert.deepEqual(intervalReceipt(source, json([inside, outside])).issues, [
    { kind: 'unexpected-match', id: 'outside', offset: 22 },
  ]);
  assert.deepEqual(intervalReceipt(source, json([{ id: 'inside', offset: 21 }])).issues, [
    { kind: 'tag-lost', id: 'inside', tag: 'amber' },
  ]);
});

const annotationCase = () => {
  const matrix = [{ id: 'cell-A', values: [9, 0] }, { id: 'cell-B', values: [0, 4] }];
  const annotations = [{ id: 'cell-A', label: 'east' }, { id: 'cell-B', label: 'west' }];
  const clustering = 'partition-v1';
  const byLabel = new Map(annotations.map(({ id, label }) => [label, matrix.find(row => row.id === id).values]));
  const markers = [{ feature: 'feature-B', clustering, contrast: byLabel.get('west')[1] - byLabel.get('east')[1] }];
  return { matrix, annotations, clustering, markers };
};

test('S-2fe80c6e01ec63db original: reordered matrix annotations and same-clustering exploratory evidence', () => {
  const input = annotationCase();
  const clean = annotationReceipt(input);
  assert.deepEqual(clean.positionMismatches, []);
  const receipt = annotationReceipt({ ...input, annotations: input.annotations.slice().reverse() });
  assert.equal(receipt.matrixSha256, clean.matrixSha256);
  assert.deepEqual(receipt.positionMismatches.map(row => row.observedLabel), ['west', 'east']);
  assert.deepEqual(receipt.markers, [{ feature: 'feature-B', clustering: 'partition-v1', contrast: 4, evidence: 'exploratory' }]);
});

test('S-2fe80c6e01ec63db consolidated: two reversed cell IDs and no independent marker evidence', () => {
  const input = annotationCase();
  assert.deepEqual(input.matrix.map(row => row.id), ['cell-A', 'cell-B']);
  input.annotations.reverse();
  input.markers.push({ feature: 'feature-A', clustering: 'unknown-partition' });
  const receipt = annotationReceipt(input);
  assert.deepEqual(receipt.positionMismatches, [
    { index: 0, expectedId: 'cell-A', observedId: 'cell-B', observedLabel: 'west' },
    { index: 1, expectedId: 'cell-B', observedId: 'cell-A', observedLabel: 'east' },
  ]);
  assert.deepEqual(receipt.markers.map(row => row.evidence), ['exploratory', 'unverified']);
});

const plantTree = () => json({ revision: 'tree-input', root: { label: 'grove', children: [
  { label: 'sprout-A', length: 0 }, { label: 'sprout-B', length: 3.5 },
] } });

function exportTree(input, mutate = () => {}) {
  const tree = JSON.parse(input);
  tree.revision = 'tree-export';
  mutate(tree.root.children);
  return json(tree);
}

test('S-2896c76f7c20d30e original: tree round-trip binds revisions and detects duplicate leaf and dropped length', () => {
  const input = plantTree();
  const exported = exportTree(input);
  assert.deepEqual(treeReceipt(input, exported), {
    input: { revision: 'tree-input', sha256: digest(input) },
    exported: { revision: 'tree-export', sha256: digest(exported) }, issues: [],
  });
  assert.throws(() => treeReceipt(input, exportTree(input, leaves => { leaves[1].label = 'sprout-A'; })),
    /Duplicate leaf label: sprout-A/);
  assert.deepEqual(treeReceipt(input, exportTree(input, leaves => { delete leaves[1].length; })).issues,
    [{ path: 'root/1', label: 'sprout-B', kind: 'length-lost' }]);
});

test('S-2896c76f7c20d30e consolidated: reject duplicate labels and distinguish zero from a dropped length', () => {
  const input = plantTree();
  assert.deepEqual(treeReceipt(input, exportTree(input)).issues, []);
  const duplicate = exportTree(input, leaves => { leaves[0].label = 'sprout-B'; });
  assert.throws(() => treeReceipt(input, duplicate), /Duplicate leaf label: sprout-B/);
  const omitted = exportTree(input, leaves => { delete leaves[0].length; });
  const receipt = treeReceipt(input, omitted);
  assert.deepEqual(receipt.issues, [{ path: 'root/0', label: 'sprout-A', kind: 'length-lost' }]);
  assert.equal(receipt.exported.sha256, digest(omitted));
  assert.notEqual(receipt.exported.sha256, digest(exportTree(input)));
  assert.ok(!Object.hasOwn(JSON.parse(omitted).root.children[0], 'length'));
});

const releases = () => [
  { revision: 'release-A', records: [{ accession: 'DEMO-001', submitter: 'desk-A', grade: 'amber',
    reviewStatus: 'listed', scoreVersion: 'score-v1', assembly: 'grid-v1' }] },
  { revision: 'release-B', records: [{ accession: 'DEMO-001', submitter: 'desk-A', grade: 'blue',
    reviewStatus: 'checked', scoreVersion: 'score-v2', assembly: 'grid-v1' }] },
];

test('S-8ca434d384237150 original: keep classification history and review status without consensus', () => {
  const input = releases();
  const report = revisionLedger(input, 'grid-v1');
  assert.deepEqual(report, { entries: [{ accession: 'DEMO-001', disagreement: true, revisions: [
    { revision: 'release-A', submitter: 'desk-A', grade: 'amber', reviewStatus: 'listed',
      scoreVersion: 'score-v1', assembly: 'grid-v1' },
    { revision: 'release-B', submitter: 'desk-A', grade: 'blue', reviewStatus: 'checked',
      scoreVersion: 'score-v2', assembly: 'grid-v1' },
  ] }], issues: [] });
  input[1].records[0].grade = 'amber';
  assert.equal(revisionLedger(input, 'grid-v1').entries[0].disagreement, false);
});

test('S-8ca434d384237150 consolidated: conflicts survive absent score version and unresolved assembly', () => {
  const input = releases();
  delete input[0].records[0].scoreVersion;
  input[1].records[0].assembly = 'unknown-grid';
  const { entries: [entry], issues } = revisionLedger(input, 'grid-v1');
  assert.deepEqual(entry.revisions.map(({ grade, revision, submitter }) => [grade, revision, submitter]), [
    ['amber', 'release-A', 'desk-A'], ['blue', 'release-B', 'desk-A'],
  ]);
  assert.equal(entry.disagreement, true);
  assert.deepEqual(issues, [
    { accession: 'DEMO-001', submitter: 'desk-A', revision: 'release-A', kind: 'missing-score-version' },
    { accession: 'DEMO-001', submitter: 'desk-A', revision: 'release-B', kind: 'unresolved-assembly', assembly: 'unknown-grid' },
  ]);
});
