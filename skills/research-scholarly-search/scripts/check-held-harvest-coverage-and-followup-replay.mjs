import { createHash } from 'node:crypto';
import { replayHeldHarvest } from './check-held-harvest-tombstone-replay.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const key = (...parts) => JSON.stringify(parts);
const token = value => typeof value === 'string' && value.length <= 96 &&
  /^[A-Za-z0-9]/.test(value) && !/[^A-Za-z0-9._:-]/.test(value);
const text = value => typeof value === 'string' && value.length <= 512 && Boolean(value.trim()) &&
  !/[\u0000-\u001f\u007f]/u.test(value) && Buffer.from(value).toString('utf8') === value;
const list = (value, max = 100) => Array.isArray(value) && value.length <= max;
const date = value => typeof value === 'string' && value.length === 10 && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function readHeld(input) {
  requireThat(Buffer.isBuffer(input?.bytes) && input.bytes.length > 0 && input.bytes.length <= 65536 &&
    digest(input.bytes) === input.sha256, 'Invalid held bytes or pin');
  const value = JSON.parse(input.bytes.toString('utf8'));
  requireThat(input.bytes.equals(Buffer.from(JSON.stringify(value) + '\n')), 'Expected compact UTF-8 JSON and LF');
  return value;
}

// The window declaration is held separately from the owner checker's exact batch format.
export function replayWindowedHarvest({ first, second, windows }) {
  const batches = [first, ...(second === undefined ? [] : [second])];
  const requested = readHeld(windows);
  requireThat(list(requested, 2) && requested.length === batches.length, 'Expected one window per held page');
  const receipt = replayHeldHarvest({ first, second });
  for (const [i, { batchSha256, from, through }] of requested.entries()) {
    const page = readHeld(batches[i]);
    requireThat(batchSha256 === batches[i].sha256 && date(from) && date(through) &&
      from <= through && through <= page.capturedOn && page.rows.every(row => from <= row.sourceDate && row.sourceDate <= through),
    'Window does not match held page');
    if (i) requireThat(requested[0].from <= from && from <= requested[0].through && requested[0].through < through,
      'Expected overlapping advancing windows');
  }
  return { ...receipt, windowsSha256: windows.sha256, windows: requested,
    uniqueIdentityCount: receipt.records.length };
}

// Channel receipts and the continuation are already held; nothing is scheduled or approved here.
export function replayChannelFollowup({ originals, followup }) {
  requireThat(Array.isArray(originals) && originals.length === 2, 'Expected two original receipts');
  const held = originals.map(input => ({ ...readHeld(input), sha256: input.sha256 }));
  const channels = held.map(receipt => receipt.channel);
  requireThat(channels.every(token) && new Set(channels).size === 2, 'Expected two distinct channels');
  const parentSha256 = digest(key('held-channel-snapshot/v1', ...held.map(receipt => receipt.sha256)));
  const next = followup === undefined ? null : { ...readHeld(followup), sha256: followup.sha256 };
  if (next) requireThat(next.parentSha256 === parentSha256 && channels.includes(next.channel), 'Stale or unbound parent');
  const works = new Map();
  const followupDecisions = [];
  for (const [index, capture] of [...held, ...(next ? [next] : [])].entries()) {
    requireThat(list(capture.rows), 'Invalid held receipt rows');
    const ids = new Set();
    for (const [offset, row] of capture.rows.entries()) {
      const { nativeId, identity, namespace, version } = row;
      requireThat(token(nativeId) && token(identity) && token(namespace) && token(version) && !ids.has(nativeId),
        'Invalid or duplicate receipt row');
      ids.add(nativeId);
      const id = key(namespace, identity, version);
      const existing = works.has(id);
      if (!existing) works.set(id, { namespace, identity, version, sightings: [] });
      const evidence = { channel: capture.channel, sha256: capture.sha256, nativeId, row: offset + 1 };
      works.get(id).sightings.push(evidence);
      if (index === 2) followupDecisions.push({ ...evidence, decision: existing ? 'linked' : 'appended' });
    }
  }
  return { parentSha256, state: next ? 'replayed' : 'awaiting-held-followup', originals: held,
    followupSha256: next?.sha256 ?? null, followupDecisions, records: [...works.values()] };
}

