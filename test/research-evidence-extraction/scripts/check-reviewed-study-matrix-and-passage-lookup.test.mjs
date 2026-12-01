import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { groundPassage, intakeClaims, reviewedMatrix } from '../../../skills/research-evidence-extraction/scripts/check-reviewed-study-matrix-and-passage-lookup.mjs';

const { AIO_TEST_PDFINFO: info, AIO_TEST_PDFTOTEXT: textTool, AIO_TEST_PDF_SCRATCH: scratch } = process.env;
const scratchOpt = { skip: !scratch && 'opt in with an absolute disposable offline scratch parent' };
const nativeOpt = { skip: !(scratch && info && textTool) && 'opt in with disposable scratch and trusted absolute PDF tool paths' };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function work(t) {
  assert.ok(isAbsolute(scratch));
  const dir = mkdtempSync(join(scratch, 'evidence-fragment-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function run(name, args, cwd) {
  const script = fileURLToPath(new URL(`../../../skills/research-evidence-extraction/scripts/${name}.mjs`, import.meta.url));
  const result = spawnSync(process.execPath, [script, ...args], { cwd, timeout: 30_000, maxBuffer: 512 * 1024, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function intake(t, states) {
  const dir = work(t);
  const quote = 'Sample: 12 wooden tiles.';
  const heldText = `Heading\n${quote}\n`;
  const revision = sha(heldText);
  const start = 8, end = start + quote.length;
  const claims = states.map(decisionKey => ({ decisionKey,
    sourceId: decisionKey === 'unavailable' ? 'missing-study' : 'tile-study', page: 2,
    revision: decisionKey === 'legacy' ? undefined : decisionKey === 'unavailable' ? sha('missing study fixture pin') : revision,
    start, end, quote: ['truncated', 'mismatch'].includes(decisionKey) ? 'Sample: 12' : quote }));
  writeFileSync(join(dir, 'page.txt'), heldText);
  const items = claims.map(({ decisionKey, sourceId, revision: claimedRevision }) => ({ decisionKey, sourceId, sourceClass: 'scholarly',
    captureState: decisionKey === 'truncated' ? 'truncated' : 'checked',
    held: { path: decisionKey === 'unavailable' ? 'missing-page.txt' : 'page.txt', sha256: claimedRevision ?? revision,
      locator: { type: 'text-span', start, end: decisionKey === 'truncated' ? start + 'Sample: 12'.length : end } } }));
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ schemaVersion: 1, items }));
  const packet = run('mixed-source-evidence-packet', ['manifest.json'], dir);
  assert.equal(packet.supportAssessment, 'not-performed');
  const currentPages = [{ sourceId: 'tile-study', page: 2, textSha256: revision }];
  return { rows: intakeClaims(claims, packet, currentPages), packet, currentPages, claims,
    admitted: { decisionKey: 'current', status: 'admitted', quote,
      locator: { sourceId: 'tile-study', page: 2, textSha256: revision, start, end } } };
}
const blocker = (decisionKey, reason) => ({ decisionKey, status: 'blocked', reason });

test('intake original: exact held match only; legacy and captured truncation have typed blockers', scratchOpt, t => {
  const { rows, admitted, packet, claims, currentPages } = intake(t, ['current', 'legacy', 'truncated', 'mismatch']);
  assert.deepEqual(rows, [admitted, blocker('legacy', 'unversioned-row'), blocker('truncated', 'truncated-quote'),
    blocker('mismatch', 'exact-match-required')]);
  assert.ok(packet.items[2].pinnedSnapshot, 'the truncated selection actually exists in the held page');
  assert.deepEqual(intakeClaims([{ ...claims[0], page: 1 }], packet, currentPages), [blocker('current', 'not-current-page')]);
});

test('intake consolidated: exact pinned sample count, with unavailable full text not promoted to a result', scratchOpt, t => {
  const { rows, admitted, packet } = intake(t, ['current', 'legacy', 'truncated', 'unavailable']);
  assert.deepEqual(packet.items[3].limitations, ['missing-file']);
  assert.deepEqual(rows, [admitted, blocker('legacy', 'unversioned-row'), blocker('truncated', 'truncated-quote'),
    blocker('unavailable', 'full-text-unavailable')]);
});

function pdf(lines, illegible = '') {
  const stream = lines.map((line, i) => `BT /F1 12 Tf 20 ${160 - 25 * i} Td (${line}) Tj ET\n`).join('') + illegible;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 240 190] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  return Buffer.from(out + `xref\n0 6\n0000000000 65535 f \n` +
    offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${out.length}\n%%EOF\n`, 'ascii');
}

function papers(t) {
  assert.ok([info, textTool].every(isAbsolute));
  const dir = work(t);
  // The first source draws over the Outcome slot rather than writing readable glyphs.
  // The second has no Population field. These are fixture layout review decisions.
  const fixtures = [
    ['maple', pdf(['Population: maple tiles', 'Outcome:'], '0 g 77 133 42 9 re f\n'),
      { Population: 'populated', Outcome: 'illegible' }, ['Population: maple tiles', 'Outcome:']],
    ['birch', pdf(['Outcome: sorted by size']), { Population: 'absent', Outcome: 'populated' }, ['Outcome: sorted by size']],
  ];
  return fixtures.map(([sourceId, bytes, fields, nativeLines]) => {
    const path = join(dir, `${sourceId}.pdf`);
    writeFileSync(path, bytes);
    const receipt = run('extract-pdf-pages', [path, info, textTool], dir);
    assert.equal(receipt.pageCount, 1);
    assert.deepEqual(receipt.pages[0].text.trim().split(/\r?\n/).filter(line => line.trim()), nativeLines);
    return { sourceId, receipt, review: { sourceSha256: sha(bytes), page: 1, textSha256: sha(receipt.pages[0].text), fields } };
  });
}
function checkMatrix(t, columns) {
  const input = papers(t);
  const rows = reviewedMatrix(columns, input);
  assert.deepEqual(rows.map(row => row.sourceId), ['maple', 'birch']);
  const expected = [{ Population: 'maple tiles', Outcome: 'illegible' }, { Population: 'absent', Outcome: 'sorted by size' }];
  rows.forEach((row, i) => {
    assert.deepEqual(row.cells.map(cell => cell.column), columns);
    const { review, receipt } = input[i];
    for (const cell of row.cells) {
      const value = expected[i][cell.column];
      if (['illegible', 'absent'].includes(value)) {
        assert.deepEqual(cell, { column: cell.column, status: value });
        continue;
      }
      const pageText = receipt.pages[0].text;
      const start = pageText.indexOf(value); // Fixture is ASCII.
      assert.ok(start >= 0);
      assert.deepEqual(cell, { column: cell.column, status: 'populated', value,
        locator: { page: 1, sourceSha256: review.sourceSha256, textSha256: review.textSha256, start, end: start + value.length } });
    }
  });
  const wrong = { ...input[0], review: { ...input[0].review, textSha256: '0'.repeat(64) } };
  assert.throws(() => reviewedMatrix(columns, [wrong, input[1]]), /pinned native-text page/);
}
test('matrix original: two authorized toy PDFs and caller-selected population/outcome columns', nativeOpt, t => {
  checkMatrix(t, ['Population', 'Outcome']);
});
test('matrix consolidated: reversed columns preserve exact cell spans and distinct gaps', nativeOpt, t => {
  checkMatrix(t, ['Outcome', 'Population']);
});

function corpus(t) {
  const dir = work(t);
  const query = 'paper lanterns';
  const entries = [
    ['approved', 'map', 'v1', false, 'Old paper lanterns.'],
    ['excluded', 'hidden', 'v9', true, 'Excluded paper lanterns.'],
    ['approved', 'notes', 'v3', true, 'The benches face west.'],
    ['approved', 'map', 'v2', true, 'Current paper lanterns mark the bend.'],
  ];
  const manifest = entries.map(([collection, documentId, revision, current, text], i) => {
    writeFileSync(join(dir, `${documentId}-${revision}.txt`), text);
    return { collection, documentId, revision, current, page: i + 1, textSha256: sha(text) };
  });
  const reads = [];
  const load = ({ documentId, revision }) => {
    reads.push(`${documentId}-${revision}`);
    return readFileSync(join(dir, `${documentId}-${revision}.txt`), 'utf8');
  };
  const spec = { collections: ['approved'], manifest, query, load };
  const result = groundPassage(spec);
  const [notes, map] = manifest.slice(2).map(({ current, ...pin }) => pin);
  const selected = entries[3][4];
  const expected = { query, text: selected, locator: { ...map, start: 0, end: selected.length } };
  assert.deepEqual(reads, ['notes-v3', 'map-v2']);
  assert.deepEqual(result, { indexed: [notes, map], passage: expected });
  return { spec, dir };
}
test('exact lookup original: two allowed current pins are indexed and the out-of-scope document is never read', scratchOpt, t => {
  const { spec, dir } = corpus(t);
  writeFileSync(join(dir, 'map-v2.txt'), 'Changed paper lanterns.');
  assert.throws(() => groundPassage(spec), /does not match its pin/);
});
test('exact lookup consolidated: a single current passage with locator and digest; no excluded snippet or citation', scratchOpt, t => {
  corpus(t);
});
test('deep-search original: approved and excluded papers both match; only the allowed version and its query are retained', scratchOpt, t => {
  const { spec } = corpus(t);
  assert.equal(groundPassage({ ...spec, query: 'Excluded' }).passage, null);
});
test('deep-search consolidated: selected current passage is pinned and no excluded citation or text is returned', scratchOpt, t => {
  const { spec } = corpus(t);
  assert.equal(groundPassage({ ...spec, collections: ['nonexistent'] }).passage, null);
});
