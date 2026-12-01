import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, openSync, readSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const requestLimit = 64 * 1024;
const worklistLimit = 1024 * 1024;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const shape = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function readDecision(bytes) {
  const source = decode(bytes);
  const request = JSON.parse(source);
  // Syntax is already checked. Consume strings whole so braces in keys and
  // colons in values are not confused with object structure.
  const scopes = [];
  for (const [token] of source.matchAll(/"(?:[^"\\]|\\[\s\S])*"[\t\r\n ]*:|"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      const scope = scopes.at(-1);
      if (scope.has(key)) throw new Error('Duplicate JSON decision key.');
      scope.add(key);
    }
  }
  if (!shape(request, ['kind', 'schemaVersion', 'inputSha256', 'fieldId', 'observedFrom', 'observedThrough', 'entities', 'relations', 'select']) ||
      request.kind !== 'recorded-extract-group-request' || request.schemaVersion !== 1 ||
      typeof request.inputSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(request.inputSha256) ||
      !id(request.fieldId) || !date(request.observedFrom) || !date(request.observedThrough) || request.observedFrom > request.observedThrough ||
      !Array.isArray(request.entities) || request.entities.length > 128 || !Array.isArray(request.relations) || request.relations.length > 256 ||
      !Array.isArray(request.select) || !request.select.length || request.select.length > 128) throw new Error('Invalid extract group request.');

  const roles = new Map();
  for (const row of request.entities) {
    if (!shape(row, ['recordId', 'role']) || !id(row.recordId) || roles.has(row.recordId) ||
        !['parent', 'component', 'standalone'].includes(row.role)) throw new Error('Invalid or duplicate entity declaration.');
    roles.set(row.recordId, row.role);
  }
  const parents = new Map();
  for (const edge of request.relations) {
    if (!shape(edge, ['type', 'parentId', 'componentId']) || edge.type !== 'parent-includes-component' ||
        roles.get(edge.parentId) !== 'parent' || roles.get(edge.componentId) !== 'component' || parents.has(edge.componentId)) {
      throw new Error('Invalid, duplicate, or ambiguous parent relation.');
    }
    parents.set(edge.componentId, edge.parentId);
  }
  const linkedParents = new Set(parents.values());
  for (const [recordId, role] of roles) {
    if ((role === 'parent' && !linkedParents.has(recordId)) || (role === 'component' && !parents.has(recordId))) {
      throw new Error('Declared parent or component is missing a relation.');
    }
  }
  const picks = new Set();
  for (const pick of request.select) {
    if (!shape(pick, ['extractId', 'recordId']) || !id(pick.extractId) || !roles.has(pick.recordId)) {
      throw new Error('Invalid extract group selection.');
    }
    const key = JSON.stringify([pick.extractId, pick.recordId]);
    if (picks.has(key)) throw new Error('Duplicate extract group selection.');
    picks.add(key);
  }
  return request;
}

function readWorklist(path) {
  const unc = value => process.platform === 'win32' && /^[\\/]{2}/.test(value);
  if (unc(path)) throw new Error('Expected a local saved worklist.');
  const resolved = realpathSync(path);
  if (unc(resolved) || !statSync(resolved).isFile()) throw new Error('Expected a local regular worklist file.');
  const fd = openSync(resolved, 'r');
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > worklistLimit) throw new Error('Worklist exceeds 1 MiB or is not a regular file.');
    const bytes = Buffer.alloc(worklistLimit + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const read = readSync(fd, bytes, offset, bytes.length - offset);
      if (!read) break;
      offset += read;
    }
    if (offset > worklistLimit) throw new Error('Worklist exceeds 1 MiB.');
    return bytes.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

