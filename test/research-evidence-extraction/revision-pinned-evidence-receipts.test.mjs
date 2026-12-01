import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  corpusReceipt, coverageLedger, mediaReceipt, policyReceipt, referenceReceipt, sha256, studyField,
} from '../../skills/research-evidence-extraction/scripts/check-revision-pinned-evidence-receipts.mjs';

// All values, access dispositions, authorities and reviewed selections below are fixture inputs.
test('reference receipt retains ambiguous identities, equal but distinct endpoints, and dated assertions', () => {
  const snapshot = { status: 'held', sourceId: 'classroom-inventory', release: 'lesson-v2', rows: [
    { id: 'KIT-01', aliases: ['starter', 'blue kit'], sourceDate: '2030-02-01', availability: 'on shelf', properties: [
      { endpointId: 'slot-count', definition: 'Slots counted on one tray', value: 6, unit: 'count', origin: 'measured', locator: 'sheet A, row 2' },
    ] },
    { id: 'KIT-01', aliases: ['starter', 'blue kit'], sourceDate: '2030-03-01', properties: [
      { endpointId: 'label-count', definition: 'Labels derived from one board template', value: 6, unit: 'count', origin: 'derived', locator: 'sheet B, row 5' },
    ] },
    { id: 'KIT-02', aliases: ['starter', 'gold kit'], sourceDate: '2030-03-01', properties: [] },
    { id: 'KIT-03', aliases: ['red kit'], sourceDate: '2030-03-01', properties: [] },
  ] };
  const query = (alias, endpointId = 'slot-count', source = snapshot) => referenceReceipt(source, alias, endpointId, '2030-05-01');
  assert.deepEqual(query('starter'), {
    identity: 'ambiguous', candidateIds: ['KIT-01', 'KIT-02'], sourceId: 'classroom-inventory', release: 'lesson-v2',
  });
  assert.equal(query('unknown kit').identity, 'no-match');
  const missing = query('red kit');
  assert.equal(missing.id, 'KIT-03');
  assert.equal(missing.propertyStatus, 'missing-property');
  assert.deepEqual(missing.properties, []);
  assert.deepEqual(query('red kit', 'slot-count', { status: 'unavailable' }), {
    identity: 'source-unavailable', availability: 'unverified',
  });
  const blue = query('blue kit');
  assert.deepEqual(blue.candidateIds, ['KIT-01']);
  assert.equal(blue.id, 'KIT-01');
  assert.equal(blue.release, 'lesson-v2');
  assert.equal(blue.propertyStatus, 'recorded');
  assert.deepEqual(blue.properties, [{ ...snapshot.rows[0].properties[0], sourceDate: '2030-02-01' }]);
  assert.deepEqual(blue.observations, [blue.properties[0], { ...snapshot.rows[1].properties[0], sourceDate: '2030-03-01' }]);
  assert.deepEqual(blue.sourceDates, ['2030-02-01', '2030-03-01']);
  assert.equal(blue.availability, 'unverified');
  assert.deepEqual(blue.availabilityAssertions, [{ asOf: '2030-02-01', reported: 'on shelf', assessment: 'stale' }]);
});

test('media receipt keeps commentary and inference separate and does not drop unmatched panels', () => {
  const time = (startMs, endMs) => ({ type: 'time', sourceId: 'slide-demo', revision: 'cut-2', startMs, endMs });
  const region = (page, x, revision = 'handout-3') => ({ type: 'page-region', sourceId: 'handout', revision, page, region: [x, 10, 15, 7] });
  const observation = (direction, text) => ({ topic: 'tray count', direction, text });
  const records = [
    { id: 'narration', role: 'commentary', status: 'inspected', assignment: 'clip', locator: time(1000, 3000), observation: observation('up', 'Narration: count rose.') },
    { id: 'frame', role: 'frame', status: 'inspected', assignment: 'clip', locator: time(2000, 2001), observation: observation('down', 'Frame display: BEFORE 5 | AFTER 3') },
    { id: 'page-text', role: 'text', status: 'inspected', assignment: 'a', locator: region(2, 0), observation: observation('up', 'Page text: count rose.') },
    { id: 'fig-A', role: 'figure', status: 'inspected', assignment: 'a', locator: region(2, 25), observation: observation('down', 'Panel labels: BEFORE 5 | AFTER 3'), caption: { locator: region(2, 45, 'caption-3A'), text: 'Tray tally A' } },
    { id: 'fig-B', role: 'figure', status: 'uninspected', assignment: 'a', locator: region(2, 65), caption: { locator: region(2, 85, 'caption-3B'), text: 'Tray tally B' } },
    { id: 'panel-C', role: 'figure', status: 'inspected', assignment: 'unmatched', locator: region(4, 9) },
    { id: 'figure-missing', role: 'figure', status: 'missing', assignment: 'a', locator: region(2, 105) },
  ];
  const receipt = mediaReceipt(records);
  assert.equal(receipt.publication, 'not-attempted');
  assert.deepEqual(receipt.comparisons.map(row => row.inference), ['contested', 'contested', 'unresolved-visual-evidence', 'unresolved-visual-evidence']);
  assert.deepEqual(receipt.comparisons[0], { ids: ['narration', 'frame'], locators: [time(1000, 3000), time(2000, 2001)], inference: 'contested' });
  assert.deepEqual(receipt.entries[0].observation, records[0].observation);
  assert.deepEqual(receipt.entries.slice(3).map(row => row.state), ['recorded', 'uninspected', 'unmatched', 'missing']);
  for (const i of [3, 4]) {
    assert.deepEqual(receipt.entries[i].locator, records[i].locator);
    assert.deepEqual(receipt.entries[i].caption, records[i].caption);
  }
  const otherCut = { ...records[1], locator: { ...time(2000, 2001), revision: 'cut-1' } };
  assert.equal(mediaReceipt([records[0], otherCut]).comparisons[0].inference, 'unresolved-visual-evidence');
});

