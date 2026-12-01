import { createHash } from 'node:crypto';
import { replayLookup, compareRanks } from './permitted-literal-fixture.mjs';

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const pin = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const rows = (value, max = 32) => {
  requireThat(Array.isArray(value) && value.length <= max, 'expected bounded rows');
  return value;
};
const unique = (values, key) => {
  const index = new Map();
  for (const value of rows(values)) {
    const id = key(value);
    requireThat(nonempty(id) && !index.has(id), 'missing or duplicate identity');
    index.set(id, value);
  }
  return index;
};
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function projectRecommendations(feeds) {
  const entries = [];
  for (const { projectId, items } of unique(feeds, feed => feed.projectId).values()) {
    for (const { workId, reason, textState, evidence } of unique(items, item => item.workId).values()) {
      requireThat(nonempty(reason) && ['metadata-only', 'locatable-held-text'].includes(textState), 'invalid lead');
      const ready = textState === 'locatable-held-text' && pin(evidence?.sha256) && nonempty(evidence?.locator);
      entries.push({ projectId, workId, reason, textState, quoteCandidate: ready,
        ...(ready ? { evidence: { sha256: evidence.sha256, locator: evidence.locator } } : {}) });
    }
  }
  return { entries, quoteQueue: entries.filter(row => row.quoteCandidate) };
}

export function heldLocationLedger(lookups) {
  return [...unique(lookups, row => row.doi).values()].map(({ doi, requestedVersion, outcome, locations }) => {
    requireThat(/^10\.\d{4,9}\/\S+$/.test(doi) && doi === doi.toLowerCase() && nonempty(requestedVersion) &&
      ['complete', 'failed'].includes(outcome), 'invalid lookup');
    const byLocation = new Map();
    for (const { id, version, access, evidence } of rows(locations)) {
      requireThat(nonempty(id) && (version === null || nonempty(version)) &&
        ['authorized-open', 'ambiguous', 'restricted'].includes(access) && nonempty(evidence), 'invalid location');
      if (!byLocation.has(id)) byLocation.set(id, new Map());
      const observation = { version, access, evidence };
      byLocation.get(id).set(JSON.stringify(observation), observation);
    }
    const reconciled = [...byLocation].map(([id, observations]) => {
      const reports = [...observations.values()];
      const first = reports[0];
      const conflict = reports.some(row => row.version !== first.version || row.access !== first.access);
      return { id, reports, conflict, eligible: !conflict && first.version === requestedVersion && first.access === 'authorized-open' };
    });
    const preferred = outcome === 'complete' ? reconciled.find(row => row.eligible)?.id ?? null : null;
    const uncertain = reconciled.some(row => row.conflict || row.reports.some(report => report.access === 'ambiguous'));
    return { doi, requestedVersion, locations: reconciled, preferred,
      status: outcome === 'failed' ? 'lookup-failed' : preferred ? 'matching-open-copy' :
        uncertain ? 'unresolved-location' : 'no-known-matching-open-copy' };
  });
}

export function versionRights({ doi, asOf, versions }) {
  requireThat(nonempty(doi) && day(asOf), 'invalid rights scope');
  const note = (row, states) => {
    requireThat(states.includes(row.state) && day(row.checkedOn) && row.checkedOn <= asOf &&
      nonempty(row.evidence), 'invalid rights observation');
    return { state: row.state, checkedOn: row.checkedOn, evidence: row.evidence };
  };
  return { doi, asOf, versions: [...unique(versions, row => row.version).values()].map(row => {
    requireThat(['readable', 'embargoed', 'unknown'].includes(row.readability), 'invalid readability');
    const reuse = note(row.reuse, ['allowed', 'prohibited', 'unverified']);
    const license = reuse.state === 'allowed' && nonempty(row.reuse.license) ? row.reuse.license : 'unknown';
    return { version: row.version, readability: row.readability, reuse: { ...reuse, license },
      deposits: [...unique(row.deposits, item => item.venue).values()].map(item => {
        const decision = note(item, ['allowed', 'prohibited', 'embargoed', 'unknown']);
        requireThat(item.state !== 'embargoed' || day(item.releaseOn), 'invalid embargo date');
        return { venue: item.venue, ...decision,
          ...(item.state === 'embargoed' ? { releaseOn: item.releaseOn } : {}),
          eligibility: item.state === 'embargoed' ? (asOf < item.releaseOn ? 'blocked-embargo' : 'recheck-required') :
            item.state === 'prohibited' ? 'blocked-prohibited' : item.state === 'allowed' ? 'allowed-by-supplied-record' : 'unknown' };
      }) };
  }) };
}

