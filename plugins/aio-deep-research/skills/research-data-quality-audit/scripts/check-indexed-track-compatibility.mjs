import { createHash } from 'node:crypto';
import { id, count, keys } from './bounded-keyed-receipt-guards.mjs';

const label = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const halfOpen = '[start,end)';
const maxLength = 64;
const wholeAxis = ({ reference, axis, length }) => ({ reference, axis, start: 0, end: length, endpoints: halfOpen });

// Read only the fixture's bounded, compact JSON byte representation, never a path.
function parseToyFile(text) {
  if (typeof text !== 'string' || text.length > 16384) return null;
  let source;
  try { source = JSON.parse(text); } catch { return null; }
  if (JSON.stringify(source) !== text || !label(source?.reference) || !label(source.axis) ||
      !label(source.normalization) || !Number.isSafeInteger(source.length) || source.length < 1 ||
      source.length > maxLength || !Array.isArray(source.intervals) || source.intervals.length > 64 ||
      source.intervals.some(row => !label(row?.id) || !Number.isFinite(row.value))) return null;
  return source;
}

function verifyFile(text, index) {
  const source = parseToyFile(text);
  if (!source) return { status: 'invalid-toy-file' };
  const pins = auditIndexedSpans(source, index, wholeAxis(source));
  if (pins.status !== 'checked') return pins;
  const entries = pins.clipped.map(({ id, start, end }) => [id, start, end]);
  if (!Array.isArray(index.entries) || index.entries.length !== entries.length ||
      entries.some((expected, i) => {
        const actual = index.entries[i];
        return !Array.isArray(actual) || actual.length !== 3 || expected.some((value, j) => actual[j] !== value);
      })) return { status: 'index-entry-mismatch' };
  return { source, pins };
}

export function buildToyIndex(text) {
  const source = parseToyFile(text);
  if (!source) throw new TypeError('Invalid toy file');
  const index = { reference: source.reference, sourceSha256: sha(text) };
  const result = auditIndexedSpans(source, index, wholeAxis(source));
  if (result.status !== 'checked') throw new TypeError(result.status);
  return { ...index, entries: result.clipped.map(({ id, start, end }) => [id, start, end]) };
}

export function queryToyIndex(text, index, window) {
  const verified = verifyFile(text, index);
  if (!verified.source) return verified;
  const { source } = verified;
  const receipt = auditIndexedSpans(source, index, window);
  if (receipt.status !== 'checked') return receipt;
  const start = window.endpoints === halfOpen ? window.start : window.start - 1;
  const indexedHits = index.entries.filter(([, lo, hi]) => lo < window.end && start < hi).map(([id]) => id);
  const hitIds = new Set(indexedHits);
  return { ...receipt, indexedHits, count: indexedHits.length,
    original: source.intervals.filter(row => hitIds.has(row.id)), originalWindow: { ...window } };
}

export function summarizeToyTrack(text, index) {
  const verified = verifyFile(text, index);
  if (!verified.source) return verified;
  const { source, pins } = verified;
  const rows = new Map(source.intervals.map(row => [row.id, row]));
  const held = new Set(pins.pairs.flat());
  const accepted = pins.clipped.filter(row => !held.has(row.id));
  const coverage = Array.from({ length: source.length }, (_, offset) => {
    const row = accepted.find(({ start, end }) => start <= offset && offset < end);
    return row ? { offset, state: 'observed', value: rows.get(row.id).value } :
      { offset, state: pins.clipped.some(({ start, end }) => start <= offset && offset < end) ? 'held' : 'absent', value: null };
  });
  const plot = accepted.map(({ id, start, end }) => ({ id, value: rows.get(id).value,
    marks: '.'.repeat(start) + '#'.repeat(end - start) + '.'.repeat(source.length - end) }));
  return { status: 'checked', overlaps: pins.pairs, acceptedIds: accepted.map(row => row.id), plot, coverage };
}

export function compareToyTracks(leftText, leftIndex, rightText, rightIndex) {
  const left = verifyFile(leftText, leftIndex);
  const right = verifyFile(rightText, rightIndex);
  if (!left.source || !right.source) return { status: 'unverified-track', comparable: false };
  const fields = ['reference', 'axis', 'length', 'normalization'];
  const mismatches = fields.filter(field => left.source[field] !== right.source[field]);
  return { status: mismatches.length ? 'blocked' : 'compatible', comparable: !mismatches.length, mismatches };
}

const recordSha = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');

export function intervalReceipt(source, index, query) {
  if (index.reference !== source.reference || query.reference !== source.reference ||
      source.intervals.some(row => row.reference !== source.reference)) return { status: 'reference-mismatch' };
  if (index.sourceSha256 !== recordSha(source)) return { status: 'stale-index' };
  const valid = ({ start, end }) => Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start;
  if (query.endpoints !== '[start,end)' || !valid(query) || !source.intervals.every(valid)) return { status: 'invalid-interval-contract' };
  const hits = source.intervals.filter(row => row.start < query.end && row.end > query.start);
  const slices = hits.map(row => [Math.max(row.start, query.start), Math.min(row.end, query.end)]).sort(([a], [b]) => a - b);
  let covered = 0, cursor = query.start;
  for (const [start, end] of slices) {
    covered += Math.max(0, end - Math.max(start, cursor));
    cursor = Math.max(cursor, end);
  }
  return { status: 'checked', endpoints: query.endpoints, hits: hits.map(row => row.id), covered };
}

const digest = value => sha(JSON.stringify(value));

// Bind the original toy archive before converting named axes to one canonical convention.
export function auditIndexedSpans(source, index, query) {
  if (!id(source?.reference) || !id(source.axis) || !count(source.length) || !source.length ||
      !keys(source.intervals) || !query) return { status: 'invalid-interval-contract' };
  if (!index) return { status: 'missing-index' };
  if (index.reference !== source.reference || query.reference !== source.reference ||
      source.intervals.some(row => row.reference !== source.reference)) return { status: 'reference-mismatch' };
  if (index.sourceSha256 !== digest(source)) return { status: 'stale-index' };
  function convert(row) {
    if (row.axis !== source.axis || !count(row.start) || !count(row.end)) return null;
    const start = row.endpoints === '[start,end)' ? row.start : row.endpoints === '[first,last]' && row.start >= 1 ? row.start - 1 : -1;
    return start >= 0 && row.end > start && row.end <= source.length ? { ...row, start, endpoints: '[start,end)' } : null;
  }
  const ranges = source.intervals.map(convert), window = convert(query);
  if (!window || ranges.includes(null)) return { status: 'invalid-interval-contract' };
  const normalized = { ...source, intervals: ranges };
  const result = intervalReceipt(normalized, { reference: index.reference, sourceSha256: digest(normalized) }, window);
  const hits = new Set(result.hits);
  const clipped = ranges.filter(r => hits.has(r.id)).map(r => ({ id: r.id, start: Math.max(window.start, r.start), end: Math.min(window.end, r.end) }));
  const pairs = clipped.flatMap((a, i) => clipped.slice(i + 1).filter(b => a.start < b.end && b.start < a.end).map(b => [a.id, b.id]));
  return { ...result, sourceSha256: index.sourceSha256, axis: source.axis, clipped, pairs };
}
