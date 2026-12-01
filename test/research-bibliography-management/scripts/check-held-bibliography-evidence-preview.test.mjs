import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { previewBibtexMerge, previewReferences, replayDoiLookups, previewHeldPdf } from '../../../skills/research-bibliography-management/scripts/check-held-bibliography-evidence-preview.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const exact = '  [tile] Moss, K. "Paper Tiles" — (2021)!!  ';
const ambiguous = 'Reed, W. "Folding the Border" (2022).';
const chapter = ' [fold] de la Vela-Snow, M. E. ! "A Pocket of Folds" — In: Atlas of Paper; ( 2022 / 2023 )?? ';
const catalog = [
  { id: 'tile', title: 'Paper Tiles', year: 2021, doi: '10.99999/fiction.tile', publisher: 'Cardboard Press', locator: 'catalog#tile' },
  { id: 'border-a', title: 'Folding the Border', year: 2022, doi: '10.99999/fiction.border-a', locator: 'catalog#border-a' },
  { id: 'border-b', title: 'Folding the Border', year: 2022, doi: '10.99999/fiction.border-b', locator: 'catalog#border-b' },
  { id: 'fold', title: 'A Pocket of Folds', year: 2023, publisher: 'Cardboard Press', locator: 'catalog#fold' },
];
const bib = [
  { locator: 'left.bib', text: '@article{a, title = {Folding the Border}, year = {2022}}\r\n@article{reuse, title = {Paper Tiles}, year = {2021}}\r\n' },
  { locator: 'right.bib', text: '@article{b, title = {Folding  the Border}, year = {2022}}\n@misc{reuse, title = {Ink Shadows}, year = {2020}}\n' },
];
const rawPreview = (text, reviews) => previewReferences({ text, locator: 'held-references.txt', catalog, reviews });

test('F1 original 5ed99: DOI enrichment preview and selective reviewed export', () => {
  const text = `${exact}\r\n${ambiguous}`;
  const result = rawPreview(text, { 1: { candidateId: 'tile' } });
  assert.deepEqual(result.rows.map(row => row.raw), [exact, ambiguous]);
  assert.deepEqual(result.rows[0].preview, [{ id: 'tile', sourceLocator: 'catalog#tile', fields: {
    title: 'Paper Tiles', year: 2021, doi: '10.99999/fiction.tile', publisher: 'Cardboard Press',
  } }]);
  assert.deepEqual(result.rows[1].preview.map(row => row.id), ['border-a', 'border-b']);
  assert.equal(result.rows[1].status, 'ambiguous');
  assert.deepEqual(result.reviewedExport.map(row => [row.title, row.doi]), [['Paper Tiles', '10.99999/fiction.tile']]);
  assert.deepEqual(rawPreview(text).reviewedExport, []);
  assert.throws(() => previewReferences({ text, locator: 'held-references.txt', catalog: [{ ...catalog[0], id: undefined }] }), /distinct IDs/);
});

test('F1 original a203e: literal compound surname, year candidates, no DOI assignment', () => {
  const result = rawPreview(chapter);
  const [row] = result.rows;
  assert.equal(row.raw, chapter);
  assert.equal(row.fields.family.value, 'de la Vela-Snow');
  assert.deepEqual(row.years.map(year => year.value), [2022, 2023]);
  assert.equal(row.status, 'ambiguous');
  assert.equal(Object.hasOwn(row, 'accepted'), false);
  assert.equal(Object.hasOwn(row.fields, 'doi'), false);
  const doiCatalog = [{ ...catalog[3], doi: '10.99999/fiction.fold' }];
  const [doiRow] = previewReferences({ text: chapter, locator: 'held-chapter.txt', catalog: doiCatalog }).rows;
  assert.equal(doiRow.preview[0].fields.doi, '10.99999/fiction.fold');
  assert.equal(doiRow.reviewedEnrichment, undefined);
  assert.equal(doiRow.accepted, undefined);
});

