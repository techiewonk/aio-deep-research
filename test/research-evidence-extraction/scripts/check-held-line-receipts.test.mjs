import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bilingualHandoff, markdownIntake, patentChart, readingLedger, snapshotEdges } from '../../../skills/research-evidence-extraction/scripts/check-held-line-receipts.mjs';
import { digest } from '../../../skills/research-evidence-extraction/scripts/held-text-pins.mjs';
import { inventoryTex } from '../../../skills/research-evidence-extraction/scripts/check-held-tex-inventory.mjs';

function archive(files) {
  return Buffer.concat([...Object.entries(files).flatMap(([name, text]) => {
    const body = Buffer.from(text);
    const header = Buffer.alloc(512);
    header.write(name);
    header.write('0000644\0', 100);
    header.write('0000000\0', 108);
    header.write('0000000\0', 116);
    header.write(body.length.toString(8).padStart(11, '0') + '\0', 124);
    header.write('00000000000\0', 136);
    header.fill(32, 148, 156);
    header.write('0', 156);
    header.write('ustar\0' + '00', 257);
    header.write(header.reduce((acc, byte) => acc + byte, 0).toString(8).padStart(6, '0') + '\0 ', 148);
    return [header, body, Buffer.alloc((512 - body.length % 512) % 512)];
  }), Buffer.alloc(1024)]);
}
const pkg = files => {
  const bytes = archive(files);
  return { bytes, version: 'toy-v2', sha256: digest(bytes) };
};
const main = (...commands) => ['\\documentclass{article}', '\\begin{document}', ...commands, '\\end{document}', ''].join('\n');
const locator = (kind, member, line, value = null) => ({ kind, value, member, line });
const held = (sourceId, text) => ({ sourceId, text, version: 'v1', sha256: digest(text) });

test('F1 original 38c1: explicit selection traces an appendix in a two-root archive', () => {
  const spec = pkg({ 'main.tex': main('\\input{appendix}'), 'other.tex': main('\\caption{Other}'),
    'appendix.tex': '% appendix\n\\begin{equation}\n2 + 3 = 5\n\\end{equation}\n' });
  const unresolved = inventoryTex(spec);
  assert.equal(unresolved.status, 'ambiguous-root');
  assert.deepEqual(unresolved.roots, ['main.tex', 'other.tex']);
  assert.equal(unresolved.findings, undefined);
  assert.throws(() => inventoryTex({ ...spec, root: 'appendix.tex' }), /not a candidate/);
  assert.deepEqual(inventoryTex({ ...spec, root: 'main.tex' }).findings, [locator('equation', 'appendix.tex', 2)]);
});

test('F1 original bd30: versioned single-root inventory keeps an absent section incomplete', () => {
  const spec = pkg({ 'index.tex': main('\\include{parts/count}', '\\input{appendix}'),
    'parts/count.tex': '\\begin{equation}\n1 + 1 = 2\n\\end{equation}', 'README': 'A fictional source package.' });
  const out = inventoryTex({ ...spec, root: 'index.tex' });
  assert.equal(out.version, 'toy-v2');
  assert.equal(out.sha256, spec.sha256);
  assert.deepEqual(out.files.map(x => x.member), ['index.tex', 'parts/count.tex', 'README']);
  assert.deepEqual(out.findings, [locator('equation', 'parts/count.tex', 1)]);
  assert.equal(out.status, 'incomplete');
  assert.deepEqual(out.missing, [{ member: 'index.tex', line: 4, target: 'appendix.tex' }]);
});

