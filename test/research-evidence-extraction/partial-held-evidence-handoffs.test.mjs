import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { archivalHandoff, timedTranscriptHandoff, chapterHandoff, propertyReceipt }
  from '../../skills/research-evidence-extraction/scripts/check-partial-held-evidence-handoffs.mjs';
import { patentChart } from '../../skills/research-evidence-extraction/scripts/check-held-line-receipts.mjs';

const held = (sourceId, version, text) => ({ sourceId, version, text, sha256: createHash('sha256').update(text).digest('hex') });
const line = (line, quote) => ({ line, quote });

test('archival copy, edition lineage, and unequal catalog survival', () => {
  const items = [
    'Box T-12: undated later copy; custody: Tile Desk, then Demonstration Archive.',
    'Paper-stock inventory first lists this copy paper in 1910.',
    'Transfer register lists the copy as received in 1913.',
    '1901: surviving rota sheet.', '1911: surviving rota sheet.', '1912: surviving rota sheet.', '1913: surviving rota sheet.',
  ];
  const diplomatic = held('toy-diplomatic', 'd2', 'Sette the tokens in the tray.');
  const modernized = held('toy-modernized', 'm3', 'Set the tokens in the tray.');
  const spec = {
    findingAid: held('toy-finding-aid', 'c4', items.join('\n')),
    copy: { handle: 'T-12', writtenDate: null, custody: ['Tile Desk', 'Demonstration Archive'], locator: line(1, items[0]),
      dateBounds: [1910, 1913], dateEvidence: [{ bound: 'not-before', year: 1910, ...line(2, items[1]) },
        { bound: 'not-after', year: 1913, ...line(3, items[2]) }] },
    diplomatic: { source: diplomatic, ...line(1, diplomatic.text) },
    modernized: { source: modernized, ...line(1, modernized.text), editorialChange: 'Sette → Set' },
    term: { value: 'Set', generatorRevision: 'toy-term-list-r1' },
    label: { value: 'tray coordinator', firstAttested: 1911 },
    periods: [{ label: 'earlier rota years', years: [1901, 1903], entries: [{ year: 1901, ...line(4, items[3]) }] },
      { label: 'later rota years', years: [1911, 1913], entries: items.slice(4).map((quote, i) => ({ year: 1911 + i, ...line(5 + i, quote) })) }],
  };
  const result = archivalHandoff(spec);
  assert.deepEqual([result.copy.handle, result.copy.custody, result.copy.writtenDate, result.copy.authenticity, result.copy.dateBounds],
    ['T-12', ['Tile Desk', 'Demonstration Archive'], null, 'unverified-later-copy', [1910, 1913]]);
  assert.equal(result.copy.findingAid.quote, items[0]);
  assert.deepEqual(result.copy.dateEvidence.map(x => [x.bound, x.year, x.locator.line, x.locator.version]),
    [['not-before', 1910, 2, 'c4'], ['not-after', 1913, 3, 'c4']]);
  assert.deepEqual([result.editions.diplomatic.quote, result.editions.modernized.quote, result.editions.editorialChange],
    [diplomatic.text, modernized.text, 'Sette → Set']);
  assert.equal(result.generatedTerm.derivedFrom.sha256, modernized.sha256);
  assert.equal(result.generatedTerm.diplomaticPassage.sha256, diplomatic.sha256);
  assert.equal(result.generatedTerm.generatorRevision, 'toy-term-list-r1');
  assert.equal(result.generatedTerm.historicalVocabularyEvidence, false);
  assert.deepEqual(result.comparison.map(x => x.label.status), ['anachronism-risk', 'not-flagged']);
  assert.deepEqual(result.comparison[0].coverage.slice(1), [1902, 1903].map(year => ({ year, status: 'uncovered', negativeEvidence: false })));
  assert.ok(result.comparison[1].coverage.every(x => x.status === 'held' && x.locator.sha256 === spec.findingAid.sha256));
  assert.ok(result.comparison.every(x => x.comparisonBasis === 'surviving-records-only'));
  assert.throws(() => archivalHandoff({ ...spec, modernized: { ...spec.modernized, quote: diplomatic.text } }), /passage/i);
});

