import { auditOccurrenceIntake } from './check-batch-occurrence-recording-and-retention-audits.mjs';

const label = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
const opaque = value => typeof value === 'string' && /^r\d{3}$/.test(value);
function boundedRows(rows) {
  if (!Array.isArray(rows) || rows.length > 256) throw new TypeError('Invalid fixture rows');
  const ids = new Set();
  for (const row of rows) {
    if (!opaque(row?.id) || ids.has(row.id)) throw new TypeError('Invalid or repeated opaque row ID');
    ids.add(row.id);
  }
}

function keyCounts(rows, keyOf) {
  const counts = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export function reviewFieldCards(dataset, policy) {
  const rows = dataset?.rows;
  boundedRows(rows);
  if (rows.some(row => !label(row.occurrenceId))) throw new TypeError('Invalid occurrence label');
  const counts = keyCounts(rows, row => row.occurrenceId);
  const base = auditOccurrenceIntake(dataset, policy);
  const kept = new Map(base.retained.map(({ id, coverage }) => [id, coverage]));
  const held = new Map(base.quarantined.map(({ id, reasons }) => [id, reasons]));
  const retained = [], quarantined = [];
  for (const { id, occurrenceId } of rows) {
    const reasons = [...(held.get(id) ?? [])];
    if (counts.get(occurrenceId) > 1) reasons.push('duplicate-occurrence-id');
    if (reasons.length) quarantined.push({ id, reasons });
    else retained.push({ id, coverage: kept.get(id) });
  }
  return { ...base, retained, quarantined };
}

export const TOY_RULE_RELEASE = 'paper-export-r1';
const terms = new Set(['card-open', 'card-closed']);

// Reports only fixture IDs, rule codes and totals. A mismatched release produces no ledger.
export function reviewPaperExport({ release, rows } = {}) {
  if (release !== TOY_RULE_RELEASE) return { status: 'blocked', reason: 'rule-release-mismatch' };
  boundedRows(rows);
  if (rows.some(row => !label(row.domain) || !label(row.entry))) throw new TypeError('Invalid fixture key');
  const keyOf = ({ domain, entry }) => JSON.stringify([domain, entry]);
  const counts = keyCounts(rows, keyOf);
  const retained = [], quarantined = [];
  for (const row of rows) {
    const reasons = [];
    if (!terms.has(row.term)) reasons.push('bad-domain-term');
    if (counts.get(keyOf(row)) > 1) reasons.push('duplicate-compound-key');
    if (reasons.length) quarantined.push({ id: row.id, reasons });
    else retained.push(row.id);
  }
  return { status: 'reviewed', release, retained, quarantined,
    counts: { input: rows.length, retained: retained.length, quarantined: quarantined.length } };
}

const HALF_OPEN = 'zero-based-half-open';
const CLOSED = 'one-based-closed';
const limit = 1000000;
function readOffsets(track) {
  if (!label(track?.assembly) || !label(track.reference)) throw new TypeError('Missing track identity');
  const { convention, offsets } = track;
  if (convention !== HALF_OPEN && convention !== CLOSED) throw new TypeError('Missing or unsupported coordinate declaration');
  if (!Array.isArray(offsets) || offsets.length !== 2) throw new TypeError('Invalid offset pair');
  const [start, end] = offsets;
  const closed = convention === CLOSED;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end > limit ||
      (closed ? start < 1 || end < start : start < 0 || end <= start)) throw new TypeError('Invalid offsets');
  return { assembly: track.assembly, reference: track.reference, convention, offsets: [start, end] };
}

export function convertToyTrack(track) {
  const source = readOffsets(track);
  const [start, end] = source.offsets;
  return { ...source, convention: HALF_OPEN,
    offsets: [source.convention === CLOSED ? start - 1 : start, end],
    original: { convention: source.convention, offsets: source.offsets } };
}

export function compareToyTracks(left, right) {
  const a = readOffsets(left), b = readOffsets(right);
  if (a.assembly !== b.assembly) return { status: 'blocked', reason: 'mixed-assembly' };
  if (a.reference !== b.reference) return { status: 'blocked', reason: 'mixed-reference' };
  if (a.convention !== HALF_OPEN || b.convention !== HALF_OPEN) {
    return { status: 'blocked', reason: 'explicit-conversion-required' };
  }
  const start = Math.max(a.offsets[0], b.offsets[0]);
  const end = Math.min(a.offsets[1], b.offsets[1]);
  return { status: 'compared', overlap: start < end ? [start, end] : null, width: Math.max(0, end - start) };
}

export function compareToyManifest(manifest, query) {
  const { track, index, collection } = manifest ?? {};
  if (!label(collection) || !label(index?.assembly) || !label(index.reference)) throw new TypeError('Invalid index declaration');
  const checked = readOffsets(track);
  if (index.assembly !== checked.assembly || index.reference !== checked.reference) {
    return { status: 'blocked', reason: 'index-reference-mismatch' };
  }
  const result = compareToyTracks(track, query);
  if (result.status !== 'compared') return result;
  const provenance = value => {
    // Recompute from declared original rather than blindly echoing conflicting origin metadata.
    const { convention, offsets } = value.original ?? value;
    const opened = convertToyTrack({ assembly: value.assembly, reference: value.reference, convention, offsets });
    if (opened.offsets.some((offset, i) => offset !== value.offsets[i])) throw new TypeError('Conflicting original offsets');
    return opened.original;
  };
  return { ...result, original: { track: provenance(track), query: provenance(query) } };
}
