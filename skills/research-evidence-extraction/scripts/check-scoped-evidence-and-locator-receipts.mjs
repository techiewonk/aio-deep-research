import { createHash } from 'node:crypto';

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const has = (record, key) => record != null && Object.hasOwn(record, key);

// Catalog and index metadata come from the caller's scoped snapshot. Only
// current matching in-scope bindings are eligible for the local read callback.
export function retrieveHeld({ catalog, allowedCollections, index, query, read, supplied = [] }) {
  if (typeof query !== 'string' || !query.length || !index.revision) throw new Error('query and index revision required');
  const allowed = new Set(allowedCollections);
  const hits = [], coverage = [];
  for (const item of catalog) {
    if (!allowed.has(item.collection)) continue;
    const { collection, id, title, sourceRevision } = item;
    const entries = index.entries.filter(entry => entry.collection === collection && entry.id === id);
    if (!entries.length) {
      coverage.push({ collection, id, state: 'unindexed' });
      continue;
    }
    for (const { page, pageRevision, sourceRevision: indexedRevision, textSha256 } of entries) {
      const locator = { collection, id, page };
      if (!sourceRevision || indexedRevision !== sourceRevision || !pageRevision ||
          !has(item.pages, page) || item.pages[page] !== pageRevision) {
        coverage.push({ ...locator, state: 'stale', sourceRevision, indexedRevision, pageRevision });
        continue;
      }
      const text = read(locator);
      if (typeof text !== 'string' || sha256(text) !== textSha256) {
        coverage.push({ ...locator, state: 'unavailable' });
        continue;
      }
      coverage.push({ ...locator, state: 'searched' });
      const start = text.indexOf(query);
      if (start !== -1) hits.push({ ...locator, title, sourceRevision, pageRevision,
        indexRevision: index.revision, textSha256, text, start, end: start + query.length });
    }
  }
  return { indexRevision: index.revision, local: hits, coverage,
    supplied: supplied.map(({ id, title, locator, revision }) => ({ id, title, locator, revision, origin: 'supplied-external' })) };
}

function editDistance(left, right) {
  const b = Array.from(right);
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, a] of Array.from(left).entries()) {
    const next = [i + 1];
    for (const [j, ch] of b.entries()) next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(a !== ch)));
    row = next;
  }
  return row[b.length];
}

export function heldOcr(pages) {
  const languages = new Map();
  let resumeAt = null;
  const receipt = pages.map(({ page, pageRevision, samples }) => {
    if (!samples?.length || !pageRevision) {
      resumeAt ??= page;
      return { page, pageRevision, state: 'unavailable' };
    }
    return { page, pageRevision, state: 'sampled-only', samples: samples.map(({ region, language, raw, reference, referenceRevision, correction }) => {
      if (typeof raw !== 'string' || typeof reference !== 'string' || !referenceRevision) {
        return { page, region, language, state: 'unavailable', raw: typeof raw === 'string' ? raw : null };
      }
      const edits = editDistance(raw, reference);
      const referenceCharacters = Array.from(reference).length;
      const totals = languages.get(language) ?? { edits: 0, referenceCharacters: 0 };
      totals.edits += edits;
      totals.referenceCharacters += referenceCharacters;
      languages.set(language, totals);
      return { page, region, language, raw, reference, referenceRevision, correction: correction ?? null,
        edits, referenceCharacters };
    }) };
  });
  return { pages: receipt, resumeAt,
    disagreement: [...languages].map(([language, totals]) => ({ language, ...totals,
      rate: totals.referenceCharacters ? totals.edits / totals.referenceCharacters : null })) };
}

export function datedLedger({ asOf, jurisdiction, provisions, opinions, dockets }) {
  const effective = provisions.filter(row => row.jurisdiction === jurisdiction &&
    row.effectiveFrom <= asOf && (row.effectiveUntil == null || asOf < row.effectiveUntil));
  const treatment = opinions.filter(row => row.jurisdiction === jurisdiction && row.date <= asOf)
    .map(({ treatments, ...row }) => ({ ...row, treatments: treatments.filter(event => event.date <= asOf) }));
  const inaccessible = dockets.filter(row => row.jurisdiction === jurisdiction && row.state === 'inaccessible');
  return { asOf, jurisdiction, effectiveProvision: effective.length === 1 ? effective[0] : null,
    treatment, inaccessible, applicability: 'withheld',
    reason: inaccessible.length ? 'incomplete-coverage' : 'qualified-review-required' };
}

// Exact spans supplement a staged disclosure; callers supply candidate links.
export function limitationMatrix(limitations, held) {
  return { rows: limitations.map(({ id, text, selections }) => {
    const passages = selections.map(({ sourceId, revision, textSha256, locator, start, end, exact }) => {
      const source = held.find(row => row.id === sourceId && row.revision === revision);
      if (!source || source.locator !== locator || sha256(source.text) !== textSha256) throw new Error('unbound passage');
      const chars = Array.from(source.text);
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start ||
          end > chars.length || chars.slice(start, end).join('') !== exact) throw new Error('invalid exact span');
      return { sourceId, revision, textSha256, locator, start, end, exact };
    });
    return { id, text, passages, state: passages.length ? 'located' : 'unsupported-in-held-set' };
  }), legalDetermination: null, filing: 'not-performed' };
}

// Input observations are held declarations, not findings about the source bytes.
export function locatorReceipt(records, comparisons) {
  const index = new Map();
  for (const { id, sourceId, revision, locator, kind, state, observation } of records) {
    if (!id || index.has(id) || !sourceId || !revision || !locator ||
        !['held', 'missing', 'uninspected', 'unmatched'].includes(state)) throw new Error('invalid locator record');
    if (kind === 'transcript' || kind === 'frame') {
      if (!Number.isSafeInteger(locator.startMs) || !Number.isSafeInteger(locator.endMs) ||
          locator.startMs < 0 || locator.startMs >= locator.endMs) throw new Error('invalid media interval');
    }
    index.set(id, { id, sourceId, revision, locator, kind, state, ...(state === 'held' ? { observation } : {}) });
  }
  const compared = comparisons.map(({ ids, limitId, inference }) => {
    const evidence = ids.map(id => index.get(id));
    const limit = limitId == null ? null : index.get(limitId);
    if (evidence.length !== 2 || ids[0] === ids[1] || evidence.some(row =>
      row?.state !== 'held' || !Number.isFinite(row.observation)) ||
      (limitId != null && (limit?.kind !== 'caption' || limit.state !== 'held'))) throw new Error('unbound comparison');
    return { evidence, limit, outcome: evidence[0].observation === evidence[1].observation ? 'agrees' : 'contested',
      inference, publication: 'not-performed' };
  });
  return { records: [...index.values()], comparisons: compared };
}
