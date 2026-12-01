import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const preview = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-frozen-edit-preview.mjs', import.meta.url));
const build = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const record = (kind, fields) => JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2) + '\n';
const section = 'calibration.tex';
const formula = '$g = u + v$';
const base = `Café calibration notes.\r\n${formula}\r\nA trace follows.\r\n`;
const local = 'Café calibration worksheet.\r\n$g = u - v$\r\nA trace follows.\r\n';
const peer = 'Café calibration notes.\r\n$g = u + 2v$\r\nA calibration trace follows.\r\n';
const expected = `Café calibration worksheet.\r\n${formula}\r\nA calibration trace follows.\r\n`;
const owner = 'Casey Reed'; // Fictional reviewer assigned to this fixture.
const edit = (id, origin, before, after) => {
  const start = Buffer.from(base).indexOf(before);
  assert.notEqual(start, -1);
  return { id, origin, start, end: start + Buffer.byteLength(before), before, after };
};
const localFormula = edit('local-formula', 'local', formula, '$g = u - v$');
const peerFormula = edit('peer-formula', 'collaborator', formula, '$g = u + 2v$');
const safe = ['local-prose', 'peer-prose'];
const plan = JSON.stringify({ schemaVersion: 1, proposals: [
  edit(safe[0], 'local', 'notes.', 'worksheet.'), localFormula, peerFormula,
  edit(safe[1], 'collaborator', 'A trace follows.', 'A calibration trace follows.'),
] });

function run(script, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { timeout: 10_000 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test('supplied collaborator snapshots yield a partial preview with an owned formula conflict and no inherited build receipt', t => {
  const dir = mkdtempSync(join(tmpdir(), 'owned-formula-conflicts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const originals = new Map();
  const put = (folder, name, bytes) => {
    const path = join(folder, name);
    writeFileSync(path, bytes, { flag: 'wx' });
    originals.set(path, Buffer.from(bytes));
    return path;
  };
  // Pins come from the reviewed fixture bytes, not from the staged paths.
  const pins = { base: sha(base), local: sha(local), collaborator: sha(peer), plan: sha(plan) };
  const branch = (name, text) => {
    const folder = join(dir, name);
    mkdirSync(folder);
    return { folder, source: put(folder, section, text) };
  };
  const localBranch = branch('local', local);
  const peerBranch = branch('peer', peer);
  const args = [put(dir, 'base.tex', base), pins.base, localBranch.source, pins.local,
    peerBranch.source, pins.collaborator, put(dir, 'plan.json', plan), pins.plan];
  const inspect = run(preview, ...args, '--inspect');
  assert.equal(inspect.status, 0, inspect.stderr.toString());
  assert.equal(inspect.stdout.length, 0);
  const inspection = JSON.parse(inspect.stderr);
  assert.deepEqual(inspection.pins, pins);
  assert.deepEqual(inspection.unmatched, []);
  const span = { ids: [localFormula.id, peerFormula.id], start: localFormula.start, end: localFormula.end };
  assert.deepEqual(inspection.overlaps, [span]);
  assert.equal(Buffer.from(base).subarray(span.start, span.end).toString(), formula);

  const both = run(preview, ...args, '--preview', ...safe, ...span.ids);
  assert.equal(both.status, 1);
  assert.equal(both.stdout.length, 0);
  assert.deepEqual(JSON.parse(both.stderr).issues, [{ code: 'overlapping-selection' }]);

  const partial = run(preview, ...args, '--preview', ...safe);
  assert.equal(partial.status, 0, partial.stderr.toString());
  assert.deepEqual(partial.stdout, Buffer.from(expected));
  const report = JSON.parse(partial.stderr);
  assert.equal(report.status, 'preview');
  assert.equal(report.previewSha256, sha(expected));
  assert.deepEqual(report.applied, safe);
  const handoff = {
    candidateSha256: report.previewSha256,
    open: report.overlaps.filter(({ ids }) => ids.every(id => !report.applied.includes(id)))
      .map(overlap => ({ ...overlap, kind: 'formula', status: 'open', owner })),
    buildReceipt: null,
  };
  assert.deepEqual(handoff.open, [{ ...span, kind: 'formula', status: 'open', owner: 'Casey Reed' }]);

  // Save only candidate bytes. Prior evidence is synthetic recorded data, never compiled.
  const candidate = join(dir, 'candidate');
  mkdirSync(candidate);
  const candidateSource = join(candidate, section);
  writeFileSync(candidateSource, partial.stdout, { flag: 'wx' });
  const engine = 'fixture-tex-1';
  const bibliography = 'fixture-bib-1';
  const requirements = put(dir, 'requirements.json', record('manuscript-build-requirements', {
    venueId: 'fixture', engine, bibliography, maxPages: 2,
  }));
  for (const [name, folder, sourceSha256] of [
    ['local', localBranch.folder, pins.local], ['peer', peerBranch.folder, pins.collaborator],
  ]) {
    assert.notEqual(handoff.candidateSha256, sourceSha256);
    const files = [['section', section, sourceSha256]];
    for (const [role, filename, content] of [
      ['template', 'calibration.cls', '% Fixture template\n'],
      ['bibliography', 'calibration.bib', '% Fixture bibliography\n'],
      ['asset', 'trace.txt', 'Fixture trace\n'],
    ]) {
      put(folder, filename, content);
      if (name === 'local') put(candidate, filename, content);
      files.push([role, filename, sha(content)]);
    }
    const manifest = record('manuscript-build-inputs', { files: files.map(([role, name, sha256]) => ({ role, name, sha256 })) });
    const render = `Recorded fixture output for ${name}.\n`;
    const log = `recorded-manuscript-log v1\nmanifest-sha256 ${sha(manifest)}\nengine ${engine}\nbibliography ${bibliography}\nexit 0\noutput ${sha(render)} 1\n`;
    const review = record('manuscript-build-review', {
      manifestSha256: sha(manifest), requirementsSha256: sha(originals.get(requirements)), logSha256: sha(log),
      outputSha256: sha(render), warningDecisions: [],
    });
    const buildArgs = [put(dir, `${name}-manifest.json`, manifest), requirements,
      put(dir, `${name}-log.txt`, log), put(dir, `${name}-render.bin`, render), put(dir, `${name}-review.json`, review), sha(review)];
    const prior = run(build, folder, ...buildArgs);
    assert.equal(prior.status, 0, prior.stderr.toString() || prior.stdout.toString());
    assert.equal(JSON.parse(prior.stdout).status, 'recorded-build-checks-current');
    const reuse = run(build, candidate, ...buildArgs);
    assert.equal(reuse.status, 1, reuse.stderr.toString() || reuse.stdout.toString());
    const blocked = JSON.parse(reuse.stdout);
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual(blocked.blockers, [{ code: 'changed-input', name: section }, { code: 'stale-output' }]);
  }
  assert.equal(handoff.buildReceipt, null);
  assert.deepEqual(readdirSync(candidate).sort(), ['calibration.bib', 'calibration.cls', section, 'trace.txt']);
  assert.deepEqual(readFileSync(candidateSource), Buffer.from(expected));
  for (const [path, bytes] of originals) assert.deepEqual(readFileSync(path), bytes, path);
});
