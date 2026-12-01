import { createHash } from 'node:crypto';

export const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const isPin = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isPage = value => Number.isSafeInteger(value) && value > 0;

// These receipts consume held records and explicit caller dispositions, not live sources.
export function referenceReceipt(snapshot, alias, endpointId, asOf) {
  if (snapshot.status !== 'held') return { identity: 'source-unavailable', availability: 'unverified' };
  const byId = new Map();
  for (const row of snapshot.rows.filter(row => row.aliases.includes(alias))) {
    const copies = byId.get(row.id) ?? [];
    copies.push(row);
    byId.set(row.id, copies);
  }
  const candidateIds = [...byId.keys()].sort();
  const base = { sourceId: snapshot.sourceId, release: snapshot.release, candidateIds };
  if (candidateIds.length !== 1) return { ...base, identity: candidateIds.length ? 'ambiguous' : 'no-match' };
  const [id] = candidateIds;
  const rows = byId.get(id);
  // Deduplicate the identity, not dated observations or endpoint definitions.
  const observations = rows.flatMap(row => row.properties.map(property => ({ ...property, sourceDate: row.sourceDate })));
  const properties = observations.filter(property => property.endpointId === endpointId && property.value != null);
  return {
    ...base, id, identity: 'resolved', properties, observations,
    propertyStatus: properties.length ? 'recorded' : 'missing-property',
    sourceDates: [...new Set(rows.map(row => row.sourceDate))].sort(),
    availability: 'unverified',
    availabilityAssertions: rows.filter(row => row.availability != null).map(row => ({
      asOf: row.sourceDate, reported: row.availability,
      assessment: row.sourceDate < asOf ? 'stale' : 'not-independently-verified',
    })),
  };
}

function pinLocator(locator) {
  if (!locator?.sourceId || !locator.revision) return false;
  if (locator.type === 'time') {
    return Number.isSafeInteger(locator.startMs) && Number.isSafeInteger(locator.endMs) &&
      locator.startMs >= 0 && locator.endMs > locator.startMs;
  }
  if (locator.type === 'page-region') {
    return isPage(locator.page) && Array.isArray(locator.region) && locator.region.length === 4 &&
      locator.region.every(Number.isFinite) && locator.region[0] >= 0 && locator.region[1] >= 0 &&
      locator.region[2] > 0 && locator.region[3] > 0;
  }
  return false;
}

export function mediaReceipt(records) {
  const entries = records.map(({ id, role, status, locator, observation, caption, assignment }) => {
    const located = pinLocator(locator);
    const captionPinned = role !== 'figure' || (pinLocator(caption?.locator) &&
      caption.locator.sourceId === locator?.sourceId && caption.locator.type === 'page-region' &&
      caption.locator.page === locator?.page && Boolean(caption.text));
    const state = status === 'missing' ? 'missing' : !located ? 'unpinned' :
      assignment === 'unmatched' ? 'unmatched' : status !== 'inspected' ? 'uninspected' :
        !captionPinned || !observation ? 'incomplete' : 'recorded';
    return { id, role, assignment, state, locator, caption,
      observation: state === 'recorded' ? observation : undefined };
  });
  const comparisons = [];
  for (const spoken of entries.filter(row => ['commentary', 'text'].includes(row.role) && row.state === 'recorded')) {
    for (const visual of entries.filter(row => ['frame', 'figure'].includes(row.role))) {
      if (spoken.assignment == null || spoken.assignment !== visual.assignment) continue;
      const paired = spoken.locator?.sourceId === visual.locator?.sourceId &&
        spoken.locator?.revision === visual.locator?.revision && spoken.locator?.type === visual.locator?.type;
      const aligned = paired && (spoken.locator.type === 'time' ?
        spoken.locator.startMs < visual.locator.endMs && visual.locator.startMs < spoken.locator.endMs :
        spoken.locator.page === visual.locator.page);
      const comparable = aligned && visual.state === 'recorded' && spoken.observation.topic === visual.observation.topic;
      comparisons.push({ ids: [spoken.id, visual.id], locators: [spoken.locator, visual.locator],
        inference: !comparable ? 'unresolved-visual-evidence' :
          spoken.observation.direction === visual.observation.direction ? 'same-reported-direction' : 'contested' });
    }
  }
  return { entries, comparisons, publication: 'not-attempted' };
}

export function policyReceipt(records, { jurisdiction, date }) {
  const effective = records.filter(row => row.kind === 'provision' && row.access === 'held' && row.authority === 'binding' &&
    row.jurisdiction === jurisdiction && row.effectiveFrom <= date && (!row.effectiveUntil || date < row.effectiveUntil));
  const treatment = records.filter(row => row.kind === 'opinion' && row.access === 'held' && row.treatment === 'adverse' &&
    row.date <= date && effective.some(provision => row.targetId === provision.id &&
      row.targetRevision === provision.revision && row.date >= provision.effectiveFrom));
  const inaccessible = records.filter(row => row.access !== 'held');
  return { asOf: date, jurisdiction, effective, treatment, inaccessible,
    applicability: 'not-assessed', reason: inaccessible.length ? 'incomplete-coverage' : 'source-ledger-only' };
}

