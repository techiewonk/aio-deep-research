import { createHash } from 'node:crypto';
import { compareDatedDiscovery } from './check-dated-discovery-delta.mjs';

const MAX_BYTES = 256 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = value => typeof value === 'string' && value.length === 64 && /^[0-9a-f]{64}$/.test(value);
const cursor = value => typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[^!-~]/.test(value);
const text = (value, max) => typeof value === 'string' && value.length <= max && value.trim() && !/[\u0000-\u001f\u007f]/.test(value) && Buffer.from(value).toString('utf8') === value;
const key = ({ source, nativeId, version }) => JSON.stringify([source, nativeId, version]);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, names, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
  `${label}: unexpected or missing fields`);
}

function sidecar(bytes, expected, label) {
  requireThat(pin(expected), `${label}: invalid SHA-256 pin`);
  requireThat(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_BYTES, `${label}: invalid byte length`);
  requireThat(sha256(bytes) === expected, `${label}: SHA-256 mismatch`);
  let data;
  try {
    data = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new Error(`${label}: expected JSON`);
  }
  // Exact round trip also rejects duplicate keys, BOMs, and invalid UTF-8.
  requireThat(bytes.equals(Buffer.from(JSON.stringify(data) + '\n')), `${label}: expected compact UTF-8 JSON and LF`);
  return data;
}

export function replayResumableDiscovery({ baseline, current, continuation, assessment }) {
  // Validate both original snapshots before using or changing any of their content.
  const held = compareDatedDiscovery(baseline.bytes, baseline.sha256, current.bytes, current.sha256);
  const replay = sidecar(continuation.bytes, continuation.sha256, 'continuation');
  fields(replay, ['checkpoint', 'heldResponse'], 'continuation');
  const { checkpoint, heldResponse } = replay;
  fields(checkpoint, ['currentSha256', 'feed', 'afterPage', 'nextCursor'], 'checkpoint');
  fields(heldResponse, ['requestedCursor', 'nextCursor', 'page'], 'held response');
  fields(heldResponse.page, ['number', 'hasMore', 'rows'], 'held page');
  const { page } = heldResponse;
  requireThat(checkpoint.currentSha256 === current.sha256, 'checkpoint belongs to a different current snapshot');
  const feed = held.snapshots[1].feeds.find(({ id }) => id === checkpoint.feed);
  requireThat(feed?.state === 'incomplete' && checkpoint.afterPage === feed.pages.at(-1).number,
    'checkpoint must follow the last held page of an incomplete feed');
  requireThat(cursor(checkpoint.nextCursor) && heldResponse.requestedCursor === checkpoint.nextCursor,
    'held response does not use the saved cursor');
  requireThat(page.number === checkpoint.afterPage + 1, 'held response does not advance one page');
  requireThat((page.hasMore === true && cursor(heldResponse.nextCursor) && heldResponse.nextCursor !== checkpoint.nextCursor) ||
    (page.hasMore === false && heldResponse.nextCursor === null), 'held response has inconsistent next cursor');

  const effective = JSON.parse(current.bytes.toString('utf8'));
  effective.feeds.find(({ id }) => id === feed.id).pages.push(page);
  const effectiveBytes = Buffer.from(JSON.stringify(effective) + '\n');
  const result = compareDatedDiscovery(baseline.bytes, baseline.sha256, effectiveBytes, sha256(effectiveBytes));
  const runSha256 = sha256(JSON.stringify(['resumable-discovery/v1', baseline.sha256, current.sha256, continuation.sha256]));
  const entries = sidecar(assessment.bytes, assessment.sha256, 'assessment');
  const candidates = new Map([...result.new, ...result.revised].map(hit => [key(hit), hit]));
  requireThat(Array.isArray(entries) && entries.length === candidates.size, 'assessment needs one relevance entry per eligible revision');
  const scores = new Map();
  for (const entry of entries) {
    fields(entry, ['runSha256', 'source', 'nativeId', 'version', 'score', 'reason', 'enrichment'], 'relevance entry');
    requireThat(entry.runSha256 === runSha256, 'relevance entry belongs to a different run');
    const id = key(entry);
    requireThat(candidates.has(id) && !scores.has(id), 'relevance entry must name a distinct eligible current revision');
    requireThat(Number.isSafeInteger(entry.score) && entry.score >= 0 && entry.score <= 100 && text(entry.reason, 256), 'invalid relevance score or reason');
    if (entry.enrichment !== null) {
      fields(entry.enrichment, ['scope', 'locator', 'text'], 'enrichment');
      requireThat(entry.enrichment.scope === 'abstract-only' && text(entry.enrichment.locator, 128) && text(entry.enrichment.text, 1024),
        'enrichment must be labeled abstract-only and include a locator and text');
    }
    scores.set(id, entry);
  }
  const ranked = [...candidates].map(([id, hit]) => ({ hit, entry: scores.get(id) }))
    .sort((a, b) => b.entry.score - a.entry.score || a.hit.rank - b.hit.rank);
  const rankedHits = ranked.map(({ hit, entry }, i) => ({
    ...hit, rank: i + 1, relevance: { runSha256, score: entry.score, reason: entry.reason },
  }));
  return {
    ...result,
    runSha256,
    assessmentSha256: assessment.sha256,
    replay: {
      continuationSha256: continuation.sha256,
      checkpoint,
      requestedCursor: heldResponse.requestedCursor,
      receivedPage: page.number,
      nextCursor: heldResponse.nextCursor,
      state: result.snapshots[1].feeds.find(({ id }) => id === feed.id).state,
    },
    rankBasis: 'Recorded current-run relevance score descending; ties use title-match before category-match, then source and native ID.',
    new: rankedHits.filter(hit => hit.disposition === 'new'),
    revised: rankedHits.filter(hit => hit.disposition === 'revised'),
    abstractEnrichment: ranked.flatMap(({ entry }) => entry.enrichment === null ? [] : [{
      source: entry.source, nativeId: entry.nativeId, version: entry.version, runSha256, ...entry.enrichment,
    }]),
  };
}
