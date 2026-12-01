import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { associationHandoff, structuredPdfBatch, texPdfAnchors } from
  '../../skills/research-evidence-extraction/scripts/check-held-structured-pdf-and-release-receipts.mjs';

const revision = 'r1';
function pin(id, value, version = revision) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(JSON.stringify(value));
  return { id, version, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}
const bind = (pdf, value) => ({ sourceId: pdf.id, sourceSha256: pdf.sha256, ...value });
const region = (id, kind, text, x, y, extra) => ({ id, kind, text, box: [x, y, 75, 13],
  method: text === null ? null : 'native', ...extra });
const cell = (id, text, row, column, x, y) => region(id, 'cell', text, x, y, { table: 'counts', row, column });
const page = (physical, regions, extra) => ({ physical, printed: `A${physical}`, width: 300, height: 300,
  rotation: 0, mode: 'native', regions, ...extra });
const first = page(1, [region('heading', 'heading', 'Counts', 10, 10),
  region('left', 'text', 'Paper boats', 10, 28), region('right', 'text', 'Paper kites', 160, 28),
  region('caption', 'caption', 'Table 1. Toy counts', 10, 48),
  cell('a', '-2', 1, 1, 10, 68), cell('b', '5', 1, 2, 160, 68),
  region('fig', 'figure', 'Figure 1', 10, 88), region('ref-a', 'reference', 'Make-believe', 10, 270)]);
const second = page(2, [region('heading', 'heading', 'Counts', 10, 10),
  cell('c', '9', 2, 1, 10, 28), cell('d', '6', 2, 2, 160, 28),
  region('eq', 'equation', 'x = 1', 10, 48), region('ref-b', 'reference', 'Counting Notes', 10, 68),
  region('unseen', 'figure', null, 10, 88)]);
const third = page(3, [cell('e', null, 3, 1, 10, 20), cell('f', null, 3, 2, 160, 20),
  region('scan-eq', 'equation', null, 10, 38), region('digit', 'text', null, 10, 56)],
{ printed: null, mode: 'image-observation-supplied', rotation: 90 });
const image = 'q 75 0 0 13 10 199 cm BI /W 8 /H 8 /CS /G /BPC 1 /F /AHx ID FF81422C244281FF>\nEI Q\n';

