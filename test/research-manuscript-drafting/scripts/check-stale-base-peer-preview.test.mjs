import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const preview = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-stale-base-peer-preview.mjs', import.meta.url));
const preflight = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const snapshot = sections => json({ schemaVersion: 1, sections });
const base = [
  { id: 'notes', prose: 'Count ceramic tiles.', formula: '', comment: '' },
  { id: 'layout', prose: 'Arrange tiles in a row.', formula: 'width = n * 3', comment: '' },
  { id: 'total', prose: 'Report the adjusted count.', formula: 'total = n + 2', comment: '' },
];
const local = [base[0], { ...base[1], prose: 'Arrange tiles in two rows.' }, { ...base[2], formula: 'total = n + 4' }];
const peer = [
  { ...base[0], comment: 'Verify the term ceramic.' },
  { ...base[1], formula: 'width = n * 5' },
  { ...base[2], formula: 'total = n + 7', comment: 'Check the adjustment.' },
];
const owner = 'methods-reviewer';
const retainedPins = [
  '438f8e76688d04e7e3024767fbe48b89da57ad65dcb0d672bbc0a45959526265',
  '75100a145927a6d01930426a4c142389632e1f276f810ef0bc5eb2a34de05bc4',
  '970ea65c9d98f5ee8d7635475c96ca973301af7002c4e9cf52700c0293686f47',
];

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'stale-peer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = new Map();
  function put(name, text) {
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = Buffer.from(text);
    writeFileSync(path, bytes);
    files.set(name, bytes);
    return path;
  }
  function checkUnchanged() {
    const entries = readdirSync(dir, { recursive: true, withFileTypes: true });
    assert(entries.every(entry => entry.isDirectory() || entry.isFile()));
    const folders = new Set([...files.keys()].filter(name => dirname(name) !== '.').map(name => dirname(name)));
    assert.equal(entries.length, files.size + folders.size);
    for (const [name, bytes] of files) assert.deepEqual(readFileSync(join(dir, name)), bytes, name);
  }
  return { dir, put, checkUnchanged };
}

function run(script, args, status) {
  const child = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 10_000 });
  assert.equal(child.status, status, child.error?.message ?? `${child.stderr}\n${child.stdout}`);
  assert.equal(child.stderr, '');
  return JSON.parse(child.stdout);
}

function previewArgs(f, variants = [base, local, peer]) {
  return variants.flatMap((sections, i) => {
    const text = typeof sections === 'string' ? sections : snapshot(sections);
    return [f.put(`${['base', 'local', 'peer'][i]}/tiles.json`, text), sha(text)];
  }).concat(owner);
}

test('stale peer comparison keeps comments separate and blocks both conflict types with no draft', t => {
  const f = fixture(t);
  const args = previewArgs(f);
  assert.deepEqual([args[1], args[3], args[5]], retainedPins);
  [args[1], args[3], args[5]] = retainedPins;
  assert.deepEqual(run(preview, args, 1), {
    schemaVersion: 1, pins: { base: retainedPins[0], local: retainedPins[1], peer: retainedPins[2] },
    status: 'blocked', baseStatus: 'stale-relative-to-peer', commentOnly: [{ section: 'notes', side: 'peer' }],
    sectionConflicts: [
      { section: 'layout', localChanges: ['prose'], peerChanges: ['formula'], status: 'open' },
      { section: 'total', localChanges: ['formula'], peerChanges: ['formula'], status: 'open' },
    ],
    formulaConflicts: [{ section: 'total', owner, status: 'open' }],
    buildReceipt: { status: 'withheld', reason: 'stale-local-base' },
  });
  f.checkUnchanged();
});

test('comment-only peer drift and identical concurrent changes do not invent conflicts or a receipt', t => {
  const f = fixture(t);
  const args = previewArgs(f, [base, base, [peer[0], ...base.slice(1)]]);
  const comments = run(preview, args, 0);
  assert.equal(comments.baseStatus, 'stale-relative-to-peer');
  assert.deepEqual(comments.commentOnly, [{ section: 'notes', side: 'peer' }]);
  assert.deepEqual(comments.sectionConflicts, []);
  assert.deepEqual(comments.formulaConflicts, []);
  assert.deepEqual(comments.buildReceipt, { status: 'withheld', reason: 'stale-local-base' });
  const identical = run(preview, [args[0], args[1], args[4], args[5], args[4], args[5], owner], 0);
  assert.deepEqual(identical.commentOnly, [{ section: 'notes', side: 'local' }, { section: 'notes', side: 'peer' }]);
  const convergedPath = f.put('converged.json', snapshot(local));
  const convergedPin = sha(snapshot(local));
  const converged = run(preview, [args[0], args[1], convergedPath, convergedPin, convergedPath, convergedPin, owner], 0);
  assert.deepEqual(converged.sectionConflicts, []);
  assert.deepEqual(converged.formulaConflicts, []);
  const current = run(preview, [args[0], args[1], args[2], args[3], args[0], args[1], owner], 0);
  assert.equal(current.baseStatus, 'same-bytes-as-peer');
  assert.equal(current.buildReceipt.reason, 'inspection-is-not-a-build');
  f.checkUnchanged();
});

