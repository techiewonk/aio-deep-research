import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value);
const list = value => {
  if (!Array.isArray(value) || value.length > 256) throw new RangeError('Expected at most 256 entries');
  return value;
};
const counts = values => {
  const out = new Map();
  for (const value of values) out.set(value, (out.get(value) ?? 0) + 1);
  return out;
};

export function auditArchive(rows, destination, tree) {
  list(rows);
  const types = new Set(list(destination.types));
  const fields = new Set(list(destination.fields));
  const frequency = counts(rows.filter(row => id(row?.id)).map(row => row.id));
  const issues = [], converted = [], unsupported = [], lost = [];
  for (const [index, row] of rows.entries()) {
    const duplicate = frequency.get(row?.id) > 1;
    const keys = record(row?.metadata) ? Object.keys(row.metadata).sort() : null;
    const malformed = !record(row) || !id(row.id) || !id(row.type) || !keys || keys.length > 64;
    if (duplicate) issues.push({ index, id: row.id, reason: 'duplicate' });
    if (malformed) issues.push({ index, reason: 'malformed' });
    if (duplicate || malformed) continue;
    const supported = types.has(row.type);
    if (!supported) unsupported.push({ id: row.id, type: row.type });
    for (const field of keys) {
      if (!supported || !fields.has(field)) lost.push({ id: row.id, field });
    }
    if (supported) converted.push({ id: row.id, type: row.type,
      metadata: Object.fromEntries(keys.filter(field => fields.has(field)).map(field => [field, row.metadata[field]])) });
  }
  let treeCheck = { state: 'unknown' };
  if (tree !== undefined) {
    const tips = [];
    let visited = 0;
    const walk = (node, depth) => {
      if (++visited > 256 || depth > 16) throw new RangeError('Tree exceeds fixture bounds');
      if (id(node)) tips.push(node);
      else if (Array.isArray(node) && node.length >= 2) list(node).forEach(child => walk(child, depth + 1));
      else throw new TypeError('Invalid toy tree node');
    };
    walk(tree, 0);
    const included = new Set(converted.map(row => row.id));
    const missingTips = [...included].filter(value => !tips.includes(value));
    const unexpectedTips = [...new Set(tips)].filter(value => !included.has(value));
    const duplicateTips = [...counts(tips)].filter(([, n]) => n > 1).map(([key]) => key);
    treeCheck = { state: missingTips.length || unexpectedTips.length || duplicateTips.length ? 'failed' : 'verified',
      missingTips, unexpectedTips, duplicateTips };
  }
  return { converted, reconciledIds: converted.map(row => row.id), issues, unsupported, lost, treeCheck };
}

// Only the toy task/sub/run hierarchy is supported; this is not a BIDS validator.
const entities = key => {
  const match = typeof key === 'string' && /^(?:sub-([a-zA-Z0-9]+)_)?task-([a-zA-Z0-9]+)(?:_run-([0-9]+))?$/.exec(key);
  if (!match || (!match[1] && match[3])) throw new TypeError('Invalid toy sidecar/recording key');
  return match.slice(1);
};
export function auditRecordings(recordings, sidecars, events, derivatives) {
  const index = new Map();
  for (const { key, metadata } of list(sidecars)) {
    entities(key);
    if (index.has(key) || !record(metadata) || Object.keys(metadata).length > 64) throw new TypeError('Invalid or ambiguous sidecar');
    index.set(key, metadata);
  }
  const result = list(recordings).map(({ key, duration }) => {
    const [sub, task, run] = entities(key);
    if (!sub || !run || !Number.isFinite(duration) || duration <= 0) throw new TypeError('Invalid recording');
    const candidates = [`task-${task}`, `sub-${sub}_task-${task}`, key];
    const entries = new Map();
    for (const candidate of candidates) {
      for (const [field, value] of Object.entries(index.get(candidate) ?? {})) entries.set(field, { value, source: candidate });
    }
    return { key, duration, metadata: Object.fromEntries(entries), state: entries.size ? 'resolved' : 'absent' };
  });
  const byKey = new Map(result.map(row => [row.key, row]));
  if (byKey.size !== result.length) throw new TypeError('Duplicate recording');
  const issues = [];
  for (const { recording, id: row, onset, duration } of list(events)) {
    if (!id(row)) throw new TypeError('Invalid event ID');
    const parent = byKey.get(recording);
    if (!parent) issues.push({ recording, row, reason: 'unknown-recording' });
    else if (!Number.isFinite(onset) || !Number.isFinite(duration) || onset < 0 || duration < 0 || onset + duration > parent.duration) {
      issues.push({ recording, row, reason: 'invalid-event' });
    }
  }
  for (const { recording, id: row, label } of list(derivatives)) {
    if (!id(row)) throw new TypeError('Invalid derivative ID');
    if (!byKey.has(recording)) issues.push({ recording, row, reason: 'unknown-recording' });
    else if (recording !== label) issues.push({ recording, row, reason: 'mislabeled-derivative' });
  }
  return { recordings: result, issues };
}

// A bounded metadata grid; no pixels, image files, or diagnostic classification.
export function auditTiles(pinned, tiles) {
  const { scale, magnification, grid } = unpack(pinned);
  const width = list(grid[0]).length;
  const height = list(grid).length;
  if (!width || !Number.isSafeInteger(scale) || scale <= 0 || !Number.isSafeInteger(Math.max(width, height) * scale) ||
      !Number.isFinite(magnification) || magnification <= 0) throw new TypeError('Invalid level metadata');
  for (const line of grid) {
    if (list(line).length !== width || [...line].some(cell => !['content', 'background'].includes(cell))) {
      throw new TypeError('Invalid toy grid');
    }
  }
  return list(tiles).map(({ id: key, x, y, w, h, blur }) => {
    if (!id(key) || ![x, y, w, h].every(Number.isSafeInteger) || w < 1 || h < 1 ||
        (blur !== undefined && typeof blur !== 'boolean')) throw new TypeError('Invalid tile');
    if (x < 0 || y < 0 || w > width - x || h > height - y) return { id: key, state: 'failed', reason: 'out-of-bounds' };
    const background = grid.slice(y, y + h).every(line => line.slice(x, x + w).every(cell => cell === 'background'));
    return { id: key, state: 'verified', levelZero: { x: x * scale, y: y * scale, w: w * scale, h: h * scale },
      scale, magnification, sha256: pinned.sha256, background, blur: blur ?? 'unknown' };
  });
}

