import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join, parse, resolve } from 'node:path';

const limit = 1024 * 1024;
const assert = (ok, message) => { if (!ok) throw new Error(message); };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/u.test(value) && !value.endsWith('\n');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]{64}$/u.test(value);
const shape = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const list = (value, max) => Array.isArray(value) && value.length <= max;
const artifactPath = value => typeof value === 'string' && value.length <= 240 && value.split('/').every(part =>
  /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/u.test(part) && !/[.\n]$/.test(part) &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));

// Inspect every component. The selected directory must be trusted and quiescent.
function inspect(path) {
  const { root } = parse(path);
  assert(root === '/' || /^[a-z]:[\\/]$/i.test(root), 'Use a local filesystem path.');
  let cursor = root;
  let info = lstatSync(cursor);
  for (const part of path.slice(root.length).split(process.platform === 'win32' ? /[\\/]/ : '/').filter(Boolean)) {
    assert(info.isDirectory() && !info.isSymbolicLink(), 'Path parents must be ordinary directories.');
    cursor = join(cursor, part);
    info = lstatSync(cursor);
  }
  assert(!info.isSymbolicLink(), 'Links are not allowed.');
  return info;
}

function readBytes(path, before = inspect(path)) {
  assert(before.isFile() && before.size <= limit, 'Input must be an ordinary file of at most 1 MiB.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const same = info => info.isFile() && info.dev === before.dev && info.ino === before.ino &&
      info.size === before.size && info.mtimeMs === before.mtimeMs && info.ctimeMs === before.ctimeMs;
    assert(same(fstatSync(fd)), 'Input changed before reading.');
    const buffer = Buffer.alloc(before.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const count = readSync(fd, buffer, offset, buffer.length - offset);
      if (!count) break;
      offset += count;
    }
    assert(offset === before.size && same(fstatSync(fd)) && same(inspect(path)), 'Input changed while reading.');
    return buffer.subarray(0, offset);
  } finally { closeSync(fd); }
}

function parseRecord(bytes) {
  const text = decode(bytes);
  const input = JSON.parse(text);
  // After checking the JSON grammar, distinguish member names from other strings.
  const stack = [];
  for (const token of text.matchAll(/"(?:\\[\s\S]|[^"\\])*"([ \r\n\t]*:)?|[{}\[\]]/g)) {
    if (token[1]) {
      const key = JSON.parse(token[0].slice(0, -1));
      assert(!stack.at(-1).has(key), 'Duplicate JSON object key.');
      stack.at(-1).add(key);
    } else if (token[0] === '{' || token[0] === '[') {
      assert(stack.length < 8, 'Review record is nested too deeply.');
      stack.push(token[0] === '{' ? new Set() : null);
    } else if (token[0] === '}' || token[0] === ']') stack.pop();
  }
  assert(shape(input, ['kind', 'schemaVersion', 'batches']) && input.kind === 'review-batch-blocker-and-tally' &&
    input.schemaVersion === 1 && list(input.batches, 32), 'Invalid review batch record.');
  const ids = new Set();
  const spellings = new Map();
  for (const batch of input.batches) {
    assert(shape(batch, ['id', 'required', 'path', 'receipt']) && id(batch.id) && !ids.has(batch.id) &&
      typeof batch.required === 'boolean' && artifactPath(batch.path), 'Invalid or duplicate batch.');
    ids.add(batch.id);
    const folded = batch.path.toLowerCase();
    assert(!spellings.has(folded) || spellings.get(folded) === batch.path, 'Inconsistent artifact path casing.');
    spellings.set(folded, batch.path);
    if (batch.receipt === null) continue;
    const { receipt } = batch;
    assert(shape(receipt, ['sha256', 'findings']) && digest(receipt.sha256) && list(receipt.findings, 32), 'Invalid receipt.');
    for (const finding of receipt.findings) {
      assert(shape(finding, ['id', 'line', 'text']) && id(finding.id) && Number.isSafeInteger(finding.line) && finding.line > 0 &&
        finding.line <= limit && typeof finding.text === 'string' && finding.text.length > 0 && finding.text.length <= 512 &&
        !/[\r\n\u0000]/u.test(finding.text), 'Invalid finding anchor.');
    }
  }
  assert(input.batches.some(batch => batch.required), 'Declare at least one required batch.');
  return input;
}

function readScope(path) {
  let info;
  try { info = inspect(path); }
  catch (error) {
    if (error.code === 'ENOENT') return { status: 'missing-artifact' };
    if (['EACCES', 'EPERM'].includes(error.code)) return { status: 'unreadable-artifact' };
    throw error;
  }
  if (info.isDirectory()) return { status: 'unreadable-artifact' };
  try {
    const bytes = readBytes(path, info);
    return { status: 'readable', sha256: sha(bytes), bytes };
  } catch (error) {
    if (['EACCES', 'EPERM'].includes(error.code)) return { status: 'unreadable-artifact' };
    throw error;
  }
}

function check(root, bytes) {
  const { batches } = parseRecord(bytes);
  const files = new Map();
  const current = new Map();
  const results = batches.map(({ id, required, path, receipt }) => {
    if (!files.has(path)) files.set(path, readScope(join(root, path)));
    const file = files.get(path);
    const result = { id, required, path, status: file.status, citedSha256: receipt?.sha256 ?? null,
      currentSha256: file.sha256 ?? null };
    if (file.status !== 'readable') {
      if (file.status === 'missing-artifact' && !required && receipt === null) result.status = 'optional-absent';
    } else if (receipt === null) result.status = 'missing-path-batch';
    else if (file.sha256 !== receipt.sha256) result.status = 'stale-read';
    else if (receipt.findings.length === 0) result.status = 'current';
    else {
      result.status = 'findings';
      file.lines ??= decode(file.bytes).split(/\r?\n/u);
      for (const finding of receipt.findings) {
        assert(file.lines[finding.line - 1] === finding.text, 'Current finding anchor does not match artifact text.');
        const anchor = { path, sha256: file.sha256, line: finding.line, text: finding.text };
        const key = JSON.stringify(anchor);
        const group = current.get(finding.id) ?? { key, anchor, batchIds: new Set() };
        assert(group.key === key, 'Conflicting current anchors for one finding ID.');
        group.batchIds.add(id);
        current.set(finding.id, group);
      }
    }
    return result;
  });
  const blockingBatchIds = results.filter(row => !['current', 'optional-absent'].includes(row.status)).map(row => row.id);
  const currentFindings = [...current].map(([id, { anchor, batchIds }]) => ({ id, anchor, batchIds: [...batchIds] }));
  return { schemaVersion: 1, recordSha256: sha(bytes), status: blockingBatchIds.length ? 'blocked' : 'clean',
    blockingBatchIds, results, currentFindingCount: currentFindings.length, currentFindings };
}

try {
  const [directory, record, ...extra] = process.argv.slice(2);
  assert(directory && record && !extra.length, 'Usage: check-review-batch-blocker-and-tally.mjs ARTIFACT-DIRECTORY REVIEW-RECORD');
  const root = resolve(directory);
  assert(inspect(root).isDirectory(), 'Select a local artifact directory.');
  const result = check(root, readBytes(resolve(record)));
  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid review batch JSON.' : error.code ? 'Could not read selected local input.' : error.message);
  process.exitCode = 2;
}