test('mismatched exact-byte pins, unknown section layout and missing owner fail closed', t => {
  const f = fixture(t);
  const args = previewArgs(f, [base, local, snapshot(peer).replaceAll('\n', '\r\n')]);
  args[5] = retainedPins[2];
  assert.match(run(preview, args, 2).error, /peer: SHA-256 pin mismatch/);
  const reordered = previewArgs(f, [base, local, [...peer].reverse()]);
  assert.match(run(preview, reordered, 2).error, /Section IDs and order must match/);
  assert.match(run(preview, reordered.slice(0, -1), 2).error, /FORMULA_OWNER/);
  const duplicated = snapshot(peer).replace('"schemaVersion": 1,', '"schemaVersion": 2,\n  "schemaVersion": 1,');
  assert.match(run(preview, previewArgs(f, [base, local, duplicated]), 2).error, /invalid generated snapshot/);
  f.checkUnchanged();
});

test('oversized snapshots and nonlocal peer paths are rejected before inspection', t => {
  const f = fixture(t);
  const oversized = snapshot([{ ...peer[0], comment: 'x'.repeat(65_536) }, ...peer.slice(1)]);
  const args = previewArgs(f, [base, local, oversized]);
  assert.match(run(preview, args, 2).error, /peer: expected a regular file of 1–65536 bytes/);
  args[4] = '//not-local.invalid/snapshots/tiles.json';
  assert.match(run(preview, args, 2).error, /peer: expected a local path/);
  f.checkUnchanged();
});

test('existing build preflight rejects otherwise-current base receipt for the exact peer input', t => {
  const f = fixture(t);
  const args = previewArgs(f);
  const inputs = [
    ['template', 'tiles.cls', '% Synthetic tile layout\n'],
    ['bibliography', 'tiles.bib', '% Synthetic bibliography\n'],
    ['asset', 'tile.txt', 'Ceramic tile swatch\n'],
  ];
  for (const [, name, text] of inputs) {
    f.put(`base/${name}`, text);
    f.put(`peer/${name}`, text);
  }
  const buildRecord = (kind, payload) => json({ schemaVersion: 1, kind, ...payload });
  const manifest = sectionPin => buildRecord('manuscript-build-inputs', { files: [
    { role: 'section', name: 'tiles.json', sha256: sectionPin },
    ...inputs.map(([role, name, text]) => ({ role, name, sha256: sha(text) })),
  ] });
  const oldManifest = manifest(retainedPins[0]);
  const manifestPath = f.put('old-manifest.json', oldManifest);
  const engine = 'tile-engine';
  const bibliography = 'tile-bibliography';
  const requirements = buildRecord('manuscript-build-requirements', { venueId: 'tile-notes', engine, bibliography, maxPages: 1 });
  const requirementsPath = f.put('requirements.json', requirements);
  const output = 'Opaque synthetic build output for tile notes.\n';
  const log = ['recorded-manuscript-log v1', `manifest-sha256 ${sha(oldManifest)}`, `engine ${engine}`, `bibliography ${bibliography}`,
    'exit 0', `output ${sha(output)} 1`, ''].join('\n');
  const review = buildRecord('manuscript-build-review', { manifestSha256: sha(oldManifest), requirementsSha256: sha(requirements),
    logSha256: sha(log), outputSha256: sha(output), warningDecisions: [] });
  const receiptArgs = [requirementsPath, f.put('build.txt', log), f.put('output.bin', output), f.put('review.json', review), sha(review)];
  const old = run(preflight, [join(f.dir, 'base'), manifestPath, ...receiptArgs], 0);
  assert.equal(old.status, 'recorded-build-checks-current');
  const stale = run(preflight, [join(f.dir, 'peer'), manifestPath, ...receiptArgs], 1);
  assert.deepEqual(stale.blockers, [{ code: 'changed-input', name: 'tiles.json' }, { code: 'stale-output' }]);
  const peerManifestPath = f.put('peer-manifest.json', manifest(retainedPins[2]));
  const relabelled = run(preflight, [join(f.dir, 'peer'), peerManifestPath, ...receiptArgs], 1);
  assert.deepEqual(relabelled.blockers, [{ code: 'stale-build-input-binding' }, { code: 'stale-output' }]);
  assert.equal(run(preview, args, 1).buildReceipt.status, 'withheld');
  f.checkUnchanged();
});
