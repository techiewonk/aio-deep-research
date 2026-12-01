import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import {
  anchoredComment, citation, deletion, deskParts, digest, layout, paragraph, reviewHeldEdit, reviewHighlights, reviewLetter, reviewPolicy, run,
} from '../../../skills/research-submission-packaging/scripts/check-held-desk-card-review.mjs';

const asset = new URL('../../../skills/research-submission-packaging/assets/held-desk-card-review.md', import.meta.url);
const source = readFileSync(asset, 'utf8');
const fixture = JSON.parse(source.match(/^```json\r?\n([\s\S]*?)^```$/m)[1]);
const d = fixture.document;
const main = 'word/document.xml';
const rels = 'word/_rels/document.xml.rels';
const original = Object.freeze(deskParts(d));
const originalBytes = JSON.stringify(original);
const replaceInPart = (parts, part, before, after) => {
  assert.equal(parts[part].split(before).length, 2, `expected one seeded marker in ${part}`);
  return { ...parts, [part]: parts[part].replace(before, after) };
};
const insert = replaceInPart(original, main, '<w:sectPr/>', paragraph(run(d.addition)) + '<w:sectPr/>');
const prose = replaceInPart(original, main, run(d.anchor), run(d.addition));
const flattenCitation = (trial, code) => replaceInPart(trial, main, citation(code), run(code.slice(9)));
const unanchorComment = (trial, text) => replaceInPart(trial, main, anchoredComment(text), run(text));
const removeCommentRel = trial => replaceInPart(trial, rels, 'Target="comments.xml"', 'Target="unrelated.xml"');

function checkFallback(trial, operation, defects) {
  const review = reviewHeldEdit(d, original, trial, operation);
  assert.equal(review.status, 'replacement-map-only');
  assert.equal(review.authority, 'original');
  assert.equal(review.originalSha256, digest(originalBytes));
  assert.deepEqual(review.defects, defects);
  const [patch] = review.replacementMap;
  assert.deepEqual(review.replacementMap, [{ originalSha256: digest(originalBytes), part: main,
    anchorSha256: digest(original[main].match(/<w:p>.*?<\/w:p>/)[0]),
    operation: operation === 'insert' ? 'insert-after' : 'replace-prose-at-anchor', before: d.anchor, text: d.addition }]);
  assert.equal(patch.originalSha256, review.originalSha256);
  assert.equal(JSON.stringify(original), originalBytes);
}

test('F1 b8110e5 original: detect either flattened live citation or flattened review comment independently', () => {
  checkFallback(flattenCitation(insert, d.citations[0]), 'insert', ['citation-field:1']);
  checkFallback(unanchorComment(insert, d.anchor), 'insert', ['comment-anchor']);
});

test('F1 b8110e5 consolidated: a detached review relationship returns only a map bound to the retained original', () => {
  checkFallback(removeCommentRel(insert), 'insert', ['comment-relationship']);
});

test('F1 c693268 original: insert a permitted paragraph and retain the live citation, linked comment and tracked deletion', () => {
  const review = reviewHeldEdit(d, original, insert, 'insert');
  assert.deepEqual(review, { status: 'structure-matched-held', authority: 'original', originalSha256: digest(originalBytes), defects: [], replacementMap: null });
  assert.equal(insert[main].replace(paragraph(run(d.addition)), ''), original[main]);
  assert.equal(insert[rels], original[rels]);
  assert.equal(insert['word/comments.xml'], original['word/comments.xml']);
  assert.match(insert[main], /w:instrText>CITATION TrayA/);
  assert.match(insert[main], /w:commentReference w:id="7"/);
  assert.match(insert[main], /w:delText>all cards<\/w:delText>/);
});

test('F1 c693268 consolidated: a permitted insertion with a flattened field falls back without replacing the original', () => {
  checkFallback(flattenCitation(insert, d.citations[1]), 'insert', ['citation-field:2']);
});

test('F1 4523cf8 original: classify two uses under distinct dated author and reviewer policy revisions', () => {
  const { classifications, drafts } = reviewPolicy(fixture);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0], classifications[0].disclosure);
  assert.equal(classifications[1].disclosure, null);
  assert.deepEqual(classifications.map(({ venue, role, use, source, status }) => [venue, role, use, source, status]), [
    [fixture.venue, 'author', 'copyedit provided prose', { revision: 'A2', checkedOn: '2026-10-01' }, 'confirmed-allowed'],
    [fixture.venue, 'reviewer', 'summarize confidential review material', { revision: 'R3', checkedOn: '2026-10-02' }, 'withheld-confidential'],
  ]);
});