test('two local timed text exports preserve mistiming, original/translation and unavailable intervals', () => {
  const a = held('toy-caption-export', 'a1', 'Ranger les cartes.');
  const b = held('toy-recognition-export', 'b2', 'Blue cards.\nThree trays.\n[inaudible]');
  const declared = { scope: 'fixture-local', playlistId: null };
  const spec = [{ ...declared, mediaId: 'toy-video-a', exportId: 'export-a', source: a, conversionRevision: 'fixture-caption-r2',
    recognitionCapability: 'none-declared', expected: [[0, 800], [800, 1500]], segments: [{ index: 0, reportedInterval: [100, 900], origin: 'caption', quality: 'clear',
      language: 'fr', ...line(1, a.text), translation: { text: 'Put the cards away.', language: 'en', revision: 'toy-translation-r1' } }] },
  { ...declared, mediaId: 'toy-video-b', playlistId: 'toy-playlist', exportId: 'export-b', source: b, conversionRevision: 'fixture-local-recognizer-r3',
    recognitionCapability: 'fixture-declared', expected: [[0, 400], [400, 800], [800, 1400]], segments: b.text.split('\n').map((quote, index) => ({ index,
      reportedInterval: [[0, 400], [400, 800], [800, 1400]][index], origin: 'recognition', quality: index < 2 ? 'low-confidence' : 'inaudible',
      language: 'en', ...line(index + 1, quote) })) }];
  const [caption, recognition] = timedTranscriptHandoff(spec);
  assert.deepEqual([caption.mediaId, caption.exportId, caption.playlistId, caption.exportSnapshot.sha256, caption.conversionRevision],
    ['toy-video-a', 'export-a', null, a.sha256, 'fixture-caption-r2']);
  assert.equal(caption.recognitionCapability, 'none-declared');
  const [mistimed, missing] = caption.segments;
  assert.deepEqual([mistimed.expectedInterval, mistimed.reportedInterval, mistimed.flags, mistimed.origin, mistimed.status],
    [[0, 800], [100, 900], ['mistimed'], 'caption', 'needs-review']);
  assert.equal(mistimed.original.quote, a.text);
  assert.equal(mistimed.language, 'fr');
  assert.deepEqual(mistimed.translation, { text: 'Put the cards away.', language: 'en', revision: 'toy-translation-r1', review: 'pending' });
  assert.deepEqual(missing, { expectedInterval: [800, 1500], status: 'unavailable', reason: 'no-caption-or-approved-recognition-output', origin: null });
  assert.equal(recognition.conversionRevision, 'fixture-local-recognizer-r3');
  assert.deepEqual(recognition.segments.map(s => [s.reportedInterval, s.original.version, s.original.quote, s.origin, s.status, s.flags]), [
    [[0, 400], 'b2', 'Blue cards.', 'recognition', 'needs-review', ['low-confidence']],
    [[400, 800], 'b2', 'Three trays.', 'recognition', 'needs-review', ['low-confidence']],
    [[800, 1400], 'b2', '[inaudible]', 'recognition', 'unavailable', ['inaudible']],
  ]);
  assert.equal(recognition.segments[2].translation, null);
  assert.deepEqual(timedTranscriptHandoff([{ mediaId: 'toy-withheld', get source() { assert.fail('scope must be checked first'); } }]),
    [{ mediaId: 'toy-withheld', status: 'withheld' }]);
  assert.throws(() => timedTranscriptHandoff([{ ...spec[1], source: { ...b, sha256: '0'.repeat(64) } }]), /snapshot/i);
});

