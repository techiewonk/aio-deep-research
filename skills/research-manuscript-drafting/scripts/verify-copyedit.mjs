import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = value => typeof value === 'string' && value.length <= 32768 && value.isWellFormed();
const integer = value => Number.isSafeInteger(value) && value >= 0;

function read(path) {
  if (!lstatSync(path).isFile()) throw new Error('Select regular UTF-8 review files.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error('Review files must be regular and no larger than 1 MiB.');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== stat.size) throw new Error('A review file changed size while reading.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function parse(text) {
  const parsed = JSON.parse(text, (key, value, context) => {
    if (['start', 'end'].includes(key) && typeof value === 'number' && !/^(?:0|[1-9]\d*)$/.test(context.source)) {
      throw new Error('Offsets require exact nonnegative integer tokens.');
    }
    return value;
  });
  const objects = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') objects.push(new Set());
    else if (token === '[') objects.push(null);
    else if (token === '}' || token === ']') objects.pop();
    else if (token === ':') {
      const name = JSON.parse(previous);
      const keys = objects.at(-1);
      if (keys.has(name)) throw new Error('Duplicate JSON object key.');
      keys.add(name);
    }
    previous = token;
  }
  return parsed;
}

const tokens = text => [...text.matchAll(/\$(?:\\.|[^$\\\r\n])+\$|\\cite[A-Za-z]*\{[^{}\r\n]+\}|@[A-Za-z0-9_:-]+|[+\-−]?\p{Nd}+(?:[.,]\p{Nd}+)*(?:[eE][+-]?\p{Nd}+)?(?: ?%)?/gu)].map(([token]) => token);
const sameTokens = (before, after) => JSON.stringify(tokens(before)) === JSON.stringify(tokens(after));

function check(source, candidate, work) {
  const sourceText = decode(source);
  const candidateText = decode(candidate);
  const input = parse(decode(work));
  if (input?.kind !== 'scoped-copyedit-worklist' || input.schemaVersion !== 1 || !Array.isArray(input.edits) || input.edits.length > 256) {
    throw new Error('Expected a version 1 scoped copyedit worklist.');
  }
  const sourceSha256 = sha(source);
  const candidateSha256 = sha(candidate);
  const findings = [];
  const stages = { approved: 0, declined: 0, pending: 0 };
  if (input.sourceSha256 !== sourceSha256 || input.candidateSha256 !== candidateSha256) findings.push({ code: 'revision-mismatch' });
  const protectedSpan = Object.hasOwn(input, 'protectedSpan') ? input.protectedSpan : undefined;
  if (protectedSpan !== undefined) {
    const span = protectedSpan;
    if (!integer(span?.start) || !integer(span.end) || span.end <= span.start || span.end > source.length || !text(span.before) || !span.before.length) {
      throw new Error('Invalid protected span.');
    }
    if (!source.subarray(span.start, span.end).equals(Buffer.from(span.before, 'utf8'))) {
      findings.push({ code: 'protected-span-source-mismatch', start: span.start, end: span.end });
    }
  }
  const ids = new Set();
  let lastEnd = 0;
  let cursor = 0;
  const pieces = [];
  for (const row of input.edits) {
    if (!id(row?.id) || ids.has(row.id) || !integer(row.start) || !integer(row.end) || row.start < lastEnd ||
        row.end <= row.start || row.end > source.length || !text(row.before) || !text(row.after) || !Object.hasOwn(stages, row.decision)) {
      throw new Error('Invalid, repeated or overlapping copyedit record.');
    }
    ids.add(row.id);
    lastEnd = row.end;
    stages[row.decision]++;
    const current = source.subarray(row.start, row.end);
    if (!current.equals(Buffer.from(row.before, 'utf8'))) {
      findings.push({ editId: row.id, code: 'source-span-mismatch' });
      continue;
    }
    if (row.decision !== 'approved') continue;
    if (!sameTokens(row.before, row.after)) findings.push({ editId: row.id, code: 'protected-tokens-changed' });
    if (protectedSpan && row.before !== row.after && row.start < protectedSpan.end && row.end > protectedSpan.start) {
      // An overlapping replacement cannot establish which occurrence survived.
      findings.push({ editId: row.id, code: 'protected-span-overlap', start: protectedSpan.start, end: protectedSpan.end });
    }
    pieces.push(source.subarray(cursor, row.start), Buffer.from(row.after, 'utf8'));
    cursor = row.end;
  }
  pieces.push(source.subarray(cursor));
  if (!Buffer.concat(pieces).equals(candidate)) findings.push({ code: 'candidate-outside-approved-edits' });
  if (!sameTokens(sourceText, candidateText)) findings.push({ code: 'protected-document-tokens-changed' });
  if (stages.pending) findings.push({ code: 'author-decisions-pending' });
  return { schemaVersion: 1, sourceSha256, candidateSha256, worklistSha256: sha(work), counts: stages, findings,
    status: findings.length ? 'not-ready' : 'declared-copyedits-match',
    limits: 'Read-only checks of declared approval and selected literal tokens. No author authentication, semantic claim review, or comprehensive document parsing.' };
}

try {
  const [source, candidate, work, ...extra] = process.argv.slice(2);
  if (![source, candidate, work].every(Boolean) || extra.length) throw new Error('Usage: verify-copyedit.mjs SOURCE CANDIDATE WORKLIST');
  const report = check(read(source), read(candidate), read(work));
  console.log(JSON.stringify(report, null, 2));
  if (report.findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a review file.' : error.message);
  process.exitCode = 1;
}