function exactSpan({ text, textSha256, locator, quote }) {
  if (typeof text !== 'string' || !isPin(textSha256) || sha256(text) !== textSha256) return false;
  const { start, end } = locator ?? {};
  const chars = [...text];
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end > start &&
    end <= chars.length && chars.slice(start, end).join('') === quote;
}

export function studyField(source, field) {
  const { sourceId, revision } = source;
  const base = { sourceId, revision, field: field.name };
  if (!revision) return { ...base, status: 'unversioned' };
  if (source.access !== 'full-text') return { ...base, status: 'full-text-unavailable', access: source.access };
  if (field.capture === 'truncated') return { ...base, status: 'truncated', locator: field.locator };
  const page = field.locator?.page;
  const held = source.pages?.[page];
  if (!isPage(page) || !exactSpan({ ...field, text: held?.text, textSha256: held?.textSha256 })) {
    return { ...base, status: 'unresolved', locator: field.locator };
  }
  const pinned = { ...base, locator: field.locator, quote: field.quote, textSha256: held.textSha256 };
  if (field.capture === 'not-reported') return { ...pinned, status: 'not-reported-in-reviewed-span' };
  return { ...pinned, status: 'located', value: field.value, support: 'not-assessed' };
}

// The caller supplies a typed reading of each exact span. The check is against that
// reading, not automatic entailment from text. Unpermitted payloads are never read.
export function corpusReceipt(plan, read, answer, topic) {
  const notes = [];
  const excluded = [];
  const unresolved = [];
  for (const { id, revision, permitted, locator, textSha256 } of plan) {
    const base = { id, revision, locator, textSha256 };
    if (permitted !== true) { excluded.push(id); continue; }
    if (!revision || !isPage(locator?.page)) { unresolved.push(base); continue; }
    const span = read(id, revision);
    if (!span || !exactSpan({ ...span, locator, textSha256 })) { unresolved.push(base); continue; }
    if (span.topic === topic) notes.push({ ...base, quote: span.quote, outcome: span.outcome });
  }
  const cited = notes.find(note => note.id === answer.id && note.revision === answer.revision &&
    note.locator.page === answer.locator?.page && note.locator.start === answer.locator?.start &&
    note.locator.end === answer.locator?.end && note.textSha256 === answer.textSha256);
  return { notes, excluded, unresolved, opposing: new Set(notes.map(note => note.outcome)).size > 1,
    answerStatus: !cited || !cited.outcome ? 'unresolved-citation' :
      cited.outcome === answer.outcome ? 'matches-cited-reading' : 'rejected-reversed-reading' };
}

export function coverageLedger(plan, readPage, previous = {}) {
  const seen = new Set();
  return Object.fromEntries(plan.map(item => {
    const { id, disposition, sourceSha256, section, pages = [], boundaryPage, reviewPages = [] } = item;
    if (!id || seen.has(id)) throw new Error(`Missing or duplicate item ID: ${id}`);
    seen.add(id);
    if (disposition !== 'held') return [id, { disposition, pages: [], notes: [] }];
    if (!isPin(sourceSha256)) throw new Error(`Missing original digest: ${id}`);
    if (new Set(pages).size !== pages.length || !pages.every(isPage) || !reviewPages.every(page => pages.includes(page))) {
      throw new Error(`Invalid page plan: ${id}`);
    }
    const prior = Object.hasOwn(previous, id) ? previous[id] : undefined;
    const changed = Boolean(prior?.sourceSha256 && prior.sourceSha256 !== sourceSha256);
    const quarantined = [...(prior?.quarantined ?? []), ...(changed ? prior.notes : [])];
    const notes = new Map((changed ? [] : prior?.notes ?? []).filter(note => pages.includes(note.page)).map(note => [note.page, note]));
    const earlierUnavailable = new Set(changed ? [] : prior?.pages.filter(row => row.state === 'unavailable').map(row => row.page));
    if (boundaryPage != null && (!isPage(boundaryPage) || !pages.includes(boundaryPage))) throw new Error(`Invalid boundary: ${id}`);
    const pageRows = pages.map(page => {
      if (boundaryPage != null && page >= boundaryPage) { notes.delete(page); return { page, state: 'excluded' }; }
      if (notes.has(page)) return { page, state: 'read' };
      if (!reviewPages.includes(page)) return { page, state: earlierUnavailable.has(page) ? 'unavailable' : 'pending' };
      const text = readPage(id, sourceSha256, page);
      if (typeof text !== 'string') return { page, state: 'unavailable' };
      notes.set(page, { page, sourceSha256, textSha256: sha256(text), text });
      return { page, state: 'read' };
    });
    return [id, { disposition, sourceSha256, section, pages: pageRows, notes: [...notes.values()], quarantined,
      reviewScope: 'listed-pages-only' }];
  }));
}