test('chapter windows preserve held quotes and keep print page 9 uncovered', () => {
  const p7 = held('tile-handbook-p7', 'ed2', 'Count the tiles before filing.');
  const p10 = held('tile-handbook-p10', 'ed2', 'Keep the tally with the tray.');
  const spec = { edition: 'tile-handbook-ed2', pages: [{ page: 7, source: p7 }, { page: 8, source: held('tile-handbook-p8', 'ed2', '') },
    { page: 10, source: p10 }], chapters: [{ chapter: 'Counting', pages: [7, 8], quotes: [{ page: 7, ...line(1, p7.text) }] },
    { chapter: 'Filing', pages: [9, 10], quotes: [{ page: 10, ...line(1, p10.text) }] }], takeaways: ['Both held excerpts concern tally handling.'] };
  const report = chapterHandoff(spec);
  assert.deepEqual(report.chapters.map(x => [x.chapter, x.window, x.uncovered]), [['Counting', [7, 8], []], ['Filing', [9, 10], [9]]]);
  assert.deepEqual(report.chapters.map(x => x.located.map(l => [l.page, l.version, l.line, l.quote, l.sha256])),
    [[[7, 'ed2', 1, p7.text, p7.sha256]], [[10, 'ed2', 1, p10.text, p10.sha256]]]);
  assert.deepEqual(report.cumulativeTakeaways, [{ kind: 'interpretation', text: spec.takeaways[0] }]);
  assert.throws(() => chapterHandoff({ ...spec, chapters: [{ ...spec.chapters[1], quotes: [{ page: 9, ...line(1, p10.text) }] }] }), /chapter window/);
});

test('reuse the held claim chart without inferring a legal determination', () => {
  const source = held('toy-paper-organizer', 'r1', 'Claim 1: A paper organizer with a spine and a flap.\n' +
    'Claim 2 from 1: A spine and a flap are joined by a tab [Fig A] [Fig B].\nFig A: [spine][flap]');
  const chart = patentChart(source, { dependentClaim: '2', elements: ['spine', 'flap', 'tab'] });
  assert.deepEqual(chart.elements.map(x => [x.status, x.locator?.quote.slice(x.locator.start, x.locator.end)]),
    [['located', 'spine'], ['located', 'flap'], ['unresolved', undefined]]);
  for (const row of chart.elements.slice(0, 2)) {
    assert.equal(row.locator.line, 1);
    assert.equal(row.dependentLocator.line, 2);
    assert.equal(row.dependentLocator.sha256, source.sha256);
  }
  assert.deepEqual(chart.exhibits.map(x => [x.figure, x.locator?.line ?? null]), [['A', 3], ['B', null]]);
  assert.equal(chart.legalAssessment, 'not-performed');
});

test('fictional educational cache separates alias candidates, endpoint definitions and missing states', () => {
  const release = 'toy-catalog-r2';
  const first = 'DEMO-FLAKE-A', second = 'DEMO-FLAKE-B';
  const properties = [{ endpoint: 'pieces-seen', value: 8, definition: 'pieces in the demonstration tray', unit: 'pieces', kind: 'measured', locator: 'r2:card-A:row-1' },
    { endpoint: 'tray-score', value: 8, definition: 'score from a supplied counting worksheet', unit: 'points', kind: 'derived', locator: 'r2:card-A:row-2' }];
  const cache = { release, aliases: [{ alias: 'classroom flake', ids: [first, second] }, { alias: 'flake A', ids: [first] },
    { alias: 'flake B', ids: [second] }, { alias: 'flake C', ids: ['DEMO-FLAKE-C'] }],
  records: [{ id: first, state: 'held', release, properties }, { id: second, state: 'held', release: 'toy-catalog-r1', properties: [] }] };
  const query = { alias: 'classroom flake', endpoints: ['pieces-seen', 'tray-score', 'second-count'] };
  assert.deepEqual(propertyReceipt(cache, query), { alias: query.alias, release, candidates: [first, second], status: 'ambiguous' });
  assert.equal(propertyReceipt(cache, { ...query, disambiguatingId: 'DEMO-FLAKE-C' }).status, 'key-not-a-candidate');
  const chosen = propertyReceipt(cache, { ...query, disambiguatingId: first });
  assert.deepEqual([chosen.id, chosen.release, chosen.status], [first, release, 'held-record']);
  assert.deepEqual(chosen.properties, [...properties.map(p => ({ ...p, status: 'recorded' })), { endpoint: 'second-count', status: 'missing-property' }]);
  const lookup = alias => propertyReceipt(cache, { ...query, alias });
  assert.equal(lookup('flake A').id, first);
  assert.equal(lookup('flake Z').status, 'no-match');
  assert.deepEqual([lookup('flake B').status, lookup('flake B').verified], ['stale-record', false]);
  assert.deepEqual([lookup('flake C').status, lookup('flake C').verified], ['unavailable-record', false]);
});
