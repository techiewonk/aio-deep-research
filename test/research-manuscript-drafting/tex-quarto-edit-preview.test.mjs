import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-manuscript-drafting/', import.meta.url);
const asset = new URL('assets/tex-quarto-edit-preview.md', skill);
const checker = fileURLToPath(new URL('scripts/check-frozen-edit-preview.mjs', skill));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Exact correspondences for this fixture, not a TeX or Quarto parser.
const map = [
  {
    id: 'tex-recording',
    tex: [String.raw`We recorded the tiles in \emph{tray order}.`, String.raw`We recorded the tiles in \emph{label order}.`],
    qmd: ['We recorded the tiles in *tray order*.', 'We recorded the tiles in *label order*.'],
  },
  {
    id: 'tex-coverage',
    tex: ['The inventory covers the east shelf.', 'The inventory covers the east and north shelves.'],
    qmd: ['The inventory covers the east shelf.', 'The inventory covers the east and north shelves.'],
  },
  {
    id: 'tex-print-layout',
    tex: ['The print layout includes a spacer page.', 'The print layout omits the spacer page.'],
    qmd: null,
  },
];
const coverage = ['The inventory covers the east shelf.', 'The inventory covers the west shelf.'];
const chunk = [
  ['```{r}', '#| label: tile-counts', '#| echo: false', 'c(2L, 4L)', '```'].join('\n'),
  ['```{r}', '#| label: tile-counts', '#| echo: true', 'c(2L, 4L, 7L)', '```'].join('\n'),
];

function readFixture(bytes) {
  assert.ok(bytes.length <= 4096, 'bounded Markdown fixture');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  // Only the four named fixture blocks, in order; no JSON, includes, or
  // evaluation of fenced contents. Preserve the terminating LF of each input.
  const blocks = ['Frozen TeX|tex', 'Edited TeX|tex', 'Frozen Quarto|qmd', 'Working Quarto|qmd']
    .map(spec => {
      const [name, tag] = spec.split('|');
      return `## ${name}\\n\\n~~~~${tag}\\n([^~\\r\\u0000]+?\\n)~~~~\\n`;
    }).join('\\n');
  const match = new RegExp(`^# TeX prose into a Quarto draft\\n\\n[^#~\\r\\u0000]+\\n${blocks}(?![\\s\\S])`).exec(text);
  assert.ok(match, 'expected the four exact LF-delimited fixture blocks');
  return match.slice(1).map(block => Buffer.from(block, 'utf8'));
}

function proposal(base, id, origin, [before, after]) {
  // Anchor the whole paragraph or chunk, not a substring that could occur in
  // a different paragraph or inside the live chunk.
  const needle = Buffer.from(`\n\n${before}\n\n`);
  const at = base.indexOf(needle);
  assert.ok(at >= 0 && base.indexOf(needle, at + 1) === -1, `expected one exact block: ${id}`);
  const start = at + 2;
  return { id, origin, start, end: start + Buffer.byteLength(before), before, after };
}

function reconstruct(base, rows) {
  let cursor = 0;
  const parts = [];
  for (const row of [...rows].sort((a, b) => a.start - b.start)) {
    assert.ok(row.start >= cursor);
    assert.deepEqual(base.subarray(row.start, row.end), Buffer.from(row.before));
    parts.push(base.subarray(cursor, row.start), Buffer.from(row.after));
    cursor = row.end;
  }
  return Buffer.concat([...parts, base.subarray(cursor)]);
}