function assertConsolidatedTex() {
  const spec = pkg({ 'main.tex': main('\\input{parts/count}', '\\bibliography{refs}', '\\include{unavailable}'),
    'supplement.tex': main('\\caption{Not on the selected root}'), 'refs.bib': '% bibliography\n@misc{toy-count,\n}',
    'parts/count.tex': '% example\n\\begin{equation*}\n0 + 1 = 1\n\\end{equation*}\n\\caption{Paper tiles}\n' });
  const pending = inventoryTex(spec);
  assert.equal(pending.status, 'ambiguous-root');
  assert.deepEqual(pending.roots, ['main.tex', 'supplement.tex']);
  const out = inventoryTex({ ...spec, root: 'main.tex' });
  assert.deepEqual(out.findings, [locator('equation', 'parts/count.tex', 2),
    locator('caption', 'parts/count.tex', 5, 'Paper tiles'), locator('bibliography-key', 'refs.bib', 2, 'toy-count')]);
  assert.equal(out.status, 'incomplete');
  assert.deepEqual(out.missing, [{ member: 'main.tex', line: 5, target: 'unavailable.tex' }]);
}

test('F1 consolidated 38c1/bd30: both roots, three selected locators, missing include', assertConsolidatedTex);

test('F1 tar limits: reject changed pin, traversal member, and damaged checksum', () => {
  const spec = pkg({ 'main.tex': main() });
  assert.throws(() => inventoryTex({ ...spec, sha256: '0'.repeat(64) }), /snapshot/);
  assert.throws(() => inventoryTex(pkg({ '../outside.tex': main() })), /member name/);
  const corrupt = Buffer.from(spec.bytes);
  corrupt[0] ^= 1;
  assert.throws(() => inventoryTex({ ...spec, bytes: corrupt, sha256: digest(corrupt) }), /checksum/);
});

test('F1 original 9641: preserve mismatched page numbers and flag possible negation loss', () => {
  const quote = 'Le motif ne change pas.';
  const source = held('toy-pattern', `Motifs en papier\n${quote}`);
  const out = bilingualHandoff(source, { locator: { line: 2, quote }, physicalPage: 5, printedPage: 'iii',
    translation: 'The pattern changes.', transfer: 'approved' });
  assert.deepEqual(out.original, { sourceId: 'toy-pattern', version: 'v1', sha256: source.sha256, line: 2, quote });
  assert.deepEqual([out.physicalPage, out.printedPage, out.flags, out.transfer, out.translationReview],
    [5, 'iii', ['possible-negation-loss'], 'unapproved', 'pending']);
});

test('F1 consolidated 9641: lexical warning is not a translation review or transfer approval', () => {
  const quote = 'Le papier ne glisse pas.';
  const source = held('toy-paper', quote);
  const note = { locator: { line: 1, quote }, physicalPage: 8, printedPage: '4', translation: 'The paper slides.' };
  const flagged = bilingualHandoff(source, note);
  assert.deepEqual([flagged.physicalPage, flagged.printedPage, flagged.flags, flagged.transfer],
    [8, '4', ['possible-negation-loss'], 'unapproved']);
  const negative = bilingualHandoff(source, { ...note, translation: 'The paper does not slide.' });
  assert.deepEqual([negative.flags, negative.translationReview, negative.transfer], [[], 'pending', 'unapproved']);
});

test('F1 original 3846: two paper IDs survive export, conclusion without a locator is pending', () => {
  const source = held('toy-shapes', 'Circle tiles\nWe counted tiles.\nTwo tiles remained.');
  const papers = [{ source, availability: 'full-text', fields: { theme: { line: 1, quote: 'Circle tiles' },
    method: { line: 2, quote: 'We counted tiles.' }, conclusion: { quote: 'Two tiles remained.' } } },
  { source: held('toy-colors', 'One tile was blue.'), availability: 'full-text', fields: { conclusion: { line: 1, quote: 'One tile was blue.' } } }];
  const out = JSON.parse(JSON.stringify(readingLedger(papers)));
  assert.deepEqual(out.map(row => row.sourceId), ['toy-shapes', 'toy-colors']);
  assert.deepEqual(out[0].fields.conclusion, { status: 'pending' });
  assert.equal(out[1].fields.conclusion.locator.quote, 'One tile was blue.');
  assert.deepEqual(readingLedger(papers.toReversed()), out.toReversed());
});

