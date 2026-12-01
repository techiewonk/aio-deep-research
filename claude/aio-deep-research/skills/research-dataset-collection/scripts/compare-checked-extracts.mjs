import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, openSync, readSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const worklistLimit = 1024 * 1024;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 256 && value === value.trim();
const hasKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function parseRequest(bytes) {
  const source = decode(bytes);
  const request = JSON.parse(source);
  // JSON.parse has checked the syntax. Strings hide all structural characters
  // inside them; only strings followed by a colon introduce object keys.
  const nameEnd = /[\t\r\n ]*:/y;
  const scopes = [];
  for (const match of source.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    const token = match[0];
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else {
      nameEnd.lastIndex = match.index + token.length;
      if (!nameEnd.test(source)) continue;
      const key = JSON.parse(token);
      const scope = scopes.at(-1);
      if (scope.has(key)) throw new Error('Duplicate JSON decision key.');
      scope.add(key);
    }
  }
  if (!hasKeys(request, ['kind', 'schemaVersion', 'left', 'right']) ||
      request.kind !== 'checked-extract-comparison-request' || request.schemaVersion !== 1) {
    throw new Error('Invalid checked extract comparison request.');
  }
  for (const side of ['left', 'right']) {
    const selection = request[side];
    if (!hasKeys(selection, ['inputSha256', 'extractId', 'recordId', 'fieldId', 'unit', 'grain']) ||
        typeof selection.inputSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(selection.inputSha256) ||
        ![selection.extractId, selection.recordId, selection.fieldId].every(identifier) ||
        ![selection.unit, selection.grain].every(label)) throw new Error(`Invalid ${side} selection.`);
  }
  return request;
}

function readSaved(path) {
  const nonlocalWindowsPath = value => process.platform === 'win32' && /^[\\/]{2}/.test(value);
  if (nonlocalWindowsPath(path)) throw new Error('Expected a local saved worklist.');
  const resolved = realpathSync(path);
  if (nonlocalWindowsPath(resolved) || !statSync(resolved).isFile()) throw new Error('Expected a local regular worklist file.');
  const fd = openSync(resolved, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > worklistLimit) throw new Error('Expected a regular worklist file of at most 1 MiB.');
    const bytes = Buffer.alloc(worklistLimit + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size);
      if (!count) break;
      size += count;
    }
    if (size > worklistLimit) throw new Error('Worklist exceeds 1 MiB.');
    return bytes.subarray(0, size);
  } finally {
    closeSync(fd);
  }
}

function invoke(helper, bytes, allowedStatuses) {
  const script = fileURLToPath(new URL(helper, import.meta.url));
  const child = spawnSync(process.execPath, [script], { input: bytes, encoding: 'utf8', maxBuffer: worklistLimit, timeout: 30_000 });
  if (child.error || !allowedStatuses.includes(child.status) || child.stderr || !child.stdout) return null;
  try {
    const receipt = JSON.parse(child.stdout);
    return receipt?.schemaVersion === 1 && receipt.inputSha256 === digest(bytes) ? { receipt, exit: child.status } : null;
  } catch {
    return null;
  }
}

function resolveSide(side, selection, bytes, issues) {
  const block = (reason, view = null) => { issues.push(`${side}-${reason}`); return view; };
  const checked = invoke('check-recorded-extract.mjs', bytes, [0, 1]);
  // A worklist with an incomplete extract can still carry a valid coverage
  // decision for a different, complete extract. Never borrow that decision.
  if (!checked || checked.receipt.status !== (checked.exit === 0 ? 'declared-extracts-reconciled' : 'not-complete') ||
      !Array.isArray(checked.receipt.extracts)) return block('coverage-replay-failed');
  const coverage = checked.receipt.extracts.find(row => row.id === selection.extractId);
  if (!coverage) return block('extract-not-found');
  // Decode the very same buffer the checker accepted: no second file read,
  // request-supplied coverage, or use of an aggregate field count as evidence.
  const extract = JSON.parse(decode(bytes)).extracts.find(row => row.id === coverage.id);
  const { extractId, recordId, fieldId, unit, grain } = selection;
  const view = { extractId, recordId, fieldId, inputSha256: checked.receipt.inputSha256,
    coverageStatus: coverage.status, coverageIssues: coverage.issues, confirmedEmpty: coverage.confirmedEmpty, context: null };
  if (coverage.status !== 'coverage-recorded') return block('coverage-not-recorded', view);
  for (const page of extract.pages) {
    const record = page.records.find(row => row.id === recordId);
    if (!record) continue;
    const field = record.fields.find(row => row.id === fieldId);
    if (!field) return block('field-not-found', view);
    view.fieldKind = field.kind;
    if (field.kind !== 'observed' && field.kind !== 'estimated') return block('field-unavailable', view);
    view.page = page.page;
    view.context = {
      id: extractId, revision: extract.revision, retrievedOn: extract.retrievedOn,
      coverageStatus: coverage.status, coverageInputSha256: view.inputSha256,
      observedFrom: field.observedFrom, observedThrough: field.observedThrough, unit, grain,
      field: { id: fieldId, kind: field.kind, locator: field.locator, ...(field.kind === 'estimated' ? { method: field.method } : {}) },
    };
    return view;
  }
  return block('record-not-found', view);
}

function compare(left, right, issues) {
  if (left.observedFrom !== right.observedFrom || left.observedThrough !== right.observedThrough) issues.push('observation-window-mismatch');
  if (left.field.id !== right.field.id) issues.push('field-mismatch');
  if (left.unit !== right.unit) issues.push('unit-mismatch');
  if (left.grain !== right.grain) issues.push('grain-mismatch');
  if (left.field.kind !== right.field.kind) issues.push('evidence-class-mismatch');
  if (issues.length) return null;
  const bytes = Buffer.from(JSON.stringify({ kind: 'recorded-extract-summary-pair', schemaVersion: 1, left, right }));
  const checked = invoke('compare-recorded-extracts.mjs', bytes, [0]);
  if (checked?.receipt.status === 'compatible-as-recorded') return checked.receipt;
  issues.push('comparison-check-failed');
  return null;
}

try {
  const paths = process.argv.slice(2);
  if (paths.length !== 2 || process.stdin.isTTY) throw new Error('Pass LEFT.json RIGHT.json and pipe one comparison request into stdin.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 64 * 1024) throw new Error('Comparison request exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const requestBytes = Buffer.concat(chunks, size);
  const request = parseRequest(requestBytes);
  const sides = ['left', 'right'];
  const issues = [];
  const saved = paths.map((path, index) => {
    const side = sides[index];
    let bytes;
    try { bytes = readSaved(path); } catch { issues.push(`${side}-worklist-unreadable`); return null; }
    if (digest(bytes) !== request[side].inputSha256) { issues.push(`${side}-input-digest-mismatch`); return null; }
    return bytes;
  });
  const [left, right] = issues.length ? [null, null] : sides.map((side, index) => resolveSide(side, request[side], saved[index], issues));
  const comparison = issues.length ? null : compare(left.context, right.context, issues);
  console.log(JSON.stringify({ schemaVersion: 1, status: comparison ? 'compatible-as-recorded' : 'comparison-withheld',
    requestSha256: digest(requestBytes), unitAndGrainBasis: 'declared-in-comparison-request', left, right, issues, comparison,
    limits: 'Replays local worklist coverage and checks metadata compatibility only. Does not verify capture bytes, authenticate sources, or report or compare field values.' }, null, 2));
  if (!comparison) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON comparison request.' : error.message);
  process.exitCode = 1;
}
