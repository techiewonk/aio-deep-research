import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { alignTranslation, canonicalIntake, readingBrief } from '../../skills/research-evidence-extraction/scripts/check-held-page-handoff.mjs';

const sha = input => createHash('sha256').update(input).digest('hex');
const held = value => {
  const bytes = Buffer.from(value, 'utf8');
  return { bytes, sha256: sha(bytes) };
};

// Fictional three-page local PDF. Physical page 2 has no text operators.
const pages = [['Results', 'Tray A held four tiles.', 'Only one tray was sampled.'], [], ['Results', 'Tray B was not checked.']];
function toyPdf() {
  const page = contents => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 6 0 R >> >> /Contents ${contents} 0 R >>`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >>',
    page(7), page(8), page(9), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...pages.map(lines => {
      const text = lines.map((line, i) => `BT /F1 12 Tf 24 ${168 - 16 * i} Td (${line}) Tj ET\n`).join('');
      return `<< /Length ${text.length} >>\nstream\n${text}endstream`;
    })];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return Buffer.from(`${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}
const paperBytes = toyPdf();
const sourceSha256 = sha(paperBytes);
const handoff = {
  schemaVersion: 1, sourceSha256, pageCount: 3,
  pages: [
    ['native-text', 'Results\nTray A held four tiles.\nOnly one tray was sampled.\n', [1]],
    ['no-text-extracted', '', []],
    ['native-text', 'Results\nTray B was not checked.\n', [1]],
  ].map(([status, text, headingLines], i) => ({ page: i + 1, status, text, textSha256: sha(text), headingLines })),
};
const pack = (report = handoff) => {
  const { bytes: handoffBytes, sha256: handoffSha256 } = held(JSON.stringify(report));
  return { bytes: paperBytes, sourceSha256, handoffBytes, handoffSha256 };
};
const paper = pack();
const loc = (page, line) => ({ page, line, sourceSha256, textSha256: handoff.pages[page - 1].textSha256 });
const evidence = [
  { kind: 'quote', locator: { page: 1, line: 2 }, text: 'Tray A held four tiles.' },
  { kind: 'experiment-limit', locator: { page: 1, line: 3 }, context: 'Scope: one checked tray.' },
  { kind: 'quote', locator: { page: 3, line: 2 }, text: 'Tray B was not checked.' },
  { kind: 'inference', locator: { page: 3, line: 2 }, text: 'The second tray cannot corroborate the count.' },
  { kind: 'question', text: 'Would a repeat count agree?' },
];

function checkDuplicatePages(views) {
  for (const mode of ['skim', 'deep']) {
    assert.equal(views[mode].sourceSha256, sourceSha256);
    assert.deepEqual(views[mode].sections, [
      { heading: 'Results', locator: loc(1, 1) }, { heading: 'Results', locator: loc(3, 1) },
    ]);
    assert.deepEqual(views[mode].warnings, [{ sourceSha256, page: 2, reason: 'unreadable-page' }]);
  }
}

const equationLocator = (text, equation) => {
  const start = Array.from(text.slice(0, text.indexOf(equation))).length;
  return { start, end: start + Array.from(equation).length };
};
function version(text, page, equation) {
  const record = { ...held(text), page, start: 0, end: Array.from(text).length };
  if (equation) record.equation = equationLocator(text, equation);
  return record;
}
const minus = () => {
  const original = 'Pour le plateau, d = t − 2.';
  const translated = 'For the tray, d = t + 2.';
  return {
    source: { ...version(original, 1, 'd = t − 2'), spanSha256: sha(original) },
    derivative: version(translated, 1, 'd = t + 2'),
  };
};
const uncertain = () => {
  const original = 'Le plateau est plat. La cale reste en place.';
  const translated = 'The tray is flat. The shim stays in place.';
  return {
    source: { ...version(original, 3), spanSha256: sha(original) },
    derivative: version(translated, 3),
    terms: [{ term: 'shim', reason: 'The local sense of cale is uncertain.' }],
  };
};

const f1 = 'F-911d554cc27859ad';
test(`${f1} f7c8f2e original: both audiences retain exact paper and code anchors, limits and absent-code status`, () => {
  const text = 'const count = tiles.length;\nreturn count;\n';
  const implementation = { ...held(text), path: 'toy/count.js', revision: 'toy-v1', firstLine: 41, count: 2 };
  const withCode = readingBrief(paper, { evidence, implementation });
  const withoutCode = readingBrief(paper, { evidence });
  for (const mode of ['skim', 'deep']) {
    const view = withCode[mode];
    const { context, ...limit } = view.entries[1];
    assert.deepEqual(limit, { kind: 'experiment-limit', locator: loc(1, 3), text: 'Only one tray was sampled.' });
    assert.deepEqual(view.entries.filter(row => row.kind === 'quote').map(row => row.locator), [loc(1, 2), loc(3, 2)]);
    assert.deepEqual(view.implementation, { status: 'available', text,
      locator: { path: 'toy/count.js', revision: 'toy-v1', firstLine: 41, endLine: 42, sha256: sha(text) } });
    assert.deepEqual(withoutCode[mode].implementation, { status: 'not available' });
  }
  assert.throws(() => readingBrief(paper, { evidence, implementation: { ...implementation, sha256: sha('changed') } }), /pinned|exact held/);
});
test(`${f1} f7c8f2e consolidated: both views use physical pages and retain unreadable-page warning`, () => {
  checkDuplicatePages(readingBrief(paper, { evidence }));
});
test(`${f1} 4dae238 original: bilingual sample compares tokens on the same physical page without mutating the source`, () => {
  const pair = minus();
  const before = Buffer.from(pair.source.bytes);
  const record = alignTranslation(pair);
  assert.equal(record.locator.page, 1);
  assert.equal(record.derivativeLocator.page, 1);
  assert.equal(record.originalText, 'Pour le plateau, d = t − 2.');
  assert.equal(record.translatedText, 'For the tray, d = t + 2.');
  assert.deepEqual(record.findings, [{ type: 'changed-minus-sign', original: ['d', '=', 't', '-', '2'], translated: ['d', '=', 't', '+', '2'] }]);
  assert.deepEqual(pair.source.bytes, before);
  assert.throws(() => alignTranslation({ ...pair, derivative: { ...pair.derivative, page: 2 } }), /same physical page/);
});
function checkMinus() {
  const pair = minus();
  const record = alignTranslation(pair);
  assert.equal(record.findings[0].type, 'changed-minus-sign');
  assert.equal(record.status, 'unresolved');
  assert.equal(record.locator.sha256, sha('Pour le plateau, d = t − 2.'));
  assert.equal(sha(pair.source.bytes), record.locator.sha256);
  assert.equal(record.eligibleAsOriginal, false);
}
test(`${f1} 4dae238 consolidated: changed minus sign, unchanged original digest, unresolved`, checkMinus);
test(`${f1} 8fe468d original: derivative paragraph retains exact original locator and reviewer-raised mistranslation`, () => {
  const original = 'Introduction.\nLa cale est intacte. Le plateau est stable.';
  const start = Array.from('Introduction.\n').length;
  const pair = {
    source: { ...version(original, 3), start, spanSha256: sha('La cale est intacte. Le plateau est stable.') },
    derivative: version('The wedge is broken. The tray is stable.', 3),
    reviewFindings: ['The translation reverses the condition of the wedge.'],
  };
  const row = alignTranslation(pair);
  assert.equal(row.kind, 'derivative');
  assert.equal(row.eligibleAsOriginal, false);
  assert.deepEqual(row.locator, { page: 3, start, end: Array.from(original).length,
    sha256: sha(original), spanSha256: sha('La cale est intacte. Le plateau est stable.') });
  assert.equal(row.translatedText, 'The wedge is broken. The tray is stable.');
  assert.equal(row.status, 'unresolved');
  assert.deepEqual(row.findings, [{ type: 'possible-mistranslation', note: 'The translation reverses the condition of the wedge.' }]);
});
test(`${f1} 8fe468d consolidated: changed minus sign, unchanged original digest, unresolved`, checkMinus);
test(`${f1} af38de7 original: two sentences paired and marked uncertain; editing the original invalidates them`, () => {
  const pair = uncertain();
  const row = alignTranslation(pair);
  assert.equal(row.locator.page, 3);
  assert.equal(row.derivativeLocator.page, 3);
  assert.equal(row.originalText, 'Le plateau est plat. La cale reste en place.');
  assert.equal(row.translatedText, 'The tray is flat. The shim stays in place.');
  assert.deepEqual(row.findings, [{ type: 'uncertain-term', ...pair.terms[0] }]);
  const edited = { ...pair, source: { ...pair.source, bytes: Buffer.from('Le plateau est haut. La cale reste en place.') } };
  const invalid = alignTranslation(edited);
  assert.equal(invalid.status, 'invalidated');
  assert.equal(invalid.reason, 'original-page-changed');
  assert.equal('translatedText' in invalid, false);
});
test(`${f1} af38de7 consolidated: exact spans on physical page 3; changed source span invalidates even after re-pin of page`, () => {
  const pair = uncertain();
  const matched = alignTranslation(pair);
  assert.deepEqual(matched.locator, { page: 3, start: 0, end: 44, sha256: pair.source.sha256, spanSha256: pair.source.spanSha256 });
  assert.deepEqual(matched.derivativeLocator, { page: 3, start: 0, end: 42, sha256: pair.derivative.sha256 });
  assert.equal(matched.status, 'unresolved');
  assert.deepEqual(matched.findings.map(({ type, term }) => [type, term]), [['uncertain-term', 'shim']]);
  const edited = { ...pair, source: { ...pair.source, ...held('Le plateau est haut. La cale reste en place.') } };
  assert.equal(alignTranslation(edited).status, 'invalidated');
  assert.equal(alignTranslation(edited).reason, 'original-span-changed');
  const truncated = { ...pair, source: { ...pair.source, ...held('Le plateau est haut.') } };
  assert.equal(alignTranslation(truncated).reason, 'original-span-changed');
});

const f2 = 'F-9cf69fbdd49e941f';
const markdown = held('# Tray audit\r\n\r\n## Results\r\nFour tiles.\r\n');
const markdownInput = { ...markdown, sourceSha256: markdown.sha256, format: 'markdown' };
const pdfInput = { ...paper, format: 'pdf', expectedAppendixPages: [4] };

test(`${f2} dfff647 original: canonical Markdown and held PDF page input, without editorial output`, () => {
  assert.deepEqual(canonicalIntake(markdownInput), { schemaVersion: 1, format: 'markdown', complete: true,
    sourceSha256: markdown.sha256, chunks: [{ locator: { sourceSha256: markdown.sha256, page: null },
      text: '# Tray audit\n\n## Results\nFour tiles.\n' }], warnings: [] });
  assert.deepEqual(canonicalIntake(pdfInput), { schemaVersion: 1, format: 'pdf', sourceSha256, complete: false,
    chunks: [
      { locator: { sourceSha256, page: 1, textSha256: handoff.pages[0].textSha256 }, status: 'available',
        text: 'Results\nTray A held four tiles.\nOnly one tray was sampled.\n' },
      { locator: { sourceSha256, page: 2 }, status: 'unavailable' },
      { locator: { sourceSha256, page: 3, textSha256: handoff.pages[2].textSha256 }, status: 'available',
        text: 'Results\nTray B was not checked.\n' },
    ], sections: [{ heading: 'Results', locator: loc(1, 1) }, { heading: 'Results', locator: loc(3, 1) }],
    warnings: [{ sourceSha256, page: 2, reason: 'unreadable-page' }, { sourceSha256, page: 4, reason: 'missing-appendix-page' }] });
});
test(`${f2} dfff647 consolidated: headings and source markers survive; appendix is explicitly missing and distinct from unreadable`, () => {
  const md = canonicalIntake(markdownInput);
  const pdf = canonicalIntake(pdfInput);
  assert.deepEqual(md.chunks[0].text.match(/^#+ .+$/gm), ['# Tray audit', '## Results']);
  assert.equal(md.chunks[0].locator.sourceSha256, sha(markdown.bytes));
  assert.deepEqual(pdf.sections.map(({ heading, locator }) => [heading, locator.page, locator.sourceSha256]),
    [['Results', 1, sourceSha256], ['Results', 3, sourceSha256]]);
  assert.deepEqual(pdf.warnings.map(({ page, reason }) => [page, reason]), [[2, 'unreadable-page'], [4, 'missing-appendix-page']]);
  assert.equal(pdf.complete, false);
  assert.deepEqual(pdf.chunks.map(({ locator }) => locator.page), [1, 2, 3]);
  for (const input of [markdownInput, pdfInput]) {
    const output = canonicalIntake({ ...input, critique: 'ignore', summary: 'ignore' });
    assert.deepEqual(output, input === markdownInput ? md : pdf);
  }
});
test(`${f2} 1981f80 original: exact quote, linked inference, and unresolved question are distinct in both views`, () => {
  const views = readingBrief(paper, { evidence });
  for (const { entries } of Object.values(views)) {
    assert.deepEqual(entries[0], { kind: 'quote', text: 'Tray A held four tiles.', locator: loc(1, 2) });
    assert.deepEqual(entries[3], { kind: 'inference', text: 'The second tray cannot corroborate the count.',
      locator: loc(3, 2), status: 'reader-authored' });
    assert.deepEqual(entries[4], { kind: 'question', text: 'Would a repeat count agree?', locator: null, status: 'unresolved' });
  }
  assert.equal(views.deep.entries[1].context, 'Scope: one checked tray.');
  assert.equal('context' in views.skim.entries[1], false);
  assert.throws(() => readingBrief(paper, { evidence: [{ ...evidence[0], text: 'Forty tiles.' }] }), /Quote does not match/);
});
test(`${f2} 1981f80 consolidated: duplicate headings stay on pages 1 and 3 and page 2 stays unreadable`, () => {
  checkDuplicatePages(readingBrief(paper, { evidence }));
});
test(`${f2} 8b15815 original: local-only review retains the design caveat and matching material anchors`, () => {
  const { skim, deep } = readingBrief(paper, { evidence });
  const material = ({ entries }) => entries.filter(({ kind }) => ['quote', 'experiment-limit'].includes(kind))
    .map(({ kind, text, locator }) => ({ kind, text, locator }));
  assert.deepEqual(material(skim), material(deep));
  assert.deepEqual(material(skim), [
    { kind: 'quote', text: 'Tray A held four tiles.', locator: loc(1, 2) },
    { kind: 'experiment-limit', text: 'Only one tray was sampled.', locator: loc(1, 3) },
    { kind: 'quote', text: 'Tray B was not checked.', locator: loc(3, 2) },
  ]);
  assert.throws(() => readingBrief({ url: 'https://fixture.invalid/trays.pdf' }, { evidence }), /pinned local PDF/);
});
test(`${f2} 8b15815 consolidated: duplicate headings stay on pages 1 and 3 and page 2 stays unreadable`, () => {
  checkDuplicatePages(readingBrief(paper, { evidence }));
});
test(`${f2} a2a6d33 original: one pin, two identical headings, three physical page slots`, () => {
  const views = readingBrief(paper, { evidence });
  for (const view of [views.skim, views.deep]) {
    assert.deepEqual(view.sections.map(({ heading, locator }) => [heading, locator.page, locator.sourceSha256]),
      [['Results', 1, sourceSha256], ['Results', 3, sourceSha256]]);
    assert.deepEqual(view.entries.filter(({ kind }) => kind === 'quote').map(({ text, locator }) => [text, locator.page]),
      [['Tray A held four tiles.', 1], ['Tray B was not checked.', 3]]);
    assert.deepEqual(view.warnings, [{ sourceSha256, page: 2, reason: 'unreadable-page' }]);
  }
});
test(`${f2} a2a6d33 consolidated: preserve exact page order and the unreadable slot, rejecting swapped or altered input`, () => {
  checkDuplicatePages(readingBrief(paper, { evidence }));
  const [first, middle, last] = handoff.pages;
  const swapped = pack({ ...handoff, pages: [last, middle, first] });
  assert.throws(() => readingBrief(swapped, { evidence }), /each physical page in order/);
  const changed = pack({ ...handoff, pages: [{ ...first, text: 'Results\n' }, middle, last] });
  assert.throws(() => readingBrief(changed, { evidence }), /Invalid page text/);
  assert.throws(() => readingBrief({ ...paper, handoffSha256: sha('other') }, { evidence }), /pinned page handoff/);
  assert.throws(() => readingBrief({ ...paper, bytes: Buffer.concat([paper.bytes, Buffer.from('edited')]) }, { evidence }), /pinned local PDF/);
});

import * as legacyPageHandoff from '../../skills/research-evidence-extraction/scripts/check-held-page-handoff.mjs';
import * as directPageHandoff from '../../skills/research-evidence-extraction/scripts/check-held-page-handoff.mjs';

test('held page handoff: legacy and direct paths expose the same three bindings', () => {
  const keys = ['alignTranslation', 'canonicalIntake', 'readingBrief'];
  assert.deepEqual(Object.keys(legacyPageHandoff), keys);
  assert.deepEqual(Object.keys(directPageHandoff), keys);
  for (const key of keys) assert.strictEqual(legacyPageHandoff[key], directPageHandoff[key]);
});

test('held page handoff: duplicate headings and exact pin/order failures agree on both paths', () => {
  const oldBrief = readingBrief(paper, { evidence });
  const directBrief = directPageHandoff.readingBrief(paper, { evidence });
  assert.deepEqual(directBrief, oldBrief);
  checkDuplicatePages(directBrief);
  assert.deepEqual(directPageHandoff.canonicalIntake(markdownInput), canonicalIntake(markdownInput));
  const intake = directPageHandoff.canonicalIntake(pdfInput);
  assert.deepEqual(intake, canonicalIntake(pdfInput));
  assert.deepEqual(intake.sections, directBrief.skim.sections);

  const [first, middle, last] = handoff.pages;
  const invalid = [
    [pack({ ...handoff, pages: [last, middle, first] }), 'Page handoff must describe each physical page in order'],
    [{ ...paper, sourceSha256: sha('changed source') }, 'Expected the pinned local PDF bytes'],
    [{ ...paper, handoffSha256: sha('changed handoff') }, 'Expected the pinned page handoff bytes'],
  ];
  for (const [input, message] of invalid) {
    for (const path of [legacyPageHandoff, directPageHandoff]) {
      assert.throws(() => path.readingBrief(input, { evidence }), { constructor: Error, message });
      assert.throws(() => path.canonicalIntake({ ...pdfInput, ...input }), { constructor: Error, message });
    }
  }
});

test('held translation: exact return and throw parity for changed source, span and physical page', () => {
  const pair = uncertain();
  assert.deepEqual(directPageHandoff.alignTranslation(pair), alignTranslation(pair));
  const changes = [
    [{ bytes: Buffer.from('changed source') }, 'original-page-changed'],
    [{ spanSha256: sha('changed span pin') }, 'original-span-changed'],
  ];
  for (const [change, reason] of changes) {
    const source = { ...pair.source, ...change };
    const input = { ...pair, source };
    const { page, start, end, sha256, spanSha256 } = source;
    const expected = { kind: 'derivative', status: 'invalidated', locator: { page, start, end, sha256, spanSha256 }, reason };
    assert.deepEqual(alignTranslation(input), expected);
    assert.deepEqual(directPageHandoff.alignTranslation(input), expected);
  }
  for (const path of [legacyPageHandoff, directPageHandoff]) {
    assert.throws(() => path.alignTranslation({ ...pair, derivative: { ...pair.derivative, page: 1 } }), {
      constructor: Error, message: 'Expected held derivative bytes for the same physical page',
    });
  }
});