function replay(bytes, inputSha256) {
  const helper = fileURLToPath(new URL('check-recorded-extract.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [helper], { input: bytes, encoding: 'utf8', maxBuffer: worklistLimit, timeout: 30_000 });
  if (run.error || ![0, 1].includes(run.status) || run.stderr || !run.stdout) return null;
  const receipt = JSON.parse(run.stdout);
  if (receipt.schemaVersion !== 1 || receipt.inputSha256 !== inputSha256 || !Array.isArray(receipt.extracts) ||
      receipt.status !== (run.status === 0 ? 'declared-extracts-reconciled' : 'not-complete')) return null;
  return receipt;
}

function inspect(pick, request, extracts, coverage) {
  const view = { ...pick, coverage: null, revision: null, retrievedOn: null, field: null, issues: [] };
  const extract = extracts.get(pick.extractId);
  if (!extract) {
    view.issues.push('extract-not-found');
    return view;
  }
  const { status, capturedRows, confirmedEmpty, issues } = coverage.get(pick.extractId);
  view.coverage = { status, capturedRows, confirmedEmpty, issues };
  view.revision = extract.revision;
  view.retrievedOn = extract.retrievedOn;
  if (status !== 'coverage-recorded') view.issues.push('coverage-not-recorded');
  const matches = [];
  for (const page of extract.pages) {
    for (const row of page.records) if (row.id === pick.recordId) matches.push({ row, page: page.page, captureSha256: page.captureSha256 });
  }
  if (matches.length !== 1) {
    view.issues.push(matches.length > 1 ? 'ambiguous-record' : 'record-not-found');
    return view;
  }
  const { row, page, captureSha256 } = matches[0];
  const field = row.fields.find(candidate => candidate.id === request.fieldId);
  if (!field) {
    view.issues.push('field-not-found');
    return view;
  }
  const { kind, locator, observedFrom, observedThrough, method, reason } = field;
  const available = kind === 'observed' || kind === 'estimated';
  view.field = { kind, state: kind === 'observed' && field.value === 0 ? 'observed-zero' : kind, page, captureSha256,
    ...(available ? { locator, observedFrom, observedThrough, ...(kind === 'estimated' ? { method } : {}) } : { reason }) };
  if (!available) view.issues.push('field-unavailable');
  else if (observedFrom !== request.observedFrom || observedThrough !== request.observedThrough) view.issues.push('observation-window-mismatch');
  return view;
}

function check(request, bytes) {
  const inputSha256 = hash(bytes);
  if (inputSha256 !== request.inputSha256) return { issues: ['input-digest-mismatch'] };
  const receipt = replay(bytes, inputSha256);
  if (!receipt) return { issues: ['coverage-replay-failed'] };
  const extracts = new Map(JSON.parse(decode(bytes)).extracts.map(row => [row.id, row]));
  const coverage = new Map(receipt.extracts.map(row => [row.id, row]));
  const selections = request.select.map(pick => inspect(pick, request, extracts, coverage));
  const selected = new Set(request.select.map(pick => pick.recordId));
  const conflicts = request.relations.filter(({ parentId, componentId }) => selected.has(parentId) && selected.has(componentId));
  const issues = [];
  if (selections.some(view => view.issues.length)) issues.push('selection-not-supported');
  if (selected.size !== request.select.length) issues.push('multiple-versions-of-record');
  if (conflicts.length) issues.push('parent-and-component-selected');
  const evidenceKinds = new Set(selections.map(view => view.field?.kind).filter(kind => kind === 'observed' || kind === 'estimated'));
  if (evidenceKinds.size > 1) issues.push('mixed-evidence-classes');
  return { inputSha256, selections, conflicts, issues };
}

try {
  if (process.argv.length !== 3 || process.stdin.isTTY) throw new Error('Pass one saved worklist path and pipe in one group request.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > requestLimit) throw new Error('Group request exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const request = readDecision(bytes);
  let worklist;
  try { worklist = readWorklist(process.argv[2]); } catch (error) {
    if (!error.code) throw error;
    throw new Error('Could not read the saved worklist.');
  }
  const decision = check(request, worklist);
  const status = decision.issues.length ? 'aggregate-inputs-withheld' : 'eligible-as-recorded';
  console.log(JSON.stringify({ schemaVersion: 1, status, requestSha256: hash(bytes),
    fieldId: request.fieldId, requestedWindow: { observedFrom: request.observedFrom, observedThrough: request.observedThrough },
    ...decision,
    limits: 'Local declared coverage, evidence class, period and typed relations only; no arithmetic, capture verification or proof of additivity.' }, null, 2));
  if (decision.issues.length) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON input.' : error.message);
  process.exitCode = 1;
}