test('fictional jurisdiction ledger separates effective text, adverse treatment and docket gaps', () => {
  const provision = { kind: 'provision', id: 'CLUB-RULE-5', jurisdiction: 'Workshop District', access: 'held', authority: 'binding',
    revision: 'R2', effectiveFrom: '2030-02-01', locator: 'article 5' };
  const opinion = { kind: 'opinion', id: 'PANEL-12', jurisdiction: 'Workshop District', access: 'held', date: '2030-04-01',
    revision: 'O1', targetId: provision.id, targetRevision: 'R2', treatment: 'adverse', locator: 'paragraph 3' };
  const docket = { kind: 'docket', id: 'DOCKET-13', jurisdiction: 'Workshop District', access: 'inaccessible', date: '2030-04-02' };
  const records = [provision, { ...provision, revision: 'R1', effectiveFrom: '2029-10-01', effectiveUntil: '2030-02-01' },
    { ...provision, jurisdiction: 'Elsewhere' }, opinion, { ...opinion, id: 'PANEL-OLD', targetRevision: 'R1' }, docket];
  const receipt = policyReceipt(records, { jurisdiction: provision.jurisdiction, date: '2030-04-03' });
  assert.deepEqual(receipt.effective, [provision]);
  assert.deepEqual(receipt.treatment, [opinion]);
  assert.deepEqual(receipt.inaccessible, [docket]);
  assert.equal(receipt.applicability, 'not-assessed');
  assert.equal(receipt.reason, 'incomplete-coverage');
});

test('study intake locates a classroom sample but never fills empty outcomes', () => {
  const prefix = '🟦 Workshop tally: ';
  const quote = 'We counted 12 paper tiles.';
  const method = 'Tiles were counted once per tray.';
  const text = prefix + quote + ' ' + method;
  const source = { sourceId: 'tile-handout', revision: 'v2', access: 'full-text', pages: { 3: { text, textSha256: sha256(text) } } };
  const locator = { page: 3, start: [...prefix].length, end: [...(prefix + quote)].length };
  const field = { name: 'sample-count', value: 12, quote, locator };
  const located = studyField(source, field);
  assert.deepEqual(located, { sourceId: 'tile-handout', revision: 'v2', field: 'sample-count', status: 'located',
    locator, quote, value: 12, textSha256: source.pages[3].textSha256, support: 'not-assessed' });
  const methods = studyField(source, { name: 'methods', quote: method, locator: { page: 3, start: locator.end + 1, end: [...text].length } });
  assert.equal(methods.status, 'located');
  assert.equal(methods.quote, method);
  assert.equal(studyField({ ...source, revision: null }, field).status, 'unversioned');
  assert.equal(studyField(source, { ...field, capture: 'truncated' }).status, 'truncated');
  assert.equal(studyField(source, { ...field, quote: `${quote} added` }).status, 'unresolved');
  const abstract = studyField({ sourceId: 'abstract-card', revision: 'a1', access: 'abstract-only' }, { name: 'outcome' });
  assert.equal(abstract.status, 'full-text-unavailable');
  assert.ok(!('value' in abstract));
  const notReported = studyField(source, { name: 'outcome', capture: 'not-reported', locator, quote });
  assert.equal(notReported.status, 'not-reported-in-reviewed-span');
  assert.ok(!('value' in notReported));
});

