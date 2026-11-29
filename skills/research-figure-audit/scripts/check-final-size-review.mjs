import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isDigest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const isText = value => typeof value === 'string' && value.trim().length > 0;
const isId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const isFileName = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(value) &&
  !value.endsWith('.') && !/^(?:con|aux|prn|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value);
const objectWith = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const sizeFields = ['placement', 'width', 'height', 'unit'];
const units = new Set(['mm', 'cm', 'in', 'pt', 'px']);
const positive = value => Number.isFinite(value) && value > 0;
const isContext = value => objectWith(value, sizeFields) && isText(value.placement) &&
  positive(value.width) && positive(value.height) && units.has(value.unit);

function readLocal(path, maxBytes) {
  if (!lstatSync(path).isFile()) throw new Error('Expected a regular local file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) throw new Error('Expected a regular local file within the size limit.');
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    if (!size || size > maxBytes || size !== stat.size) throw new Error('Input is empty, over the size limit, or changed while read.');
    return buffer.subarray(0, size);
  } finally { closeSync(fd); }
}

async function readReceiptStream(maxBytes) {
  if (process.stdin.isTTY) throw new Error('Supply the receipt through standard input.');
  const chunks = [];
  let size = 0;
  // A spawned stdin can be a nonblocking pipe. Wait for stream data rather than
  // treating an empty pipe between writes as a failed synchronous file read.
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Input is over the size limit.');
    chunks.push(chunk);
  }
  if (!size) throw new Error('Input is empty.');
  return Buffer.concat(chunks, size);
}

async function record(path, label) {
  const maxBytes = 1024 * 1024;
  const bytes = path === 0 ? await readReceiptStream(maxBytes) : readLocal(path, maxBytes);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const value = JSON.parse(text, (key, item, context) => {
    if ((key === 'width' || key === 'height') && typeof item === 'number' && JSON.stringify(item) !== context.source) {
      throw new Error('Width and height must use canonical JSON numbers without rounding or redundant zeros.');
    }
    return item;
  });
  // Syntax is already validated. Tokenize complete strings so braces inside notes are
  // ignored; a string followed by a colon is necessarily a member name in valid JSON.
  const scopes = [];
  for (const [token, quoted, colon] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")([ \t\r\n]*:)?|[{}]/g)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (colon) {
      const key = JSON.parse(quoted);
      const keys = scopes.at(-1);
      if (keys.has(key)) throw new Error(`Duplicate JSON key in ${label}: ${JSON.stringify(key)}`);
      keys.add(key);
    }
  }
  return { value, digest: sha256(bytes) };
}

function requestViews(request) {
  if (!objectWith(request, ['schemaVersion', 'figure', 'views']) || request.schemaVersion !== 1 ||
      !isFileName(request.figure) || !Array.isArray(request.views) || !request.views.length) {
    throw new Error('Invalid final-size review request.');
  }
  const views = new Map();
  for (const view of request.views) {
    if (!objectWith(view, ['id', 'context']) || !isId(view.id) || !isContext(view.context) || views.has(view.id)) {
      throw new Error('Expected unique requested view IDs and explicit reading contexts.');
    }
    views.set(view.id, view.context);
  }
  return views;
}

function receiptViews(receipt) {
  if (!objectWith(receipt, ['schemaVersion', 'requestSha256', 'figureSha256', 'reviewerId', 'views']) ||
      receipt.schemaVersion !== 1 || !isDigest(receipt.requestSha256) || !isDigest(receipt.figureSha256) ||
      !isText(receipt.reviewerId) || !Array.isArray(receipt.views)) throw new Error('Invalid final-size review receipt.');
  const views = new Map();
  for (const view of receipt.views) {
    if (!objectWith(view, ['id', 'context', 'status', 'observation', 'findings']) || !isId(view.id) || views.has(view.id) ||
        !isContext(view.context) || !['pass', 'fail', 'not-tested'].includes(view.status) ||
        !(isText(view.observation) || (view.status === 'not-tested' && view.observation === null)) || !Array.isArray(view.findings)) {
      throw new Error('Invalid or duplicate receipt view.');
    }
    const ids = new Set();
    for (const finding of view.findings) {
      if (!objectWith(finding, ['id', 'status', 'locator', 'criterion', 'observation', 'retest', 'resolution']) ||
          !isId(finding.id) || ids.has(finding.id) || !['open', 'resolved'].includes(finding.status) ||
          ![finding.locator, finding.criterion, finding.observation, finding.retest].every(isText) ||
          !(finding.status === 'open' ? finding.resolution === null : isText(finding.resolution))) {
        throw new Error('Invalid or duplicate finding.');
      }
      ids.add(finding.id);
    }
    views.set(view.id, view);
  }
  return views;
}

try {
  const [workspace, requestPath, receiptPath, ...extra] = process.argv.slice(2);
  if (!workspace || !requestPath || !receiptPath || extra.length) {
    throw new Error('Usage: check-final-size-review.mjs WORKSPACE REQUEST RECEIPT (use - for receipt on stdin)');
  }
  const request = await record(requestPath, 'request');
  const expected = requestViews(request.value);
  const receipt = await record(receiptPath === '-' ? 0 : receiptPath, 'receipt');
  const declared = receiptViews(receipt.value);
  const root = realpathSync(workspace);
  if (!lstatSync(root).isDirectory()) throw new Error('Expected a workspace directory.');
  const figureSha256 = sha256(readLocal(join(root, request.value.figure), 20 * 1024 * 1024));
  const blockers = [];
  if (receipt.value.requestSha256 !== request.digest) blockers.push({ reason: 'request-digest-mismatch' });
  if (receipt.value.figureSha256 !== figureSha256) blockers.push({ reason: 'figure-digest-mismatch' });
  for (const [id, context] of expected) {
    const view = declared.get(id);
    if (!view) {
      blockers.push({ reason: 'missing-view', view: id });
      continue;
    }
    if (sizeFields.some(key => view.context[key] !== context[key])) blockers.push({ reason: 'context-mismatch', view: id });
    if (view.status !== 'pass') blockers.push({ reason: view.status === 'not-tested' ? 'not-tested' : 'failed-view', view: id });
  }
  for (const [id, view] of declared) {
    if (!expected.has(id)) blockers.push({ reason: 'unexpected-view', view: id });
    for (const finding of view.findings) {
      if (finding.status === 'open') blockers.push({ reason: 'open-finding', view: id, finding: finding.id });
    }
  }
  console.log(JSON.stringify({
    schemaVersion: 1,
    status: blockers.length ? 'blocked' : 'exact-pass',
    figure: request.value.figure,
    figureSha256,
    requestSha256: request.digest,
    receiptSha256: receipt.digest,
    blockers,
    scope: 'Declared manual review only; no rendering, accessibility verification, or submission approval.'
  }, null, 2));
  if (blockers.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