// Route planning uses supplied review questions and index cards, not live coverage claims.
export function planCoverage(cards, route) {
  requireThat(['intervention', 'education-mapping'].includes(route) && list(cards, 12), 'Invalid coverage route or cards');
  const roles = route === 'intervention' ? ['clinical-index', 'trial-registry'] : ['education-index', 'education-archive'];
  const seen = new Set();
  const planned = [];
  for (const card of cards) {
    const { id, role, status, reason } = card;
    requireThat(token(id) && !seen.has(id) && ['clinical-index', 'trial-registry', 'education-index', 'education-archive'].includes(role) &&
      ['held', 'unsearched'].includes(status) && text(reason), 'Invalid coverage card');
    seen.add(id);
    if (roles.includes(role)) planned.push({ id, role, status, reason });
  }
  return { route, planned, missingRoles: roles.filter(role => !planned.some(card => card.role === role)),
    gaps: planned.filter(card => card.status === 'unsearched').map(card => ({ ...card,
      consequence: card.role === 'trial-registry' ? 'registered but unpublished intervention studies not checked' : 'planned source not searched' })) };
}

// A complete empty export requires a terminal held page and an exact zero total.
// A discovery-only row remains an unverified lead under its actual route.
export function recordCoverageAttempts(input) {
  const attempts = readHeld(input);
  requireThat(list(attempts, 12) && attempts.length > 0, 'Invalid held attempts');
  const seen = new Set();
  return attempts.map(({ provider, query, status, reason, fallbackFor, expectedIds, page, total, leads }) => {
    requireThat(token(provider) && !seen.has(provider) && text(query) && list(expectedIds) && expectedIds.every(token) &&
      new Set(expectedIds).size === expectedIds.length && (fallbackFor === null || seen.has(fallbackFor)), 'Invalid attempt binding');
    seen.add(provider);
    const base = { provider, query, fallbackFor, equivalentCoverage: fallbackFor === null ? null : false, sha256: input.sha256 };
    if (status === 'failed' || status === 'discovery-only') {
      requireThat(text(reason) && page === null && total === null && list(leads) && leads.every(token) &&
        new Set(leads).size === leads.length && (status === 'failed' ? !leads.length : leads.length > 0), 'Invalid unverified attempt');
      return { ...base, status, reason, confirmedEmpty: false, exactCount: null, sentinelRecall: null,
        candidates: leads.map(id => ({ id, provider, identityStatus: 'unverified' })) };
    }
    requireThat(status === 'complete' && page?.number === 1 && page.hasMore === false && list(page.ids) &&
      page.ids.every(token) && new Set(page.ids).size === page.ids.length && total?.kind === 'exact' &&
      total.value === page.ids.length && list(leads) && !leads.length, 'Unverified terminal export');
    const found = expectedIds.filter(id => page.ids.includes(id));
    return { ...base, status: 'complete-held-export', confirmedEmpty: total.value === 0 && !expectedIds.length, exactCount: total.value,
      sentinelRecall: { expected: expectedIds, found, recall: expectedIds.length ? found.length / expectedIds.length : null },
      candidates: [] };
  });
}