test('permission-scoped corpus rejects a reversed citation even when another note agrees', () => {
  const positive = { topic: 'tray tally', quote: 'The tray tally rose.', outcome: 'up' };
  const negative = { topic: 'tray tally', quote: 'The tray tally fell.', outcome: 'down' };
  const row = (id, revision, page, span) => ({ id, revision, permitted: true, locator: { page, start: 0, end: span.quote.length }, textSha256: sha256(span.quote) });
  const a = row('note-A', 'a-v2', 1, positive);
  const b = row('note-B', 'b-v3', 4, negative);
  const calls = [];
  const answer = { ...b, outcome: 'up' };
  const receipt = corpusReceipt([a, b, { id: 'denied' }], (id, revision) => {
    calls.push([id, revision]);
    const span = { 'note-A': positive, 'note-B': negative }[id];
    return { ...span, text: span.quote };
  }, answer, 'tray tally');
  assert.deepEqual(calls, [['note-A', 'a-v2'], ['note-B', 'b-v3']]);
  assert.deepEqual(receipt.excluded, ['denied']);
  assert.ok(receipt.opposing);
  assert.deepEqual(receipt.notes.map(({ id, revision, locator, quote }) => [id, revision, locator, quote]), [
    [a.id, a.revision, a.locator, positive.quote], [b.id, b.revision, b.locator, negative.quote],
  ]);
  assert.equal(receipt.answerStatus, 'rejected-reversed-reading');
});

test('coverage ledger preserves dispositions and resumes only within the pinned original', () => {
  const original = ['Supplies are listed in the references to the left.', 'Tally for the first tray.', null, 'Appendix', 'Extra trays'];
  const revision = sha256(JSON.stringify(original));
  const revised = [...original];
  revised[0] = 'Updated supply notes.';
  const newRevision = sha256(JSON.stringify(revised));
  const xmlText = 'Classroom supply summary';
  const xmlRevision = sha256(`<summary>${xmlText}</summary>`);
  const held = { id: 'handout', disposition: 'held', sourceSha256: revision, pages: [1, 2, 3, 4, 5], boundaryPage: 4 };
  const xml = { id: 'xml-export', disposition: 'held', sourceSha256: xmlRevision, section: '/summary', pages: [1], reviewPages: [1] };
  const plan = [xml, { id: 'missing', disposition: 'missing' }, { id: 'denied', disposition: 'denied' }, { id: 'abstract', disposition: 'abstract-only' }];
  const calls = [];
  const read = (id, pin, page) => {
    calls.push([id, page]);
    if (id === 'xml-export' && pin === xmlRevision && page === 1) return xmlText;
    assert.equal(id, 'handout');
    assert.ok(page < 4);
    return (pin === revision ? original : revised)[page - 1];
  };
  const run = (reviewPages, previous, sourceSha256 = revision) => coverageLedger([{ ...held, reviewPages, sourceSha256 }, ...plan], read, previous);
  const paused = run([1]);
  assert.match(paused.handout.notes[0].text, /references to the left/);
  assert.deepEqual(paused.handout.pages.map(row => row.state), ['read', 'pending', 'pending', 'excluded', 'excluded']);
  const second = run([1, 2], paused);
  const finished = run([3], second);
  assert.deepEqual(calls, [['handout', 1], ['xml-export', 1], ['handout', 2], ['handout', 3]]);
  assert.deepEqual(finished.handout.notes.map(note => note.page), [1, 2]);
  assert.deepEqual(finished.handout.pages, [
    { page: 1, state: 'read' }, { page: 2, state: 'read' }, { page: 3, state: 'unavailable' },
    { page: 4, state: 'excluded' }, { page: 5, state: 'excluded' },
  ]);
  assert.equal(run([], finished).handout.pages[2].state, 'unavailable');
  assert.equal(finished.handout.reviewScope, 'listed-pages-only');
  assert.equal(finished['xml-export'].section, '/summary');
  assert.equal(finished['xml-export'].notes[0].text, xmlText);
  for (const [id, disposition] of [['denied', 'denied'], ['missing', 'missing'], ['abstract', 'abstract-only']]) {
    assert.deepEqual(finished[id], { disposition, pages: [], notes: [] });
  }
  const afterChange = run([1], finished, newRevision);
  assert.deepEqual(afterChange.handout.quarantined, finished.handout.notes);
  assert.deepEqual(afterChange.handout.notes.map(note => [note.page, note.sourceSha256, note.text]), [[1, newRevision, revised[0]]]);
  assert.equal(sha256(JSON.stringify(original)), revision);
});