function unpack(pinned) {
  const { bytes, sha256: expected } = pinned;
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > 65536 ||
      typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected) || sha256(bytes) !== expected) {
    throw new TypeError('Fixture digest missing or mismatch');
  }
  return JSON.parse(bytes);
}

const integer = value => Number.isSafeInteger(value) && Math.abs(value) <= 1_000_000;
const point = value => Array.isArray(value) && value.length === 2 && value.every(integer);
function indexRows(rows) {
  const byId = new Map();
  for (const row of list(rows)) {
    if (!record(row) || !id(row.id) || byId.has(row.id)) throw new TypeError('Invalid or duplicate fixture ID');
    byId.set(row.id, row);
  }
  return byId;
}

export function auditSpots(pinned, spots, frame) {
  const { scale, offset, controls } = unpack(pinned);
  if (!integer(scale) || scale <= 0 || !point(offset)) throw new TypeError('Invalid toy transform');
  const source = indexRows(spots), target = indexRows(frame), anchors = [...indexRows(controls).values()];
  if ([...source.values(), ...target.values()].some(row => !point(row.xy))) throw new TypeError('Invalid coordinates');
  const project = xy => xy.map((n, i) => n * scale + offset[i]);
  const equal = (a, b) => a[0] === b[0] && a[1] === b[1];
  if (anchors.length !== 3 || anchors.some(row => !point(row.xy))) throw new TypeError('Invalid pinned controls');
  const [[ax, ay], [bx, by], [cx, cy]] = anchors.map(row => row.xy);
  if ((bx - ax) * (cy - ay) === (cx - ax) * (by - ay)) throw new TypeError('Collinear controls');
  const failures = anchors.filter(row => {
    const input = source.get(row.id)?.xy;
    const observed = target.get(row.id)?.xy;
    return !input || !equal(row.xy, input) || !observed || !equal(project(row.xy), observed);
  }).map(row => row.id);
  if (failures.length) return { state: 'failed', reason: 'control-mismatch', failures };
  const matches = [], unmatched = [], mismatched = [];
  for (const [key, row] of source) {
    const observed = target.get(key)?.xy;
    if (!observed) unmatched.push(key);
    else if (!equal(project(row.xy), observed)) mismatched.push(key);
    else matches.push({ id: key, xy: observed });
  }
  return { state: mismatched.length ? 'failed' : 'verified', transformSha256: pinned.sha256,
    matches, unmatched, mismatched, unexpected: [...target.keys()].filter(key => !source.has(key)) };
}

export function auditSnapshots(expected, observed, scope) {
  const { cutoff, rows } = unpack(expected);
  const left = indexRows(rows), right = indexRows(unpack(observed));
  const cohorts = [...indexRows(unpack(scope)).values()];
  if (!integer(cutoff) || !left.size || !cohorts.length) throw new TypeError('Invalid snapshot window or scope');
  for (const row of right.values()) {
    if (row.kind !== 'closed-no-match' && (row.kind !== 'observed' || !integer(row.at))) throw new TypeError('Invalid observation');
  }
  const membership = [];
  for (const { members, window } of cohorts) {
    if (!['finalized', 'pending', 'unknown', 'failed'].includes(window) || !list(members).length ||
        members.some(key => !id(key))) throw new TypeError('Invalid cohort');
    membership.push(...members);
  }
  const uses = counts(membership);
  const byId = new Map();
  for (const key of new Set([...left.keys(), ...right.keys(), ...uses.keys()])) {
    const row = right.get(key);
    const disposition = !left.has(key) ? 'unexpected' : !row ? 'unresolved' :
      row.kind === 'closed-no-match' ? 'closed-no-match' : row.at > cutoff ? 'timing' : 'on-time';
    byId.set(key, { id: key, disposition, observation: row ? 'present' : 'absent' });
  }
  const blockers = [];
  for (const [key, item] of byId) {
    if ((uses.get(key) ?? 0) > 1) blockers.push({ id: key, reason: 'overlap' });
    if (left.has(key) && !uses.has(key)) blockers.push({ id: key, reason: 'out-of-scope' });
    if (['unexpected', 'unresolved'].includes(item.disposition)) blockers.push({ id: key, reason: item.disposition });
  }
  for (const { id: key, window } of cohorts) {
    if (window !== 'finalized') blockers.push({ cohort: key, reason: window });
  }
  const result = { pins: { expected: expected.sha256, observed: observed.sha256, scope: scope.sha256 },
    byId: [...byId.values()], blockers };
  if (blockers.length) return { ...result, state: blockers.some(item =>
    ['overlap', 'out-of-scope', 'unexpected', 'failed'].includes(item.reason)) ? 'failed' : 'unknown', total: null };
  const parts = cohorts.map(({ id: key, members }) => ({ id: key,
    numerator: members.filter(member => byId.get(member).disposition === 'on-time').length, denominator: members.length }));
  const numerator = parts.reduce((sum, part) => sum + part.numerator, 0);
  const denominator = left.size;
  return { ...result, state: 'verified', parts, total: { numerator, denominator, residual: denominator - numerator } };
}