// Fixture writer only. The helper under test never renders, parses, or opens these bytes.
function pdfBytes(pages) {
  const stream = p => (p.mode === 'image-observation-supplied' ? '' :
    p.regions.filter(r => r.text !== null).map(r => {
      const [x, y] = r.box;
      return `BT /F1 10 Tf ${x} ${p.height - y - 10} Td (${r.text}) Tj ET\n`;
    }).join('')) + (p.physical === 2 || p.mode === 'image-observation-supplied' ? image : '');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...pages.flatMap((p, i) => {
      const content = stream(p);
      return [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.width} ${p.height}] /Rotate ${p.rotation} ` +
        `/Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`];
    })];
  let body = '%PDF-1.4\n';
  const locations = objects.map((object, i) => {
    const offset = Buffer.byteLength(body);
    body += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${locations.join('')}` +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(body)}\n%%EOF\n`);
}

function pair() {
  const pdf = pin('paper', pdfBytes([first, second, third]));
  const reference = pin('inventory', bind(pdf, {
    pages: [first, second, third], headings: [1, 2].map(physical => ({ section: 'Counts', physical, region: 'heading' })),
    references: [{ key: 'toy', parts: [{ physical: 1, region: 'ref-a' }, { physical: 2, region: 'ref-b' }] }],
  }));
  const changed = structuredClone(first);
  [changed.regions[1], changed.regions[2]] = [changed.regions[2], changed.regions[1]];
  changed.regions.find(r => r.id === 'a').text = '2';
  changed.regions.find(r => r.id === 'b').text = '-2';
  const merged = structuredClone(second);
  merged.regions.find(r => r.id === 'c').text = '9 6';
  merged.regions = merged.regions.filter(r => r.id !== 'd');
  const ocr = structuredClone(third);
  ocr.regions = ocr.regions.filter(r => r.id !== 'f');
  Object.assign(ocr.regions[0], { text: '?2', method: 'ocr', confidence: 0.4 });
  Object.assign(ocr.regions[1], { text: 'x = ?', method: 'ocr', confidence: 0.99 });
  Object.assign(ocr.regions[2], { text: '3?', method: 'ocr', confidence: 0.4 });
  const derivatives = [pin('changed', bind(pdf, { pages: [changed, merged, ocr] })),
    pin('without-ocr', bind(pdf, { pages: [first, second, third] })),
    pin('wrong-binding', bind(pdf, { sourceId: 'another', pages: [first, second, third] }))];
  return { pdf, reference, derivatives };
}

function separateScan() {
  const p = page(1, third.regions, { printed: null, rotation: 90, mode: 'image-observation-supplied' });
  const pdf = pin('other-paper', pdfBytes([p]));
  return { pdf, reference: pin('scan-inventory', bind(pdf, { pages: [p], headings: [], references: [] })),
    derivatives: [pin('text-only', bind(pdf, { pages: [page(1, [], { printed: null, rotation: 90, mode: 'unknown' })] }))] };
}

test('shared structured handoff preserves physical anchors and retains fidelity failures in batch results', () => {
  const fixture = pair();
  const reports = structuredPdfBatch([fixture, separateScan()]);
  const [report, scan] = reports;
  const [changed, noOcr, rejected] = report.derivatives;
  assert.deepEqual(report, structuredPdfBatch([fixture])[0]);
  assert.deepEqual(report.headings.map(h => [h.state, h.anchors.map(a => a.physical)]), [['ambiguous', [1, 2]]]);
  assert.deepEqual(report.references[0].anchors.map(a => [a.physical, a.region]), [[1, 'ref-a'], [2, 'ref-b']]);
  const [p1, p2, p3] = changed.pages;
  assert.equal(changed.state, 'source-review-required');
  assert.deepEqual(changed.pages.map(p => p.physical), [1, 2, 3]);
  assert.ok(p1.issues.includes('reading-order-mismatch'));
  const rows = new Map(changed.pages.flatMap(p => p.regions).map(r => [`${r.at.physical}/${r.at.region}`, r]));
  assert.deepEqual(['1/a', '2/c', '3/e'].map(key => {
    const { at } = rows.get(key);
    return [at.physical, at.cell.table, at.cell.row, at.cell.column];
  }), [[1, 'counts', 1, 1], [2, 'counts', 2, 1], [3, 'counts', 3, 1]]);
  assert.deepEqual(rows.get('1/a').flags, ['dropped-minus']);
  assert.ok(rows.get('1/b').flags.includes('possible-swapped-column'));
  assert.ok(p2.issues.includes('table-shape-mismatch'));
  assert.ok(rows.get('2/d').flags.includes('missing-cell'));
  assert.equal(rows.get('1/caption').state, 'matches-supplied-reference');
  assert.equal(rows.get('1/caption').at.source.sha256, fixture.pdf.sha256);
  assert.equal(rows.get('1/caption').at.printed, 'A1');
  assert.deepEqual(rows.get('1/caption').at.box, [10, 48, 75, 13]);
  assert.equal(rows.get('2/unseen').state, 'text-unavailable');
  assert.equal(p3.rotation, 90);
  assert.equal(p3.mode, 'image-observation-supplied');
  assert.ok(rows.get('3/e').flags.includes('low-confidence-ocr'));
  assert.equal(rows.get('3/e').candidate.method, 'ocr');
  assert.equal(rows.get('3/e').state, 'source-review-required');
  assert.ok(rows.get('3/f').flags.includes('missing-cell'));
  assert.equal(rows.get('3/scan-eq').state, 'unreviewed');
  assert.equal(rows.get('3/digit').state, 'source-review-required');
  assert.ok(noOcr.pages[2].issues.includes('ocr-unavailable'));
  assert.ok(scan.derivatives[0].pages[0].issues.includes('ocr-unavailable'));
  assert.notEqual(scan.source.sha256, report.source.sha256);
  assert.deepEqual(rejected, { derivative: 'wrong-binding', state: 'rejected', reason: 'source binding mismatch' });
  assert.throws(() => structuredPdfBatch([{ ...fixture, pdf: { ...fixture.pdf, bytes: Buffer.from('edited') } }]), /artifact pin/);
  const unseenOutput = pin('unexamined', bind(fixture.pdf, { pages: [first, page(2, second.regions.map(r =>
    r.id === 'unseen' ? { ...r, text: 'New native output', method: 'native' } : r)), third] }));
  assert.equal(structuredPdfBatch([{ ...fixture, derivatives: [unseenOutput] }])[0].derivatives[0].pages[1].regions.at(-1).state,
    'unreviewed');
  const forgedMode = pin('forged-mode', bind(fixture.pdf, { pages: [first, second, { ...third, mode: 'native' }] }));
  assert.equal(structuredPdfBatch([{ ...fixture, derivatives: [forgedMode] }])[0].derivatives[0].pages[2].mode,
    'image-observation-supplied');
});

function texArchive() {
  const entry = Buffer.from('\\documentclass{article}\n\\begin{document}\n\\begin{equation}\nx=1\n' +
    '\\end{equation}\n\\caption{Figure 1}\n\\end{document}\n');
  const header = Buffer.alloc(512);
  header.write('paper.tex', 0);
  header.write(entry.length.toString(8).padStart(11, '0') + '\0', 124);
  header.fill(32, 148, 156);
  header.write('0', 156);
  header.write('ustar\0' + '00', 257);
  header.write(header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, '0') + '\0 ', 148);
  return { ...pin('tex', Buffer.concat([header, entry, Buffer.alloc(512 - entry.length), Buffer.alloc(1024)])), root: 'paper.tex' };
}

test('TeX/PDF bridge checks independent pins and links only same-revision locators', () => {
  const fixture = pair();
  const [report] = structuredPdfBatch([fixture]);
  const tex = texArchive();
  const declaration = bind(fixture.pdf, { texId: tex.id, texSha256: tex.sha256, anchors: [
    { kind: 'equation', label: 'eq-one', member: 'paper.tex', line: 3, physical: 2, region: 'eq' },
    { kind: 'figure', label: 'fig-one', member: 'paper.tex', line: 6, physical: 1, region: 'fig' },
  ] });
  const link = pin('links', declaration);
  assert.deepEqual(texPdfAnchors(report, tex, link).map(a => [a.kind, a.tex.line, a.pdf.physical, a.state]),
    [['equation', 3, 2, 'located-not-verified'], ['figure', 6, 1, 'located-not-verified']]);
  assert.throws(() => texPdfAnchors(report, { ...tex, version: 'r2' }, link), /revision mismatch/);
  assert.throws(() => texPdfAnchors(report, tex, pin('links', { ...declaration, texSha256: fixture.pdf.sha256 })), /link pin/);
});

test('fictional ordinary disease association records keep negative and missing evidence separate', () => {
  const release = 'toy-r2026';
  const records = ['reported-association', 'reported-negative', 'source-data-missing'].map((outcome, i) => ({
    recordId: `assoc-${i}`, factorId: `factor-${i}`, conditionId: 'fictional-common-condition',
    evidenceType: i === 2 ? 'registry-summary' : 'observational-report', outcome,
  }));
  const snapshot = pin('toy-release', { release, records }, release);
  assert.deepEqual(associationHandoff(snapshot), { snapshot: { id: snapshot.id, sha256: snapshot.sha256, version: release },
    records: records.map(row => ({ ...row, release })), causalConclusion: null });
  assert.throws(() => associationHandoff({ ...snapshot, version: 'other' }), /release mismatch/);
  assert.throws(() => associationHandoff(pin('dup', { release, records: [records[0], records[0]] }, release)), /association record/);
});
