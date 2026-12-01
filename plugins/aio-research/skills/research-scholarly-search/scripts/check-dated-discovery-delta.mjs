import { createHash } from 'node:crypto';
import { constants, lstatSync, openSync, fstatSync, readSync, closeSync } from 'node:fs';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 256 * 1024;
const MAX_HITS = 1000;
const PIN = /^[a-f0-9]{64}$/;
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/;
const reasons = ['title-match', 'category-match'];
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, names, where) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
  `${where}: unexpected or missing fields`);
}

function list(value, min, max, where) {
  requireThat(Array.isArray(value) && value.length >= min && value.length <= max, `${where}: invalid array length`);
}

function token(value) {
  return typeof value === 'string' && TOKEN.test(value);
}

function text(value, max) {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0 &&
    !/[\u0000-\u001f\u007f]/.test(value) && Buffer.from(value, 'utf8').toString('utf8') === value;
}

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || value.length !== 10) return false;
  const t = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+t) && t.toISOString().slice(0, 10) === value;
}

function parsePinned(bytes, pin, label) {
  requireThat(typeof pin === 'string' && pin.length === 64 && PIN.test(pin), `${label}: invalid SHA-256 pin`);
  requireThat(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_BYTES, `${label}: invalid byte length`);
  requireThat(createHash('sha256').update(bytes).digest('hex') === pin, `${label}: SHA-256 mismatch`);
  let raw, data;
  try {
    requireThat(!bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), 'BOM');
    raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    data = JSON.parse(raw);
  } catch {
    throw new Error(`${label}: expected UTF-8 JSON without BOM`);
  }
  // JSON.parse has already checked grammar. Scan tokens to reject shadowed keys
  // (including escaped aliases) rather than accepting JSON.parse's last value.
  const stack = [];
  for (const [part, key] of raw.matchAll(/("(?:[^"\\]|\\[\s\S])*")(\s*:)?|[{}\[\]]/g)) {
    if (part === '{') stack.push(new Set());
    else if (part === '[') stack.push(null);
    else if (part === '}' || part === ']') stack.pop();
    else if (key && part.endsWith(':')) {
      const keys = stack.at(-1);
      const name = JSON.parse(key);
      requireThat(!keys.has(name), `${label}: duplicate JSON key`);
      keys.add(name);
    }
  }
  return data;
}

function snapshot(data, label) {
  fields(data, ['capturedOn', 'window', 'feeds', 'enrichment'], label);
  fields(data.window, ['from', 'through'], `${label} window`);
  const { from, through } = data.window;
  requireThat(date(from) && date(through) && date(data.capturedOn) && from <= through && through <= data.capturedOn,
    `${label}: invalid capture date or window`);
  list(data.feeds, 1, 8, `${label} feeds`);
  const feeds = new Map(), hits = [], observed = new Set();
  for (const feed of data.feeds) {
    fields(feed, ['id', 'source', 'query', 'pages', 'failure'], `${label} feed`);
    requireThat(token(feed.id) && token(feed.source) && text(feed.query, 512) && !feeds.has(feed.id), `${label}: invalid feed identity or query`);
    list(feed.pages, feed.failure === null ? 1 : 0, 16, `${label} pages`);
    if (feed.failure !== null) {
      fields(feed.failure, ['code', 'detail'], `${label} feed failure`);
      requireThat(['timeout', 'error', 'denied'].includes(feed.failure.code) && text(feed.failure.detail, 256), `${label}: invalid feed failure`);
    }
    const pages = [];
    for (const [i, page] of feed.pages.entries()) {
      fields(page, ['number', 'hasMore', 'rows'], `${label} page`);
      requireThat(page.number === i + 1 && typeof page.hasMore === 'boolean' &&
        (page.hasMore || (i === feed.pages.length - 1 && feed.failure === null)), `${label}: invalid page sequence`);
      list(page.rows, 0, 100, `${label} page rows`);
      for (const row of page.rows) {
        fields(row, ['nativeId', 'version', 'date', 'title', 'reason'], `${label} row`);
        requireThat(token(row.nativeId) && Number.isSafeInteger(row.version) && row.version > 0 &&
          date(row.date) && row.date <= data.capturedOn && text(row.title, 512) && reasons.includes(row.reason), `${label}: invalid metadata row`);
        requireThat(hits.length < MAX_HITS, `${label}: too many metadata rows`);
        hits.push({ ...row, source: feed.source, feed: feed.id, page: page.number });
        observed.add(JSON.stringify([feed.source, row.nativeId, row.version]));
      }
      pages.push({ number: page.number, hasMore: page.hasMore, rowCount: page.rows.length });
    }
    const state = feed.failure !== null ? 'failed' : pages.at(-1).hasMore ? 'incomplete' : 'complete';
    feeds.set(feed.id, { id: feed.id, source: feed.source, query: feed.query, pages, state, failure: feed.failure });
  }
  list(data.enrichment, 0, MAX_HITS, `${label} enrichment`);
  const attempted = new Set();
  for (const entry of data.enrichment) {
    fields(entry, ['source', 'nativeId', 'version', 'state', 'detail'], `${label} enrichment entry`);
    const key = JSON.stringify([entry.source, entry.nativeId, entry.version]);
    requireThat(token(entry.source) && token(entry.nativeId) && Number.isSafeInteger(entry.version) &&
      observed.has(key) && !attempted.has(key) && ['not-attempted', 'incomplete', 'failed', 'denied'].includes(entry.state) &&
      text(entry.detail, 256), `${label}: invalid, duplicate or unlinked enrichment`);
    attempted.add(key);
  }
  return { ...data, feeds, hits };
}

