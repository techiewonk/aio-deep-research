import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  auditStaticCitations, importIdentityDecision, reviewRecordedRepair,
} from '../../skills/research-citation-verification/scripts/check-static-revision-citation-review.mjs';
import {
  createCitationReceipt, checkCitationReceipt,
} from '../../skills/research-citation-verification/scripts/check-citation-occurrence-receipts-and-source-chains.mjs';

const bytes = value => Buffer.from(value, 'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const bibliography = bytes('@misc{stable, title={Shelf note}}\n@misc{unused, title={Old inventory}}\n@misc{lookup, title={Shelf index}}\n');
const changedBib = bytes(bibliography.toString().replace('Shelf note', 'Shelf notes'));
const tex = bytes('Shelf note \\cite{stable, missing}.\n\\caption{Shelf display \\cite{stable}.}\nThe display has five labels.\nShelf index \\cite{lookup}.\n');
const markdown = bytes('Shelf note [@stable].\nCaption: Shelf display [@stable].\nThe display has five labels.\nShelf index [@lookup].\n');
const heldPassage = 'The card lists two labels.';
const held = bytes(`Inventory note. ${heldPassage}\n`);
const offset = 'Inventory note. '.length;
const sources = new Map([['stable', held], ['lookup', bytes('The index lists the shelf.\n')]]);
const pairs = [1, 2, 3, 4].map(line => ({ markdownLine: line, texLine: line }));

test('static TeX locates both keys and leaves old repair approval stale on the changed draft', () => {
  const audit = auditStaticCitations({ tex, bibliography });
  assert.deepEqual(audit.occurrences.filter(row => row.line === 1), [
    { id: '1:18', line: 1, column: 18, reference: 'stable', context: 'prose' },
    { id: '1:26', line: 1, column: 26, reference: 'missing', context: 'prose' },
  ]);
  const finding = { code: 'missing-key', id: '1:26', reference: 'missing' };
  assert.deepEqual(audit.structural, [finding, { code: 'orphan-entry', id: 'bib:unused', reference: 'unused' }]);
  const approval = { draftSha256: digest(tex), bibliographySha256: digest(bibliography), finding, recordId: 'repair-record-a' };
  const reviewed = reviewRecordedRepair({ tex, bibliography, approval });
  assert.equal(reviewed.status, 'recorded-for-current-revision');
  assert.deepEqual(reviewed.structural, audit.structural);
  const changedTex = bytes(tex.toString().replace('Shelf display', 'Display shelf'));
  assert.deepEqual(reviewRecordedRepair({ tex: changedTex, bibliography, approval }), {
    status: 'recheck-required', structural: audit.structural,
  });
  assert.equal(reviewRecordedRepair({ tex, bibliography: changedBib, approval }).status, 'recheck-required');
  assert.throws(() => auditStaticCitations({ tex: bytes('Shelf \\cite[p. 2]{stable}.'), bibliography }), /Unsupported TeX/);
});

test('held text requires distinct verdicts for prose and caption and pins both input revisions', () => {
  const prose = { id: '1:12', outcome: 'supported', passage: heldPassage, offset };
  const caption = { id: '2:24', outcome: 'no-supporting-passage', reason: 'The note does not describe the display.' };
  const index = { id: '4:13', outcome: 'supported', passage: 'The index lists the shelf.', offset: 0 };
  const partial = createCitationReceipt(markdown, bibliography, sources, [prose, index]);
  const missing = checkCitationReceipt(markdown, bibliography, sources, partial);
  assert.deepEqual(missing.missing, [caption.id]);
  assert.equal(missing.coverageComplete, false);
  const receipt = createCitationReceipt(markdown, bibliography, sources, [prose, caption, index]);
  const current = checkCitationReceipt(markdown, bibliography, sources, receipt);
  assert.equal(current.coverageComplete, true);
  assert.equal(current.submissionReviewBlocked, true);
  assert.deepEqual(current.semantic.filter(row => row.reference === 'stable').map(row => [row.context, row.outcome]), [
    ['prose', 'supported'], ['caption', 'no-supporting-passage'],
  ]);
  const editedCaption = bytes(markdown.toString().replace('Shelf display', 'Shelf layout'));
  const staleDraft = checkCitationReceipt(editedCaption, bibliography, sources, receipt);
  const staleBib = checkCitationReceipt(markdown, changedBib, sources, receipt);
  assert.deepEqual(staleDraft.staleInputs, ['draft']);
  assert.deepEqual(staleBib.staleInputs, ['bibliography']);
  assert.deepEqual(staleDraft.semantic, []);
  assert.deepEqual(staleBib.semantic, []);
});

test('compare declared Markdown/TeX lines separately from the pinned uncited assertion', () => {
  const relocated = bytes(markdown.toString().replace('Shelf note [@stable].\n', 'Shelf note.\n').replace('Shelf index [@lookup].', 'Shelf index [@lookup] [@stable].'));
  const sentence = 'The display has five labels.';
  const claimReview = { draftSha256: digest(relocated), rows: [{ line: 3, sentence }] };
  const audit = auditStaticCitations({ tex, bibliography, markdown: relocated, pairs, claimReview });
  assert.equal(audit.comparedLinePairs, 4);
  assert.deepEqual(audit.structural.map(row => row.code), ['missing-key', 'orphan-entry']);
  assert.deepEqual(audit.markdownStructural, [
    { code: 'markdown-tex-mismatch', markdownLine: 1, texLine: 1, markdownKeys: [], texKeys: ['missing', 'stable'] },
    { code: 'markdown-tex-mismatch', markdownLine: 4, texLine: 4, markdownKeys: ['lookup', 'stable'], texKeys: ['lookup'] },
  ]);
  assert.deepEqual(audit.semantic, [{ code: 'recorded-uncited-factual-sentence', line: 3, sentence }]);
  assert.throws(() => auditStaticCitations({ tex, bibliography, markdown, pairs, claimReview }), /Stale/);
  const suggested = bytes(relocated.toString().replace(sentence, `${heldPassage} [@stable]`));
  const proposed = { id: `3:${heldPassage.length + 2}`, outcome: 'supported', passage: heldPassage, offset };
  const receipt = createCitationReceipt(suggested, bibliography, sources, [proposed]);
  const checked = checkCitationReceipt(suggested, bibliography, sources, receipt);
  assert.equal(checked.coverageComplete, false); // This local proposal does not clear other occurrences.
  assert.deepEqual(checked.semantic.map(row => [row.passage, row.offset, row.sourceSha256]), [[heldPassage, offset, digest(held)]]);
  assert.equal(checkCitationReceipt(suggested, bibliography, new Map(sources).set('stable', bytes('Different note.')), receipt).semantic.length, 0);
});

test('import one later identity decision without altering the bibliography or other rows', () => {
  const before = Buffer.from(bibliography);
  const bibliographySha256 = digest(before);
  const sidecar = { bibliographySha256, rows: [
    { key: 'stable', status: 'checked' },
    { key: 'unused', status: 'ambiguous' },
    { key: 'lookup', status: 'offline' },
  ] };
  const decision = { bibliographySha256, key: 'lookup', from: 'offline', to: 'checked', recordId: 'identity-record-b' };
  const result = importIdentityDecision({ bibliography, sidecar, decision });
  assert.deepEqual(result.rows, [...sidecar.rows.slice(0, 2), { key: 'lookup', status: 'checked', decisionRecordId: 'identity-record-b' }]);
  assert.equal(sidecar.rows[2].status, 'offline');
  assert.equal(result.bibliographySha256, digest(bibliography));
  assert.deepEqual(bibliography, before);
  assert.throws(() => importIdentityDecision({ bibliography: changedBib, sidecar, decision }), /Stale/);
  assert.throws(() => importIdentityDecision({ bibliography, sidecar: result, decision }), /prior state/);
});
