// In-memory replay of fictional held records. No provider calls or retrieval checks.
import { replayPages } from './check-held-index-coverage-and-query-translation.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const fixtureDoi = value => typeof value === 'string' && /^10\.0000\/fixture-[a-z0-9-]+$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;

export function doiMetadata(records) {
  if (new Set(records.map(row => row.doi)).size !== records.length) throw new Error('Duplicate DOI');
  return records.map(row => {
    const { doi, funder, references, links } = row;
    if (!fixtureDoi(doi) || (Object.hasOwn(row, 'funder') && !text(funder)) ||
        !Number.isSafeInteger(references?.count) || references.count < 0 || !date(references.capturedOn) ||
        references.metric !== 'outgoing-references-reported-by-index' || !Array.isArray(links) ||
        links.some(link => typeof link !== 'string' || !/^https:\/\/index\.invalid\/[a-z0-9/-]+$/.test(link))) {
      throw new Error('Invalid held DOI metadata');
    }
    return { doi, funder: funder === undefined ? { state: 'unknown' } : { state: 'reported', name: funder },
      references: { count: references.count, capturedOn: references.capturedOn, metric: references.metric },
      links: links.map(url => ({ url, role: 'metadata-only' })), passageSupport: 'not-established' };
  });
}

// Categorize normalized work rows, never the success of full-text retrieval.
export function accessCategories(works) {
  const categories = { open: [], closed: [], unknown: [] };
  for (const { nativeId, doi, openAccess } of works) {
    if (openAccess !== true && openAccess !== false && openAccess !== null) throw new Error('Invalid normalized access field');
    const category = openAccess === null ? 'unknown' : openAccess ? 'open' : 'closed';
    categories[category].push({ nativeId, doi, retrieval: 'not-observed' });
  }
  return categories;
}

export function languageCoverage(queries) {
  const works = new Map();
  if (new Set(queries.map(query => query.id)).size !== queries.length) throw new Error('Duplicate query ID');
  const perQuery = queries.map(query => {
    const { id, language, submitted, translationLanguage, translation, pages, expectedIds } = query;
    if (![id, language, submitted, translationLanguage, translation].every(text) || translationLanguage === language) {
      throw new Error('Invalid language labels or queries');
    }
    const replay = replayPages(query);
    const rows = pages.flatMap(page => page.rows);
    if (rows.length !== replay.ids.length) throw new Error('Duplicate native result ID');
    for (const row of rows) {
      if (![row.id, row.title, row.version].every(text) || !fixtureDoi(row.doi)) throw new Error('Invalid held language hit');
      const key = JSON.stringify([row.doi, row.version]);
      if (!works.has(key)) works.set(key, { doi: row.doi, version: row.version, sightings: [] });
      works.get(key).sightings.push({ queryId: id, id: row.id, title: row.title });
    }
    return { id, language, submitted, translationLanguage, translation, ids: replay.ids,
      sentinels: expectedIds.map(id => ({ id, found: replay.ids.includes(id) })), coverage: replay.coverage };
  });
  return { perQuery, works: [...works.values()], uniqueWorks: works.size };
}

export function regionalCoverage({ plannedCollections, queries }) {
  const planned = new Set(plannedCollections);
  const seen = new Set();
  if (planned.size !== plannedCollections.length || !plannedCollections.every(text)) throw new Error('Invalid collection plan');
  const held = queries.map(({ collection, language, submitted, expectedIds, pages }) => {
    if (!planned.has(collection) || seen.has(collection) || ![language, submitted].every(text) ||
        !expectedIds.every(text) || !expectedIds.length || new Set(expectedIds).size !== expectedIds.length) {
      throw new Error('Invalid held collection query');
    }
    seen.add(collection);
    const { ids, missing, coverage } = replayPages({ pages, expectedIds });
    if (!ids.every(text) || ids.length !== pages.reduce((n, page) => n + page.rows.length, 0)) throw new Error('Invalid held hit IDs');
    return { collection, language, submitted, ids, coverage, sentinels: expectedIds.map(id => ({ id, found: !missing.includes(id) })),
      risk: missing.length > 0 ? 'expected-result-missing' : null };
  });
  const omitted = plannedCollections.filter(collection => !seen.has(collection)).map(collection => ({ collection, state: 'unsearched' }));
  return { held, omitted };
}

