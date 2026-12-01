import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { retrieveHeld, heldOcr, datedLedger, limitationMatrix, locatorReceipt } from '../../../skills/research-evidence-extraction/scripts/check-scoped-evidence-and-locator-receipts.mjs';

const digest = text => createHash('sha256').update(text).digest('hex');

test('scope and revision checks precede passage reads; supplied same-title result stays separate', () => {
  const title = 'Library cart schedule';
  const allowedText = 'Blue carts go out on Thursday.';
  const item = (collection, id, sourceRevision, pages) => ({ collection, id, sourceRevision, pages, title });
  const entry = (collection, id, sourceRevision, page, pageRevision, text) =>
    ({ collection, id, sourceRevision, page, pageRevision, textSha256: digest(text) });
  const reads = [];
  const result = retrieveHeld({ allowedCollections: ['school'], query: 'Blue carts',
    catalog: [item('school', 'schedule', 'r2', { 4: 'p3', 5: 'p2', 6: 'p1' }),
      item('school', 'old', 'r2', { 2: 'p3' }), item('school', 'new', 'r1', {}),
      item('closed', 'schedule', 'r2', { 4: 'p3' })],
    index: { revision: 'index-7', entries: [entry('school', 'schedule', 'r2', 4, 'p3', allowedText),
      entry('school', 'schedule', 'r2', 5, 'p1', allowedText),
      entry('school', 'schedule', 'r2', 6, 'p1', allowedText),
      entry('school', 'old', 'r1', 2, 'p3', allowedText),
      entry('closed', 'schedule', 'r2', 4, 'p3', 'Blue carts go out on Thursday morning.') ] },
    read(locator) {
      reads.push(locator);
      assert.equal(locator.collection, 'school');
      assert.equal(locator.id, 'schedule');
      return locator.page === 6 ? 'mismatched bytes' : allowedText;
    },
    supplied: [{ id: 'handout', title, locator: 'p. 9', revision: 'handout-1' }] });
  assert.deepEqual(reads.map(row => row.page), [4, 6]);
  assert.deepEqual(result.local, [{ collection: 'school', id: 'schedule', page: 4, title,
    sourceRevision: 'r2', pageRevision: 'p3', indexRevision: 'index-7', textSha256: digest(allowedText),
    text: allowedText, start: 0, end: 10 }]);
  assert.deepEqual(result.coverage.map(row => [row.id, row.page, row.state]), [
    ['schedule', 4, 'searched'], ['schedule', 5, 'stale'], ['schedule', 6, 'unavailable'],
    ['old', 2, 'stale'], ['new', undefined, 'unindexed']]);
  assert.deepEqual(result.supplied, [{ id: 'handout', title, locator: 'p. 9', revision: 'handout-1', origin: 'supplied-external' }]);
});

test('held bilingual transcription preserves raw strings, separates corrections, and resumes at a gap', () => {
  const result = heldOcr([
    { page: 1, pageRevision: 'scan-1', samples: [
      { region: 'top', language: 'en', raw: 'cat', reference: 'cart', referenceRevision: 'en-1', correction: 'cart' },
      { region: 'bottom', language: 'es', raw: 'cafe', reference: 'café', referenceRevision: 'es-1', correction: 'café' },
      { region: 'margin', language: 'es', raw: '?', reference: null }] },
    { page: 2, pageRevision: 'scan-2' },
    { page: 3, pageRevision: 'scan-3', samples: [
      { region: 'top', language: 'en', raw: 'blue', reference: 'blue', referenceRevision: 'en-1' },
      { region: 'bottom', language: 'es', raw: 'pan', reference: 'pan', referenceRevision: 'es-1' }] },
  ]);
  assert.equal(result.resumeAt, 2);
  assert.deepEqual(result.pages[1], { page: 2, pageRevision: 'scan-2', state: 'unavailable' });
  assert.deepEqual(result.pages[0].samples[1], { page: 1, region: 'bottom', language: 'es', raw: 'cafe',
    reference: 'café', referenceRevision: 'es-1', correction: 'café', edits: 1, referenceCharacters: 4 });
  assert.equal(result.pages[0].samples[2].state, 'unavailable');
  assert.deepEqual(result.disagreement, [
    { language: 'en', edits: 1, referenceCharacters: 8, rate: 1 / 8 },
    { language: 'es', edits: 1, referenceCharacters: 7, rate: 1 / 7 }]);
});

test('fictional school-board provisions use effective dates but do not decide applicability', () => {
  const jurisdiction = 'Toy Borough School Board';
  const first = { jurisdiction, effectiveFrom: '2030-01-01', effectiveUntil: '2031-04-01', locator: 'Rules §2 r1' };
  const amended = { jurisdiction, effectiveFrom: '2031-04-01', locator: 'Rules §2 r2', amendment: 'Circular A §3' };
  const future = { date: '2032-01-01', kind: 'future-adverse', locator: 'Circular Z' };
  const adverse = { date: '2031-03-01', kind: 'superseded', locator: 'Decision B §7' };
  const controlling = { jurisdiction, date: '2030-03-01', statusAtIssue: 'controlling', locator: 'Decision A §4' };
  const persuasive = { jurisdiction, date: '2031-04-01', statusAtIssue: 'persuasive', locator: 'Decision C §2', treatments: [] };
  const docket = { jurisdiction, state: 'inaccessible', locator: 'Docket D' };
  const input = { jurisdiction, provisions: [first, amended, { ...amended, jurisdiction: 'Other board' }],
    opinions: [{ ...controlling, treatments: [adverse, future] }, persuasive], dockets: [docket] };
  assert.deepEqual(datedLedger({ ...input, asOf: '2031-03-31' }).effectiveProvision, first);
  const result = datedLedger({ ...input, asOf: '2031-04-01' });
  assert.deepEqual(result.effectiveProvision, amended);
  assert.deepEqual(result.treatment, [{ ...controlling, treatments: [adverse] }, persuasive]);
  assert.deepEqual(result.inaccessible, [docket]);
  assert.deepEqual([result.applicability, result.reason], ['withheld', 'incomplete-coverage']);
});