const byIdentity = (a, b) => cmp(a.source, b.source) || cmp(a.nativeId, b.nativeId);
const byReason = (a, b) => reasons.indexOf(a.reason) - reasons.indexOf(b.reason);

export function compareDatedDiscovery(baselineBytes, baselinePin, currentBytes, currentPin) {
  const baseline = snapshot(parsePinned(baselineBytes, baselinePin, 'baseline'), 'baseline');
  const current = snapshot(parsePinned(currentBytes, currentPin, 'current'), 'current');
  requireThat(baseline.capturedOn < current.capturedOn && baseline.window.from <= current.window.from &&
    current.window.from <= baseline.window.through && baseline.window.through < current.window.through,
  'expected overlapping, advancing dated snapshots');
  for (const [id, feed] of baseline.feeds) {
    const next = current.feeds.get(id);
    requireThat(!next || (next.query === feed.query && next.source === feed.source), 'feed definition changed');
  }

  const works = new Map(), candidates = new Map(), repeated = [], outOfWindow = [], historical = [];
  for (const [label, { hits, window }] of [['baseline', baseline], ['current', current]]) {
    for (const hit of hits) {
      const { source, nativeId, version, date, title, reason, feed, page } = hit;
      const key = JSON.stringify([source, nativeId]);
      const work = works.get(key) ?? { source, nativeId, versions: new Map(), baselineLatest: 0 };
      works.set(key, work);
      const existing = work.versions.get(version);
      requireThat(!existing || (existing.date === date && existing.title === title), 'conflicting metadata for the same native revision');
      const observation = { snapshot: label, feed, page, reason };
      const revision = existing ?? { version, date, title, observations: [] };
      revision.observations.push(observation);
      work.versions.set(version, revision);
      const evidence = { ...hit, snapshot: label };
      if (label === 'baseline') work.baselineLatest = Math.max(work.baselineLatest, version);
      if (date < window.from || date > window.through) outOfWindow.push(evidence);
      else if (label === 'current') {
        if (existing) repeated.push(evidence);
        if (existing?.observations.some(o => o.snapshot === 'baseline')) continue;
        if (version <= work.baselineLatest) {
          if (!existing) historical.push(evidence);
          continue;
        }
        const best = candidates.get(key);
        if (!best || best.version < version || (best.version === version && byReason(hit, best) < 0)) {
          candidates.set(key, { ...hit, disposition: work.baselineLatest ? 'revised' : 'new' });
        }
      }
    }
  }

  const ranked = [...candidates.values()].sort((a, b) => byReason(a, b) || byIdentity(a, b))
    .map((hit, i) => ({ ...hit, rank: i + 1 }));
  const snapshots = [['baseline', baseline, baselinePin], ['current', current, currentPin]].map(([snapshot, data, sha256]) => ({
    snapshot, sha256, capturedOn: data.capturedOn, window: data.window, feeds: [...data.feeds.values()],
  }));
  return {
    snapshots,
    partialCoverage: snapshots.some(({ feeds }) => feeds.some(({ state }) => state !== 'complete')) ||
      [...baseline.feeds.keys()].some(id => !current.feeds.has(id)),
    missingCurrentFeeds: [...baseline.feeds.keys()].filter(id => !current.feeds.has(id)),
    new: ranked.filter(hit => hit.disposition === 'new'),
    revised: ranked.filter(hit => hit.disposition === 'revised'),
    repeated, outOfWindow, historical,
    history: [...works.values()].sort(byIdentity).map(({ source, nativeId, versions }) => ({
      source, nativeId, revisions: [...versions.values()].sort((a, b) => a.version - b.version),
    })),
    enrichment: [['baseline', baseline], ['current', current]].flatMap(([snapshot, data]) =>
      data.enrichment.map(entry => ({ ...entry, snapshot }))),
  };
}

function readLocal(path) {
  // Reject UNC/device paths and URLs; only read bounded regular files.
  const local = name => !/^[\\/]{2}|^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(name);
  requireThat(local(path) && local(resolve(path)), 'expected a local path');
  requireThat(lstatSync(path).isFile() && local(realpathSync(path)), 'expected a regular local file');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && stat.size > 0 && stat.size <= MAX_BYTES, 'invalid input file size or type');
    const buffer = Buffer.alloc(stat.size + 1);
    let total = 0;
    while (total < buffer.length) {
      const size = readSync(fd, buffer, total, buffer.length - total, null);
      if (size === 0) break;
      total += size;
    }
    requireThat(total === stat.size, 'input size changed during read');
    return buffer.subarray(0, total);
  } finally {
    closeSync(fd);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [baseline, baselinePin, current, currentPin] = process.argv.slice(2);
    requireThat(process.argv.length === 6 && [baselinePin, currentPin].every(pin => pin?.length === 64 && PIN.test(pin)),
      'usage: node check-dated-discovery-delta.mjs BASELINE BASELINE_SHA256 CURRENT CURRENT_SHA256');
    const report = compareDatedDiscovery(readLocal(baseline), baselinePin, readLocal(current), currentPin);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`dated-discovery-delta: ${error.code ?? error.message}\n`);
    process.exitCode = 1;
  }
}
