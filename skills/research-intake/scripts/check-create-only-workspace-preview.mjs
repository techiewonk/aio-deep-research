import { createHash } from 'node:crypto';

// Synthetic snapshot model only. No filesystem, process, or network actions.
const LIMIT = 64;
const MAX_BYTES = 8192;
const key = (path) => path.toLowerCase();
const parent = (path) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : null;
const hash = (value) => createHash('sha256').update(value).digest('hex');

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

function text(value, max = 200) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function checkPath(path) {
  requireThat(text(path, 160) && path.split('/').every((part) =>
    /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,47}$/.test(part) && !part.endsWith('.') &&
    !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part)), 'invalid fixture path');
}

function pathMap(rows, validate) {
  requireThat(Array.isArray(rows) && rows.length <= LIMIT, 'invalid fixture row count');
  const map = new Map();
  for (const row of rows) {
    requireThat(row && typeof row === 'object', 'invalid path row');
    checkPath(row.path);
    requireThat(!map.has(key(row.path)), 'duplicate or case-aliased path');
    validate(row);
    map.set(key(row.path), row);
  }
  return map;
}

function diagnosticNotes(titles, unitsHeader) {
  requireThat(Array.isArray(titles) && titles.length <= LIMIT, 'invalid title observations');
  const notes = [];
  for (const row of titles) requireThat(text(row?.source) && text(row.title), 'invalid title observation');
  if (new Set(titles.map(({ title }) => title)).size > 1) {
    notes.push({ kind: 'title-conflict', titles: titles.map(({ source, title }) => ({ source, title })) });
  }
  if (unitsHeader !== null) {
    requireThat(text(unitsHeader?.source) && typeof unitsHeader.observed === 'string' &&
      unitsHeader.observed.length <= 512 && text(unitsHeader.expected, 512), 'invalid header observation');
    if (unitsHeader.observed !== unitsHeader.expected) {
      notes.push({ kind: 'units-header-mismatch', source: unitsHeader.source,
        observed: unitsHeader.observed, expected: unitsHeader.expected });
    }
  }
  return notes;
}

export function previewWorkspace({ fixtureId, entries, desired, protectedRoots = [], titles = [], unitsHeader = null }) {
  requireThat(text(fixtureId, 80), 'missing synthetic fixture id');
  const held = pathMap(entries, (row) => {
    requireThat((row.kind === 'directory' && row.bytes === undefined) ||
      (row.kind === 'file' && row.bytes instanceof Uint8Array && row.bytes.length <= MAX_BYTES),
    'invalid held entry');
  });
  for (const row of held.values()) {
    const ancestor = parent(row.path);
    const found = ancestor === null ? null : held.get(key(ancestor));
    requireThat(ancestor === null || (found?.kind === 'directory' && found.path === ancestor),
      'held entry has no matching parent directory');
  }
  const wanted = pathMap(desired, (row) => {
    const external = row.requiresInput !== undefined;
    requireThat((!external || (row.kind === 'file' && text(row.requiresInput) && row.text === undefined)) &&
      (external || (row.kind === 'file' && typeof row.text === 'string' &&
        Buffer.byteLength(row.text, 'utf8') <= MAX_BYTES) ||
        (row.kind === 'directory' && row.text === undefined)), 'invalid desired entry');
  });
  requireThat(Array.isArray(protectedRoots) && protectedRoots.length <= LIMIT, 'invalid protected roots');
  protectedRoots.forEach(checkPath);
  const protectedKeys = protectedRoots.map(key);
  const additions = [];
  const blockers = [];
  const plannedDirs = new Map();
  const rows = [...wanted.values()].sort((a, b) => a.path.split('/').length - b.path.split('/').length ||
    (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  for (const row of rows) {
    const { path, kind, requiresInput } = row;
    const id = key(path);
    const existing = held.get(id);
    const ancestor = parent(path);
    const foundParent = ancestor === null ? null : held.get(key(ancestor)) ?? plannedDirs.get(key(ancestor));
    if (existing) {
      if (existing.path !== path || existing.kind !== kind) blockers.push({ path, reason: 'held-path-conflict' });
    } else if (protectedKeys.some((root) => id === root || id.startsWith(`${root}/`))) {
      blockers.push({ path, reason: 'protected-path' });
    } else if (requiresInput !== undefined) {
      blockers.push({ path, reason: 'input-not-held', input: requiresInput });
    } else if (ancestor !== null && (foundParent?.kind !== 'directory' || foundParent.path !== ancestor)) {
      blockers.push({ path, reason: 'parent-not-available' });
    } else if (kind === 'directory') {
      const entry = { path, kind };
      additions.push(entry);
      plannedDirs.set(id, entry);
    } else {
      additions.push({ path, kind, text: row.text });
    }
  }
  requireThat(entries.length + additions.length <= LIMIT, 'fixture would exceed entry bound');
  const notes = diagnosticNotes(titles, unitsHeader);
  const inventory = [...held.values()].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    .map(({ path, kind, bytes }) => ({ path, kind, sha256: bytes === undefined ? null : hash(bytes) }));
  const planSha256 = hash(JSON.stringify({ fixtureId, inventory, additions, blockers, notes }));
  return { fixtureId, additions, blockers, notes, planSha256 };
}

export function applyWorkspaceFixture(input, approval) {
  const plan = previewWorkspace(input);
  requireThat(approval?.decision === 'approve-synthetic-additions' && approval.fixtureId === plan.fixtureId &&
    approval.planSha256 === plan.planSha256, 'matching separate fixture approval required');
  const entries = input.entries.map(({ path, kind, bytes }) => kind === 'directory' ? { path, kind } :
    { path, kind, bytes: Uint8Array.from(bytes) });
  for (const { path, kind, text: content } of plan.additions) {
    entries.push(kind === 'directory' ? { path, kind } : { path, kind, bytes: Buffer.from(content, 'utf8') });
  }
  return { entries, added: plan.additions.map(({ path }) => path), blockers: plan.blockers, notes: plan.notes };
}
