import assert from 'node:assert/strict';
import test from 'node:test';
import * as check from '../../../skills/research-dataset-collection/scripts/check-reference-revision-and-snapshot-receipts.mjs';
import * as legacy from '../../../skills/research-dataset-collection/scripts/check-reference-revision-and-snapshot-receipts.mjs';

test('legacy module re-exports the complete canonical namespace with identical bindings', () => {
  assert.deepEqual(Object.keys(legacy), Object.keys(check));
  for (const name of Object.keys(check)) assert.strictEqual(legacy[name], check[name], name);
});

const pair = (label = 'Human-teaching-card') => [
  { label, accession: 'TOY-H', version: 'v1', method: 'toy-model', kind: 'prediction', confidence: 98 },
  { label, accession: 'TOY-H', version: 'v2', method: 'toy-observation', kind: 'experiment', experimentalEvidenceId: 'NOTE-2' },
];
const revisions = [
  { accession: 'TEACH-1', version: 'v1', format: 'toy-text', method: 'recorded-A', resolution: 2, resolutionUnit: 'toy-unit' },
  { accession: 'TEACH-1', version: 'v2', format: 'toy-table', method: 'recorded-B', resolution: null },
];
const select = (version, format, rows = revisions) => check.selectTeachingRevision(rows, { accession: 'TEACH-1', version, format });

function distinct(label) {
  const receipt = check.compareReferences(...pair(label));
  assert.equal(receipt.identityStatus, 'mismatch');
  assert.deepEqual(receipt.differences, ['version', 'method', 'kind']);
  assert.deepEqual(receipt.records.map(row => [row.label, row.version, row.method]),
    [[label, 'v1', 'toy-model'], [label, 'v2', 'toy-observation']]);
  assert.equal(receipt.records[0].predictionConfidence, 98);
  assert.deepEqual(receipt.records[0].experimentalVerification, { status: 'not-applicable', evidenceId: null });
  assert.deepEqual(receipt.records[1].experimentalVerification, { status: 'recorded', evidenceId: 'NOTE-2' });
}
function exactPair() {
  assert.deepEqual(select('v2', 'toy-table'), { status: 'selected', record: {
    accession: 'TEACH-1', version: 'v2', format: 'toy-table', method: 'recorded-B',
    resolution: null, resolutionStatus: 'not-applicable', resolutionUnit: null,
  } });
  assert.deepEqual(select('v2', 'toy-text'), { status: 'absent', record: null });
  assert.deepEqual(select('v1', 'toy-table'), { status: 'absent', record: null });
}

// Each unit has separate original and consolidated assertions.
test('85db13f8 original: same label does not conflate confirmation and confidence', () => {
  distinct('Human-card-A');
  const [model, experiment] = pair();
  assert.throws(() => check.compareReferences({ ...model, experimentalEvidenceId: 'NOTE-2' }, experiment), /requires an experiment/);
});
test('85db13f8 consolidated: prediction confidence cannot populate verification', () => distinct('Human-card-B'));

test('bbdd63e9 original: cited method and resolution stay tied to revision', () => {
  assert.deepEqual(select('v1', 'toy-text').record, {
    accession: 'TEACH-1', version: 'v1', format: 'toy-text', method: 'recorded-A',
    resolution: 2, resolutionStatus: 'reported', resolutionUnit: 'toy-unit',
  });
  assert.equal(select('v2', 'toy-table').record.resolution, null);
  const { resolution, ...unreported } = revisions[1];
  assert.equal(select('v2', 'toy-table', [revisions[0], unreported]).record.resolutionStatus, 'unknown');
});
test('bbdd63e9 consolidated: exact pairing and declared not-applicable resolution', exactPair);

test('c6a605b9 original: accept only the requested revision and format, retaining method', () => {
  assert.equal(select('v1', 'toy-text').record.method, 'recorded-A');
  assert.equal(select('v1', 'toy-table').status, 'absent');
  assert.throws(() => select('v1', 'toy-text', [revisions[0], ...revisions]), /ambiguous/);
});
test('c6a605b9 consolidated: exact pairing and declared not-applicable resolution', exactPair);

test('f766c7fb original: differing versions withhold equivalence; experiment evidence can be unknown', () => {
  const [model, experiment] = pair();
  const { experimentalEvidenceId, ...undocumented } = experiment;
  const { records, identityStatus, differences } = check.compareReferences(undocumented, model);
  assert.equal(identityStatus, 'mismatch');
  assert.ok(differences.includes('version'));
  assert.equal(records[0].predictionConfidence, null);
  assert.deepEqual(records[0].experimentalVerification, { status: 'unknown', evidenceId: null });
  assert.equal(records[1].predictionConfidence, 98);
});
test('f766c7fb consolidated: same-label mock human version/method records stay distinct', () => distinct('Human-card-C'));

