import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { auditStaticCitations } from '../../skills/research-citation-verification/scripts/check-static-revision-citation-review.mjs';
import { checkCitationReceipt, createCitationReceipt } from '../../skills/research-citation-verification/scripts/check-citation-occurrence-receipts-and-source-chains.mjs';

const bytes = text => Buffer.from(text, 'utf8');
const draft = (...lines) => bytes(`${lines.join('\n')}\n`);
const digest = buffer => createHash('sha256').update(buffer).digest('hex');
const annotate = (markdown, sentence) => ({ draftSha256: digest(markdown), rows: [{ line: 1, sentence }] });
const pairs = [1, 2, 3].map(line => ({ markdownLine: line, texLine: line }));
// This TeX-only appendix line is inventoried but has no Markdown counterpart.
const appendix = 'Appendix note \\cite{unlisted}.';
const structuralControls = [
  { code: 'missing-key', id: '4:21', reference: 'unlisted' },
  { code: 'orphan-entry', id: 'bib:retired', reference: 'retired' },
];

test('moving a Markdown citation creates two structural mismatches and one annotated citation loss', () => {
  const bibliography = draft('@misc{ledger, title={Tray ledger}}', '@misc{retired, title={Old inventory}}');
  const claim = 'The blue tray held six counters';
  const recipient = 'The tray was moved';
  const unannotated = 'The red tray held two counters.';
  const cited = `${claim} [@ledger].`;
  const uncited = `${claim}.`;
  const tex = draft(`${claim} \\cite{ledger}.`, `${recipient}.`, unannotated, appendix);
  const before = draft(cited, `${recipient}.`, unannotated);
  const after = draft(uncited, `${recipient} [@ledger].`, unannotated);
  const baseline = auditStaticCitations({ tex, bibliography, markdown: before, pairs, claimReview: annotate(before, cited) });
  assert.equal(baseline.markdownSha256, digest(before));
  assert.equal(baseline.comparedLinePairs, 3);
  assert.equal(baseline.annotatedSentenceCount, 1);
  assert.deepEqual(baseline.occurrences.filter(row => row.line === 1).map(row => row.reference), ['ledger']);
  assert.deepEqual(baseline.structural, structuralControls);
  assert.deepEqual(baseline.markdownStructural, []);
  assert.deepEqual(baseline.semantic, []);

  const review = auditStaticCitations({ tex, bibliography, markdown: after, pairs, claimReview: annotate(after, uncited) });
  assert.equal(review.markdownSha256, digest(after));
  assert.notEqual(review.markdownSha256, baseline.markdownSha256);
  assert.equal(review.comparedLinePairs, 3);
  assert.equal(review.annotatedSentenceCount, 1);
  assert.deepEqual(review.structural, structuralControls);
  assert.deepEqual(review.markdownStructural, [
    { code: 'markdown-tex-mismatch', markdownLine: 1, texLine: 1, markdownKeys: [], texKeys: ['ledger'] },
    { code: 'markdown-tex-mismatch', markdownLine: 2, texLine: 2, markdownKeys: ['ledger'], texKeys: [] },
  ]);
  // The exact lists exclude extra findings from quotas or the unannotated factual line.
  assert.deepEqual(review.semantic, [{ code: 'recorded-uncited-factual-sentence', line: 1, sentence: uncited }]);
  assert.throws(() => auditStaticCitations({ tex, bibliography, markdown: after, pairs, claimReview: annotate(before, cited) }), /Stale/);
});

test('audit thesis citation loss and separate key drift before checking a local replacement receipt', () => {
  const bibliography = draft('@misc{tally, title={Tray tally}}', '@misc{diagram, title={Tray diagram}}',
    '@misc{setup, title={Tray setup note}}', '@misc{retired, title={Old inventory}}');
  const claim = 'The trial tray held eight tokens';
  const cited = `${claim} [@tally].`;
  const uncited = `${claim}.`;
  const tex = draft(`${claim} \\cite{tally}.`, 'Tray layout \\cite{diagram}.', 'Setup record \\cite{setup}.', appendix);
  const before = draft(cited, 'Tray layout [@diagram].', 'Setup record [@setup].');
  const baseline = auditStaticCitations({ tex, bibliography, markdown: before, pairs, claimReview: annotate(before, cited) });
  assert.equal(baseline.markdownSha256, digest(before));
  assert.equal(baseline.annotatedSentenceCount, 1);
  assert.deepEqual(baseline.occurrences.filter(row => row.line === 1).map(row => row.reference), ['tally']);
  assert.deepEqual(baseline.structural, structuralControls);
  assert.deepEqual(baseline.markdownStructural, []);
  assert.deepEqual(baseline.semantic, []);

  const revised = draft(uncited, 'Tray layout [@setup].', 'Setup record [@setup].');
  const review = auditStaticCitations({ tex, bibliography, markdown: revised, pairs, claimReview: annotate(revised, uncited) });
  assert.equal(review.markdownSha256, digest(revised));
  assert.notEqual(review.markdownSha256, baseline.markdownSha256);
  assert.equal(review.comparedLinePairs, 3);
  assert.deepEqual(review.structural, structuralControls);
  assert.deepEqual(review.markdownStructural, [
    { code: 'markdown-tex-mismatch', markdownLine: 1, texLine: 1, markdownKeys: [], texKeys: ['tally'] },
    { code: 'markdown-tex-mismatch', markdownLine: 2, texLine: 2, markdownKeys: ['setup'], texKeys: ['diagram'] },
  ]);
  assert.deepEqual(review.semantic, [{ code: 'recorded-uncited-factual-sentence', line: 1, sentence: uncited }]);

  // Supply a fictional reviewer proposal on separate bytes; the product verifies its evidence pin.
  const passage = 'The first tray held eight tokens.';
  const prefix = 'Trial tally. ';
  const offset = prefix.length;
  const held = draft(`${prefix}${passage}`, 'End of tally.');
  const sources = new Map([['tally', held]]);
  const replacement = `${passage.slice(0, -1)} [@tally].`;
  const preview = bytes(revised.toString('utf8').replace(`${uncited}\n`, `${replacement}\n`));
  const id = `1:${replacement.indexOf('[@tally]') + 1}`;
  const proposal = { id, outcome: 'supported', passage, offset };
  const receipt = createCitationReceipt(preview, bibliography, sources, [proposal]);
  const entry = { ...proposal, sourceSha256: digest(held) };
  assert.equal(receipt.draftSha256, digest(preview));
  assert.deepEqual(receipt.entries, [entry]);
  const checked = checkCitationReceipt(preview, bibliography, sources, receipt);
  assert.deepEqual(checked.staleInputs, []);
  assert.deepEqual(checked.semantic.map(row => ({
    id: row.id, outcome: row.outcome, passage: row.passage, offset: row.offset, sourceSha256: row.sourceSha256,
  })), [entry]);
  assert.equal(checked.semantic[0].lineText, replacement);
  assert.equal(checked.coverageComplete, false);
  assert.equal(checked.submissionReviewBlocked, true);
  assert.equal(digest(revised), review.markdownSha256);

  const changedSource = new Map([['tally', draft(`${prefix}${passage}`, 'Revised end note.')]]);
  const stale = checkCitationReceipt(preview, bibliography, changedSource, receipt);
  assert.deepEqual(stale.staleInputs, ['source:tally']);
  assert.deepEqual(stale.semantic, []);
  assert.equal(stale.submissionReviewBlocked, true);
});
