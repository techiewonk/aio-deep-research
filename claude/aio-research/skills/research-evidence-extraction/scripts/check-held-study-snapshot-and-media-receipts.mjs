// Bounded replay for trusted, already reviewed local derivatives; no I/O or discovery.
import { createHash } from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const token = value => typeof value === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) && value.length <= 16;
const integer = (value, min) => Number.isSafeInteger(value) && value >= min;
function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function pinned(artifact) {
  const { bytes, sha256 } = artifact;
  requireThat(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 64 * 1024, 'invalid artifact size');
  requireThat(hash(bytes) === sha256, 'artifact digest mismatch');
  const source = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  requireThat(record(source) && token(source.id) && token(source.revision), 'invalid source identity');
  return { source, pin: { sourceId: source.id, revision: source.revision, sha256 } };
}

function location(at) {
  requireThat(integer(at?.page, 1) && token(at.label), 'invalid page locator');
  return { page: at.page, label: at.label };
}

export function extractStudy(artifact, requests) {
  const { source, pin } = pinned(artifact);
  requireThat(token(source.table?.id) && list(source.table.rows) && list(requests), 'invalid study table');
  const page = location(source.table);
  const rows = new Map();
  for (const row of source.table.rows) {
    requireThat(integer(row?.row, 1) && !rows.has(row.row) && token(row.experiment) && record(row.outcomes), 'invalid study row');
    rows.set(row.row, row);
  }
  return requests.map(({ experiment, row, outcome }) => {
    const found = rows.get(row);
    requireThat(token(experiment) && found?.experiment === experiment, 'outcome row belongs to another experiment or is absent');
    requireThat(token(outcome) && Object.hasOwn(found.outcomes, outcome), 'outcome has no recorded state');
    const field = found.outcomes[outcome];
    const { status, value } = field;
    requireThat(record(field) && (status === 'reported' ? Number.isFinite(value) :
      ['unreported', 'unavailable', 'not-applicable'].includes(status) && !Object.hasOwn(field, 'value')), 'invalid study outcome state');
    return { experiment, outcome, status, ...(status === 'reported' ? { value } : {}),
      locator: { ...pin, ...page, table: source.table.id, row } };
  });
}

export function compareImaging(left, right) {
  const reports = [left, right].map(artifact => {
    const { source, pin } = pinned(artifact);
    const { metric, sampleSet, modality, task, evidenceStage } = source;
    requireThat([metric?.name, metric?.unit, metric?.split, sampleSet, modality, task].every(token) &&
      typeof metric.definition === 'string' && metric.definition.trim().length > 0 && metric.definition.length <= 256 &&
      ['benchmark', 'deployment-observation'].includes(evidenceStage), 'invalid imaging report');
    return { name: metric.name, definition: metric.definition, unit: metric.unit, split: metric.split,
      sampleSet, modality, task, evidenceStage, definitionLocator: { ...pin, ...location(metric), section: 'metric-definition' } };
  });
  const differences = ['name', 'definition', 'unit', 'split', 'sampleSet', 'modality', 'task']
    .filter(key => reports[0][key] !== reports[1][key]);
  return { reports, comparison: differences.length ? 'withheld' : 'compatible-as-recorded', differences,
    deploymentInference: reports.some(report => report.evidenceStage === 'benchmark') ? 'unsupported-by-benchmark' : 'requires-review' };
}

export function snapshotReceipt(artifact, fields) {
  const { source, pin } = pinned(artifact);
  const { capturedAt, values, blocked } = source;
  requireThat(typeof capturedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(capturedAt) &&
    Number.isFinite(Date.parse(capturedAt)) && new Date(capturedAt).toISOString() === capturedAt &&
    record(values) && list(blocked) && blocked.every(key => token(key) && !Object.hasOwn(values, key)) &&
    list(fields) && fields.length > 0 && fields.every(token) && new Set(fields).size === fields.length, 'invalid saved snapshot');
  const observations = fields.map(field => ({ locator: `/values/${field}`,
    status: blocked.includes(field) ? 'inaccessible' : !Object.hasOwn(values, field) ? 'not-captured' :
      values[field] === '' ? 'observed-empty' : 'observed-present' }));
  const observed = observations.filter(row => row.status.startsWith('observed-')).length;
  return { ...pin, capturedAt, coverage: { observed, expected: fields.length, status: observed === fields.length ? 'complete' : 'partial' }, observations };
}

function timedEvidence(artifact) {
  const { source, pin } = pinned(artifact);
  if (typeof source.transcript === 'string' && !Object.hasOwn(source, 'cues')) {
    return { source, pin, opening: null, duplicateCaptions: [] };
  }
  requireThat(list(source.cues) && source.cues.length > 0, 'invalid timed opening');
  const seen = new Map();
  const duplicateCaptions = [];
  let priorEnd = 0;
  for (const [index, cue] of source.cues.entries()) {
    requireThat(integer(cue?.startMs, priorEnd) && integer(cue?.endMs, cue.startMs + 1) &&
      typeof cue.text === 'string' && cue.text.trim().length > 0 && cue.text.length <= 512, 'invalid caption cue');
    priorEnd = cue.endMs;
    const locator = { ...pin, cue: index + 1, startMs: cue.startMs, endMs: cue.endMs };
    const text = cue.text.trim().replace(/\s+/g, ' ');
    if (seen.has(text)) duplicateCaptions.push({ original: seen.get(text), duplicate: locator });
    else seen.set(text, locator);
  }
  return { source, pin, opening: { ...pin, startMs: source.cues[0].startMs, endMs: priorEnd }, duplicateCaptions };
}

export function compareOpenings(left, right) {
  const evidence = [timedEvidence(left), timedEvidence(right)];
  const openings = evidence.map(({ pin, opening, duplicateCaptions }) => ({ ...pin,
    interval: opening ? { startMs: opening.startMs, endMs: opening.endMs } : null, duplicateCaptions }));
  if (evidence.some(({ opening }) => !opening)) return { openings, status: 'withheld-untimed-source' };
  const [a, b] = evidence.map(({ opening }) => opening.endMs - opening.startMs);
  return { openings, status: 'intervals-compared', durationDifferenceMs: b - a };
}

// This verifier interprets only the four grayscale bytes of a first-party 2x2 frame.
export function verifyBrightPixel(artifact, { atMs, x, y }) {
  const { source, pin, opening } = timedEvidence(artifact);
  requireThat(integer(atMs, 0) && [0, 1].includes(x) && [0, 1].includes(y), 'invalid frame locator');
  if (!opening || atMs < opening.startMs || atMs >= opening.endMs || source.frames === undefined) {
    return { status: 'withheld-no-frame' };
  }
  requireThat(list(source.frames), 'invalid frame records');
  const frames = new Map();
  for (const frame of source.frames) {
    requireThat(integer(frame?.atMs, opening.startMs) && frame.atMs < opening.endMs && !frames.has(frame.atMs) &&
      typeof frame.pixels === 'string' && /^[0-9a-f]{8}$/.test(frame.pixels), 'invalid frame record');
    frames.set(frame.atMs, Buffer.from(frame.pixels, 'hex'));
  }
  const pixels = frames.get(atMs);
  if (!pixels) return { status: 'withheld-no-frame' };
  return { status: pixels[2 * y + x] === 255 ? 'verified-bright-pixel' : 'not-supported-by-frame',
    locator: { ...pin, atMs, x, y, frameSha256: hash(pixels) } };
}