test('F1 consolidated 3846: three held papers, exact observed fields and no inferred assumptions', () => {
  const a = held('toy-folds', 'Paper folds\r\nWe counted creases.');
  const b = held('toy-labels', 'Abstract: We recorded labels.');
  const c = held('toy-pieces', 'Three pieces remained.');
  const out = readingLedger([
    { source: a, availability: 'full-text', fields: { method: { line: 2, quote: 'We counted creases.' } } },
    { source: b, availability: 'abstract-only', fields: { assumptions: { line: 1, quote: b.text } } },
    { source: c, availability: 'full-text', fields: { conclusion: { line: 1, quote: c.text }, assumptions: { line: 1, quote: 'All pieces matched.' } } },
  ]);
  assert.deepEqual(out[0].fields.method, { status: 'located', locator: { sourceId: a.sourceId, version: 'v1', sha256: a.sha256,
    line: 2, quote: 'We counted creases.' } });
  assert.deepEqual(out[2].fields.conclusion.locator, { sourceId: c.sourceId, version: 'v1', sha256: c.sha256, line: 1, quote: c.text });
  assert.deepEqual(out.map(row => row.fields.assumptions), Array(3).fill({ status: 'pending' }));
});

test('F2 original c2b7: dependent claim links two parent passages and a held text exhibit', () => {
  const source = held('toy-bookend', 'Claim 1: A bookend with a felt pad and a curved base.\n' +
    'Claim 2 from 1: The felt pad and curved base carry the upper tab [Fig A].\n\nFig A: [pad]____(base)');
  const chart = patentChart(source, { dependentClaim: '2', elements: ['felt pad', 'curved base', 'upper tab'] });
  assert.deepEqual([chart.parentClaim, chart.parent.line, chart.dependency.line, chart.legalAssessment], ['1', 1, 2, 'not-performed']);
  assert.deepEqual(chart.elements.map(e => [e.element, e.status]), [
    ['felt pad', 'located'], ['curved base', 'located'], ['upper tab', 'unresolved'],
  ]);
  for (const row of chart.elements.slice(0, 2)) {
    for (const [line, loc] of [[1, row.locator], [2, row.dependentLocator]]) {
      assert.equal(loc.sha256, source.sha256);
      assert.equal(loc.line, line);
      assert.equal(loc.quote.slice(loc.start, loc.end), row.element);
    }
  }
  assert.equal(chart.elements[2].locator, null);
  assert.deepEqual(chart.exhibits, [{ figure: 'A', locator: { sourceId: source.sourceId, version: 'v1', sha256: source.sha256,
    line: 4, quote: 'Fig A: [pad]____(base)' } }]);
});

test('F2 consolidated c2b7: two exact elements, missing third and unsupplied exhibit stay unresolved', () => {
  const source = held('toy-case', 'Claim 7: A sleeve with a paper flap and a side fold.\n' +
    'Claim 8 from 7: The paper flap and side fold meet a hinge [Fig B] [Fig C].\nFig B: <flap|fold>');
  const out = patentChart(source, { dependentClaim: '8', elements: ['paper flap', 'side fold', 'hinge'] });
  assert.deepEqual(out.elements.map(x => [x.status, x.locator?.quote.slice(x.locator.start, x.locator.end)]),
    [['located', 'paper flap'], ['located', 'side fold'], ['unresolved', undefined]]);
  assert.deepEqual(out.exhibits.map(x => [x.figure, x.locator?.line ?? null]), [['B', 3], ['C', null]]);
  assert.equal(out.legalAssessment, 'not-performed');
});

