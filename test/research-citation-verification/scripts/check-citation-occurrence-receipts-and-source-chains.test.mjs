import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { citationWorklist, createCitationReceipt, checkCitationReceipt, reviewSourceChain, diffCitationAttachments } from
  '../../../skills/research-citation-verification/scripts/check-citation-occurrence-receipts-and-source-chains.mjs';

const bytes = value => Buffer.from(value, 'utf8');
const sha = value => createHash('sha256').update(value).digest('hex');
const bib = bytes('@misc{tiles,title={Fictional tile note}}\r\n');
const changedBib = bytes('@misc{tiles,title={Revised fictional tile note}}\r\n');
const passage = 'The north shelf holds blue tiles.';
const source = bytes(passage);
const held = new Map([['tiles', source]]);
const support = id => ({ id, outcome: 'supported', passage, offset: 0 });
const noPassage = id => ({ id, outcome: 'no-supporting-passage', reason: 'The note does not cover the south shelf.' });
const unavailable = id => ({ id, outcome: 'inaccessible', reason: 'Fixture supplies no local copy.' });
const pair = bytes(`North shelf holds blue tiles [@tiles].\r\nCaption: South shelf holds blue tiles [@tiles].\r\n`);
const editCaption = draft => bytes(draft.toString().replace('Caption: South', 'Caption: West'));
const ids = (draft, bibliography = bib) => citationWorklist(draft, bibliography).occurrences.map(row => row.id);

function distinctVerdicts() {
  const [prose, caption] = ids(pair);
  return [support(prose), noPassage(caption)];
}

function assertConsolidated() {
  const receipt = createCitationReceipt(pair, bib, held, distinctVerdicts());
  const report = checkCitationReceipt(pair, bib, held, receipt);
  assert.deepEqual(report.semantic.map(({ context, reference, outcome }) => [context, reference, outcome]), [
    ['prose', 'tiles', 'supported'], ['caption', 'tiles', 'no-supporting-passage'],
  ]);
  assert.equal(report.coverageComplete, true);
  for (const [draft, bibliography, stale] of [[editCaption(pair), bib, 'draft'], [pair, changedBib, 'bibliography']]) {
    const checked = checkCitationReceipt(draft, bibliography, held, receipt);
    assert.deepEqual(checked.staleInputs, [stale]);
    assert.deepEqual(checked.semantic, []);
    assert.equal(checked.submissionReviewBlocked, true);
  }
}

test('F1 original 7a667bd: all three contexts, exact byte pins, caption-only stale replay', () => {
  const draft = Buffer.concat([pair, bytes('North display note [@tiles].\r\n')]);
  const found = citationWorklist(draft, bib).occurrences;
  assert.deepEqual(found.map(({ line, column, context, reference }) => [line, column, context, reference]), [
    [1, 30, 'prose', 'tiles'], [2, 39, 'caption', 'tiles'], [3, 20, 'prose', 'tiles'],
  ]);
  const receipt = createCitationReceipt(draft, bib, held, [support(found[0].id), noPassage(found[1].id), support(found[2].id)]);
  assert.deepEqual([receipt.draftSha256, receipt.bibliographySha256], [sha(draft), sha(bib)]);
  assert.deepEqual(receipt.entries.map(row => row.sourceSha256), [sha(source), sha(source), sha(source)]);
  const fresh = checkCitationReceipt(draft, bib, held, receipt);
  assert.equal(fresh.coverageComplete, true);
  assert.deepEqual(fresh.semantic.map(row => row.id), found.map(row => row.id));
  const replay = checkCitationReceipt(editCaption(draft), bib, held, receipt);
  assert.deepEqual(replay.staleInputs, ['draft']);
  assert.equal(replay.coverageComplete, false);
});

test('F1 original a12ddba: three distinct link outcomes and fourth missing verdict', () => {
  const links = ['a', 'b', 'c', 'd'].map(letter => `https://tiles.invalid/${letter}`);
  const lines = links.map((url, index) => `Shelf note ${index + 1} [source](${url})\n`);
  const three = bytes(lines.slice(0, 3).join(''));
  const four = bytes(lines.join(''));
  const noBib = bytes('');
  const sources = new Map([[links[0], source], [links[1], bytes('An unrelated sticker note.')]]);
  const [a, b, c, d] = ids(four, noBib);
  const verdicts = [support(a), noPassage(b), unavailable(c)];
  const check = draft => checkCitationReceipt(draft, noBib, sources, createCitationReceipt(draft, noBib, sources, verdicts));
  const done = check(three);
  assert.deepEqual(done.semantic.map(({ kind, reference, outcome, sourceSha256 }) => [kind, reference, outcome, sourceSha256]), [
    ['link', links[0], 'supported', sha(source)],
    ['link', links[1], 'no-supporting-passage', sha(sources.get(links[1]))],
    ['link', links[2], 'inaccessible', null],
  ]);
  assert.equal(done.coverageComplete, true);
  assert.equal(done.submissionReviewBlocked, true);
  const incomplete = check(four);
  assert.deepEqual(incomplete.missing, [d]);
  assert.equal(incomplete.coverageComplete, false);
});

