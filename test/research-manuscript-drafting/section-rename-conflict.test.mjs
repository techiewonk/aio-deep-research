import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skills = new URL('../../skills/', import.meta.url);
const asset = new URL('research-manuscript-drafting/assets/section-rename-conflict.md', skills);
const previewChecker = fileURLToPath(new URL('research-manuscript-drafting/scripts/check-frozen-edit-preview.mjs', skills));
const buildChecker = fileURLToPath(new URL('research-submission-packaging/scripts/check-manuscript-build.mjs', skills));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;

// Reviewed LF/UTF-8 fixture pins, not recomputed from the paths under test.
const pins = {
  base: '3df129f6c15b925b04c6883e02a89e924ed825d1504b6352781a72f6d37462a4',
  local: '3a8170e331497a6c26513b99ecd352c0ec4f419df75db65b58b50296c01bcd74',
  collaborator: '03fe3a631e5bc3e6eb705bd39e0e7d1542af49fca206e3cacfdebf917ae6ad3b',
  plan: '8cd50ffba04ee4fa0263a5a093f44e7232d7f44bc1428592ad2c883eaec76842',
  candidate: '8c3b068dd0d9f04afedaaffa8c085046894998dab872cbe9f1cd547333e6b715',
  aReview: '8ac2401d62faefebcecc8d085755e40d5c3d31dd0898497469f97905cc993a36',
  bReview: '6fd33881c44347cfd17378cd7ff0de699a2d615076c4fbd49c33fe9c6f340453',
};

function proposal(base, id, origin, before, after) {
  const start = base.indexOf(before);
  assert.ok(start >= 0 && base.indexOf(before, start + 1) === -1, `one base anchor for ${id}`);
  return { id, origin, start, end: start + Buffer.byteLength(before), before, after };
}

