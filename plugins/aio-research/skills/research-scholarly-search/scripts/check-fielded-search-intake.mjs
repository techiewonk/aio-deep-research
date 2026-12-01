import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const MAX_BYTES = 256 * 1024;
const MAX_PAGES = 32;
const MAX_HITS = 128;
const stop = message => { throw new Error(message); };
const pin = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/u.test(value);
const label = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/u.test(value) && !/\s/u.test(value);
const category = value => typeof value === 'string' && /^(?:[a-z][a-z-]{0,23})(?:\.[A-Z]{2})?$/u.test(value) && !/\s/u.test(value);
// Preserve case, archive spelling, serial width and the explicit revision as supplied.
const nativeId = value => typeof value === 'string' && value.length <= 42 && !/\s/u.test(value) &&
  /^(?:\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z][a-z-]{0,23}(?:\.[A-Z]{2})?\/\d{2}(?:0[1-9]|1[0-2])\d{3})v[1-9]\d{0,5}$/u.test(value);
const text = (value, max) => typeof value === 'string' && value.length <= max && value.trim() !== '' &&
  value.isWellFormed() && !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u{FEFF}]/u.test(value);
const date = value => typeof value === 'string' && value.length === 10 && /^\d{4}-\d\d-\d\d$/u.test(value) &&
  new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const unique = values => new Set(values).size === values.length;