test('F2 dfff partial only: preserve Markdown, headings and source marks without commentary', () => {
  const source = held('toy-draft', '# Paper tiles\r\n[Source A]\r\n## Appendix\r\nTile counts.\r\n');
  assert.deepEqual(markdownIntake(source), { schemaVersion: 1, format: 'markdown',
    source: { sourceId: 'toy-draft', version: 'v1', sha256: source.sha256 }, text: source.text });
  assert.throws(() => markdownIntake({ ...source, text: source.text.replace('counts', 'shapes') }), /snapshot/);
});

test('F2 original e970: identical labels are disambiguated by node type with exact edge locators', () => {
  const rows = ['node\titem-aster\titem\tAster', 'node\tstack-aster\tstack\tAster', 'node\tbox\tcontainer\tBox',
    'edge\titem-aster\tinside\tbox', 'edge\tstack-aster\tinside\tbox', 'edge\titem-aster\tbeside\tbox'];
  const source = held('toy-snapshot', rows.join('\n'));
  const out = snapshotEdges(source, { label: 'Aster', nodeType: 'item', allowedEdgeTypes: ['inside'] });
  assert.deepEqual(out, { node: { id: 'item-aster', type: 'item', label: 'Aster' }, edges: [
    { from: 'item-aster', type: 'inside', to: 'box', locator: { sourceId: source.sourceId, version: 'v1', sha256: source.sha256,
      line: 4, quote: rows[3] } },
  ] });
});

test('F2 consolidated e970: second typed identity returns only allowed outgoing edges on the pinned revision', () => {
  const rows = ['node\tpart-birch\tpart\tBirch', 'node\ttray-birch\ttray\tBirch', 'node\tdesk\tarea\tDesk',
    'edge\tpart-birch\ton\tdesk', 'edge\ttray-birch\ton\tdesk', 'edge\tdesk\ton\ttray-birch',
    'edge\ttray-birch\tnear\tdesk', 'edge\ttray-birch\tabove\tdesk'];
  const source = held('toy-snap-b', rows.join('\r\n') + '\r\n');
  const query = { label: 'Birch', nodeType: 'tray', allowedEdgeTypes: ['on', 'above'] };
  const out = snapshotEdges(source, query);
  assert.equal(out.node.id, 'tray-birch');
  assert.deepEqual(out.edges.map(({ from, type, to, locator }) => [from, type, to, locator]), [
    ['tray-birch', 'on', 'desk', { sourceId: source.sourceId, version: 'v1', sha256: source.sha256, line: 5, quote: rows[4] }],
    ['tray-birch', 'above', 'desk', { sourceId: source.sourceId, version: 'v1', sha256: source.sha256, line: 8, quote: rows[7] }],
  ]);
  assert.throws(() => snapshotEdges({ ...source, text: source.text.replace('above', 'below') }, query), /snapshot/);
  assert.throws(() => snapshotEdges(held('toy-ambiguous', source.text + 'node\ttray-other\ttray\tBirch'), query), /typed graph identity/);
});

test('F2 original 19f1: local source archive supplies three locators and one unresolved include', () => {
  const spec = pkg({ 'tile.tex': main('\\input{display.tex}', '\\bibliography{tile-refs.bib}'),
    'display.tex': '% Toy measurements\r\n\\begin{equation}\r\n3 = 3\r\n\\end{equation}\r\n' +
      '\\caption{Folded tile}\r\n\\input{notes}', 'tile-refs.bib': '@misc{tile-note,\n}' });
  const out = inventoryTex({ ...spec, root: 'tile.tex' });
  assert.deepEqual(out.findings, [locator('equation', 'display.tex', 2), locator('caption', 'display.tex', 5, 'Folded tile'),
    locator('bibliography-key', 'tile-refs.bib', 1, 'tile-note')]);
  assert.deepEqual(out.missing, [{ member: 'display.tex', line: 6, target: 'notes.tex' }]);
  assert.equal(out.status, 'incomplete');
});

test('F2 consolidated 19f1: replay the common two-root archive separately', assertConsolidatedTex);
