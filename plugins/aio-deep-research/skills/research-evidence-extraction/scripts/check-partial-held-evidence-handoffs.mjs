import { markdownIntake, readingLedger } from './check-held-line-receipts.mjs';

function need(ok, message) { if (!ok) throw new Error(message); }
const integer = Number.isSafeInteger;
const text = x => typeof x === 'string' && x.trim().length > 0;
const items = xs => {
  need(Array.isArray(xs) && xs.length <= 64, 'Invalid record list');
  return xs;
};
function indexed(rows, keyOf) {
  const map = new Map();
  for (const row of items(rows)) {
    const key = keyOf(row);
    need(!map.has(key), 'Duplicate record key');
    map.set(key, row);
  }
  return map;
}
function exact(source, line, quote) {
  const [{ fields }] = readingLedger([{ source, availability: 'full-text', fields: { theme: { line, quote } } }]);
  need(fields.theme.locator, 'Passage does not match held text');
  return fields.theme.locator;
}
function window([first, last]) {
  need(integer(first) && integer(last) && first > 0 && last >= first && last - first < 64, 'Invalid window');
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export function archivalHandoff({ findingAid, copy, diplomatic, modernized, periods, label, term }) {
  const { handle, custody, dateBounds: [earliest, latest], dateEvidence, locator } = copy;
  const aid = exact(findingAid, locator.line, locator.quote);
  const dates = items(dateEvidence).map(({ bound, year, line, quote }) => ({ bound, year, locator: exact(findingAid, line, quote) }));
  need(text(handle) && items(custody).length && custody.every(text) && copy.writtenDate === null &&
    aid.quote.includes(handle) && custody.every(name => aid.quote.includes(name)) &&
    integer(earliest) && integer(latest) && earliest <= latest && dates.length === 2 &&
    dates.every(x => x.locator.quote.includes(String(x.year))) &&
    dates.some(x => x.bound === 'not-before' && x.year === earliest) &&
    dates.some(x => x.bound === 'not-after' && x.year === latest), 'Invalid undated copy provenance');
  const diplomaticPassage = exact(diplomatic.source, diplomatic.line, diplomatic.quote);
  const modernPassage = exact(modernized.source, modernized.line, modernized.quote);
  need(diplomaticPassage.sourceId !== modernPassage.sourceId && text(modernized.editorialChange) &&
    text(term.generatorRevision) && text(term.value) && modernPassage.quote.includes(term.value), 'Invalid edition or term lineage');
  need(text(label.value) && integer(label.firstAttested), 'Invalid comparison label');
  return {
    copy: { handle, custody, writtenDate: null, authenticity: 'unverified-later-copy', dateBounds: [earliest, latest], dateEvidence: dates, findingAid: aid },
    editions: { diplomatic: diplomaticPassage, modernized: modernPassage, editorialChange: modernized.editorialChange },
    generatedTerm: { value: term.value, generatorRevision: term.generatorRevision, derivedFrom: modernPassage,
      diplomaticPassage, historicalVocabularyEvidence: false },
    comparison: items(periods).map(({ label: period, years, entries }) => {
      const expected = window(years);
      const byYear = indexed(entries, x => x.year);
      need(text(period) && [...byYear.keys()].every(y => expected.includes(y)), 'Invalid period inventory');
      return { period, years, label: { ...label, status: years[0] < label.firstAttested ? 'anachronism-risk' : 'not-flagged' },
        coverage: expected.map(year => {
          const row = byYear.get(year);
          return row ? { year, status: 'held', locator: exact(findingAid, row.line, row.quote) }
            : { year, status: 'uncovered', negativeEvidence: false };
        }), comparisonBasis: 'surviving-records-only', comparisonLimit: 'absent-records-do-not-establish-event-absence' };
    }),
  };
}

// Intervals are integer milliseconds [start, end) on a caller-supplied media timeline.
export function timedTranscriptHandoff(exports) {
  return [...indexed(exports, x => x.mediaId).values()].map(row => {
    need(text(row.mediaId), 'Missing media ID');
    // The fixture's scope declaration is not an independent permissions decision.
    if (row.scope !== 'fixture-local') return { mediaId: row.mediaId, status: 'withheld' };
    const { mediaId, playlistId, exportId, source, conversionRevision, recognitionCapability, expected, segments } = row;
    need((playlistId === null || text(playlistId)) && text(exportId) && text(conversionRevision) &&
      ['fixture-declared', 'none-declared', 'unknown'].includes(recognitionCapability), 'Invalid export provenance');
    const validInterval = t => Array.isArray(t) && t.length === 2 && t.every(integer) && t[0] >= 0 && t[0] < t[1];
    need(items(expected).every((t, i) => validInterval(t) && (!i || expected[i - 1][1] <= t[0])), 'Invalid timeline');
    const byIndex = indexed(segments, x => x.index);
    const exportSnapshot = markdownIntake(source).source;
    need([...byIndex.keys()].every(i => integer(i) && i >= 0 && i < expected.length), 'Unexpected segment index');
    return { mediaId, playlistId, exportId, exportSnapshot, conversionRevision, recognitionCapability, segments: expected.map((expectedInterval, i) => {
      const s = byIndex.get(i);
      if (!s) return { expectedInterval, status: 'unavailable', reason: 'no-caption-or-approved-recognition-output', origin: null };
      need(validInterval(s.reportedInterval) && ['caption', 'recognition'].includes(s.origin) &&
        ['clear', 'low-confidence', 'inaudible'].includes(s.quality), 'Invalid reported segment');
      const original = exact(source, s.line, s.quote);
      const flags = [];
      if (s.reportedInterval.some((x, j) => x !== expectedInterval[j])) flags.push('mistimed');
      if (s.quality !== 'clear') flags.push(s.quality);
      need(s.quality !== 'inaudible' || (s.quote === '[inaudible]' && s.translation == null), 'Do not fill inaudible intervals');
      if (s.translation != null) need(text(s.translation.text) && text(s.translation.revision) && text(s.translation.language), 'Invalid translation');
      need(text(s.language), 'Missing original language');
      return { expectedInterval, reportedInterval: s.reportedInterval, origin: s.origin, original, language: s.language,
        translation: s.translation == null ? null : { ...s.translation, review: 'pending' },
        status: s.quality === 'inaudible' ? 'unavailable' : flags.length ? 'needs-review' : 'located', flags };
    }) };
  });
}

export function chapterHandoff({ edition, chapters, pages, takeaways }) {
  need(text(edition), 'Missing book edition');
  const held = indexed(pages, x => x.page);
  return { edition, chapters: [...indexed(chapters, x => x.chapter).values()].map(({ chapter, pages, quotes }) => {
    need(text(chapter), 'Missing chapter label');
    const expected = window(pages);
    const located = items(quotes).map(({ page, line, quote }) => {
      need(expected.includes(page) && held.has(page), 'Quote outside the held chapter window');
      return { page, ...exact(held.get(page).source, line, quote) };
    });
    const covered = expected.filter(page => held.has(page)).map(page => ({ page, ...markdownIntake(held.get(page).source).source }));
    return { chapter, window: pages, located, covered, uncovered: expected.filter(page => !held.has(page)) };
  }), cumulativeTakeaways: items(takeaways).map(text => ({ kind: 'interpretation', text })) };
}

// Identity selection does not imply that the corresponding cache record is usable.
export function propertyReceipt({ release, aliases, records }, { alias, disambiguatingId, endpoints }) {
  need(text(release) && text(alias), 'Missing cache release or alias');
  const aliasesByName = indexed(aliases, x => x.alias);
  const candidates = [...items(aliasesByName.get(alias)?.ids ?? [])];
  need(candidates.every(text) && new Set(candidates).size === candidates.length, 'Invalid alias candidates');
  const base = { alias, release, candidates };
  if (!candidates.length) return { ...base, status: 'no-match' };
  if (disambiguatingId != null && !candidates.includes(disambiguatingId)) return { ...base, status: 'key-not-a-candidate' };
  if (candidates.length > 1 && disambiguatingId == null) return { ...base, status: 'ambiguous' };
  const id = disambiguatingId ?? candidates[0];
  const record = indexed(records, x => x.id).get(id);
  if (!record || record.state !== 'held' || record.release !== release) {
    return { ...base, id, status: record?.state === 'held' ? 'stale-record' : 'unavailable-record', verified: false };
  }
  const props = indexed(record.properties, x => x.endpoint);
  return { ...base, id, status: 'held-record', properties: items(endpoints).map(endpoint => {
    const p = props.get(endpoint);
    if (!p) return { endpoint, status: 'missing-property' };
    need(Number.isFinite(p.value) && text(p.definition) && text(p.unit) && ['measured', 'derived'].includes(p.kind) &&
      text(p.locator), 'Invalid property');
    return { endpoint, value: p.value, definition: p.definition, unit: p.unit, kind: p.kind, locator: p.locator,
      status: 'recorded' };
  }) };
}
