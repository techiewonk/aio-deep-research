import assert from 'node:assert/strict';
import test from 'node:test';
import { digest } from '../../skills/research-evidence-extraction/scripts/held-text-pins.mjs';
import { readingLedger } from '../../skills/research-evidence-extraction/scripts/check-held-line-receipts.mjs';
import {
  heldDocuments, documentReceipt, identityLedger, structuredIntake, relationLedger,
  transcriptionReceipt, scanTranslation, readingSession, foundationBrief,
} from '../../skills/research-evidence-extraction/scripts/check-held-document-and-reading-receipts.mjs';

// In-memory records from a fictional classroom supplies project. No tool or human activity is simulated as evidence.
function snapshot(value) {
  const bytes = Buffer.from(JSON.stringify(value));
  return { bytes, sha256: digest(bytes) };
}
function document(id, inventory, states, depth = 'full-copy') {
  return { id, version: 'v1', ...snapshot(inventory), depth,
    pages: inventory.map(([printed, text], i) => ({ physical: i + 1, printed: states[i] === 'read' ? printed : null,
      state: states[i], ...(states[i] === 'read' && { text, textSha256: digest(text), method: 'fixture:held-text-v1' }) })) };
}
function span(doc, page, line, quote) {
  const raw = doc.pages[page - 1].text.split('\n')[line - 1];
  const start = [...raw.slice(0, raw.indexOf(quote))].length;
  assert.ok(raw.includes(quote), 'invalid seed quote');
  return { source: doc.id, page, line, start, end: start + [...quote].length, quote };
}
const malformed = '  Refill note (20??), item [[7  ';
const paperA = document('EDU-A', [
  ['iv', 'Guide\nLe bac reste fermé.'],
  ['1', `Methods\nPaired shelf counts.\nSample: 12 supply bins.\n${malformed}`],
  ['2', 'Appendix\nCounting form.'],
], ['read', 'read', 'unread']);
const paperB = document('EDU-B', [
  ['i', 'Abstract\nThe note describes classroom cards.'],
], ['read'], 'abstract-only');
const paperC = document('EDU-C', [
  ['1', 'Card log\nCount means the number of labels ordered.\nPaper forms were counted.\nThe author suggests batching might explain the count.'],
], ['read']);

test('document intake locates two held documents, preserves both label types and leaves raw references unresolved', () => {
  const held = heldDocuments([paperA, paperB]);
  const receipt = documentReceipt(held, {
    sections: [{ name: 'Guide', at: span(paperA, 1, 1, 'Guide') }, { name: 'Methods', at: span(paperA, 2, 1, 'Methods') }],
    observations: [{ name: 'bin-count design', at: span(paperA, 2, 2, 'Paired shelf counts.') },
      { name: 'scope', at: span(paperB, 1, 2, 'The note describes classroom cards.') }],
    references: [span(paperA, 2, 4, malformed)],
  });
  assert.deepEqual(receipt.sections.map(({ at }) => [at.physical, at.printed, at.line, at.quote]), [[1, 'iv', 1, 'Guide'], [2, '1', 1, 'Methods']]);
  assert.deepEqual(receipt.observations.map(({ at }) => [at.source, at.line, at.quote]), [
    ['EDU-A', 2, 'Paired shelf counts.'], ['EDU-B', 2, 'The note describes classroom cards.'],
  ]);
  const [ref] = receipt.references;
  assert.deepEqual([ref.at.originalSha256, ref.at.physical, ref.at.printed, ref.at.line, ref.at.quote, ref.state, ref.role],
    [paperA.sha256, 2, '1', 4, malformed, 'unresolved', 'verification-candidate']);
  assert.notEqual(ref.at.pageTextSha256, ref.at.originalSha256);
  assert.deepEqual(Object.keys(receipt), ['sections', 'observations', 'references']);
  assert.throws(() => held.locate({ ...span(paperA, 2, 4, malformed), quote: malformed.trim() }), /Unmatched source span/);
  assert.throws(() => heldDocuments([{ ...paperA, bytes: Buffer.from('replacement') }]), /changed held bytes/);
});