export function substitutionReceipt({ freshFrom, requiredField, attempts }) {
  if (!date(freshFrom) || requiredField !== 'publicationDate') throw new Error('Invalid substitution scope');
  const seen = new Set();
  const rows = attempts.map(({ id, role, supportedFields, capturedOn, totalKind, reportedTotal, pages }) => {
    if (!text(id) || seen.has(id) || !['primary', 'substitute'].includes(role) || !Array.isArray(supportedFields) ||
        !supportedFields.every(text) || !Array.isArray(pages)) throw new Error('Invalid held attempt');
    seen.add(id);
    if (!supportedFields.includes(requiredField)) {
      if (pages.length || capturedOn !== null || totalKind !== 'unknown' || reportedTotal !== null) {
        throw new Error('Unsupported query cannot claim results');
      }
      return { id, state: 'unsupported-field', field: requiredField, count: null, equivalent: false };
    }
    if (!date(capturedOn)) throw new Error('Invalid capture date');
    const replay = replayPages({ pages, expectedIds: [] });
    const hits = pages.flatMap(page => page.rows);
    if (!hits.every(row => text(row.id)) || hits.length !== replay.ids.length) throw new Error('Invalid substitution hits');
    const missingDates = hits.filter(row => !date(row[requiredField])).map(row => row.id);
    const stale = capturedOn < freshFrom;
    if (role === 'substitute') {
      return { id, state: stale ? 'stale-fallback' : 'held-fallback', capturedOn, observed: hits.length,
        missingDates, count: null, equivalent: false };
    }
    const verified = replay.coverage === 'complete-held-window' && totalKind === 'exact' &&
      reportedTotal === hits.length && !stale && !missingDates.length;
    return { id, state: verified && hits.length === 0 ? 'confirmed-empty' : verified ? 'complete-held' : 'unverified',
      count: verified ? hits.length : null };
  });
  return { rows, confirmedZeros: rows.filter(row => row.state === 'confirmed-empty').length };
}

export function patentTimeline({ familyId, publications, events, ownership }) {
  const syntheticId = (value, prefix) => typeof value === 'string' && value.startsWith(prefix) &&
    /^toy-[a-z]+-[a-z0-9-]+$/.test(value);
  if (!syntheticId(familyId, 'toy-family-') || publications.length < 2) throw new Error('Invalid held family');
  const ids = new Set();
  const members = publications.map(({ id, familyId: memberFamily, publishedOn }) => {
    if (!syntheticId(id, 'toy-pub-') || ids.has(id) || memberFamily !== familyId || !date(publishedOn)) {
      throw new Error('Invalid held publication');
    }
    ids.add(id);
    return { id, familyId, publishedOn };
  });
  const timeline = events.map(({ id, publicationId, eventOn, kind }) => {
    if (!syntheticId(id, 'toy-event-') || ids.has(id) || !ids.has(publicationId) ||
        !members.some(member => member.id === publicationId) || !date(eventOn) || !text(kind)) throw new Error('Invalid held event');
    ids.add(id);
    return { id, familyId, publicationId, eventOn, kind };
  }).sort((a, b) => a.eventOn.localeCompare(b.eventOn));
  if (!members.some(member => member.id === ownership.publicationId) || !date(ownership.recordedOn) ||
      !Array.isArray(ownership.candidates) || !ownership.candidates.every(text) || new Set(ownership.candidates).size < 2) {
    throw new Error('Expected linked ambiguous ownership record');
  }
  return { familyId, members, timeline, ownership: { publicationId: ownership.publicationId, recordedOn: ownership.recordedOn,
    candidates: [...ownership.candidates], state: 'unresolved', owner: null }, legalStatus: 'not-established' };
}
