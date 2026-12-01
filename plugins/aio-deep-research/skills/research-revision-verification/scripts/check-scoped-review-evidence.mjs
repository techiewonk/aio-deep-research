import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { isAbsolute, join, parse, resolve } from 'node:path';

const assert = (ok, message) => { if (!ok) throw new Error(message); };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/u.test(value) && !value.endsWith('\n');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const array = (value, max) => Array.isArray(value) && value.length <= max;
const lenses = new Set(['architecture', 'diff', 'documentation']);
const fileLimit = 1024 * 1024;

// Reject links anywhere in a selected path. Use only a trusted, quiescent local directory.
function inspect(path) {
  const { root } = parse(path);
  assert(isAbsolute(path) && (root === '/' || /^[a-z]:[\\/]$/i.test(root)), 'Use a local filesystem path.');
  let cursor = root;
  let info = lstatSync(cursor);
  for (const part of path.slice(root.length).split(process.platform === 'win32' ? /[\\/]/ : '/').filter(Boolean)) {
    assert(info.isDirectory() && !info.isSymbolicLink(), 'Path parents must be ordinary directories.');
    cursor = join(cursor, part);
    info = lstatSync(cursor);
  }
  return info;
}

function readBytes(path) {
  const before = inspect(path);
  assert(before.isFile() && before.size <= fileLimit, 'Input must be an ordinary file of at most 1 MiB.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    const same = info => info.isFile() && info.dev === before.dev && info.ino === before.ino &&
      info.size === before.size && info.mtimeMs === before.mtimeMs && info.ctimeMs === before.ctimeMs;
    assert(same(opened), 'Input changed before reading.');
    const buffer = Buffer.alloc(opened.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const n = readSync(fd, buffer, offset, buffer.length - offset);
      if (n === 0) break;
      offset += n;
    }
    assert(offset === opened.size && same(fstatSync(fd)) && same(inspect(path)), 'Input changed while reading.');
    return buffer.subarray(0, offset);
  } finally { closeSync(fd); }
}

function parseRecord(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const parsed = JSON.parse(text);
  // Grammar is already validated. Only key strings can be followed by a colon outside a string.
  const stack = [];
  for (const token of text.matchAll(/"(?:\\[\s\S]|[^"\\])*"([ \r\n\t]*:)?|[{}\[\]]/g)) {
    if (token[1]) {
      const key = JSON.parse(token[0].slice(0, -1));
      const keys = stack.at(-1);
      assert(!keys.has(key), 'Duplicate JSON object key.');
      keys.add(key);
    } else if (token[0] === '{' || token[0] === '[') {
      assert(stack.length < 16, 'Review record is nested too deeply.');
      stack.push(token[0] === '{' ? new Set() : null);
    } else if (token[0] === '}' || token[0] === ']') stack.pop();
  }
  return parsed;
}

function artifactPath(value) {
  return typeof value === 'string' && value.length <= 240 && value.split('/').every(part =>
    /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/u.test(part) && !/[.\n]$/.test(part) &&
    !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));
}

function check(root, bytes) {
  const input = parseRecord(bytes);
  assert(object(input) && input.kind === 'scoped-review-evidence' && input.schemaVersion === 1 &&
    array(input.batches, 64) && array(input.receipts, 64), 'Invalid scoped review record.');
  const batches = new Map();
  const paths = new Map();
  for (const batch of input.batches) {
    assert(object(batch) && id(batch.id) && !batches.has(batch.id) && lenses.has(batch.lens) &&
      typeof batch.required === 'boolean' && array(batch.paths, 32) && batch.paths.length > 0 &&
      batch.paths.every(artifactPath) && new Set(batch.paths).size === batch.paths.length, 'Invalid or duplicate path batch.');
    for (const path of batch.paths) {
      const fold = path.toLowerCase();
      assert(!paths.has(fold) || paths.get(fold) === path, 'Inconsistent artifact path casing.');
      paths.set(fold, path);
    }
    batches.set(batch.id, batch);
  }
  assert(paths.size <= 128 && input.batches.some(batch => batch.required), 'Declare at least one required batch and at most 128 artifact paths.');
  const receipts = new Map();
  for (const receipt of input.receipts) {
    assert(object(receipt) && batches.has(receipt.id) && !receipts.has(receipt.id) &&
      ['pass', 'findings', 'skipped'].includes(receipt.verdict) && array(receipt.reads, 32), 'Invalid or duplicate review receipt.');
    const batch = batches.get(receipt.id);
    if (receipt.verdict === 'skipped') {
      assert(!batch.required && receipt.reads.length === 0 && typeof receipt.reason === 'string' &&
        receipt.reason.trim() && receipt.reason.length <= 256, 'Only optional batches may be explicitly skipped, with a reason and no reads.');
    }
    const cited = new Set();
    for (const read of receipt.reads) {
      assert(object(read) && batch.paths.includes(read.path) && !cited.has(read.path) && hex(read.sha256),
        'Invalid, duplicate, or out-of-batch artifact read.');
      cited.add(read.path);
    }
    receipts.set(receipt.id, { receipt, cited });
  }

  const cache = new Map();
  function currentDigest(path) {
    if (!cache.has(path)) {
      try { cache.set(path, sha(readBytes(join(root, path)))); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        cache.set(path, null);
      }
    }
    return cache.get(path);
  }
  const results = input.batches.map(batch => {
    const { receipt = null, cited = new Set() } = receipts.get(batch.id) ?? {};
    const skipped = receipt?.verdict === 'skipped';
    const uncitedPaths = skipped ? [] : batch.paths.filter(path => !cited.has(path));
    const reads = (receipt?.reads ?? []).map(({ path, sha256 }) => {
      const currentSha256 = currentDigest(path);
      return { path, citedSha256: sha256, currentSha256, status: currentSha256 === null ? 'missing-artifact' :
        currentSha256 === sha256 ? 'current-read' : 'stale-read' };
    });
    const status = skipped ? 'optional-skipped' : uncitedPaths.length ? 'missing-path-batch' :
      reads.some(read => read.status === 'missing-artifact') ? 'missing-artifact' :
      reads.some(read => read.status === 'stale-read') ? 'stale-read' :
      receipt.verdict === 'pass' ? 'current' : 'findings';
    return { ...batch, status, uncitedPaths, reads, receipt };
  });
  const blockingBatchIds = results.filter(result => !['current', 'optional-skipped'].includes(result.status)).map(result => result.id);
  return { schemaVersion: 1, recordSha256: sha(bytes), status: blockingBatchIds.length ? 'blocked' : 'clean', blockingBatchIds, results };
}

try {
  const [directory, file, ...extra] = process.argv.slice(2);
  assert(directory && file && !extra.length, 'Usage: check-scoped-review-evidence.mjs ARTIFACT-DIRECTORY REVIEW-RECORD');
  const root = resolve(directory);
  assert(inspect(root).isDirectory(), 'Select a local artifact directory.');
  const result = check(root, readBytes(resolve(file)));
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'clean') process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid scoped review JSON.' : error.code ? 'Could not read selected local input.' : error.message);
  process.exitCode = 2;
}
