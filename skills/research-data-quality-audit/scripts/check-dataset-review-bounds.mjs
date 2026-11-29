import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const LIMITS = { boundBytes: 1024, tableBytes: 16 * 1024, rows: 128, jsonDepth: 8 };
const PIN = /^[0-9a-f]{64}$/u;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

class ReviewError extends Error {}
function stop(message) {
  throw new ReviewError(message);
}

function readPinned(path, pin, limit, label) {
  if (!lstatSync(path).isFile()) stop(`${label} must be a regular file.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) stop(`${label} must be a regular file.`);
    if (stat.size > limit) stop(`${label} exceeds byte limit.`);
    const buffer = Buffer.alloc(limit + 1);
    let size = 0;
    while (size < buffer.length) {
      const count = readSync(fd, buffer, size, buffer.length - size, size);
      if (count === 0) break;
      size += count;
    }
    if (size > limit) stop(`${label} exceeds byte limit.`);
    const bytes = buffer.subarray(0, size);
    if (createHash('sha256').update(bytes).digest('hex') !== pin) {
      stop(`${label} SHA-256 mismatch.`);
    }
    return bytes;
  } finally {
    closeSync(fd);
  }
}

function parseJson(bytes, label) {
  const invalid = () => stop(`${label} is not valid UTF-8 JSON.`);
  try {
    const text = decoder.decode(bytes);
    // Scan keys and nesting before handing the input to the native JSON parser.
    const frames = [];
    for (let i = 0; i < text.length; i++) {
      const token = text[i];
      if (token === '{' || token === '[') {
        if (frames.length === LIMITS.jsonDepth) stop(`${label} exceeds JSON depth limit.`);
        frames.push(token === '{' ? new Set() : null);
      } else if (token === '}' || token === ']') {
        frames.pop();
      } else if (token === '"') {
        const start = i++;
        while (i < text.length && text[i] !== '"') {
          i += text[i] === '\\' ? 2 : 1;
        }
        if (i >= text.length) invalid();
        const keys = frames.at(-1);
        if (!keys) continue;
        let next = i + 1;
        while (' \t\r\n'.includes(text[next] ?? '\0')) next++;
        if (text[next] !== ':') continue;
        const key = JSON.parse(text.slice(start, i + 1));
        if (keys.has(key)) stop(`${label} contains a duplicate JSON key.`);
        keys.add(key);
      }
    }
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof ReviewError) throw error;
    invalid();
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function validateBound(value) {
  if (!isObject(value) || Object.keys(value).length !== 4 || value.schemaVersion !== 1 ||
      !Number.isInteger(value.maxRows) || value.maxRows < 1 || value.maxRows > LIMITS.rows ||
      !Number.isFinite(value.lowerInclusive) || !Number.isFinite(value.upperInclusive) ||
      value.lowerInclusive >= value.upperInclusive) {
    stop('Review bound has an invalid schema or limits.');
  }
  return value;
}

function profile(rows, bound) {
  if (!Array.isArray(rows)) stop('Table must be an array of row objects.');
  if (rows.length > bound.maxRows) stop('Table exceeds the declared row limit.');
  const counts = { rows: rows.length, blank: 0, null: 0, absent: 0, numeric: 0, outsideReviewBound: 0 };
  for (const row of rows) {
    if (!isObject(row) || Object.keys(row).some(key => key !== 'reading')) {
      stop('Table contains an invalid row.');
    }
    if (!Object.hasOwn(row, 'reading')) {
      counts.absent++;
    } else if (row.reading === null) {
      counts.null++;
    } else if (typeof row.reading === 'string' && row.reading.trim() === '') {
      counts.blank++;
    } else if (Number.isFinite(row.reading)) {
      counts.numeric++;
      if (row.reading < bound.lowerInclusive || row.reading > bound.upperInclusive) counts.outsideReviewBound++;
    } else {
      stop('Table contains an invalid reading.');
    }
  }
  return { schemaVersion: 1, counts, reviewRequired: counts.outsideReviewBound > 0 };
}

try {
  const [boundFile, tableFile, boundPin, tablePin] = process.argv.slice(2);
  if (process.argv.length !== 6 || !boundFile || !tableFile ||
      boundPin?.length !== 64 || tablePin?.length !== 64 || !PIN.test(boundPin) || !PIN.test(tablePin)) {
    stop('Usage: check-dataset-review-bounds.mjs BOUND_FILE TABLE_FILE BOUND_SHA256 TABLE_SHA256');
  }
  const bound = validateBound(parseJson(readPinned(boundFile, boundPin, LIMITS.boundBytes, 'Review bound'), 'Review bound'));
  const rows = parseJson(readPinned(tableFile, tablePin, LIMITS.tableBytes, 'Table'), 'Table');
  console.log(JSON.stringify(profile(rows, bound)));
} catch (error) {
  console.error(error instanceof ReviewError ? error.message : 'Unable to read review inputs.');
  process.exitCode = 1;
}