const shape = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function readPinned(path, digest, description) {
  if (!pin(digest)) stop(`Invalid SHA-256 pin for ${description}.`);
  if (!path || /^[\\/]{2}/u.test(path) || path.replace(/^[A-Za-z]:[\\/]/u, '').includes(':') ||
      !lstatSync(path).isFile()) stop(`${description} must be a regular local file.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES) stop(`${description} exceeds the regular-file or size bound.`);
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const n = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!n) break;
      offset += n;
    }
    if (offset !== stat.size) stop(`${description} changed size during reading.`);
    const snapshot = bytes.subarray(0, offset);
    if (createHash('sha256').update(snapshot).digest('hex') !== digest) stop(`${description} SHA-256 pin mismatch.`);
    let decoded;
    try { decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(snapshot); }
    catch { stop(`${description} is not valid UTF-8.`); }
    if (decoded.charCodeAt(0) === 0xFEFF) stop(`${description} must not have a BOM.`);
    return decoded;
  } finally { closeSync(fd); }
}

function parseJson(source) {
  let data;
  try { data = JSON.parse(source); }
  catch { stop('Invalid JSON.'); }
  // After syntax validation only object members are strings followed by a colon.
  const scopes = [];
  for (const [token, member] of source.matchAll(/("(?:[^"\\]|\\.)*")[ \t\r\n]*:|"(?:[^"\\]|\\.)*"|[{}\[\]]/gu)) {
    if (member) {
      const name = JSON.parse(member);
      const names = scopes.at(-1);
      if (names.has(name)) stop('Duplicate JSON member.');
      names.add(name);
    } else if (token === '{' || token === '[') {
      scopes.push(token === '{' ? new Set() : null);
      if (scopes.length > 8) stop('JSON exceeds the nesting bound.');
    } else if (token === '}' || token === ']') scopes.pop();
  }
  return data;
}

const hitKeys = ['id', 'title', 'category', 'date', 'abstract'];
const pageKeys = ['queryId', 'field', 'query', 'number', 'hasMore'];

function parseCsv(source) {
  const records = [];
  let row = [], cell = '', state = 'start', ended = false;
  function finishField() {
    row.push(cell);
    if (row.length > 5) stop('CSV has too many columns.');
    cell = '';
    state = 'start';
  }
  function record() {
    finishField();
    records.push(row);
    if (records.length > MAX_HITS + 3) stop('CSV exceeds the row bound.');
    row = [];
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    ended = false;
    if (state === 'quoted') {
      if (char === '"') state = 'closed';
      else cell += char;
    } else if (char === '"' && state === 'closed') {
      cell += '"';
      state = 'quoted';
    } else if (char === ',') finishField();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[++i] !== '\n') stop('CSV record delimiters must be LF or CRLF.');
      record();
      ended = true;
    } else if (state === 'closed' || (char === '"' && state !== 'start')) stop('Invalid CSV quoting.');
    else if (char === '"') state = 'quoted';
    else {
      state = 'bare';
      cell += char;
    }
  }
  if (state === 'quoted') stop('Unterminated CSV quote.');
  if (!ended) record();
  const [header, envelope, columns, ...hits] = records;
  if (header?.join(',') !== pageKeys.join(',') || header.length !== pageKeys.length ||
      columns?.join(',') !== hitKeys.join(',') || columns.length !== hitKeys.length ||
      envelope?.length !== 5 || !/^[1-9][0-9]?$/u.test(envelope[3]) || /\s/u.test(envelope[3]) ||
      !['true', 'false'].includes(envelope[4]) || !hits.every(row => row.length === 5)) stop('Invalid CSV page layout.');
  const [queryId, field, query, number, hasMore] = envelope;
  return { schemaVersion: 1, queryId, field, query, number: Number(number), hasMore: hasMore === 'true',
    hits: hits.map(([id, title, category, date, abstract]) => ({ id, title, category, date, abstract: abstract === '' ? null : abstract })) };
}

const fields = ['author', 'keyword', 'category', 'date'];
function readPlan(source) {
  const plan = parseJson(source);
  if (!shape(plan, 'schemaVersion', 'scope', 'minimum', 'followUp', 'queries') || plan.schemaVersion !== 1 ||
      !integer(plan.minimum, 0, MAX_PAGES * MAX_HITS) || !list(plan.followUp, 0, MAX_PAGES * MAX_HITS) ||
      !plan.followUp.every(nativeId) || !unique(plan.followUp) || !list(plan.queries, 1, MAX_PAGES)) stop('Invalid intake plan.');
  const { scope, queries } = plan;
  if (!shape(scope, 'categories', 'from', 'through') || !list(scope.categories, 1, MAX_PAGES) ||
      !scope.categories.every(category) || !unique(scope.categories) || !date(scope.from) || !date(scope.through) ||
      scope.from > scope.through) stop('Invalid category/date scope.');
  for (const query of queries) {
    if (!shape(query, 'id', 'field', 'query', 'total', 'pages') || !label(query.id) || !fields.includes(query.field) ||
        !text(query.query, 4000) || !integer(query.total, 0, MAX_PAGES * MAX_HITS) || !list(query.pages, 1, MAX_PAGES) ||
        !query.pages.every(page => shape(page, 'format', 'sha256') && ['csv', 'json'].includes(page.format) && pin(page.sha256))) {
      stop('Invalid query plan or page pin.');
    }
  }
  const pages = queries.flatMap(query => query.pages);
  if (pages.length > MAX_PAGES || !unique(queries.map(query => query.id))) stop('Invalid number of pages or duplicate query ID.');
  return plan;
}

function readPage(file, spec) {
  const source = readPinned(file, spec.sha256, 'page');
  const page = spec.format === 'csv' ? parseCsv(source) : parseJson(source);
  if (!shape(page, 'schemaVersion', ...pageKeys, 'hits') || page.schemaVersion !== 1 || !label(page.queryId) ||
      !fields.includes(page.field) || !text(page.query, 4000) || !integer(page.number, 1, MAX_PAGES) ||
      typeof page.hasMore !== 'boolean' || !list(page.hits, 0, MAX_HITS)) stop('Invalid saved page.');
  for (const hit of page.hits) {
    if (!shape(hit, ...hitKeys) || !nativeId(hit.id) || !text(hit.title, 500) || !category(hit.category) || !date(hit.date) ||
        (hit.abstract !== null && !text(hit.abstract, 8000))) stop('Invalid hit metadata or native versioned ID.');
  }
  return page;
}

function replay(plan, files) {
  if (files.length > plan.queries.reduce((sum, query) => sum + query.pages.length, 0)) stop('Unexpected page file.');
  let nextFile = 0;
  const sightings = [];
  const queries = plan.queries.map(({ id, field, query, total, pages }) => {
    const issues = new Set();
    let rawHits = 0;
    const inspected = pages.map((spec, index) => {
      const file = files[nextFile++];
      const expectedPage = index + 1;
      if (!file) {
        issues.add('page-missing');
        return { ...spec, expectedPage, status: 'missing' };
      }
      const page = readPage(file, spec);
      if (page.queryId !== id || page.field !== field || page.query !== query) issues.add('query-provenance-mismatch');
      if (page.number !== expectedPage) issues.add('page-number-mismatch');
      if (page.hasMore !== (expectedPage < pages.length)) {
        issues.add(page.hasMore ? 'terminal-page-unverified' : 'premature-terminal-page');
      }
      rawHits += page.hits.length;
      for (const [hitIndex, hit] of page.hits.entries()) {
        sightings.push({ hit, source: { queryId: id, page: expectedPage, row: hitIndex + 1 } });
      }
      return { ...spec, expectedPage, number: page.number, hasMore: page.hasMore, rawHits: page.hits.length, status: 'read' };
    });
    if (rawHits !== total) issues.add('raw-total-mismatch');
    return { id, field, query, declaredTotal: total, rawHits, status: issues.size ? 'incomplete' : 'complete-recorded',
      issues: [...issues], pages: inspected };
  });
  return { queries, sightings };
}

function worklist(plan, sightings) {
  const records = new Map(), duplicates = [], exclusions = [], conflicts = [];
  const { scope } = plan;
  for (const { hit, source } of sightings) {
    const reasons = [];
    if (!scope.categories.includes(hit.category)) reasons.push('category-outside-scope');
    if (hit.date < scope.from || hit.date > scope.through) reasons.push('date-outside-scope');
    if (reasons.length) {
      exclusions.push({ id: hit.id, source, reasons });
      continue;
    }
    const first = records.get(hit.id);
    if (!first) {
      records.set(hit.id, { ...hit, version: hit.id.slice(hit.id.lastIndexOf('v')), status: hit.abstract === null ? 'metadata-only' : 'abstract-only',
        provenance: [source] });
    } else if (!hitKeys.every(key => first[key] === hit[key])) {
      conflicts.push({ id: hit.id, first: first.provenance[0], conflicting: source });
    } else {
      duplicates.push({ id: hit.id, kept: first.provenance[0], duplicate: source });
      first.provenance.push(source);
    }
  }
  return { records, duplicates, exclusions, conflicts };
}

try {
  const [planFile, planSha256, ...files] = process.argv.slice(2);
  if (!planFile || !planSha256 || files.length > MAX_PAGES) stop('Usage: check-fielded-search-intake.mjs PLAN PLAN_SHA256 [PAGE ...]');
  const plan = readPlan(readPinned(planFile, planSha256, 'plan'));
  const { queries, sightings } = replay(plan, files);
  const receipt = { schemaVersion: 1, planSha256, queries, scope: plan.scope, minimum: plan.minimum, requestedFollowUp: plan.followUp,
    acquisition: 'not-attempted', selectedFollowUp: [], records: [], duplicates: [], exclusions: [], conflicts: [],
    unresolvedFollowUp: [], shortfall: null, status: 'incomplete-pages' };
  if (queries.every(query => query.status === 'complete-recorded')) {
    const { records, duplicates, exclusions, conflicts } = worklist(plan, sightings);
    Object.assign(receipt, { duplicates, exclusions, conflicts });
    if (conflicts.length) receipt.status = 'conflicting-hit-metadata';
    else {
      const unresolvedFollowUp = plan.followUp.filter(id => !records.has(id));
      const shortfall = Math.max(0, plan.minimum - records.size);
      const selected = new Set(unresolvedFollowUp.length ? [] : plan.followUp);
      Object.assign(receipt, { unresolvedFollowUp, shortfall, selectedFollowUp: [...selected],
        records: [...records.values()].map(record => ({ ...record, followUp: selected.has(record.id) ? 'selected' : 'held' })),
        status: unresolvedFollowUp.length ? 'unresolved-follow-up' : shortfall ? 'minimum-shortfall' : 'complete' });
    }
  }
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.status !== 'complete') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not open or read a held input file.' : error.message);
  process.exitCode = 2;
}