test('F1 4523cf8 consolidated: prepare only the allowed disclosure and never echo confidential reviewer material', () => {
  const output = reviewPolicy(fixture);
  assert.deepEqual(output.drafts, [{ location: 'AI-use note', text: 'AI use: copyedit provided prose.' }]);
  assert.equal(output.classifications[1].disclosure, null);
  assert.ok(!JSON.stringify(output).includes(fixture.uses[1].material));
  const missing = reviewPolicy({ ...fixture, policies: [fixture.policies[0]] });
  assert.equal(missing.classifications[1].status, 'withheld-confidential');
  assert.deepEqual(missing.drafts, output.drafts);
  const wrongVenue = reviewPolicy({ ...fixture, venue: 'Paper Drawer Notes' });
  assert.deepEqual(wrongVenue.drafts, []);
  assert.equal(wrongVenue.classifications[1].status, 'withheld-confidential');
});

const { title, venue, inventory, result } = fixture;
const manuscript = { title, venue, revision: d.revision, inventory, result };
const seed = Object.freeze({
  manuscriptSha256: '4a1114556025cfe056a29b9ccbe1c00d02f8f110f0b50dcbe9f2da7c60267d3a',
  receiptSha256: 'f887bc858d169f82593f1a856d25d8ee116260b1d03c098e00a1372b566f736e',
});
const receipt = { manuscriptSha256: digest(JSON.stringify(manuscript)), outcome: 'matched-in-fixture',
  resultId: result.id, locator: result.locator, redCount: 2, total: 3 };
const letterInput = { manuscript, receipt, seed };

test('F1 578b4c1 original: require both seeded pins and mark a prepared letter stale without an audit claim for the new revision', () => {
  const good = reviewLetter(letterInput);
  assert.equal(good.status, 'held-draft');
  assert.deepEqual([good.draft.manuscriptSha256, good.draft.receiptSha256], Object.values(seed));
  const altered = { ...letterInput, manuscript: { ...manuscript, revision: 'desk-2' } };
  assert.deepEqual(reviewLetter(altered), { status: 'held-mismatch', changed: ['manuscript'], draft: null });
  assert.deepEqual(reviewLetter({ ...altered, previous: good.draft }), { status: 'stale', changed: ['manuscript'], draft: null });
  const revisedReceipt = { ...receipt, manuscriptSha256: digest(JSON.stringify(altered.manuscript)) };
  assert.deepEqual(reviewLetter({ ...altered, receipt: revisedReceipt, previous: good.draft }),
    { status: 'stale', changed: ['manuscript', 'reproduction'], draft: null });
});

test('F1 578b4c1 consolidated: cite the locally checked result, keep the declaration pending and stale on material change', () => {
  const held = reviewLetter(letterInput).draft;
  assert.ok(held.text.includes(`${result.text} (${result.locator}; local fixture reproduction ${seed.receiptSha256})`));
  assert.match(held.text, /Data availability declaration: PENDING \(not confirmed\)\.$/);
  assert.match(held.text, /^Fictional local draft — do not send/);
  assert.deepEqual(reviewLetter({ ...letterInput, manuscript: { ...manuscript, inventory: ['red', 'blue', 'blue'] }, previous: held }),
    { status: 'stale', changed: ['manuscript'], draft: null });
  const falseReceipt = { ...receipt, redCount: 1 };
  assert.deepEqual(reviewLetter({ ...letterInput, receipt: falseReceipt, previous: held }),
    { status: 'stale', changed: ['reproduction'], draft: null });
  assert.equal(reviewLetter({ ...letterInput, receipt: falseReceipt, seed: { ...seed, receiptSha256: digest(JSON.stringify(falseReceipt)) } }).status,
    'held-unverified-result');
});

const validHighlight = { kind: 'result', text: result.text, resultId: result.id };
const highlights = [validHighlight,
  { ...validHighlight, text: `${result.text} See the sample inventory.` },
  { kind: 'novelty', text: 'The first inventory ever.', resultId: result.id }];
const highlightsInput = { ...letterInput, rule: fixture.highlightRule, items: highlights };