function record(id, content) { return document(id, [['1', content]], ['read']); }
test('archive copy retains its locator but adds no independent support for two rival identities', () => {
  const ledger = record('LEDGER', 'N. Vale handled the lamp register.');
  const copy = record('COPY', 'N. Vale handled the lamp register. (Copy)');
  const roster = record('ROSTER', 'Neri Vale signed for lamp supplies.');
  const held = heldDocuments([ledger, copy, roster]);
  const declaration = {
    records: [{ source: 'LEDGER', lineage: 'original' }, { source: 'COPY', lineage: 'copy', parent: 'LEDGER' },
      { source: 'ROSTER', lineage: 'original' }],
    hypotheses: [{ id: 'Nilo-Vale', evidence: [span(ledger, 1, 1, 'N. Vale'), span(copy, 1, 1, 'N. Vale')] },
      { id: 'Neri-Vale', evidence: [span(roster, 1, 1, 'Neri Vale')] }],
    dispute: { label: 'Was the supplies signer the lamp register keeper?', hypotheses: ['Nilo-Vale', 'Neri-Vale'] },
  };
  const result = identityLedger(held, declaration);
  assert.deepEqual(result.hypotheses.map(row => [row.id, row.state, row.independentCount]), [['Nilo-Vale', 'open', 1], ['Neri-Vale', 'open', 1]]);
  assert.deepEqual(result.hypotheses[0].observations.map(row => [row.at.source, row.at.quote, row.independenceGroup]),
    [['LEDGER', 'N. Vale', 'LEDGER'], ['COPY', 'N. Vale', 'LEDGER']]);
  assert.equal(result.relationship.state, 'open');
  assert.throws(() => identityLedger(held, { ...declaration, records: [
    { source: 'COPY', lineage: 'copy', parent: 'COPY' }, ...declaration.records.filter(row => row.source !== 'COPY'),
  ] }), /Invalid record lineage/);
});

