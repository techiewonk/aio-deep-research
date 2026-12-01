import { createHash } from 'node:crypto';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const token = /^[a-zA-Z0-9_.-]{1,64}$/;
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
function pin(artifact) {
  requireThat(typeof artifact?.id === 'string' && token.test(artifact.id) &&
    typeof artifact.revision === 'string' && token.test(artifact.revision) &&
    Buffer.isBuffer(artifact.bytes) && artifact.bytes.length > 0 && artifact.bytes.length <= 65536,
  'invalid artifact');
  requireThat(digest(artifact.bytes) === artifact.sha256, 'artifact digest mismatch');
  return { id: artifact.id, revision: artifact.revision, sha256: artifact.sha256 };
}

const positive = '[1-9][0-9]{0,4}';
const section = `${positive}(?:\\.${positive}){0,7}`;
const table = new RegExp(`^(section:${section}/table:${positive})(?:/row:${positive}/(?:cell:${positive}|merge:${positive}-${positive}))?$`);
const office = [new RegExp(`^section:${section}/heading$`), table, new RegExp(`^footnote:${positive}$`)];
const sheet = /^sheet:[A-Za-z0-9_-]{1,31}!(?:[A-Z]{1,3}[1-9][0-9]{0,6})(?::[A-Z]{1,3}[1-9][0-9]{0,6})?$/;
function inventory(rows, patterns, allowText) {
  requireThat(Array.isArray(rows) && rows.length <= 128, 'invalid inventory');
  const indexed = new Map();
  for (const { locator, value } of rows) {
    requireThat(typeof locator === 'string' && patterns.some(pattern => pattern.test(locator)) && !indexed.has(locator),
      'invalid or duplicate locator');
    const structure = /\/merge:|![A-Z]+\d+:/.test(locator);
    requireThat(allowText && !structure ? typeof value === 'string' && value.length <= 2048 : value === undefined,
      'invalid locator value');
    indexed.set(locator, value);
  }
  return indexed;
}

// Compares a supplied inventory against an independently supplied derivative. The former is
// a caller statement about the held bytes, not a native Office or PDF parse by this helper.
export function documentReceipts(inputs) {
  requireThat(Array.isArray(inputs) && inputs.length > 0 && inputs.length <= 16, 'invalid input batch');
  const ids = new Set();
  return inputs.map(({ kind, source, expected, derivative, unverifiedOrders = [] }) => {
    const sourcePin = pin(source);
    requireThat(!ids.has(source.id), 'multiple current receipts for one source');
    ids.add(source.id);
    if (kind === 'scan-no-text') {
      requireThat(derivative === undefined && expected === undefined && unverifiedOrders.length === 0,
        'no scan text handoff without a separate OCR workflow');
      return { kind, source: sourcePin, derivative: null, state: 'unavailable', retained: [],
        issues: [{ code: 'no-reviewed-ocr' }] };
    }
    const patterns = kind === 'office' ? office : kind === 'spreadsheet' ? [sheet] : null;
    requireThat(patterns, 'unsupported document kind');
    const intended = inventory(expected, patterns, false);
    const derivedPin = pin(derivative);
    requireThat(source.id !== derivative.id && source.sha256 !== derivative.sha256, 'source and derivative must be separate');
    const normalized = JSON.parse(decode(derivative.bytes));
    requireThat(normalized.sourceSha256 === source.sha256, 'derivative source digest mismatch');
    const found = inventory(normalized.rows, patterns, true);
    const retained = [];
    const issues = [];
    for (const locator of intended.keys()) {
      if (found.has(locator)) retained.push({ locator, ...(found.get(locator) === undefined ? {} : { value: found.get(locator) }) });
      else issues.push({ locator, code: /\/merge:|![A-Z]+\d+:/.test(locator) ? 'lost-cell-structure' :
        locator.includes('/cell:') || kind === 'spreadsheet' ? 'dropped-cell' :
        locator.startsWith('footnote:') ? 'omitted-footnote' : 'omitted-locator' });
    }
    const changedTables = new Set();
    for (const locator of new Set([...intended.keys(), ...found.keys()])) {
      if (!intended.has(locator)) issues.push({ locator, code: 'unexpected-locator' });
      if (kind === 'office' && locator.includes('/cell:') && intended.has(locator) !== found.has(locator)) {
        changedTables.add(table.exec(locator)[1]);
      }
    }
    for (const locator of changedTables) issues.push({ locator, code: 'table-shape-mismatch' });
    requireThat(Array.isArray(unverifiedOrders) && unverifiedOrders.length <= 16 &&
      new Set(unverifiedOrders).size === unverifiedOrders.length, 'invalid order declarations');
    for (const locator of unverifiedOrders) {
      requireThat(kind === 'office' && [...intended.keys()].some(cell => cell.startsWith(`${locator}/row:`)) &&
        table.exec(locator)?.[1] === locator, 'invalid table order locator');
      issues.push({ locator, code: 'cell-order-unverified' });
    }
    return { kind, source: sourcePin, derivative: derivedPin, state: issues.length ? 'partial' : 'locators-matched', retained, issues };
  });
}