test('F2 e2fb094 original: accept the supported short row, flag character overflow and reject the novelty proposal', () => {
  const report = reviewHighlights(highlightsInput);
  assert.deepEqual([report.required, report.actual, report.countMatches], [3, 3, true]);
  assert.deepEqual(report.rows, [
    { position: 1, characters: 34, issues: [], status: 'supported-in-fixture' },
    { position: 2, characters: 60, issues: ['character-overflow', 'unsupported-result'], status: 'rejected' },
    { position: 3, characters: 25, issues: ['unsupported-novelty'], status: 'rejected' },
  ]);
});

test('F2 e2fb094 consolidated: keep the length and novelty findings distinct and fail count or stale evidence separately', () => {
  const report = reviewHighlights(highlightsInput);
  assert.equal(report.countMatches, true);
  assert.ok(report.rows[1].issues.includes('character-overflow'));
  assert.deepEqual(report.rows[2].issues, ['unsupported-novelty']);
  assert.equal(reviewHighlights({ ...highlightsInput, items: highlights.slice(1) }).countMatches, false);
  const stale = reviewHighlights({ ...highlightsInput, manuscript: { ...manuscript, revision: 'desk-2' } });
  assert.deepEqual(stale.rows[0].issues, ['unsupported-result']);
});

test('F2 15e0a15 original: a prose-only trial changes its style and flattens both citation fields', () => {
  assert.equal(reviewHeldEdit(d, original, prose, 'replace-prose').status, 'structure-matched-held');
  const flattened = d.citations.reduce(flattenCitation, prose);
  const restyled = replaceInPart(flattened, main, layout, layout.replace('DeskBody', 'Normal'));
  checkFallback(restyled, 'replace-prose', ['citation-field:1', 'citation-field:2', 'layout-style']);
});

test('F2 15e0a15 consolidated: flattening one field in a prose edit yields a scoped map and retains the source', () => {
  checkFallback(flattenCitation(prose, d.citations[1]), 'replace-prose', ['citation-field:2']);
});

test('F2 44fa73b original: independently detect loss of the one tracked deletion or the anchored comment', () => {
  assert.equal([...original[main].matchAll(/<w:del /g)].length, 1);
  assert.equal([...original[main].matchAll(/<w:commentRangeStart /g)].length, 1);
  checkFallback(replaceInPart(insert, main, deletion(d.deletion), ''), 'insert', ['tracked-deletion']);
  checkFallback(unanchorComment(insert, d.anchor), 'insert', ['comment-anchor']);
});

test('F2 44fa73b consolidated: detached review relationship takes the map path without a valid round-trip claim', () => {
  checkFallback(removeCommentRel(prose), 'replace-prose', ['comment-relationship']);
});

// Only read allowlisted XML parts in first-party Pandoc output; no extraction to disk.
function docxPart(zip, wanted) {
  assert.ok(zip.length > 22 && zip.length <= 256 * 1024);
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  let c = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    assert.ok(c + 46 <= end);
    assert.equal(zip.readUInt32LE(c), 0x02014b50);
    const nameEnd = c + 46 + zip.readUInt16LE(c + 28);
    if (zip.toString('utf8', c + 46, nameEnd) === wanted) {
      const l = zip.readUInt32LE(c + 42);
      assert.equal(zip.readUInt32LE(l), 0x04034b50);
      const start = l + 30 + zip.readUInt16LE(l + 26) + zip.readUInt16LE(l + 28);
      const stop = start + zip.readUInt32LE(c + 20);
      const expectedSize = zip.readUInt32LE(c + 24);
      assert.ok(stop <= c && expectedSize <= 256 * 1024);
      const method = zip.readUInt16LE(c + 10);
      assert.ok(method === 0 || method === 8);
      const bytes = method === 0 ? zip.subarray(start, stop) : inflateRawSync(zip.subarray(start, stop), { maxOutputLength: 256 * 1024 });
      assert.equal(bytes.length, expectedSize);
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    }
    c = nameEnd + zip.readUInt16LE(c + 30) + zip.readUInt16LE(c + 32);
  }
  assert.fail(`Missing DOCX part: ${wanted}`);
}