// A local metadata worklist, not a registry adapter or a full-text check.
export function profileHeldMetadata(input) {
  const { provider, indexingStartYear, searches, harvest } = readHeld(input);
  requireThat(token(provider) && (indexingStartYear === null ||
    (Number.isInteger(indexingStartYear) && indexingStartYear >= 1000 && indexingStartYear <= 9999)) &&
    list(searches, 12) && list(harvest), 'Invalid metadata profile');
  const records = new Map();
  const queries = [];
  const queryIds = new Set();
  for (const { id, language, query, rows } of searches) {
    requireThat(token(id) && !queryIds.has(id) && ['tr', 'en'].includes(language) && text(query) && list(rows), 'Invalid held query');
    queryIds.add(id);
    const nativeIds = new Set();
    queries.push({ id, language, query });
    for (const [offset, row] of rows.entries()) {
      const { nativeId, nativeTitle, publishedOn, access } = row;
      requireThat(token(nativeId) && !nativeIds.has(nativeId) && text(nativeTitle) && date(publishedOn) &&
        (access?.state === 'not-checked' ? access.locator === null :
          ['inaccessible', 'accessible'].includes(access?.state) && text(access.locator)), 'Invalid held metadata row');
      nativeIds.add(nativeId);
      const record = records.get(nativeId) ?? { provider, nativeId, nativeTitle, publishedOn,
        indexing: { state: 'unverified', reason: indexingStartYear !== null && Number(publishedOn.slice(0, 4)) < indexingStartYear ?
          'before-stated-indexing-year' : 'no-held-index-entry' }, matches: [], harvest: [] };
      requireThat(record.nativeTitle === nativeTitle && record.publishedOn === publishedOn, 'Conflicting native metadata');
      record.matches.push({ queryId: id, row: offset + 1, access: { state: access.state, locator: access.locator } });
      records.set(nativeId, record);
    }
  }
  for (const [i, { nativeId, harvestedOn, locator }] of harvest.entries()) {
    const record = records.get(nativeId);
    requireThat(record && date(harvestedOn) && text(locator), 'Unbound or invalid harvest observation');
    record.harvest.push({ harvestedOn, locator, row: i + 1 });
  }
  return { sha256: input.sha256, provider, indexingStartYear, queries, metadataCount: records.size,
    records: [...records.values()] };
}

// Only a held exact redirect can resolve an obsolete identifier. Names are discovery hints.
export function crosswalkHeldInstitutes(input, lookup) {
  const { authority, institutes, redirects } = readHeld(input);
  requireThat(token(authority) && list(institutes) && list(redirects), 'Invalid public institute crosswalk');
  const byId = new Map();
  for (const { id, label, aliases } of institutes) {
    requireThat(token(id) && !byId.has(id) && text(label) && list(aliases, 20) && aliases.every(text), 'Invalid institute');
    byId.set(id, { id, label, aliases });
  }
  const byObsoleteId = new Map();
  for (const { obsoleteId, currentId, originalAlias, locator } of redirects) {
    requireThat(token(obsoleteId) && !byId.has(obsoleteId) && byId.has(currentId) && text(originalAlias) && text(locator),
      'Unbound institute redirect');
    if (!byObsoleteId.has(obsoleteId)) byObsoleteId.set(obsoleteId, []);
    byObsoleteId.get(obsoleteId).push({ obsoleteId, currentId, originalAlias, authority, locator, sha256: input.sha256 });
  }
  const basis = { lookup, authority, sha256: input.sha256 };
  if (lookup?.kind === 'obsolete-id' && token(lookup.value)) {
    const evidence = byObsoleteId.get(lookup.value) ?? [];
    const candidates = [...new Set(evidence.map(row => row.currentId))];
    return candidates.length === 1 ? { ...basis, status: 'resolved-from-held-redirect',
      institute: byId.get(candidates[0]), evidence } :
      { ...basis, status: candidates.length ? 'ambiguous' : 'unverified', candidates, evidence };
  }
  requireThat(lookup?.kind === 'name' && text(lookup.value), 'Expected an obsolete ID or name');
  const normalize = value => value.normalize('NFC').trim().toLowerCase();
  const candidates = [...byId.values()].filter(row => [row.label, ...row.aliases].some(name => normalize(name) === normalize(lookup.value)));
  return { ...basis, status: candidates.length > 1 ? 'ambiguous' : 'unverified', candidates, evidence: [] };
}
