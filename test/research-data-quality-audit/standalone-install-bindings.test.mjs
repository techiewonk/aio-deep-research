import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const owner = 'research-data-quality-audit';
const installer = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));

// Run the assertions outside the checkout so missing installed imports cannot
// be satisfied by another skill or by the checkout's working directory.
const installedReplay = `
  import assert from 'node:assert/strict';
  import { createHash } from 'node:crypto';

  const load = name => import(new URL(name + '.mjs', process.argv[1]));
  const bindings = {
    'check-archive-recording-tile-and-snapshot-audits': {
      auditArchive: 'check-toy-archive-projection',
      auditRecordings: 'check-recording-metadata-lineage',
      auditTiles: 'check-region-frame-lineage',
      auditSpots: 'check-region-frame-lineage',
      auditSnapshots: 'check-pinned-membership-windows',
    },
    'check-mask-tree-label-clock-and-index-receipts': {
      auditMaskMeasurements: 'check-pinned-mask-measurements',
      auditTreeArchive: 'check-toy-tree-fidelity',
      auditLabelEvidence: 'check-declared-label-evidence',
      compareStoredSeries: 'check-stored-counter-change',
      reconcilePairReceipts: 'check-declared-pair-lineage',
      waveformReceipt: 'check-toy-clock-controls',
      auditIndexedSpans: 'check-indexed-track-compatibility',
    },
    'check-pulse-clock-imaging-and-export-reconciliation': {
      auditPulseClock: 'check-toy-clock-controls',
      auditImageMetadata: 'check-imaging-metadata-eligibility',
      reconcileExports: 'check-pinned-export-discrepancies',
    },
    'check-dataset-compatibility-and-fidelity-audit': {
      rasterReceipt: 'check-raster-selection-controls',
      treeReceipt: 'check-toy-tree-fidelity',
      eventReceipt: 'check-event-clock-round-trip',
      cohortReceipt: 'check-scoped-cohort-denominator',
      intervalReceipt: 'check-indexed-track-compatibility',
      observationReceipt: 'check-corpus-observation-triage',
      adjacencyReceipt: 'check-spatial-adjacency',
      revisionReceipts: 'check-revision-bound-admission',
      cellReceipt: 'check-toy-cell-round-trip',
      curationReceipt: 'check-corpus-observation-triage',
      graphReceipt: 'check-directed-multigraph-round-trip',
      ruleReceipt: 'check-toy-threshold-rules',
    },
  };
  const canonicalExports = new Map([['check-indexed-track-compatibility',
    ['buildToyIndex', 'compareToyTracks', 'queryToyIndex', 'summarizeToyTrack']]]);
  for (const [oldPath, names] of Object.entries(bindings)) {
    const legacy = await load(oldPath);
    assert.deepEqual(Object.keys(legacy), Object.keys(names).sort(), oldPath);
    for (const [name, canonicalPath] of Object.entries(names)) {
      const canonical = await load(canonicalPath);
      assert.equal(typeof canonical[name], 'function', name);
      assert.equal(legacy[name], canonical[name], name);
      if (!canonicalExports.has(canonicalPath)) canonicalExports.set(canonicalPath, []);
      canonicalExports.get(canonicalPath).push(name);
    }
  }
  for (const [canonicalPath, names] of canonicalExports) {
    assert.deepEqual(Object.keys(await load(canonicalPath)), names.sort(), canonicalPath);
  }

  const { buildToyIndex, queryToyIndex } = await load('check-indexed-track-compatibility');
  const text = '{"reference":"fixture","axis":"toy-axis","length":4,"normalization":"count","intervals":[{"id":"slot","reference":"fixture","axis":"toy-axis","start":1,"end":2,"endpoints":"[first,last]","value":0}]}';
  const index = buildToyIndex(text);
  const hash = bytes => createHash('sha256').update(bytes, 'utf8').digest('hex');
  assert.equal(index.sourceSha256, hash(text));
  const query = { reference: 'fixture', axis: 'toy-axis', start: 1, end: 3, endpoints: '[start,end)' };
  const receipt = queryToyIndex(text, index, query);
  assert.equal(receipt.status, 'checked');
  assert.deepEqual(receipt.indexedHits, ['slot']);
  assert.deepEqual(receipt.clipped, [{ id: 'slot', start: 1, end: 2 }]);
  assert.equal(receipt.covered, 1);

  const { reconcileExports } = await load('check-pinned-export-discrepancies');
  const leftBytes = '[{"id":"seat","inScope":true,"effectiveDay":1,"value":"ready"}]';
  const rightBytes = '[{"id":"seat","inScope":true,"effectiveDay":2,"value":"ready"}]';
  const left = { bytes: leftBytes, sha256: hash(leftBytes) };
  const right = { bytes: rightBytes, sha256: hash(rightBytes) };
  const replay = reconcileExports(left, right);
  assert.deepEqual(replay.pins, { left: left.sha256, right: right.sha256 });
  assert.deepEqual(replay.rows, [{ id: 'seat', disposition: 'timing', presentIn: 'both' }]);
  assert.throws(() => reconcileExports({ ...left, bytes: ' ' + leftBytes }, right),
    { name: 'TypeError', message: 'Invalid export pin' });
`;

test('standalone quality skill installs every canonical binding and keeps legacy imports silent', async t => {
  const project = await mkdtemp(join(tmpdir(), 'aio-quality-integrity-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  execFileSync(process.execPath, [installer, 'install', '--project', project, owner], { cwd: project });
  const installRoot = join(project, '.agents', 'skills');
  assert.deepEqual(await readdir(installRoot), [owner]);
  const scripts = pathToFileURL(join(installRoot, owner, 'scripts') + sep);
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', installedReplay, '--', scripts.href],
    { cwd: project, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});