export function artifactRelationships({ anchor, candidates }) {
  const kinds = new Set(['registration', 'preprint', 'file', 'model', 'dataset', 'project']);
  const seen = new Set();
  const node = value => ({ kind: value.kind, id: value.id, version: value.version });
  const valid = value => nonempty(value.id) && nonempty(value.version);
  const key = value => JSON.stringify([value.kind, value.id, value.version]);
  requireThat(valid(anchor) && ['paper', 'project'].includes(anchor.kind), 'invalid anchor');
  const edges = rows(candidates).map(({ from, to, relation, access, evidence, state }) => {
    requireThat(valid(from) && nonempty(to.id) && kinds.has(to.kind) && nonempty(relation) &&
      nonempty(access) && nonempty(evidence) && ['held', 'unresolved'].includes(state) &&
      (state === 'held' ? valid(to) : to.version === null || valid(to)), 'invalid relation');
    const identity = JSON.stringify([key(from), relation, key(to)]);
    requireThat(!seen.has(identity), 'duplicate relationship');
    seen.add(identity);
    return { from: node(from), to: node(to), relation, access, evidence, status:
      key(from) !== key(anchor) ? 'unrelated' : state === 'unresolved' ? 'unresolved' : 'linked' };
  });
  const registrations = edges.filter(edge => edge.status === 'linked' && edge.to.kind === 'registration');
  if (registrations.length > 1) for (const edge of registrations) edge.status = 'ambiguous-registration';
  return { anchor: node(anchor), edges };
}

// Single-passage subset of mapBioCSpan in
// research-evidence-extraction/scripts/check-literal-extraction-proposals.mjs.
function excerptAtVirtualBytes(passage, section, startByte, endByte) {
  if (passage.infons?.section_type !== section || typeof passage.text !== 'string' || passage.text.length > 8192) return null;
  const chars = Array.from(passage.text);
  const boundaries = [passage.offset];
  for (const char of chars) boundaries.push(boundaries.at(-1) + Buffer.byteLength(char, 'utf8'));
  const start = boundaries.indexOf(startByte);
  const end = boundaries.indexOf(endByte);
  return start < 0 || end <= start ? null : chars.slice(start, end).join('');
}

export function locateCodePointQuote(document, request) {
  const unresolved = reason => ({ state: 'unresolved', reason, locator: null });
  if (document.offsetUnit !== 'unicode-code-point' || request.offsetUnit !== document.offsetUnit) {
    return unresolved('undeclared-or-unsupported-offset-unit');
  }
  const { start, end, expectedQuote } = request;
  if (document.id !== request.pmid || !nonempty(document.id) || !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) || end <= start || !nonempty(expectedQuote)) return unresolved('invalid-request');
  const intervals = rows(document.passages).map(passage => {
    requireThat(typeof passage.text === 'string' && passage.text.length <= 8192 &&
      nonempty(passage.infons?.section_type) && Number.isSafeInteger(passage.offset) && passage.offset >= 0,
    'invalid passage');
    const chars = Array.from(passage.text);
    const limit = passage.offset + chars.length;
    requireThat(Number.isSafeInteger(limit), 'passage range overflow');
    return { passage, chars, limit };
  }).sort((a, b) => a.passage.offset - b.passage.offset);
  if (intervals.some((item, i) => i > 0 && item.passage.offset < intervals[i - 1].limit)) {
    return unresolved('overlapping-passages');
  }
  const target = intervals.find(item => start >= item.passage.offset && end <= item.limit);
  if (!target || target.passage.infons.section_type !== request.section) return unresolved('span-outside-section');
  const { passage, chars } = target;
  // Adapt only the selected passage to a virtual byte origin of zero. The
  // locator still pins the original document and uses its code-point offsets.
  const byteAt = index => Buffer.byteLength(chars.slice(0, index - passage.offset).join(''), 'utf8');
  const excerpt = excerptAtVirtualBytes({ ...passage, offset: 0 }, request.section, byteAt(start), byteAt(end));
  if (excerpt !== expectedQuote) return unresolved('quote-disagrees');
  return { state: 'located', excerpt, locator: { sourceId: document.id,
    sourceSha256: sha(JSON.stringify(document)), section: request.section, offsetUnit: document.offsetUnit, start, end } };
}

export function libraryHandoff({ requestId, edition, events }) {
  requireThat(nonempty(requestId) && nonempty(edition), 'invalid library request');
  let prior = '';
  let pending = false;
  let retrieved = false;
  const history = [...unique(events, event => event.id).values()].map(event => {
    requireThat(event.requestId === requestId && day(event.on) && event.on >= prior && nonempty(event.evidence), 'invalid event');
    prior = event.on;
    if (event.kind === 'pending') {
      pending = true;
      return { id: event.id, on: event.on, evidence: event.evidence, status: 'pending' };
    }
    requireThat(pending && event.kind === 'delivery' && nonempty(event.edition), 'invalid delivery');
    retrieved ||= event.edition === edition;
    return { id: event.id, on: event.on, edition: event.edition, evidence: event.evidence,
      status: event.edition === edition ? 'matching-edition' : 'wrong-edition' };
  });
  return { requestId, edition, history, retrieved };
}

