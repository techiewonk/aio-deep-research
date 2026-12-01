import { createHash } from 'node:crypto';

const maxPageBytes = 8 * 1024;
const digest = /^[a-f0-9]{64}$/u;
const code = value => typeof value === 'string' && /^[A-Z][A-Z0-9-]{0,31}$/u.test(value);
const year = value => typeof value === 'string' && /^[1-9][0-9]{3}$/u.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const exactKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const boundedUnique = (values, cap, validate) => Array.isArray(values) && values.length > 0 &&
  values.length <= cap && values.every(validate) && new Set(values).size === values.length;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const keyOf = (entity, period, asOf) => JSON.stringify([entity, period, asOf]);

function checkPage(bytes, pin, number) {
  if (!bytes.length || bytes.length > maxPageBytes) throw new Error(`Page ${number} must be 1–8192 bytes.`);
  if (hash(bytes) !== pin) throw new Error(`Page ${number} SHA-256 mismatch.`);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const page = JSON.parse(text);
  // Constrain this synthetic format to JSON.stringify output. This also rejects duplicate keys,
  // alternate numeric spellings that round during parsing, and hidden leading/trailing bytes.
  if (JSON.stringify(page) !== text) throw new Error(`Page ${number} is not compact JSON.stringify output.`);
  if (!exactKeys(page, ['kind', 'schemaVersion', 'page', 'pageCount', 'totalRows', 'request', 'rows']) ||
      page.kind !== 'synthetic-economic-series-page' || page.schemaVersion !== 1 || page.page !== number ||
      page.pageCount !== 2 || !Number.isSafeInteger(page.totalRows) || page.totalRows < 1 || page.totalRows > 64 ||
      !Array.isArray(page.rows) || page.rows.length < 1 || page.rows.length > 32) throw new Error(`Invalid page ${number} metadata.`);
  const { request } = page;
  if (!exactKeys(request, ['series', 'country', 'frequency', 'periods', 'asOf', 'fallbackFrequency']) ||
      !code(request.series) || !code(request.country) || request.frequency !== 'annual' ||
      !boundedUnique(request.periods, 16, year) || !boundedUnique(request.asOf, 8, date) ||
      !['annual', 'quarterly', 'monthly'].includes(request.fallbackFrequency)) throw new Error(`Invalid page ${number} request.`);
  for (const row of page.rows) {
    if (!exactKeys(row, ['entity', 'aggregate', 'period', 'asOf', 'value']) || !code(row.entity) ||
        typeof row.aggregate !== 'boolean' || row.aggregate === (row.entity === request.country) ||
        !request.periods.includes(row.period) || !request.asOf.includes(row.asOf) ||
        (row.value !== null && (typeof row.value !== 'number' || !Number.isFinite(row.value) ||
          (Number.isInteger(row.value) && !Number.isSafeInteger(row.value))))) throw new Error(`Invalid observation on page ${number}.`);
  }
  return page;
}

function check(bytes, pins) {
  // LF is framing, not part of either pin. A single line is the retained page-one-only case.
  const lines = [];
  let start = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 10) continue;
    lines.push(bytes.subarray(start, i));
    start = i + 1;
  }
  if (start < bytes.length) lines.push(bytes.subarray(start));
  if (!lines.length || lines.length > 2) throw new Error('Expected page 1 and, if present, page 2 in LF-separated order.');
  const pages = lines.map((line, index) => checkPage(line, pins[index], index + 1));
  const first = pages[0];
  const { request } = first;
  if (pages.some(page => page.totalRows !== first.totalRows || JSON.stringify(page.request) !== JSON.stringify(request))) {
    throw new Error('Pinned pages disagree on extract metadata.');
  }
  const observations = [];
  const seen = new Set();
  for (const page of pages) for (const [index, row] of page.rows.entries()) {
    const key = keyOf(row.entity, row.period, row.asOf);
    if (seen.has(key)) throw new Error('Duplicate entity-period-vintage observation.');
    seen.add(key);
    observations.push({ ...row, page: page.page, locator: `/rows/${index}/value` });
  }
  const complete = pages.length === first.pageCount && observations.length === first.totalRows;
  const vintages = request.asOf.map(asOf => ({
    asOf,
    missingPeriods: complete ? request.periods.filter(period => !seen.has(keyOf(request.country, period, asOf))) : null,
  }));
  return {
    schemaVersion: 1,
    series: request.series,
    country: request.country,
    pagination: { status: complete ? 'complete' : 'incomplete', expectedPages: first.pageCount,
      expectedRows: first.totalRows, capturedRows: observations.length,
      pages: pins.map((sha256, index) => ({ page: index + 1, sha256, status: pages[index] ? 'verified' : 'missing' })) },
    observations,
    vintages,
    fallback: { requestedFrequency: request.frequency, offeredFrequency: request.fallbackFrequency,
      status: request.frequency === request.fallbackFrequency ? 'not-assessed' : 'rejected-frequency-mismatch' },
  };
}

try {
  const pins = process.argv.slice(2);
  if (process.stdin.isTTY || pins.length !== 2 || pins.some(pin => pin.length !== 64 || !digest.test(pin))) {
    throw new Error('Pipe the two one-line pages with independently retained page 1 and page 2 SHA-256 arguments.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2 * maxPageBytes + 2) throw new Error('Page input exceeds the byte limit.');
    chunks.push(chunk);
  }
  const receipt = check(Buffer.concat(chunks, size), pins);
  console.log(JSON.stringify(receipt, null, 2));
  if (receipt.pagination.status !== 'complete') process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid page JSON.' : error.message);
  process.exitCode = 1;
}
