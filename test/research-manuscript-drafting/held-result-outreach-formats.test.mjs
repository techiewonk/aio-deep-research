import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const assets = new URL('../../skills/research-manuscript-drafting/assets/', import.meta.url);
const sha256 = text => createHash('sha256').update(text).digest('hex');
const jsonBlocks = name => [...readFileSync(new URL(name, assets), 'utf8')
  .matchAll(/^```json\n([\s\S]*?\n)^```$/gm)].map(([, body]) => body);
const [paperText, draftText] = jsonBlocks('held-result-outreach-formats.md');
const [heldText] = jsonBlocks('two-audience-result-handoff.md');
assert.equal(sha256(paperText), 'fcbbc104fa4d5578e961ef8f7c4411ac2be45c8f7a403d45cd16f77623462c77');
assert.equal(sha256(heldText), '2b71c1a159425b4bb6ced114f3852c6ef2a64561313d0b84231420cfff8ccf13');
const paper = JSON.parse(paperText);
const held = JSON.parse(heldText);
const { paperId, publicSummary, slide, press } = JSON.parse(draftText);
assert.equal(paperId, paper.id);
assert.equal(paper.resultId, held.id);
const { fixed, batched } = held.delaysSeconds;
assert.equal(fixed.length, 3);
assert.equal(batched.length, fixed.length);
const difference = fixed.reduce((sum, seconds, i) => sum + seconds - batched[i], 0) / fixed.length;
const scope = paper.scope.replace(/\.$/, '').toLowerCase();
const caveat = 'We do not know if the same difference would show up in other runs.';
const wordCount = text => (text.match(/[A-Za-z0-9]+/g) ?? []).length;

// Fixture-specific screens, not a readability grade or general claim verifier.
function passesPlainScreen(text) {
  return text.length > 0 && text.split(/[.!?]/).every(sentence => wordCount(sentence) <= 18)
    && !/\b(?:endpoint|latency|batching|confidence interval)\b/i.test(text);
}

function checkEvidence(text) {
  assert.ok(text.toLowerCase().includes(`in ${scope},`), 'Missing sample limit');
  assert.ok(text.includes(`the average wait was ${difference} seconds shorter`), 'Result drift');
  assert.ok(text.includes('fixed schedule'), 'Missing comparator');
  assert.ok(text.includes(caveat), 'Missing uncertainty');
}

test('public summary reports exactly 120 body words, explains the endpoint, and asks a comprehension question', () => {
  assert.equal(wordCount(publicSummary.body), 120);
  assert.equal(publicSummary.wordCount, wordCount(publicSummary.body));
  assert.equal(paper.endpoint, 'Seconds from when a job was ready until it began.');
  assert.ok(publicSummary.body.includes('The wait here means the time from when a job was ready until it began.'));
  assert.equal(publicSummary.question, 'In your own words, when did the wait clock start and stop?');
  assert.ok(!publicSummary.body.includes(publicSummary.question));
  assert.ok(passesPlainScreen(publicSummary.body));
  checkEvidence(publicSummary.body);
});

test('slide caption and lay paragraph preserve the same limit and record why per-run detail is omitted', () => {
  for (const text of [slide.caption, publicSummary.body]) checkEvidence(text);
  assert.ok(wordCount(slide.caption) < wordCount(publicSummary.body));
  assert.deepEqual(slide.caption.match(/\d+/g), [String(difference)]);
  assert.match(slide.omittedDetail, /individual wait times for each run.*so the main comparison and its caveat can be read at a glance/);
  const broadened = slide.caption.replace(scope, 'all runs');
  assert.throws(() => checkEvidence(broadened), /Missing sample limit/);
});

function checkPress({ headline, lead, quoteReview }) {
  assert.equal(quoteReview.decision, 'pending', 'Unapproved quote must stay pending');
  assert.equal(quoteReview.disposition, 'omit from headline and lead');
  assert.ok(quoteReview.proposedText.length > 0);
  for (const text of [headline, lead]) {
    assert.ok(!text.includes(quoteReview.proposedText), 'Pending quote leaked');
    assert.ok(!text.includes(quoteReview.attribution), 'Pending attribution leaked');
  }
  assert.equal(headline, 'Shorter average wait with grouped jobs in three toy runs');
  checkEvidence(lead);
}

test('headline and lead trace to the fixed toy paper and leave the institutional quote pending and out', () => {
  checkPress(press);
  for (const key of ['headline', 'lead']) {
    assert.throws(() => checkPress({ ...press, [key]: `${press[key]} ${press.quoteReview.proposedText}` }), /Pending quote leaked/);
  }
  assert.throws(() => checkPress({ ...press, quoteReview: { ...press.quoteReview, decision: 'approved' } }), /must stay pending/);
});

test('shorter plain-language edit passes the surface screen but fails for dropping uncertainty', () => {
  assert.ok(passesPlainScreen(publicSummary.body));
  checkEvidence(publicSummary.body);
  const shortened = publicSummary.body.replace(` ${caveat}`, '');
  assert.ok(wordCount(shortened) < publicSummary.wordCount);
  assert.ok(passesPlainScreen(shortened));
  assert.throws(() => checkEvidence(shortened), /Missing uncertainty/);
});
