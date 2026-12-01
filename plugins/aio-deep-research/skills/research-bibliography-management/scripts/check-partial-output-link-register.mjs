import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);
const id = value => matches(value, /^[a-z0-9][a-z0-9._-]{0,63}(?![\s\S])/);
const doi = value => matches(value, /^10\.[0-9]{4,9}\/[a-z0-9][a-z0-9._-]{0,95}(?![\s\S])/);
const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const fields = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const localPath = path => !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');

function readPinned(path, pin, label) {
  check(localPath(path) && lstatSync(path).isFile(), `${label} must be a regular local file.`);
  const resolved = realpathSync.native(path);
  check(localPath(resolved), `${label} must resolve to a local path.`);
  const fd = openSync(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size <= 65536, `${label} exceeds 64 KiB or is not a regular file.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    check(offset === stat.size, `${label} changed size while reading.`);
    const input = bytes.subarray(0, offset);
    check(createHash('sha256').update(input).digest('hex') === pin, `${label} SHA-256 mismatch.`);
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input); }
    catch { throw new Error(`${label} is not valid UTF-8.`); }
    return parse(text, label);
  } finally { closeSync(fd); }
}

function parse(text, label) {
  let value;
  try { value = JSON.parse(text); }
  catch { throw new Error(`${label} is not valid JSON.`); }
  const stack = [];
  // After validating JSON grammar, inspect member tokens before using the parsed object.
  for (const match of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")(?:[ \t\r\n]*(:))?|[{}\[\]]/g)) {
    const [token, quoted, colon] = match;
    if (colon) {
      const key = JSON.parse(quoted);
      const names = stack.at(-1);
      check(!names.has(key), 'Duplicate JSON member.');
      names.add(key);
    } else if (!quoted && (token === '{' || token === '[')) {
      stack.push(token === '{' ? new Set() : null);
      check(stack.length <= 8, 'JSON exceeds eight container levels.');
    } else if (!quoted && (token === '}' || token === ']')) stack.pop();
  }
  return value;
}

const labelText = value => typeof value === 'string' && value.length <= 160 && value.trim() === value &&
  value.length > 0 && !/[\p{Cc}\p{Cs}]/u.test(value);
const recordFields = new Map([
  ['preprint', ['doi', 'version', 'title']], ['journal', ['doi', 'title']], ['paper', []],
  ['project', ['name']], ['registration', []], ['dataset', ['doi', 'landing']],
  ['file', ['revisions']], ['withheld-file', []],
]);
const relationKinds = new Map([
  ['published-as', ['preprint', 'journal']],
  ['has-registration', ['project', 'registration']], ['has-preprint', ['project', 'preprint']],
  ['has-paper', ['project', 'paper']], ['has-dataset', ['project', 'dataset']],
  ['has-file', ['project', 'file']], ['is-new-version-of', ['dataset', 'dataset']],
]);
const candidateKinds = new Map([
  ['title-match', ['preprint', 'journal']], ['project-name-match', ['paper', 'project']],
]);

function landing(value) {
  if (value === null) return true;
  if (!matches(value, /^https:\/\/[^\s\\\u0000-\u001f\u007f]{1,240}(?![\s\S])/)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch { return false; }
}

function inspect(held, review, heldPin, reviewPin) {
  check(fields(held, 'schemaVersion', 'pages', 'links', 'candidates') && held.schemaVersion === 1 &&
    list(held.pages, 1, 8) && list(held.links, 0, 64) && list(held.candidates, 0, 32), 'Invalid held register.');
  check(fields(review, 'schemaVersion', 'heldSha256', 'files') && review.schemaVersion === 1 &&
    review.heldSha256 === heldPin && list(review.files, 0, 16), 'Invalid review or wrong held SHA-256 binding.');
  const records = new Map();
  const identities = new Set();
  const last = held.pages.length - 1;
  for (const [index, page] of held.pages.entries()) {
    check(fields(page, 'number', 'hasMore', 'records') && page.number === index + 1 &&
      typeof page.hasMore === 'boolean' && (index === last || page.hasMore) &&
      list(page.records, 0, 16), 'Invalid page sequence, continuation, or size.');
    for (const row of page.records) {
      const extra = recordFields.get(row?.kind);
      check(extra && fields(row, 'id', 'kind', ...extra) && id(row.id) && !records.has(row.id), 'Invalid or duplicate record.');
      if (extra.includes('doi')) {
        check(doi(row.doi), 'Invalid DOI.');
        if (row.kind === 'preprint') check(id(row.version), 'Invalid preprint version.');
        const key = JSON.stringify([row.doi, row.version ?? null]);
        check(!identities.has(key), 'Duplicate DOI/version identity.');
        identities.add(key);
      }
      if (extra.includes('title')) check(labelText(row.title), 'Invalid title.');
      if (row.kind === 'project') check(labelText(row.name), 'Invalid project name.');
      if (row.kind === 'dataset') check(landing(row.landing), 'Invalid dataset landing locator.');
      if (row.kind === 'file') check(list(row.revisions, 1, 8) && row.revisions.every(id) &&
        new Set(row.revisions).size === row.revisions.length, 'Invalid or duplicate file revision.');
      records.set(row.id, { ...row, page: page.number });
    }
  }
  const partial = held.pages[last].hasMore;
  const counterpart = new Map();
  function edges(rows, kinds, isCandidate) {
    const seen = new Set();
    return rows.map(edge => {
      const expected = kinds.get(edge?.type);
      check(expected && fields(edge, 'from', 'type', 'to', 'page') && edge.from !== edge.to &&
        expected[0] === records.get(edge.from)?.kind && expected[1] === records.get(edge.to)?.kind &&
        Number.isInteger(edge.page) && edge.page >= 1 && edge.page <= held.pages.length,
      'Invalid edge type, endpoints or evidence page.');
      const key = JSON.stringify([edge.from, edge.type, edge.to]);
      check(!seen.has(key), 'Duplicate edge.');
      seen.add(key);
      if (edge.type === 'published-as') {
        check(!counterpart.has(edge.from), 'Conflicting journal counterparts.');
        counterpart.set(edge.from, edge);
      }
      return isCandidate ? { ...edge, status: 'unresolved' } : edge;
    });
  }
  const links = edges(held.links, relationKinds, false);
  const candidates = edges(held.candidates, candidateKinds, true);
  const reviewed = new Set();
  const reviewedFiles = review.files.map(row => {
    check(fields(row, 'id', 'revision') && id(row.id) && id(row.revision) && !reviewed.has(row.id), 'Invalid or duplicate review selection.');
    const file = records.get(row.id);
    check(file?.kind === 'file' && file.revisions.includes(row.revision), 'Selection does not identify a held, non-withheld file revision.');
    reviewed.add(row.id);
    return row;
  });
  const rows = [...records.values()];
  return {
    schemaVersion: 1, status: 'held', heldSha256: heldPin, reviewSha256: reviewPin,
    paging: { state: partial ? 'partial' : 'captured-complete', pages: held.pages.length, nextPage: partial ? last + 2 : null },
    records: rows, links, candidates, reviewedFiles,
    publications: rows.filter(row => row.kind === 'preprint').map(row => {
      const edge = counterpart.get(row.id);
      return edge ? { id: row.id, status: 'verified', journalDoi: records.get(edge.to).doi, page: edge.page } :
        { id: row.id, status: 'unknown', reason: partial ? 'truncated-paging' : 'no-explicit-link' };
    }),
    withheldFiles: rows.filter(row => row.kind === 'withheld-file').map(row => ({ id: row.id, status: 'unresolved' })),
    datasetLandings: rows.filter(row => row.kind === 'dataset').map(row => ({
      id: row.id, status: row.landing === null ? 'unresolved' : 'recorded-not-checked',
    })),
  };
}

try {
  const [heldPath, heldPin, reviewPath, reviewPin, ...extra] = process.argv.slice(2);
  check(heldPath && reviewPath && digest(heldPin) && digest(reviewPin) && !extra.length,
    'Usage: check-partial-output-link-register.mjs HELD.json HELD_SHA256 REVIEW.json REVIEW_SHA256');
  const result = inspect(readPinned(heldPath, heldPin, 'Held register'), readPinned(reviewPath, reviewPin, 'Review'), heldPin, reviewPin);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