test('F1 original c2674d6: mixed support blocks the gate, as does either exact byte edit', () => {
  const receipt = createCitationReceipt(pair, bib, held, distinctVerdicts());
  const fresh = checkCitationReceipt(pair, bib, held, receipt);
  assert.deepEqual(fresh.semantic.map(row => [row.reference, row.outcome]), [
    ['tiles', 'supported'], ['tiles', 'no-supporting-passage'],
  ]);
  assert.deepEqual([receipt.draftSha256, receipt.bibliographySha256], [sha(pair), sha(bib)]);
  assert.equal(fresh.coverageComplete, true);
  assert.equal(fresh.submissionReviewBlocked, true);
  for (const [draft, bibliography, stale] of [[bytes(pair.toString().replaceAll('\r\n', '\n')), bib, 'draft'],
    [pair, bytes(bib.toString().trimEnd() + '\n'), 'bibliography']]) {
    const replay = checkCitationReceipt(draft, bibliography, held, receipt);
    assert.deepEqual(replay.staleInputs, [stale]);
    assert.equal(replay.submissionReviewBlocked, true);
  }
});

test('F1 consolidated S-30003522d77028d9: prose/caption differ; caption and bibliography each stale', assertConsolidated);

test('F1 separates unheld-reference structure from recorded outcome and rejects malformed verdict evidence', () => {
  const draft = bytes('Unknown [@unheld]. Broken [@tiles;@unheld].\n');
  const [id] = ids(draft);
  const receipt = createCitationReceipt(draft, bib, held, [unavailable(id)]);
  const audit = checkCitationReceipt(draft, bib, held, receipt);
  assert.deepEqual(audit.structural.map(row => row.code), ['unheld-reference', 'unsupported-marker']);
  assert.deepEqual(audit.semantic.map(row => row.outcome), ['inaccessible']);
  assert.equal(audit.coverageComplete, false);
  assert.throws(() => createCitationReceipt(pair, bib, held, [{ ...distinctVerdicts()[0], offset: 1 }]), /declared offset/);
  const duplicate = createCitationReceipt(pair, bib, held, distinctVerdicts());
  duplicate.entries.push(duplicate.entries[0]);
  assert.deepEqual(checkCitationReceipt(pair, bib, held, duplicate).staleInputs, ['receipt']);
});

const scope = 'only in the north workshop';
const stage = (passage, populationLimit) => ({ bytes: bytes(`Fixture\n${passage}\n`), passage, offset: 8, populationLimit });
const primary = stage(`Blue tiles were counted ${scope}.`, scope);
const secondary = stage(`The count applies ${scope}.`, scope);
const retelling = stage('The count applies in every workshop.', null);

test('F2 original 6a02b13: pin each held passage and locate the secondary-to-draft loss', () => {
  const report = reviewSourceChain({ primary, secondary, draft: retelling });
  assert.equal(report.primaryBasis, 'held');
  assert.deepEqual(report.stages.map(row => [row.id, row.offset, row.sha256]), [
    ['primary', 8, sha(primary.bytes)], ['secondary', 8, sha(secondary.bytes)], ['draft', 8, sha(retelling.bytes)],
  ]);
  assert.deepEqual(report.hops, [
    { from: 'primary', to: 'secondary', result: 'literal-limit-retained', populationLimit: scope },
    { from: 'secondary', to: 'draft', result: 'literal-limit-missing', populationLimit: scope },
  ]);
  const missing = reviewSourceChain({ secondary, draft: retelling });
  assert.equal(missing.primaryBasis, 'unavailable');
  assert.deepEqual(missing.stages[0], { id: 'primary', status: 'unavailable', sha256: null });
  assert.equal(missing.hops[0].result, 'not-assessable');
  assert.deepEqual(missing.hops[1], report.hops[1]);
});

test('F2 consolidated S-08fd9096aa0e15df: detect a first-hop limit loss; no primary inference from a held retelling', () => {
  const report = reviewSourceChain({ primary, secondary: retelling, draft: retelling });
  assert.deepEqual(report.hops.filter(row => row.result === 'literal-limit-missing').map(row => [row.from, row.to]), [
    ['primary', 'secondary'],
  ]);
  assert.equal(reviewSourceChain({ secondary: retelling, draft: retelling }).primaryBasis, 'unavailable');
  assert.throws(() => reviewSourceChain({ primary: { ...primary, bytes: retelling.bytes }, secondary, draft: retelling }), /primary: passage/);
});