const fiscal = (fiscalYear, amountUnit, first, last) => [
  { number: 1, terminal: false, fiscalYear, amountUnit, rows: [{ period: 'P1', amount: first }] },
  { number: 2, terminal: true, fiscalYear, amountUnit, rows: [{ period: 'P2', amount: last }] },
];
test('4bdb1a31 original: typed two-page values, missing page and conflicting period', () => {
  const [one, two] = fiscal('FYstarts-April', 'toy-credits', 0, 7);
  assert.deepEqual(check.fiscalExtract([one, two]), { status: 'complete', fiscalYear: 'FYstarts-April', amountUnit: 'toy-credits',
    rows: [{ period: 'P1', amount: 0 }, { period: 'P2', amount: 7 }] });
  assert.deepEqual(check.fiscalExtract([one]), { status: 'incomplete', reason: 'terminal-evidence-absent', rows: null });
  assert.deepEqual(check.fiscalExtract([one, { ...two, rows: [{ period: 'P1', amount: 1 }] }]),
    { status: 'failed', reason: 'conflicting-period', period: 'P1', rows: null });
});
test('4bdb1a31 consolidated: fiscal definition/units preserved; second page must prove terminal', () => {
  const [one, two] = fiscal('FYstarts-July', 'toy-thousands', 8, 9);
  assert.deepEqual(check.fiscalExtract([one, two]), { status: 'complete', fiscalYear: 'FYstarts-July', amountUnit: 'toy-thousands',
    rows: [{ period: 'P1', amount: 8 }, { period: 'P2', amount: 9 }] });
  const { terminal, ...unmarked } = two;
  assert.deepEqual(check.fiscalExtract([one, unmarked]), { status: 'incomplete', reason: 'terminal-evidence-absent', rows: null });
  assert.equal(check.fiscalExtract([one, { ...two, rows: [{ period: 'P1', amount: 9 }] }]).status, 'failed');
  assert.throws(() => check.fiscalExtract([one, { ...two, amountUnit: 'toy-units' }]), /inconsistent fiscal metadata/);
});

function snapshotReplay([add, change, remove], invalidValue) {
  const good = [{ id: change, value: 1 }, { id: remove, value: 5 }];
  const events = [
    { op: 'insert', id: add, value: 3 }, { op: 'update', id: change, value: 0 }, { op: 'delete', id: remove },
  ];
  const once = check.refreshSnapshot(good, events);
  assert.equal(once.status, 'refreshed');
  assert.deepEqual(once.snapshot, [{ id: add, value: 3 }, { id: change, value: 0 }]);
  assert.deepEqual(check.refreshSnapshot(once.snapshot, events), once);
  assert.ok(!once.snapshot.some(row => row.id === remove));
  const before = JSON.stringify(good);
  const rejected = check.refreshSnapshot(good, [events[0], events[2], { ...events[1], value: invalidValue }]);
  assert.equal(rejected.status, 'failed');
  assert.equal(rejected.reason, 'invalid-event-schema');
  assert.strictEqual(rejected.snapshot, good);
  assert.equal(JSON.stringify(good), before);
}
test('fa11fb8f original: apply insert/update/delete twice, reject string before replacement', () => snapshotReplay(['A1', 'B1', 'C1'], '0'));
test('fa11fb8f consolidated: replay yields same snapshot, reject null before replacement', () => snapshotReplay(['D2', 'E2', 'F2'], null));

function archive(suffix) {
  const pinned = 'a'.repeat(64);
  return {
    projects: [{ accession: `P-${suffix}` }], samples: [{ accession: `S-${suffix}`, project: `P-${suffix}` }],
    runs: [{ accession: `R-${suffix}`, sample: `S-${suffix}` }, { accession: `ORPHAN-${suffix}`, sample: 'S-ABSENT' }],
    files: [
      { fileId: `GOOD-${suffix}`, run: `R-${suffix}`, expectedSha256: pinned, stagedSha256: pinned },
      { fileId: `BAD-${suffix}`, run: `R-${suffix}`, expectedSha256: pinned, stagedSha256: 'b'.repeat(64) },
    ],
  };
}
function archiveExpected(suffix) {
  return [{ code: 'orphan-run', accession: `ORPHAN-${suffix}`, parent: 'S-ABSENT' }, { code: 'digest-mismatch', fileId: `BAD-${suffix}` }];
}
test('a9787da2 original: flag one orphan run and one conflicting staged digest in metadata', () => {
  assert.deepEqual(check.archiveIssues(archive('1')), archiveExpected('1'));
});
test('a9787da2 consolidated: report exactly the orphan and mismatched file; payload not inspected', () => {
  const manifest = archive('2');
  for (const file of manifest.files) Object.defineProperty(file, 'payload', { get() { assert.fail('payload read'); } });
  assert.deepEqual(check.archiveIssues(manifest), archiveExpected('2'));
  delete manifest.files[1].stagedSha256;
  assert.deepEqual(check.archiveIssues(manifest), [archiveExpected('2')[0], { code: 'staged-digest-absent', fileId: 'BAD-2' }]);
});

test('7860d713 original: mock accession version mismatch and independent verification fields', () => {
  const [model, experiment] = pair('Human-card-D');
  const receipt = check.compareReferences(model, experiment);
  assert.equal(receipt.records[0].accession, receipt.records[1].accession);
  assert.equal(receipt.identityStatus, 'mismatch');
  assert.ok(receipt.differences.includes('version'));
  assert.equal(receipt.records[0].predictionConfidence, 98);
  assert.equal(receipt.records[0].experimentalVerification.evidenceId, null);
  assert.equal(receipt.records[1].experimentalVerification.evidenceId, 'NOTE-2');
});
test('7860d713 consolidated: matching labels do not merge versions or evidence types', () => distinct('Human-card-E'));