test('F1 original d2e2e: merge preview preserves originals and holds distinct collision classes', () => {
  const result = previewBibtexMerge(bib);
  assert.deepEqual(result.originals, bib.map(input => ({ ...input, sha256: hash(input.text) })));
  assert.deepEqual(result.mergedPreview.map(record => [record.key, record.fields.title, record.fields.doi]), [
    ['a', 'Folding the Border', undefined], ['reuse', 'Paper Tiles', undefined],
    ['b', 'Folding  the Border', undefined], ['reuse', 'Ink Shadows', undefined],
  ]);
  assert.deepEqual(result.review.map(item => [item.reason, item.status]), [
    ['title-year-only', 'requires-adjudication'], ['key-collision', 'requires-adjudication'],
  ]);
  assert.deepEqual(result.acceptedExport, []);
});

test('F1 consolidated d2e2e: both held export bytes and exact review source spans survive', () => {
  const result = previewBibtexMerge(bib);
  assert.deepEqual(result.originals.map(input => input.text), bib.map(input => input.text));
  const observation = result.review.map(({ reason, status, sources }) => [reason, status, ...sources.map(source => {
    const input = bib.find(item => item.locator === source.locator);
    assert.equal(source.sourceSha256, hash(input.text));
    return input.text.slice(...source.span);
  })]);
  assert.deepEqual(observation, [
    ['title-year-only', 'requires-adjudication', '@article{a, title = {Folding the Border}, year = {2022}}', '@article{b, title = {Folding  the Border}, year = {2022}}'],
    ['key-collision', 'requires-adjudication', '@article{reuse, title = {Paper Tiles}, year = {2021}}', '@misc{reuse, title = {Ink Shadows}, year = {2020}}'],
  ]);
  assert.deepEqual(result.acceptedExport, []);
  assert.throws(() => previewBibtexMerge([bib[0], { ...bib[1], text: '@misc{k, title = unsupported, year = {2022}}' }]), /Unsupported BibTeX field/);
});

test('F1 original e9127: two noisy citations retain raw spans and field confidence; key is not resolution', () => {
  const text = `${exact}\r\n\r\n${chapter}`;
  const result = rawPreview(text, { 1: { candidateId: 'tile' }, 3: { candidateId: 'fold' } });
  assert.deepEqual(result.rows.map(row => row.source.line), [1, 3]);
  for (const row of result.rows) {
    assert.equal(text.slice(...row.source.span), row.raw);
    assert.equal(row.source.sourceSha256, hash(text));
    for (const field of [...Object.values(row.fields), ...row.years, row.suppliedKey]) {
      assert.equal(row.raw.slice(...field.span).trim(), String(field.value));
      assert.ok(field.reason);
      assert.match(field.confidence, /^(syntax-only|ambiguous)$/);
    }
  }
  const held = result.rows[1];
  assert.equal(held.suppliedKey.value, 'fold');
  assert.equal(held.status, 'ambiguous');
  assert.deepEqual(held.years.map(year => year.confidence), ['ambiguous', 'ambiguous']);
  assert.deepEqual(result.reviewedExport.map(row => row.title), ['Paper Tiles']);
});

test('F1 consolidated 5ed99 / a203e / e9127: held chapter and no accepted row until year resolution', () => {
  const result = rawPreview(chapter, { 1: { candidateId: 'fold' } });
  const [row] = result.rows;
  assert.equal(row.fields.container.value, 'Atlas of Paper');
  assert.equal(row.raw, chapter);
  assert.deepEqual(row.years.map(option => option.value), [2022, 2023]);
  assert.equal(row.status, 'ambiguous');
  assert.deepEqual(result.reviewedExport, []);
  assert.deepEqual(rawPreview(chapter, { 1: { candidateId: 'fold', resolvedYear: 2022 } }).reviewedExport, []);
  assert.deepEqual(rawPreview(chapter, { 1: { candidateId: 'fold', resolvedYear: 2023 } }).reviewedExport.map(row => row.year), [2023]);
});

