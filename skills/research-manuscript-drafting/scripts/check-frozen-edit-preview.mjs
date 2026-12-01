import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const maxBytes = 1024 * 1024;
const maxProposals = 128;
const origins = ['local', 'collaborator'];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const validId = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id);
const validOffset = n => Number.isSafeInteger(n) && n >= 0;
const validText = s => typeof s === 'string' && s.isWellFormed();

function readPinned(path, pin, label) {
  if (/^[\\/]{2}|^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(path)) {
    throw new Error(`${label}: use a local file path.`);
  }
  if (!lstatSync(path).isFile()) throw new Error(`${label}: expected a regular file, not a link.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error(`${label}: expected a regular file of at most 1 MiB.`);
    // Read at most one extra byte to notice growth without following it.
    const buffer = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const count = readSync(fd, buffer, length, buffer.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length !== stat.size) throw new Error(`${label}: file changed size during read.`);
    const bytes = buffer.subarray(0, length);
    if (sha256(bytes) !== pin) throw new Error(`${label}: SHA-256 pin mismatch.`);
    return bytes;
  } finally {
    closeSync(fd);
  }
}

function parsePlan(text) {
  // Inspect the token stream before JSON.parse can collapse keys, comparing
  // decoded spellings. Also cap nesting before building the parsed object.
  const containers = [];
  let lastString;
  for (let i = 0; i < text.length; i++) {
    const token = text[i];
    if (token === ' ' || token === '\t' || token === '\r' || token === '\n') continue;
    if (token === '"') {
      const start = i++;
      while (i < text.length && text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
      if (i >= text.length) throw new Error('Invalid proposal JSON.');
      lastString = [start, i + 1];
      continue;
    }
    if (token === '{' || token === '[') {
      if (containers.length === 8) throw new Error('Proposal JSON nesting exceeds 8 levels.');
      containers.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') {
      const container = containers.pop();
      if (token === '}' ? !(container instanceof Set) : container !== null) throw new Error('Invalid proposal JSON.');
    } else if (token === ':') {
      const container = containers.at(-1);
      if (!(container instanceof Set) || !lastString) throw new Error('Invalid proposal JSON.');
      const key = JSON.parse(text.slice(...lastString));
      if (container.has(key)) throw new Error('Duplicate JSON object key.');
      container.add(key);
    }
    lastString = undefined;
  }
  return JSON.parse(text, (key, value, context) => {
    if ((key === 'start' || key === 'end') && typeof value === 'number' && !/^(?:0|[1-9]\d*)$/.test(context.source)) {
      throw new Error('Offsets must be written as nonnegative integer tokens.');
    }
    return value;
  });
}

const hasFields = (row, fields) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === fields.length && fields.every(field => Object.hasOwn(row, field));

function getProposals(bytes) {
  const plan = parsePlan(decode(bytes));
  if (!hasFields(plan, ['schemaVersion', 'proposals']) || plan.schemaVersion !== 1 ||
      !Array.isArray(plan.proposals) || plan.proposals.length > maxProposals) {
    throw new Error('Expected a version 1 plan with at most 128 proposals.');
  }
  const proposals = new Map();
  for (const row of plan.proposals) {
    if (!hasFields(row, ['id', 'origin', 'start', 'end', 'before', 'after']) || !validId(row.id) || proposals.has(row.id) ||
        !origins.includes(row.origin) || !validOffset(row.start) || !validOffset(row.end) || row.end <= row.start ||
        !validText(row.before) || row.before.length === 0 || !validText(row.after) || row.before === row.after) {
      throw new Error('Invalid proposal or repeated proposal ID.');
    }
    proposals.set(row.id, { ...row, before: Buffer.from(row.before), after: Buffer.from(row.after) });
  }
  return proposals;
}

// Only call with disjoint, matched, base-relative spans.
function splice(base, edits) {
  const pieces = [];
  let cursor = 0;
  let length = base.length;
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    pieces.push(base.subarray(cursor, edit.start), edit.after);
    length += edit.after.length - (edit.end - edit.start);
    cursor = edit.end;
  }
  return length > maxBytes ? null : Buffer.concat([...pieces, base.subarray(cursor)], length);
}

function review(base, revisions, proposals, selected, pins, preview) {
  const matched = [];
  const unmatched = [];
  for (const row of proposals.values()) {
    const { id, origin, start, end, before } = row;
    if (end > base.length || !base.subarray(start, end).equals(before)) unmatched.push({ id, origin, start, end });
    else matched.push(row);
  }
  const overlaps = [];
  for (const [i, a] of matched.entries()) {
    for (let j = i + 1; j < matched.length; j++) {
      const b = matched[j];
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      if (start < end) overlaps.push({ ids: [a.id, b.id], start, end });
    }
  }
  const issues = [];
  for (const origin of origins) {
    if (overlaps.some(({ ids }) => ids.every(id => proposals.get(id).origin === origin))) {
      issues.push({ code: 'overlap-within-revision', origin });
    } else if (!splice(base, matched.filter(row => row.origin === origin))?.equals(revisions[origin])) {
      issues.push({ code: 'revision-not-reconstructed', origin });
    }
  }
  const chosen = new Set(selected);
  const conflicts = overlaps.filter(({ ids }) => ids.every(id => chosen.has(id)));
  for (const id of selected) {
    if (!proposals.has(id)) issues.push({ code: 'unknown-selection', id });
  }
  for (const { id } of unmatched) {
    if (chosen.has(id)) issues.push({ code: 'unmatched-selection', id });
  }
  if (conflicts.length) issues.push({ code: 'overlapping-selection' });
  const edits = matched.filter(row => chosen.has(row.id));
  const draft = preview && !issues.length ? splice(base, edits) : null;
  if (preview && !draft && !issues.length) issues.push({ code: 'preview-too-large' });
  return { draft, report: { schemaVersion: 1, pins, status: issues.length ? 'blocked' : preview ? 'preview' : 'inspected',
    matched: matched.map(({ id, origin, start, end }) => ({ id, origin, start, end })), unmatched, overlaps, selected,
    conflicts, issues, applied: draft ? edits.map(row => row.id) : [], previewSha256: draft ? sha256(draft) : null } };
}

try {
  const [basePath, basePin, localPath, localPin, collaboratorPath, collaboratorPin, planPath, planPin, mode, ...selected] = process.argv.slice(2);
  const pins = { base: basePin, local: localPin, collaborator: collaboratorPin, plan: planPin };
  if (![basePath, localPath, collaboratorPath, planPath].every(Boolean) ||
      !Object.values(pins).every(pin => typeof pin === 'string' && /^[a-f0-9]{64}$/.test(pin)) ||
      !['--inspect', '--preview'].includes(mode) || (mode === '--inspect' && selected.length)) {
    throw new Error('Usage: check-frozen-edit-preview.mjs BASE BASE_SHA LOCAL LOCAL_SHA COLLABORATOR COLLABORATOR_SHA PLAN PLAN_SHA --inspect | --preview [ID ...]');
  }
  if (selected.length > maxProposals || !selected.every(validId) || new Set(selected).size !== selected.length) {
    throw new Error('Invalid, repeated or excessive selected IDs.');
  }
  const base = readPinned(basePath, basePin, 'base');
  const revisions = {
    local: readPinned(localPath, localPin, 'local'),
    collaborator: readPinned(collaboratorPath, collaboratorPin, 'collaborator'),
  };
  const proposals = getProposals(readPinned(planPath, planPin, 'plan'));
  for (const bytes of [base, ...Object.values(revisions)]) decode(bytes);
  const { report, draft } = review(base, revisions, proposals, selected, pins, mode === '--preview');
  console.error(JSON.stringify(report));
  if (draft) process.stdout.write(draft);
  if (report.issues.length) process.exitCode = 1;
} catch (error) {
  // Do not echo file paths or JSON input fragments in diagnostics.
  const text = error.code ? 'Could not read a valid local UTF-8 input file.' :
    error instanceof SyntaxError ? 'Invalid proposal JSON.' : error.message;
  console.error(JSON.stringify({ schemaVersion: 1, status: 'blocked', error: text }));
  process.exitCode = 1;
}