// Hand-drawn-style glyph outlines for BAC 12 and a scribbled equation region; no embedded answer text in the images.
const svg = path => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="32"><path d="${path}" fill="none" stroke="black" stroke-width="2"/></svg>`;
const scan = [
  svg('M4 24l1-17q14-1 4 8q12 5-5 9 M17 25l6-18 7 17 M19 18l9-1 M43 8Q27 10 33 23q6 5 11 1 M55 12l5-5-1 18 M69 10q15-9 11 4l-11 11 14-1'),
  svg('M9 18q9-16 16-1l9 1m-10 5l9-1m12-17l10 19m-3-19L39 26m-17-6l38 2m-48-2l54-5m-43-2l36 9m-36 2l49-14m-52 6l53 7m-52-1l54-7'),
];
const originalScan = snapshot(scan);
const scanPages = scan.map((page, i) => ({ physical: i + 1, printed: i ? '1' : 'iv',
  image: Buffer.from(page), imageSha256: digest(page), transcriptionMethod: 'seeded-transcript-v1',
  regions: i ? [{ id: 'equation', box: [8, 3, 69, 25], state: 'illegible' }]
    : [{ id: 'label', box: [3, 6, 81, 22], state: 'legible', raw: 'BAC 1Z', gold: 'BAC 12', corrected: 'BAC 12' }],
}));
test('scan replay counts character edits on the gold region and carries the unreadable equation through translation', () => {
  const receipt = transcriptionReceipt({ original: originalScan, pages: scanPages });
  assert.deepEqual([receipt.beforeErrors, receipt.afterErrors, receipt.goldCharacters], [1, 0, 6]);
  const [label, equation] = receipt.regions;
  assert.deepEqual([label.at.physical, label.at.printed, label.at.region, label.at.box, label.before, label.after],
    [1, 'iv', 'label', [3, 6, 81, 22], 'BAC 1Z', 'BAC 12']);
  assert.deepEqual(label.errors, { before: 1, after: 0 });
  assert.deepEqual([equation.at.physical, equation.at.printed, equation.at.region, equation.before, equation.after, equation.state],
    [2, '1', 'equation', null, null, 'unresolved']);
  assert.equal(label.at.imageSha256, scanPages[0].imageSha256);
  assert.equal(label.lineage.method, 'seeded-transcript-v1');
  assert.equal(label.lineage.correctedSha256, digest('BAC 12'));
  const translation = scanTranslation(receipt, [{ physical: 1, region: 'label', text: 'BIN 12' }, { physical: 2, region: 'equation' }]);
  assert.equal(translation[0].original.originalSha256, originalScan.sha256);
  assert.equal(translation[0].originalTextSha256, label.lineage.correctedSha256);
  assert.deepEqual(translation[1], { original: equation.at, originalTextSha256: null, text: '[unresolved: illegible]', state: 'unresolved' });
  assert.throws(() => scanTranslation(receipt, [{ physical: 2, region: 'equation', text: 'x = 8' }]), /cannot produce translated text/);
});

test('held classroom dataset receipt routes only the unmatched publication to manual extraction', () => {
  const release = snapshot({ release: 'classroom-counts-r3', entries: [
    { publicationId: 'EDU-A', entryId: 'sheet-01' }, { publicationId: 'EDU-A', entryId: 'sheet-02' },
    { publicationId: 'EDU-B-extra', entryId: 'sheet-03' },
  ] });
  assert.deepEqual(structuredIntake(release, ['EDU-A', 'EDU-B']).map(row => Object.values(row)), [
    ['EDU-A', 'classroom-counts-r3', release.sha256, 2, 'held-structured'],
    ['EDU-B', 'classroom-counts-r3', release.sha256, 0, 'manual-extraction'],
  ]);
  assert.throws(() => structuredIntake({ ...release, bytes: Buffer.from('{}') }, ['EDU-B']), /changed held bytes/);
});

test('source graph keeps reviewed aliases, polarity, distinct homonyms and ambiguous table cells', () => {
  const sourceA = record('BIN-GUIDE', 'Count means the number of bins checked.\n📦 Blue Bin does not require a card.\nBB may carry a card.\nCount is logged for bins.\nBB | Width | 17');
  const sourceB = record('CARD-GUIDE', paperC.pages[0].text + '\nCount is logged for cards.');
  const held = heldDocuments([sourceA, sourceB]);
  const a = (line, quote) => span(sourceA, 1, line, quote);
  const b = (line, quote) => span(sourceB, 1, line, quote);
  const graph = relationLedger(held, {
    mentions: [{ id: 'long', at: a(2, 'Blue Bin'), decision: 'reviewed', canonical: 'bin-blue' },
      { id: 'short', at: a(3, 'BB'), decision: 'unresolved', canonical: 'bin-blue' }],
    definitions: [{ id: 'bin-count', term: 'Count', at: a(1, 'Count means the number of bins checked.') },
      { id: 'card-count', term: 'Count', at: b(2, 'Count means the number of labels ordered.') }],
    edges: [{ id: 'negative', from: 'long', to: 'card-count', state: 'negated', predicate: 'requires', at: a(2, 'does not require') },
      { id: 'uncertain', from: 'short', to: 'card-count', state: 'uncertain', predicate: 'carries', at: a(3, 'may carry') },
      { id: 'unresolved-endpoint', from: 'short', to: 'bin-count', state: 'asserted', predicate: 'logged', at: a(4, 'is logged') },
      { id: 'bin-entry', from: 'bin-count', to: 'long', state: 'asserted', predicate: 'logged', at: a(4, 'is logged') },
      { id: 'card-entry', from: 'card-count', to: 'card-count', state: 'asserted', predicate: 'logged', at: b(5, 'is logged') }],
    cells: [{ entity: a(5, 'BB'), property: a(5, '17') }],
  });
  assert.deepEqual(graph.mentions.map(row => [row.at.quote, row.at.start, row.canonical]), [['Blue Bin', 2, 'bin-blue'], ['BB', 0, null]]);
  assert.deepEqual(graph.relations.slice(0, 3).map(row => [row.state, row.at.quote]), [
    ['negated', 'does not require'], ['uncertain', 'may carry'], ['uncertain', 'is logged'],
  ]);
  assert.deepEqual(graph.asserted.map(row => [row.id, row.fromCanonical, row.at.source]), [
    ['bin-entry', 'bin-count', 'BIN-GUIDE'], ['card-entry', 'card-count', 'CARD-GUIDE'],
  ]);
  assert.deepEqual(graph.conflicts, [{ term: 'Count', concepts: ['bin-count', 'card-count'], state: 'potential-conflict' }]);
  assert.deepEqual(graph.definitions.map(row => row.at.quote), ['Count means the number of bins checked.', 'Count means the number of labels ordered.']);
  const [cell] = graph.cells;
  assert.deepEqual([cell.entity.line, cell.entity.quote, cell.property.line, cell.property.start, cell.property.quote,
    cell.canonical, cell.entityState, cell.unit, cell.unitState], [5, 'BB', 5, 13, '17', null, 'ambiguous', null, 'missing-in-held-cell']);
});

test('three-paper reading ledger preserves depth, original translation anchor, resume point and open assumptions', () => {
  const held = heldDocuments([paperA, paperB, paperC]);
  const design = span(paperA, 2, 2, 'Paired shelf counts.');
  const sample = span(paperA, 2, 3, 'Sample: 12 supply bins.');
  const translatedLine = span(paperA, 1, 2, 'Le bac reste fermé.');
  const s1 = readingSession(held, { source: 'EDU-A', fields: { design, sample },
    premises: [{ id: 'scope', kind: 'premise', state: 'reviewed', at: sample }],
    translations: [{ at: translatedLine, text: 'The bin stays closed.' }] });
  const s2 = readingSession(held, { source: 'EDU-C', fields: { method: span(paperC, 1, 3, 'Paper forms were counted.') },
    premises: [{ id: 'method', kind: 'premise', state: 'reviewed', at: span(paperC, 1, 3, 'Paper forms were counted.') },
      { id: 'author-note', kind: 'author-interpretation', state: 'open', at: span(paperC, 1, 4, 'The author suggests batching might explain the count.') }] });
  const abstract = span(paperB, 1, 2, 'The note describes classroom cards.');
  const s3 = readingSession(held, { source: 'EDU-B', fields: { theme: abstract, assumptions: abstract }, premises: [] });
  assert.deepEqual(Object.values(s1.fields).map(row => [row.state, row.at?.line]), [['located', 2], ['located', 3], ['pending', undefined]]);
  assert.deepEqual([s1.coverage.complete, s1.coverage.resumeAt], [false, { physical: 3, state: 'unread' }]);
  assert.deepEqual([s3.coverage.depth, s3.coverage.complete, s3.fields.theme.at.quote, s3.fields.assumptions.state],
    ['abstract-only', false, abstract.quote, 'pending']);
  const [translation] = s1.translations;
  assert.deepEqual([translation.original.physical, translation.original.printed, translation.original.line, translation.original.quote,
    translation.original.originalSha256, translation.text, translation.state],
  [1, 'iv', 2, translatedLine.quote, paperA.sha256, 'The bin stays closed.', 'pending-translation-review']);
  const next = { ...paperA, pages: [...paperA.pages.slice(0, 2), { physical: 3, printed: '2', state: 'read',
    text: 'Appendix\nCounting form.', method: 'fixture:held-text-v1', textSha256: digest('Appendix\nCounting form.') }] };
  const resumed = readingSession(heldDocuments([next]), { source: 'EDU-A', fields: {}, premises: [] });
  const brief = foundationBrief([s1, s2, s3, resumed]);
  assert.deepEqual(brief.coverage.map(row => [row.source, row.complete]), [['EDU-A', true], ['EDU-C', true], ['EDU-B', false]]);
  assert.deepEqual(brief.premises.map(row => [row.source, row.at.quote]), [['EDU-A', sample.quote], ['EDU-C', 'Paper forms were counted.']]);
  assert.deepEqual(brief.pending.map(row => [row.id, row.at.line, row.at.quote]), [['author-note', 4, 'The author suggests batching might explain the count.']]);
  assert.throws(() => foundationBrief([s1, { ...resumed, coverage: { ...resumed.coverage, version: 'v2' } }]), /Reading revision changed/);
});

test('existing line-level reading ledger retains exact observations and labels the abstract-only entry on three papers', () => {
  const lineInputs = [
    { paper: paperA, page: 2, field: 'method', line: 2, quote: 'Paired shelf counts.' },
    { paper: paperB, page: 1, field: 'theme', line: 2, quote: 'The note describes classroom cards.' },
    { paper: paperC, page: 1, field: 'method', line: 3, quote: 'Paper forms were counted.' },
  ];
  const baseline = readingLedger(lineInputs.map(({ paper, page, field, line, quote }) => {
    const { text, textSha256: sha256 } = paper.pages[page - 1];
    return { source: { sourceId: paper.id, version: paper.version, text, sha256 },
      availability: paper.depth === 'abstract-only' ? 'abstract-only' : 'full-text',
      fields: { [field]: { line, quote } } };
  }));
  assert.deepEqual(baseline.map((paper, i) => {
    const { field } = lineInputs[i];
    return [paper.sourceId, paper.fields[field].status, paper.fields[field].locator.line, paper.fields[field].locator.quote];
  }), [['EDU-A', 'located', 2, 'Paired shelf counts.'], ['EDU-B', 'located', 2, 'The note describes classroom cards.'],
    ['EDU-C', 'located', 3, 'Paper forms were counted.']]);
  assert.equal(baseline[1].availability, 'abstract-only');
  assert.ok(baseline.every(paper => paper.fields.assumptions.status === 'pending'));
});