const before = bytes('# Tile ledger\r\n## Shelves\r\n### North\r\nTile note [@tiles].\r\n### South\r\nTile note.\r\n');
const after = bytes('# Tile ledger\r\n## Shelves\r\n### North\r\nTile note.\r\n### South\r\nTile note [@tiles].\r\n');

test('F2 original 9a52c53: equal totals preserve both H3 locators and original draft bytes', () => {
  const originals = [Buffer.from(before), Buffer.from(after), Buffer.from(bib)];
  const report = diffCitationAttachments(before, after, bib);
  assert.deepEqual(report.changes, [{ reference: 'tiles', beforeCount: 1, afterCount: 1,
    removed: [{ path: ['Tile ledger', 'Shelves', 'North'], headingLine: 3, occurrences: ['4:11'], count: 1 }],
    added: [{ path: ['Tile ledger', 'Shelves', 'South'], headingLine: 5, occurrences: ['6:11'], count: 1 }],
  }]);
  assert.deepEqual([before, after, bib], originals);
});

test('F2 consolidated S-0eba010b1264e893: unchanged counts but bilateral movement; line drift alone is not movement', () => {
  const report = diffCitationAttachments(after, before, bib);
  assert.deepEqual([report.beforeSha256, report.afterSha256, report.bibliographySha256], [sha(after), sha(before), sha(bib)]);
  const [moved] = report.changes;
  assert.equal(moved.beforeCount, moved.afterCount);
  assert.deepEqual([moved.removed[0].path.at(-1), moved.added[0].path.at(-1)], ['South', 'North']);
  const shifted = Buffer.concat([bytes('\r\n'), after]);
  assert.deepEqual(diffCitationAttachments(after, shifted, bib).changes, []);
  assert.throws(() => diffCitationAttachments(before, Buffer.concat([after, bytes('### South\r\n')]), bib), /duplicate H3/);
});

test('F2 original 0597e5a: missing caption verdict blocks the receipt; changed BibTeX invalidates the full ledger', () => {
  const draft = bytes('Tile note [@tiles].\nCaption: Tile note [@tiles].\n');
  const [prose, caption] = ids(draft);
  const partial = createCitationReceipt(draft, bib, held, [support(prose)]);
  const omitted = checkCitationReceipt(draft, bib, held, partial);
  assert.deepEqual(omitted.missing, [caption]);
  assert.equal(omitted.submissionReviewBlocked, true);
  const full = createCitationReceipt(draft, bib, held, [support(prose), support(caption)]);
  assert.equal(checkCitationReceipt(draft, bib, held, full).submissionReviewBlocked, false);
  assert.deepEqual(checkCitationReceipt(draft, changedBib, held, full).staleInputs, ['bibliography']);
});

test('F2 original 6cc8a3e: inaccessible, literal quote match and inapplicable stay separate; source-only change stales', () => {
  const draft = bytes(`Missing note [@missing].\nQuote: "${passage}" [@tiles].\nCatalog-only credit [@catalog].\n`);
  const bibliography = Buffer.concat([bib, bytes('@misc{missing,title={Missing note}}\n@misc{catalog,title={Shelf catalog}}\n')]);
  const sources = new Map([...held, ['catalog', bytes('Shelving catalog')]]);
  const [missing, quoted, catalog] = ids(draft, bibliography);
  const verdicts = [unavailable(missing), { ...support(quoted), outcome: 'quote-match' },
    { id: catalog, outcome: 'not-applicable', reason: 'Credit does not accompany a factual claim.' }];
  const receipt = createCitationReceipt(draft, bibliography, sources, verdicts);
  const checked = checkCitationReceipt(draft, bibliography, sources, receipt);
  assert.equal(checked.coverageComplete, true);
  assert.deepEqual(checked.semantic.map(row => [row.outcome, row.sourceSha256]), [
    ['inaccessible', null], ['quote-match', sha(source)], ['not-applicable', sha(sources.get('catalog'))],
  ]);
  const editedSources = new Map([...sources, ['tiles', Buffer.concat([source, bytes('\n')])]]);
  const stale = checkCitationReceipt(draft, bibliography, editedSources, receipt);
  assert.deepEqual(stale.staleInputs, ['source:tiles']);
  assert.equal(stale.submissionReviewBlocked, true);
  assert.throws(() => createCitationReceipt(bytes(draft.toString().replaceAll('"', '')), bibliography, sources,
    [{ ...verdicts[1], id: ids(bytes(draft.toString().replaceAll('"', '')), bibliography)[1] }]), /not quoted/);
});

test('F2 consolidated S-30003522d77028d9: prose/caption differ; caption and bibliography each stale', assertConsolidated);