test('competing renames and formula edits stay open and neither export build transfers', t => {
  assert.ok(statSync(asset).size <= 4096);
  const markdown = readFileSync(asset);
  assert.ok(markdown.length <= 4096);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(markdown).replace(/\r\n/g, '\n');
  // Markdown checkout line endings may vary; the embedded example files use LF.
  const blocks = [...text.matchAll(/^## ([^\n]+)\n\n~~~~tex\n([^~\r\u0000]+?\n)~~~~$/gm)];
  assert.deepEqual(blocks.map(block => block[1]), ['Frozen base', 'Export A', 'Export B', 'Unresolved candidate']);
  const [base, local, collaborator, candidate] = blocks.map(block => Buffer.from(block[2]));
  const aTitle = proposal(base, 'a-title', 'local', String.raw`\section{Tile counts}`, String.raw`\section{Row totals}`);
  const bTitle = proposal(base, 'b-title', 'collaborator', aTitle.before, String.raw`\section{Tray inventory}`);
  const aFormula = proposal(base, 'a-formula', 'local', 'x + y', '2x + y');
  const bFormula = proposal(base, 'b-formula', 'collaborator', '+ y', '+ z');
  const aLabels = proposal(base, 'a-labels', 'local', 'the tiles by row', 'the labeled tiles by row');
  const bTray = proposal(base, 'b-tray', 'collaborator', 'in a tray', 'in a shallow tray');
  const plan = JSON.stringify({ schemaVersion: 1, proposals: [aTitle, bTitle, aFormula, bFormula, aLabels, bTray] });

  const root = mkdtempSync(join(tmpdir(), 'section-rename-'));
  const saved = new Map();
  t.after(() => {
    try {
      assert.deepEqual(readFileSync(asset), markdown);
      assert.deepEqual(readdirSync(root, { recursive: true, withFileTypes: true })
        .filter(entry => !entry.isDirectory()).map(entry => relative(root, join(entry.parentPath, entry.name))).sort(),
      [...saved.keys()].map(path => relative(root, path)).sort(), 'only the staged fixture files exist');
      for (const [path, bytes] of saved) assert.deepEqual(readFileSync(path), bytes, relative(root, path));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  function stage(path, content) {
    const bytes = Buffer.from(content);
    writeFileSync(path, bytes, { flag: 'wx' });
    saved.set(path, bytes);
    return path;
  }

  const engine = 'fixture-tex-1';
  const bibliography = 'fixture-bib-1';
  const requirementsBytes = json('manuscript-build-requirements', { venueId: 'tile-notes', engine, bibliography, maxPages: 8 });
  const requirements = stage(join(root, 'requirements.json'), requirementsBytes);
  function manifest(dir, section) {
    mkdirSync(dir);
    const files = [
      ['template', 'tiles.tex', String.raw`\input{section.tex}` + '\n'],
      ['section', 'section.tex', section],
      ['bibliography', 'notes.bib', '% Synthetic bibliography placeholder.\n'],
      ['asset', 'tray.txt', 'Synthetic tray description.\n'],
    ].map(([role, name, bytes]) => {
      stage(join(dir, name), bytes);
      return { role, name, sha256: sha(bytes) };
    });
    const bytes = json('manuscript-build-inputs', { files });
    return { dir, path: stage(`${dir}.json`, bytes), sha256: sha(bytes) };
  }
  function exportEvidence(name, section) {
    const inputs = manifest(join(root, name), section);
    // Opaque test bytes only: no compiler, PDF reader, or evidence execution.
    const render = `Synthetic recorded render for export ${name}.\n`;
    const log = ['recorded-manuscript-log v1', `manifest-sha256 ${inputs.sha256}`, `engine ${engine}`,
      `bibliography ${bibliography}`, 'exit 0', `output ${sha(render)} 1`, ''].join('\n');
    const review = json('manuscript-build-review', { manifestSha256: inputs.sha256, requirementsSha256: sha(requirementsBytes),
      logSha256: sha(log), outputSha256: sha(render), warningDecisions: [] });
    return { inputs, render: stage(join(root, `${name}.bin`), render), log: stage(join(root, `${name}.log`), log),
      review: stage(join(root, `${name}-review.json`), review), reviewSha256: sha(review) };
  }
  const a = exportEvidence('a', local);
  const b = exportEvidence('b', collaborator);
  assert.deepEqual({ base: sha(base), local: sha(local), collaborator: sha(collaborator), plan: sha(plan),
    candidate: sha(candidate), aReview: a.reviewSha256, bReview: b.reviewSha256 }, pins);

  const paths = { base: stage(join(root, 'base.tex'), base), local: join(a.inputs.dir, 'section.tex'),
    collaborator: join(b.inputs.dir, 'section.tex'), plan: stage(join(root, 'plan.json'), plan) };
  function preview(args, exitCode, overrides = {}) {
    const result = spawnSync(process.execPath, [previewChecker,
      ...Object.keys(paths).flatMap(role => [overrides[role] ?? paths[role], pins[role]]), ...args], { timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.status, exitCode, result.stderr.toString());
    return { bytes: result.stdout, report: JSON.parse(result.stderr) };
  }
  const overlaps = [
    { ids: [aTitle.id, bTitle.id], start: aTitle.start, end: aTitle.end },
    { ids: [aFormula.id, bFormula.id], start: bFormula.start, end: bFormula.end },
  ];
  const inspected = preview(['--inspect'], 0);
  assert.equal(inspected.bytes.length, 0);
  assert.equal(inspected.report.status, 'inspected');
  assert.deepEqual(inspected.report.overlaps, overlaps);
  assert.deepEqual(inspected.report.unmatched, []);
  assert.deepEqual(inspected.report.issues, []);
  const safeIds = [aLabels.id, bTray.id];
  for (const overlap of overlaps) {
    const blocked = preview(['--preview', ...safeIds, ...overlap.ids], 1);
    assert.equal(blocked.bytes.length, 0);
    assert.equal(blocked.report.status, 'blocked');
    assert.deepEqual(blocked.report.conflicts, [overlap]);
    assert.deepEqual(blocked.report.issues, [{ code: 'overlapping-selection' }]);
    assert.deepEqual(blocked.report.applied, []);
  }

  const staged = preview(['--preview', ...safeIds], 0);
  assert.equal(staged.report.status, 'preview');
  assert.deepEqual(staged.report.applied, safeIds);
  assert.deepEqual(staged.report.conflicts, []);
  assert.deepEqual(staged.report.overlaps, overlaps);
  assert.deepEqual(staged.report.pins, { base: pins.base, local: pins.local, collaborator: pins.collaborator, plan: pins.plan });
  assert.deepEqual(staged.bytes, candidate);
  assert.equal(staged.report.previewSha256, pins.candidate);
  // The preview reports spans, not owners. Match its still-open pairs to the
  // companion review log, including the intentionally unassigned title owner.
  const ledger = /^## Open review log\n\n\| Issue \| Competing proposals \| Status \| Review owner \|\n\| --- \| --- \| --- \| --- \|\n([^\n]+\n[^\n]+)\n\n## Frozen base$/m.exec(text);
  assert.ok(ledger, 'expected the two review log rows');
  const [title, formula] = staged.report.overlaps;
  assert.deepEqual(ledger[1].split('\n'), [
    `| Section title | ${title.ids.join(', ')} | open | Unassigned |`,
    `| Formula | ${formula.ids.join(', ')} | open | Avery Quinn |`,
  ]);
  for (const role of ['local', 'collaborator']) {
    const changed = Buffer.from(saved.get(paths[role]));
    changed[changed.length - 1] ^= 1;
    const tampered = stage(join(root, `${role}-tampered.tex`), changed);
    const blocked = preview(['--preview', ...safeIds], 1, { [role]: tampered });
    assert.equal(blocked.bytes.length, 0);
    assert.equal(blocked.report.error, `${role}: SHA-256 pin mismatch.`);
  }

  const candidateInputs = manifest(join(root, 'candidate'), staged.bytes);
  assert.equal(new Set([a.inputs.sha256, b.inputs.sha256, candidateInputs.sha256]).size, 3);
  function preflight(dir, inputs, evidence, reviewPin, exitCode) {
    const result = spawnSync(process.execPath, [buildChecker, dir, inputs.path, requirements,
      evidence.log, evidence.render, evidence.review, reviewPin], { timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.status, exitCode, `${result.stderr}\n${result.stdout}`);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.manifestSha256, inputs.sha256);
    assert.equal(receipt.reviewSha256, reviewPin);
    return receipt;
  }
  for (const [old, reviewPin] of [[a, pins.aReview], [b, pins.bReview]]) {
    const original = preflight(old.inputs.dir, old.inputs, old, reviewPin, 0);
    assert.equal(original.status, 'recorded-build-checks-current');
    assert.deepEqual(original.blockers, []);
    const replayed = preflight(candidateInputs.dir, old.inputs, old, reviewPin, 1);
    assert.equal(replayed.status, 'blocked');
    assert.deepEqual(replayed.blockers, [{ code: 'changed-input', name: 'section.tex' }, { code: 'stale-output' }]);
    const rebound = preflight(candidateInputs.dir, candidateInputs, old, reviewPin, 1);
    assert.equal(rebound.status, 'blocked');
    assert.deepEqual(rebound.blockers, [{ code: 'stale-build-input-binding' }, { code: 'stale-output' }]);
    for (const receipt of [replayed, rebound]) {
      assert.equal(receipt.output.sha256, original.output.sha256);
      assert.equal(receipt.output.status, 'stale-output');
    }
  }
});