function lookup(doi, httpStatus, message) {
  return { doi, locator: `saved/${doi.split('/')[1]}.json`, text: JSON.stringify({
    httpStatus, body: httpStatus === 200 ? { status: 'ok', message: { DOI: doi, ...message } } : { status: 'failed' },
  }) };
}
const funder = [{ name: 'Fictional Paper Council', award: ['P-7'] }];
const lookups = [lookup(catalog[0].doi, 200, { funder, reference: [] }), lookup(catalog[1].doi, 200), lookup(catalog[2].doi, 503)];

test('F2 original 465ed: replay funder, omitted references and failed lookup without conflation', () => {
  const [funded, omitted, failed] = replayDoiLookups(lookups);
  assert.deepEqual(funded.funders.value, funder);
  assert.deepEqual(funded.references.value, []);
  assert.equal(funded.references.status, 'supplied-empty');
  assert.equal(omitted.references.status, 'not-supplied');
  assert.equal(Object.hasOwn(omitted.references, 'value'), false);
  assert.equal(failed.status, 'lookup-failed');
  assert.equal(failed.references.status, 'unknown-lookup-failed');
  for (const [index, row] of [funded, omitted, failed].entries()) {
    assert.equal(row.source.locator, lookups[index].locator);
    assert.equal(row.source.sourceSha256, hash(lookups[index].text));
  }
});

test('F2 consolidated 465ed: held response locators point into the exact three snapshots', () => {
  const [funded, omitted, failed] = replayDoiLookups(lookups);
  const deref = ({ locator, sourceSha256, pointer }) => {
    const snapshot = lookups.find(row => row.locator === locator);
    assert.equal(sourceSha256, hash(snapshot.text));
    return pointer.slice(1).split('/').reduce((object, key) => object[key], JSON.parse(snapshot.text));
  };
  assert.deepEqual(deref(funded.funders.source), funder);
  assert.equal(omitted.references.status, 'not-supplied');
  assert.equal(Object.hasOwn(deref(omitted.references.source), 'reference'), false);
  assert.equal(deref(failed.source), 503);
  assert.equal(failed.status, 'lookup-failed');
  assert.throws(() => replayDoiLookups([{ ...lookups[0], doi: lookups[1].doi }]), /identifier mismatch/);
});

