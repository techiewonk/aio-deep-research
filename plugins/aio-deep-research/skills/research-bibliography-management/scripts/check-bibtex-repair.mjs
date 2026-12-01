import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const maxBytes = 20 * 1024 * 1024;
const maxEntries = 512;
const maxFindings = 2048;
const fields = new Set(['title', 'author', 'editor', 'year', 'note', 'journal', 'volume', 'number', 'pages', 'doi', 'pmid']);
const header = /^@(article|misc)\{([A-Za-z][A-Za-z0-9:_-]{0,95}),$/;
const fieldStart = /^  ([a-z]+) = /;
const literalEscapes = /\\(?:text(?:backslash|braceleft|braceright|asciicircum|asciitilde)\{\}|[%#&_$])/gu;
const literalText = /^[^\\{}%#&_$^~]+$/u;
const names = /^\{[^{}\\%#&_$^~]+\}, \{[^{}\\%#&_$^~]+\}(?: and \{[^{}\\%#&_$^~]+\}, \{[^{}\\%#&_$^~]+\}){0,63}$/u;
const unsafeText = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

function readBibtex(path) {
  if (/^[\\/]{2}/.test(path)) throw new Error('Use a regular local BibTeX file.');
  const before = lstatSync(path);
  if (!before.isFile() || before.size > maxBytes) throw new Error('Use a regular local BibTeX file up to 20 MiB.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.size > maxBytes || opened.dev !== before.dev || opened.ino !== before.ino) {
      throw new Error('BibTeX file changed before reading.');
    }
    const bytes = Buffer.alloc(opened.size + 1);
    let read = 0;
    while (read < bytes.length) {
      const count = readSync(fd, bytes, read, bytes.length - read, null);
      if (!count) break;
      read += count;
    }
    const after = fstatSync(fd);
    if (read !== opened.size || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.ctimeMs !== opened.ctimeMs) {
      throw new Error('BibTeX file changed while reading.');
    }
    return bytes.subarray(0, read);
  } finally { closeSync(fd); }
}

function supportedValue(name, value) {
  const shape = value.replace(literalEscapes, 'X');
  if (name === 'author' || name === 'editor') return names.test(shape);
  if (name === 'title' && shape.startsWith('{') && shape.endsWith('}')) return literalText.test(shape.slice(1, -1));
  if (name === 'year') return /^[1-9]\d{3}$/.test(value);
  if (name === 'pmid') return /^[1-9]\d{0,15}$/.test(value);
  if (name === 'note') return value.startsWith('Version: ') && literalText.test(shape.slice(9));
  return literalText.test(shape);
}

function diagnose(text) {
  const findings = [];
  const literal = new Map();
  const folded = new Map();
  let entry, entryCount = 0, line = 0, offset = 0;
  let scanComplete = true;
  const issue = (code, field, column, reason, extra = {}) => findings.push({
    code, field, at: { line, column }, ...(entry ? { citationKey: entry.key } : {}), reason, ...extra,
  });
  function stop(code, field, column, reason, extra) {
    issue(code, field, column, reason, extra);
    scanComplete = false;
  }

  while (offset < text.length) {
    const lf = text.indexOf('\n', offset);
    const end = lf === -1 ? text.length : lf;
    const row = text.slice(offset, lf !== -1 && text[end - 1] === '\r' ? end - 1 : end);
    offset = end + 1;
    line++;
    if (findings.length >= maxFindings) {
      stop('limit-exceeded', 'entry', 1, 'Finding limit reached; remaining lines were not inspected.');
      break;
    }
    if (unsafeText.test(row)) {
      stop('unsupported-syntax', 'entry', 1, 'Unsupported control or format character.');
      break;
    }
    if (!entry) {
      if (row === '') continue;
      if (/^\}+$/u.test(row)) {
        issue('malformed-braces', 'entry', 1, 'Extra closing brace outside an entry.');
        continue;
      }
      const head = header.exec(row);
      if (!head) {
        if (/^@(article|misc) +[A-Za-z][A-Za-z0-9:_-]{0,95},$/u.test(row)) {
          stop('malformed-braces', 'entry', 1, 'Expected an opening brace in the entry header.');
        } else stop('unsupported-syntax', 'entry', 1, 'Expected a reviewed article or misc entry header.');
        break;
      }
      if (entryCount === maxEntries) {
        stop('limit-exceeded', 'entry', 1, 'Entry limit reached; remaining lines were not inspected.');
        break;
      }
      const [, type, key] = head;
      entryCount++;
      const at = { line, column: type.length + 3 };
      entry = { key, open: { line, column: at.column - 1 }, fields: new Set() };
      const prior = literal.get(key);
      const otherCase = folded.get(key.toLowerCase());
      if (prior) issue('duplicate-literal-key', 'citationKey', at.column, 'Exact citation key already observed.', { first: prior });
      else if (otherCase) issue('citation-key-case-collision', 'citationKey', at.column, 'Distinct spelling collides when case is folded.', { first: otherCase });
      if (!prior) literal.set(key, { ...at, citationKey: key });
      if (!otherCase) folded.set(key.toLowerCase(), { ...at, citationKey: key });
      continue;
    }
    if (/^\}+$/u.test(row)) {
      if (row.length > 1) issue('malformed-braces', 'entry', 2, 'Extra closing brace after the entry terminator.');
      entry = undefined;
      continue;
    }
    const field = fieldStart.exec(row);
    if (!field) {
      if (row.startsWith('@')) {
        stop('malformed-braces', 'entry', 1, 'Header-like line before a standalone entry terminator; no recovery attempted.', { opening: entry.open });
      } else stop('unsupported-syntax', 'entry', 1, 'Cannot distinguish an entry boundary from unsupported field syntax.');
      break;
    }
    const [, name] = field;
    const start = field[0].length;
    if (!fields.has(name)) {
      // Do not echo arbitrary identifiers from unsupported input.
      issue('unsupported-syntax', 'entry', 3, 'Field is outside the reviewed subset.');
    } else if (entry.fields.has(name)) {
      issue('duplicate-field', name, 3, 'Field already occurred in this entry.');
    }
    entry.fields.add(name);
    const locator = fields.has(name) ? name : 'entry';
    if (row[start] !== '{') {
      if (row[start] === '}' || (row.endsWith('},') && row.indexOf('{', start) === -1 && row[start] !== '"')) {
        issue('malformed-braces', locator, start + 1, 'Missing opening brace for field value.');
      } else issue('unsupported-syntax', locator, start + 1, 'Expected a braced field value.');
      continue;
    }

    let depth = 1;
    let i = start + 1;
    for (; i < row.length && depth > 0; i++) {
      if (row[i] === '{') depth++;
      else if (row[i] === '}') depth--;
    }
    if (depth > 0) issue('malformed-braces', locator, start + 1, 'Unclosed braced field value on this line.');
    else if (row[i] === '}') issue('malformed-braces', locator, i + 1, 'Extra closing brace after the field value.');
    else if (row.slice(i) !== ',' || (fields.has(name) && !supportedValue(name, row.slice(start + 1, i - 1)))) {
      issue('unsupported-syntax', locator, start + 1, 'Expected a supported literal field value and trailing comma.');
    }
  }
  if (scanComplete && entry) {
    issue('malformed-braces', 'entry', 1, 'End of file before the entry terminator.', { opening: entry.open });
    scanComplete = false;
  }
  if (scanComplete && !entryCount && !findings.length) {
    line = 1;
    issue('unsupported-syntax', 'entry', 1, 'Expected at least one reviewed entry.');
  }
  return { status: findings.length ? 'needs-review' : 'no-findings', scanComplete, entryCount, findings };
}

try {
  const [path, ...extra] = process.argv.slice(2);
  if (!path || extra.length) throw new Error('Usage: check-bibtex-repair.mjs BIBTEX');
  const bytes = readBibtex(path);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error('BibTeX file is not valid UTF-8.'); }
  if (text.startsWith('﻿')) throw new Error('BibTeX file must not start with a UTF-8 BOM.');
  const report = diagnose(text);
  console.log(JSON.stringify({ schemaVersion: 1, bibtexSha256: createHash('sha256').update(bytes).digest('hex'), ...report }, null, 2));
  if (report.findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the local BibTeX file.' : error.message);
  process.exitCode = 2;
}