function prepare(t) {
  const markdown = readFileSync(asset);
  const [texBase, texEdited, base, local] = readFixture(markdown);
  const sourceEdits = map.map(({ id, tex }) => proposal(texBase, id, 'collaborator', tex));
  assert.deepEqual(reconstruct(texBase, sourceEdits), texEdited, 'all declared TeX edits reconstruct the reviewed TeX revision');

  const projected = map.filter(row => row.qmd !== null)
    .map(({ id, qmd }) => proposal(base, id, 'collaborator', qmd));
  const [unmapped] = sourceEdits.filter(({ id }) => map.find(row => row.id === id).qmd === null);
  // The checker reports an out-of-base span as unmatched. EOF with a
  // nonempty anchor is intentional here: there is no Quarto destination.
  const unmatched = { ...unmapped, start: base.length, end: base.length + Buffer.byteLength(unmapped.before) };
  const quarto = [proposal(base, 'quarto-coverage', 'local', coverage), proposal(base, 'quarto-chunk', 'local', chunk)];
  const collaborator = reconstruct(base, projected);
  const plan = Buffer.from(JSON.stringify({ schemaVersion: 1, proposals: [...projected, unmatched, ...quarto] }));
  const inputs = { base, local, collaborator, plan };
  // Freeze expected digests from reviewed bytes before creating any path.
  // Never re-pin from the files that the checker opens.
  const roles = Object.keys(inputs);
  const pins = Object.fromEntries(roles.map(role => [role, sha256(inputs[role])]));
  const dir = mkdtempSync(join(tmpdir(), 'tex-quarto-edit-preview-'));
  const paths = Object.fromEntries(roles.map(role => [role, join(dir, `${role}.input`)]));
  for (const role of roles) writeFileSync(paths[role], inputs[role], { flag: 'wx' });
  const diskExpected = { ...inputs };
  t.after(() => {
    try {
      assert.deepEqual(readFileSync(asset), markdown);
      assert.deepEqual(readdirSync(dir).sort(), roles.map(role => `${role}.input`).sort());
      for (const role of roles) assert.deepEqual(readFileSync(paths[role]), diskExpected[role], role);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  return {
    local, projected, quarto, unmatched, pins,
    tamper(role) {
      diskExpected[role] = Buffer.concat([inputs[role], Buffer.from('\n')]);
      writeFileSync(paths[role], diskExpected[role]);
    },
    run(...args) {
      const result = spawnSync(process.execPath, [checker,
        ...roles.flatMap(role => [paths[role], pins[role]]), ...args], { timeout: 5000 });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      return { status: result.status, stdout: result.stdout, report: JSON.parse(result.stderr.toString('utf8')) };
    },
  };
}

const keepQuarto = ['quarto-chunk', 'quarto-coverage'];
const blocked = result => {
  assert.equal(result.status, 1);
  assert.equal(result.report.status, 'blocked');
  assert.equal(result.stdout.length, 0);
};

function assertFindings(result, fixture) {
  const { start, end } = fixture.projected.find(row => row.id === 'tex-coverage');
  assert.deepEqual(result.report.overlaps, [{ ids: ['tex-coverage', 'quarto-coverage'], start, end }]);
  const { id, origin, start: unmatchedStart, end: unmatchedEnd } = fixture.unmatched;
  assert.deepEqual(result.report.unmatched, [{ id, origin, start: unmatchedStart, end: unmatchedEnd }]);
}

test('inspect reports the contested paragraph and TeX-only proposal, without a draft', t => {
  const fixture = prepare(t);
  const inspected = fixture.run('--inspect');
  assert.equal(inspected.status, 0);
  assert.equal(inspected.report.status, 'inspected');
  assert.equal(inspected.stdout.length, 0);
  assertFindings(inspected, fixture);
});

test('the selected mapped TeX paragraph is the only change to the working Quarto bytes', t => {
  const fixture = prepare(t);
  const noTeX = fixture.run('--preview', ...keepQuarto);
  assert.equal(noTeX.status, 0);
  assert.deepEqual(noTeX.stdout, fixture.local);
  const merged = fixture.run('--preview', ...keepQuarto, 'tex-recording');
  assert.equal(merged.status, 0);
  assert.equal(merged.report.status, 'preview');
  const expected = Buffer.from(fixture.local.toString('utf8')
    .replace('We recorded the tiles in *tray order*.', 'We recorded the tiles in *label order*.'));
  assert.notDeepEqual(expected, fixture.local);
  assert.deepEqual(merged.stdout, expected);
  assert.ok(merged.stdout.includes(Buffer.from(chunk[1])));
  assert.ok(!merged.stdout.includes(Buffer.from(chunk[0])));
  assert.deepEqual(merged.report.applied.sort(), ['quarto-chunk', 'quarto-coverage', 'tex-recording']);
  assert.deepEqual(merged.report.pins, fixture.pins);
  assert.equal(merged.report.previewSha256, sha256(expected));
  assertFindings(merged, fixture);
});

test('selecting the competing paragraph or the unmatched proposal blocks the draft', t => {
  const fixture = prepare(t);
  const overlap = fixture.run('--preview', ...keepQuarto, 'tex-recording', 'tex-coverage');
  blocked(overlap);
  assertFindings(overlap, fixture);
  assert.deepEqual(overlap.report.conflicts, overlap.report.overlaps);
  assert.deepEqual(overlap.report.issues, [{ code: 'overlapping-selection' }]);
  const unmatched = fixture.run('--preview', ...keepQuarto, 'tex-recording', 'tex-print-layout');
  blocked(unmatched);
  assertFindings(unmatched, fixture);
  assert.deepEqual(unmatched.report.issues, [{ code: 'unmatched-selection', id: 'tex-print-layout' }]);
});

for (const role of ['base', 'local', 'collaborator', 'plan']) {
  test(`rejects ${role} bytes changed after review without emitting a draft`, t => {
    const fixture = prepare(t);
    fixture.tamper(role);
    const changed = fixture.run('--preview', ...keepQuarto, 'tex-recording');
    blocked(changed);
    assert.equal(changed.report.error, `${role}: SHA-256 pin mismatch.`);
  });
}