export function pinnedLookup({ embeddingRevision, ...options }) {
  requireThat(nonempty(embeddingRevision), 'missing embedding revision');
  const lookup = replayLookup(options);
  return { ...lookup, embeddingRevision, literalIndexRevision: lookup.indexRevision,
    indexRevision: sha(JSON.stringify([lookup.indexRevision, embeddingRevision])) };
}
export { compareRanks };

// Compare current inventory to the last accepted baseline, not to a quarantined run.
export function corpusIntake(baseline, current) {
  const validate = row => {
    requireThat(pin(row.packageSha256) && ['cleared', 'disallowed'].includes(row.access) &&
      ['parsed', 'failed', 'not-parsed'].includes(row.parse), 'invalid inventory entry');
    return row.id;
  };
  const previous = unique(baseline, validate);
  const next = unique(current, validate);
  return { baselineSha256: sha(JSON.stringify(baseline)), currentSha256: sha(JSON.stringify(current)),
    entries: [...new Set([...next.keys(), ...previous.keys()])].map(id => {
      const before = previous.get(id);
      const now = next.get(id);
      const changes = [];
      if (!before) changes.push('added');
      if (!now) changes.push('not-listed');
      if (before?.access === 'cleared' && now?.access === 'disallowed') changes.push('revoked');
      if (before && now && before.packageSha256 !== now.packageSha256) changes.push('checksum-changed');
      if (now?.access === 'disallowed' && !changes.includes('revoked')) changes.push('disallowed');
      if (now?.parse === 'failed') changes.push('parse-failed');
      if (now?.parse === 'not-parsed') changes.push('not-parsed');
      const eligible = now?.access === 'cleared' && now.parse === 'parsed' &&
        !changes.includes('checksum-changed') && nonempty(now.textLocator) && pin(now.textSha256);
      return { id, changes, status: eligible ? 'eligible' : 'quarantined',
        ...(eligible ? { extraction: { locator: now.textLocator, sha256: now.textSha256 } } : {}) };
    }) };
}

// Strict, inert fixture grammar. No execution, entity expansion, error repair,
// URL resolution or arbitrary web-page parsing.
export function savedArticle({ html, permitted }) {
  const unavailable = reason => ({ status: 'no-usable-body', reason });
  if (permitted !== true) return unavailable('not-permitted');
  requireThat(typeof html === 'string' && html.length <= 16384, 'invalid fixture size');
  const allowed = new Set('html head title body main article section div nav header footer aside h1 h2 p'.split(' '));
  const boilerplate = new Set(['nav', 'header', 'footer', 'aside']);
  const stack = [];
  const tokens = /<[^>]*>|[^<]+/gy;
  const passages = [];
  const titles = [];
  let opened = false;
  let cursor = 0;
  for (let token; (token = tokens.exec(html)); ) {
    const offset = token.index;
    const raw = token[0];
    cursor = tokens.lastIndex;
    if (!raw.startsWith('<')) {
      if (!raw.trim()) continue;
      if (!stack.length || raw.includes('&')) return unavailable('unsupported-html');
      const leaf = stack.at(-1);
      const context = stack.slice(0, -1);
      if (leaf === 'title' && context.join('/') === 'html/head') titles.push(raw.trim());
      if (['h1', 'h2', 'p'].includes(leaf) && context[1] === 'body' && context.includes('article') &&
          !context.some(tag => boilerplate.has(tag))) {
        const start = offset + raw.length - raw.trimStart().length;
        const text = raw.trim();
        passages.push({ tag: leaf, text, start, end: start + text.length });
      }
      continue;
    }
    const tag = /^<(\/?)([a-z][a-z0-9]*)>$/.exec(raw);
    if (!tag || !allowed.has(tag[2])) return unavailable('unsupported-html');
    const [, close, name] = tag;
    if (close) {
      if (stack.pop() !== name) return unavailable('unbalanced-html');
    } else {
      if (!stack.length ? opened || name !== 'html' : name === 'html' || stack.length >= 12) {
        return unavailable('unsupported-structure');
      }
      opened = true;
      stack.push(name);
    }
  }
  if (!opened || cursor !== html.length || stack.length) return unavailable('incomplete-html');
  if (!passages.some(item => item.tag === 'p')) return unavailable('no-article-paragraph');
  const sourceSha256 = sha(html);
  return { status: 'body-located', title: titles.length === 1 ? titles[0] : null, sourceSha256,
    passages: passages.map(({ tag, text, start, end }) => ({ tag, text,
      locator: { sourceSha256, unit: 'utf16-code-unit', start, end } })) };
}