const pdfExact = exact.replace('—', '-');
const unreadable = '?? smudged reference ??';
function twoPagePdf(pages) {
  const page = stream => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents ${stream} 0 R >>`;
  const stream = lines => {
    const body = ['BT', '/F1 12 Tf', '50 740 Td', lines.map(line => `(${line.replace(/[()\\]/gu, '\\$&')}) Tj`).join('\n0 -16 Td\n'), 'ET', ''].join('\n');
    return `<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}endstream`;
  };
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    page(6), page(7), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', ...pages.map(stream)];
  let pdf = '%PDF-1.4\n';
  const xref = ['0000000000 65535 f '];
  for (const [index, object] of objects.entries()) {
    xref.push(`${String(Buffer.byteLength(pdf)).padStart(10, '0')} 00000 n `);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  return Buffer.from(`${pdf}xref\n0 8\n${xref.join('\n')}\ntrailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(pdf)}\n%%EOF\n`);
}
const bytes = twoPagePdf([[pdfExact, ambiguous], [unreadable]]);
const manifest = { locator: 'fictional-seed.pdf', sha256: hash(bytes), permissionRecord: 'fixture-author:permitted-for-local-test' };
const heldPdf = { bytes, manifest, catalog, pageReviews: { 1: { 1: { candidateId: 'tile' } } } };
const library = Object.freeze(['unrelated-library-item']);

test('F2 original 02e43: extract all three reference lines from two permitted PDF pages without importing', () => {
  const { worklist, permissionRecord, mode } = previewHeldPdf(heldPdf);
  assert.equal(mode, 'preview-only');
  assert.equal(permissionRecord, manifest.permissionRecord);
  assert.deepEqual(worklist.map(row => [row.raw, row.status, row.source.page, row.source.line]), [
    [pdfExact, 'reviewed', 1, 1], [ambiguous, 'ambiguous', 1, 2], [unreadable, 'unreadable', 2, 1],
  ]);
  assert.deepEqual(worklist.flatMap(row => row.accepted ? [row.accepted.doi] : []), [catalog[0].doi]);
});

test('F2 original 0d56d: PDF import preview separates the reviewed exact match from ambiguous title; library unchanged', () => {
  const before = JSON.stringify(library);
  const { worklist, mode } = previewHeldPdf(heldPdf);
  assert.equal(mode, 'preview-only');
  const [reviewed, unresolved] = worklist;
  assert.equal(reviewed.fields.title.value, catalog[0].title);
  assert.equal(reviewed.years[0].value, catalog[0].year);
  assert.equal(reviewed.reviewedEnrichment.id, 'tile');
  assert.deepEqual(unresolved.preview.map(candidate => candidate.id), ['border-a', 'border-b']);
  assert.equal(unresolved.accepted, undefined);
  assert.deepEqual([reviewed, unresolved].map(row => [row.source.locator, row.source.page, row.source.line]), [
    [manifest.locator, 1, 1], [manifest.locator, 1, 2],
  ]);
  assert.equal(JSON.stringify(library), before);
});

test('F2 consolidated 02e43 / 0d56d: pinned page locators and unchanged library in preview only', () => {
  const before = JSON.stringify(library);
  const result = previewHeldPdf(heldPdf);
  assert.equal(result.mode, 'preview-only');
  assert.deepEqual(result.worklist.map(row => [row.status, row.source]), [
    ['reviewed', { locator: manifest.locator, sourceSha256: hash(bytes), page: 1, line: 1 }],
    ['ambiguous', { locator: manifest.locator, sourceSha256: hash(bytes), page: 1, line: 2 }],
    ['unreadable', { locator: manifest.locator, sourceSha256: hash(bytes), page: 2, line: 1 }],
  ]);
  assert.deepEqual(result.worklist[0].accepted.source, result.worklist[0].source);
  assert.equal(JSON.stringify(library), before);
  assert.equal(hash(bytes), manifest.sha256);
  assert.throws(() => previewHeldPdf({ ...heldPdf, manifest: { ...manifest, permissionRecord: '' } }), /permission record/);
  assert.throws(() => previewHeldPdf({ ...heldPdf, bytes: Buffer.concat([bytes, Buffer.from(' ')]) }), /supplied pin/);
  const unsupported = Buffer.from(bytes.toString().replace('/Count 2', '/Count 3'));
  assert.throws(() => previewHeldPdf({ ...heldPdf, bytes: unsupported, manifest: { ...manifest, sha256: hash(unsupported) } }), /layout/);
});

test('F2 original 3ed02: chapter enrichment reviewed as a proposal while years still compete', () => {
  const { rows: [row], reviewedExport } = rawPreview(chapter, { 1: { enrichmentCandidateId: 'fold' } });
  assert.equal(row.status, 'ambiguous');
  assert.deepEqual(row.years.map(year => year.value), [2022, 2023]);
  assert.deepEqual(row.reviewedEnrichment, {
    id: 'fold', sourceLocator: 'catalog#fold',
    fields: { title: 'A Pocket of Folds', year: 2023, publisher: 'Cardboard Press' },
    disposition: 'proposed-not-accepted',
  });
  assert.equal(row.accepted, undefined);
  assert.deepEqual(reviewedExport, []);
});

test('F2 consolidated 3ed02: keep literal held chapter and no accepted row until explicit resolution', () => {
  const pending = rawPreview(chapter, { 1: { enrichmentCandidateId: 'fold', candidateId: 'fold' } });
  assert.equal(pending.rows[0].raw, chapter);
  assert.deepEqual(pending.rows[0].years.map(year => year.value), [2022, 2023]);
  assert.equal(pending.rows[0].status, 'ambiguous');
  assert.deepEqual(pending.reviewedExport, []);
  const resolved = rawPreview(chapter, { 1: { candidateId: 'fold', resolvedYear: 2023 } });
  assert.deepEqual(resolved.reviewedExport.map(row => [row.title, row.year]), [['A Pocket of Folds', 2023]]);
});
