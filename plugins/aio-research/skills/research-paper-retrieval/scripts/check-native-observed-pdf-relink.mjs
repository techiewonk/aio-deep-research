import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { isAbsolute, join, posix } from 'node:path';

const MAX_PDF_BYTES = 1024 * 1024;
const SHA256 = /^[0-9a-f]{64}$/u;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const RESERVED = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/iu;
const PDF_HEADER = Buffer.from('%PDF-');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const basenameKey = file => posix.basename(file).toLowerCase();
const selectionKey = file => file.toLowerCase();

function pdfPath(file) {
  if (typeof file !== 'string' || file.length > 240 || !/\.pdf$/iu.test(file) ||
      !file.slice(0, -4).split('/').every(part => SEGMENT.test(part) && !RESERVED.test(part))) {
    throw new Error('Expected a safe PDF path relative to the audit root.');
  }
}

function fingerprint(root, file) {
  const parts = file.split('/');
  let path = root;
  for (const part of parts.slice(0, -1)) {
    path = join(path, part);
    if (!lstatSync(path).isDirectory()) throw new Error(`Non-directory or linked PDF parent: ${file}`);
  }
  path = join(path, parts.at(-1));
  const before = lstatSync(path, { bigint: true });
  if (!before.isFile() || before.size < BigInt(PDF_HEADER.length) || before.size > BigInt(MAX_PDF_BYTES)) {
    throw new Error(`Expected a bounded regular PDF file: ${file}`);
  }
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened = fstatSync(fd, { bigint: true });
    const sameRevision = stat => stat.isFile() && stat.dev === before.dev && stat.ino === before.ino &&
      stat.size === before.size && stat.mtimeNs === before.mtimeNs && stat.ctimeNs === before.ctimeNs;
    if (!sameRevision(opened)) throw new Error(`PDF changed before reading: ${file}`);
    const bytes = Buffer.alloc(Number(opened.size) + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size !== Number(opened.size) || !sameRevision(fstatSync(fd, { bigint: true })) ||
        !sameRevision(lstatSync(path, { bigint: true }))) throw new Error(`PDF changed while reading: ${file}`);
    if (!bytes.subarray(0, PDF_HEADER.length).equals(PDF_HEADER)) throw new Error(`Not a PDF header: ${file}`);
    return sha256(bytes.subarray(0, size));
  } finally {
    closeSync(fd);
  }
}

/** Read-only dry run over an explicit inventory in a trusted, quiescent local tree. */
export function auditPdfRelink({ root, original, candidates, annotationLinks }) {
  if (typeof root !== 'string' || !isAbsolute(root) || !lstatSync(root).isDirectory()) {
    throw new Error('Expected an existing absolute audit directory, not a link.');
  }
  root = realpathSync(root);
  pdfPath(original?.path);
  if (typeof original.sha256 !== 'string' || !SHA256.test(original.sha256) || !Array.isArray(candidates) ||
      candidates.length > 16 || !Array.isArray(annotationLinks) || annotationLinks.length > 32) {
    throw new Error('Expected a pinned original digest and bounded candidate and annotation lists.');
  }
  const seen = new Set();
  for (const file of candidates) {
    pdfPath(file);
    const key = selectionKey(file);
    if (seen.has(key)) throw new Error('Duplicate candidate path.');
    seen.add(key);
  }
  const ids = new Set();
  const annotations = [];
  for (const link of annotationLinks) {
    if (typeof link?.id !== 'string' || !SEGMENT.test(link.id) || ids.has(link.id) ||
        link.path !== original.path || !Number.isSafeInteger(link.page) || link.page < 1) {
      throw new Error('Expected unique annotation IDs anchored to the original path and a positive page.');
    }
    ids.add(link.id);
    // An attachment fingerprint is not an annotation ID or anchor map.
    annotations.push({ id: link.id, path: link.path, page: link.page, status: 'open', reason: 'annotation-anchor-unverified' });
  }
  const observations = [...candidates].sort().map(path => {
    const observed = fingerprint(root, path);
    return { path, sha256: observed, matches: observed === original.sha256 };
  });
  const names = new Map();
  for (const { path } of observations) {
    const key = basenameKey(path);
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(path);
  }
  const collisions = [...names].filter(([, paths]) => paths.length > 1).map(([basename, paths]) => ({ basename, paths }));
  const matches = observations.filter(candidate => candidate.matches);
  let status;
  let proposal = null;
  if (!matches.length) status = 'no-byte-match';
  else if (matches.length > 1) status = 'ambiguous-byte-match';
  else {
    const [{ path, sha256 }] = matches;
    if (path === original.path) status = 'unchanged';
    else if (names.get(basenameKey(path)).length > 1) status = 'target-name-collision';
    else {
      status = 'proposed';
      proposal = { from: original.path, to: path, sha256 };
    }
  }
  return { status, proposal, collisions, observations, annotations };
}