const time = /^(\d{2}):([0-5]\d):([0-5]\d)\.(\d{3})$/;
function milliseconds(timestamp) {
  const parts = time.exec(timestamp);
  requireThat(parts, 'invalid caption timestamp');
  const [, hours, minutes, seconds, ms] = parts.map(Number);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + ms;
}

// Accepts only the fixture's supplied WebVTT subset; never generates or retrieves captions.
export function normalizeCaptions(artifact) {
  if (artifact === null) return { state: 'unavailable', source: null, language: null, cues: [], overlaps: [] };
  const source = pin(artifact);
  const blocks = decode(artifact.bytes).replace(/\r\n/g, '\n').trimEnd().split(/\n\n+/);
  const headers = /^WEBVTT(?:\nLanguage: ([A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*))?$/.exec(blocks.shift());
  requireThat(headers && blocks.length > 0 && blocks.length <= 128, 'unsupported caption header or cue count');
  const cues = [];
  const overlaps = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    const interval = /^([^ ]+) --> ([^ ]+)$/.exec(lines[0]);
    requireThat(interval && lines.length === 2, 'unsupported caption cue');
    const startMs = milliseconds(interval[1]);
    const endMs = milliseconds(interval[2]);
    requireThat(endMs > startMs && (!cues.length || startMs >= cues.at(-1).startMs), 'invalid caption interval or order');
    const voice = /^<v ([^<>]{1,64})>([^<>]+)<\/v>$/.exec(lines[1]);
    const text = voice?.[2] ?? lines[1];
    requireThat(/^[^<>]{1,512}$/.test(text) && text.trim(), 'unsupported caption text');
    const cue = cues.length + 1;
    for (const prior of cues) {
      if (prior.endMs > startMs) overlaps.push({ earlierCue: prior.cue, laterCue: cue, startMs, endMs: Math.min(endMs, prior.endMs) });
    }
    cues.push({ cue, startMs, endMs, speaker: voice?.[1] ?? null, text });
  }
  return { state: overlaps.length ? 'overlap-flagged' : 'normalized', source, language: headers[1] ?? null, cues, overlaps };
}

const smallText = text => typeof text === 'string' && text.length > 0 && text.length <= 128;
const count = (text, glyphs) => [...text.matchAll(glyphs)].length;

// Uses caller-supplied reference glyphs; no image recognition, render or human approval.
export function compareFormulaRegions(sourceArtifact, proposalArtifact, regions) {
  const source = pin(sourceArtifact);
  const transcription = pin(proposalArtifact);
  const proposal = JSON.parse(decode(proposalArtifact.bytes));
  requireThat(proposal.sourceSha256 === source.sha256 && proposal.regions &&
    typeof proposal.regions === 'object' && !Array.isArray(proposal.regions), 'invalid proposal or source binding');
  requireThat(Array.isArray(regions) && regions.length > 0 && regions.length <= 16 &&
    Object.keys(proposal.regions).length === regions.length, 'invalid region set');
  const ids = new Set();
  return regions.map(({ id, box, reference, uncertainty }) => {
    requireThat(typeof id === 'string' && token.test(id) && !ids.has(id) && Array.isArray(box) &&
      box.length === 4 && box.every(n => Number.isInteger(n) && n >= 0 && n <= 4096) && box[2] > 0 && box[3] > 0,
    'invalid region locator');
    ids.add(id);
    const candidate = Object.hasOwn(proposal.regions, id) ? proposal.regions[id] : null;
    requireThat(Array.isArray(candidate?.box) && candidate.box.length === 4 &&
      candidate.box.every((n, index) => n === box[index]) && smallText(candidate.text), 'invalid or relocated proposal region');
    const lineage = { region: { sourceId: source.id, sourceRevision: source.revision, sourceSha256: source.sha256,
      id, box: [...box] }, transcription };
    if (uncertainty !== undefined) {
      requireThat(reference === undefined && ['ambiguous-superscript', 'blurred'].includes(uncertainty), 'invalid ambiguity declaration');
      return { ...lineage, state: 'pending-review', issues: [uncertainty], text: null };
    }
    requireThat(smallText(reference), 'missing supplied reference glyphs');
    const issues = [];
    if (count(candidate.text, /−/g) < count(reference, /−/g)) issues.push('missing-minus-sign');
    if (count(candidate.text, /[₀-₉]/g) < count(reference, /[₀-₉]/g)) issues.push('missing-subscript');
    if (candidate.text !== reference && issues.length === 0) issues.push('glyph-mismatch');
    return { ...lineage, state: issues.length ? 'pending-review' : 'matches-supplied-reference', issues,
      text: issues.length ? null : candidate.text };
  });
}