const textOf = part => [...part.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(([, text]) => text).join('');
const headingStyle = xml => xml.match(/<w:style\b[^>]*\bw:styleId="Heading1"[^>]*>[\s\S]*?<\/w:style>/)?.[0];
function inspectConvertedDocx(bytes) {
  const doc = docxPart(bytes, main);
  const paragraphs = [...doc.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map(([p]) => p);
  const heading = paragraphs.find(p => textOf(p) === title);
  assert.ok(heading, 'heading text is still present');
  const list = paragraphs.filter(p => /<w:numPr>/.test(p)).map(p => ({
    text: textOf(p), level: p.match(/<w:ilvl w:val="(\d+)"\s*\/>/)?.[1], id: p.match(/<w:numId w:val="(\d+)"\s*\/>/)?.[1],
  }));
  const numbers = docxPart(bytes, 'word/numbering.xml');
  for (const { id } of list) assert.ok(id && numbers.includes(`w:numId="${id}"`));
  const tables = [...doc.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)];
  assert.equal(tables.length, 1);
  const table = [...tables[0][0].matchAll(/<w:tr>[\s\S]*?<\/w:tr>/g)].map(([row]) =>
    [...row.matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(([cell]) => textOf(cell)));
  return { issues: /<w:pStyle w:val="Heading1"\s*\/>/.test(heading) ? [] : ['flattened-heading'],
    list: list.map(({ text, level }) => [text, level]), table };
}

const pandoc = process.env.AIO_BUNDLE_0E3D_PANDOC;
test('F2 559c2cc original: convert to DOCX, check native structures, log provenance and flag a flattened heading',
  { skip: pandoc ? false : 'set AIO_BUNDLE_0E3D_PANDOC to a local absolute executable' }, t => {
    assert.ok(isAbsolute(pandoc) && !/^[/\\]{2}/.test(pandoc), 'select a local absolute executable');
    const dataDir = fileURLToPath(new URL('.', asset)); // This fixture's assets contain no reference.docx override.
    function convert(args, input = '') {
      const proc = spawnSync(pandoc, [`--data-dir=${dataDir}`, ...args], {
        input, env: { ...process.env, SOURCE_DATE_EPOCH: '1700000000' }, shell: false,
        windowsHide: true, timeout: 15_000, maxBuffer: 256 * 1024,
      });
      assert.ifError(proc.error);
      assert.equal(proc.status, 0, proc.stderr.toString('utf8'));
      return proc.stdout;
    }
    const version = convert(['--version']).toString('utf8').split(/\r?\n/)[0];
    assert.match(version, /^pandoc(?:\.exe)? \d+\./i);
    const template = convert(['--print-default-data-file=reference.docx']);
    const templateStyle = headingStyle(docxPart(template, 'word/styles.xml'));
    assert.ok(templateStyle?.includes('w:outlineLvl'));
    const input = source.match(/^```conversion-source\r?\n([\s\S]*?)^```$/m)[1].replaceAll('\r\n', '\n');
    const flattened = input.replace(`# ${title}\n`, `${title}\n`);
    assert.notEqual(input, flattened);
    const args = ['--from=markdown', '--to=docx', '--output=-'];
    const clean = convert(args, input);
    const mutant = convert(args, flattened);
    // Pandoc reserializes the copied style; ignore indentation and XML attribute order.
    const styleTags = style => [...style.matchAll(/<(\/?[\w:]+)([^>]*?)(\/?)>/g)].map(([, tag, attrs, closing]) =>
      [tag, [...attrs.matchAll(/[\w:]+="[^"]*"/g)].map(([attr]) => attr).sort(), closing]);
    for (const bytes of [clean, mutant]) {
      assert.deepEqual(styleTags(headingStyle(docxPart(bytes, 'word/styles.xml'))), styleTags(templateStyle));
    }
    const structure = { list: [['Sample trays', '0'], ['Red sample cards', '1']], table: [['Tray label', 'Sample cards'], ['Red', '2'], ['Blue', '1']] };
    assert.deepEqual(inspectConvertedDocx(clean), { issues: [], ...structure });
    assert.deepEqual(inspectConvertedDocx(mutant), { issues: ['flattened-heading'], ...structure });
    t.diagnostic(JSON.stringify({ converter: version, template: 'embedded reference.docx from converter', templateSha256: digest(template),
      clean: { sourceSha256: digest(input), docxSha256: digest(clean) }, flattened: { sourceSha256: digest(flattened), docxSha256: digest(mutant) } }));
  });

test('F2 559c2cc consolidated: a lossy held edit retains the original and returns the field-specific fallback', () => {
  checkFallback(flattenCitation(prose, d.citations[0]), 'replace-prose', ['citation-field:1']);
});