test('staged organizer disclosure links only pinned exact passages; no filing or legal finding', () => {
  const held = [{ id: 'card-a', revision: 'a2', locator: 'p. 3', text: '📚 a raised rim.' },
    { id: 'card-b', revision: 'b1', locator: 'p. 7', text: 'A sliding divider.' }];
  const selection = (i, start, end, exact) => ({ sourceId: held[i].id, revision: held[i].revision,
    locator: held[i].locator, textSha256: digest(held[i].text), start, end, exact });
  const a = selection(0, 4, 14, 'raised rim');
  const b = selection(1, 2, 17, 'sliding divider');
  const limitations = [{ id: 'L1', text: 'raised rim', selections: [a] },
    { id: 'L2', text: 'sliding divider', selections: [b] }, { id: 'L3', text: 'folding handle', selections: [] }];
  const result = limitationMatrix(limitations, held);
  assert.deepEqual(result.rows.map(row => row.passages), [[a], [b], []]);
  assert.deepEqual(result.rows.map(row => row.state), ['located', 'located', 'unsupported-in-held-set']);
  assert.deepEqual([result.legalDetermination, result.filing], [null, 'not-performed']);
  assert.throws(() => limitationMatrix(limitations, [{ ...held[0], text: 'changed' }, held[1]]), /unbound passage/);
  assert.throws(() => limitationMatrix([{ ...limitations[0], selections: [{ ...a, start: 3 }] }], held), /invalid exact span/);
});

test('retain distinct slide, panel, caption and media locators without resolving contradictions', () => {
  const row = (id, sourceId, revision, kind, locator, observation, state = 'held') =>
    ({ id, sourceId, revision, kind, locator, observation, state });
  const records = [
    row('asset', 'deck', 'd2', 'slide-asset', { slide: 2, shape: 'cart-count' }, 12),
    row('note', 'deck', 'd2', 'speaker-note', { slide: 2, paragraph: 1 }, 10),
    row('A', 'article', 'a3', 'panel', { page: 4, figure: 1, region: 'left' }, 12),
    row('B', 'article', 'a3', 'panel', { page: 5, figure: 2, region: 'right' }, 10),
    row('cap', 'captions', 'c2', 'caption', { page: 5, figure: 2 }, 'Only the afternoon shift was counted.'),
    row('cap-a', 'captions', 'c1', 'caption', { page: 4, figure: 1 }, 'Cart count for the display.'),
    row('leftover', 'article', 'a3', 'panel', { page: 5, figure: 2, region: 'inset' }, null, 'unmatched'),
    row('missing', 'deck', 'd2', 'slide-asset', { slide: 3, shape: 'counter' }, 99, 'missing'),
    row('unseen', 'deck', 'd2', 'slide-asset', { slide: 4, shape: 'counter' }, 99, 'uninspected'),
    row('voice', 'recording', 'm4', 'transcript', { startMs: 1000, endMs: 2100 }, 12),
    row('frame', 'recording', 'm4', 'frame', { startMs: 1500, endMs: 1600 }, 10),
    row('aside', 'recording', 'm4', 'commentary', { startMs: 2000, endMs: 2100 }, 'The narrator expected more carts.'),
  ];
  const result = locatorReceipt(records, [
    { ids: ['asset', 'note'], inference: 'Slide and notes disagree.' },
    { ids: ['A', 'B'], limitId: 'cap', inference: 'Counts differ between the panels; B covers afternoon only, so neither supports a whole-day total.' },
    { ids: ['voice', 'frame'], inference: 'Narration and visible count disagree in the overlapping interval.' },
  ]);
  const [deck, article, media] = result.comparisons;
  assert.deepEqual(result.comparisons.map(row => row.outcome), Array(3).fill('contested'));
  assert.deepEqual(deck.evidence, records.slice(0, 2));
  assert.deepEqual(article.evidence, records.slice(2, 4));
  assert.deepEqual(article.limit, records[4]);
  assert.match(article.inference, /afternoon only/);
  assert.deepEqual(result.records[5], records[5]);
  assert.deepEqual(result.records.slice(6, 9).map(row => [row.state, Object.hasOwn(row, 'observation')]),
    [['unmatched', false], ['missing', false], ['uninspected', false]]);
  assert.deepEqual(media.evidence, records.slice(9, 11));
  assert.equal(media.publication, 'not-performed');
  assert.equal(result.records[11].kind, 'commentary');
  assert.notEqual(media.inference, result.records[11].observation);
  assert.throws(() => locatorReceipt(records, [{ ids: ['asset', 'missing'] }]), /unbound comparison/);
  assert.throws(() => locatorReceipt([{ ...records[10], locator: { startMs: 1, endMs: 1 } }], []), /invalid media interval/);
});
