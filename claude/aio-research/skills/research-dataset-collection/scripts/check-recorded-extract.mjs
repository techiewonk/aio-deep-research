import { createHash } from 'node:crypto';

const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = (value, limit) => typeof value === 'string' && Boolean(value.trim()) && value.length <= limit;
const count = value => Number.isSafeInteger(value) && value >= 0;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const states = ['complete', 'partial', 'denied', 'failed', 'skipped'];
const kinds = ['observed', 'estimated', 'unknown', 'withheld'];

function parse(bytes) {
  const input = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(input, (key, value, context) => {
    if (['total', 'page'].includes(key) && typeof value === 'number' && !/^(?:0|[1-9]\d*)$/.test(context.source)) {
      throw new Error('Page numbers and totals require exact nonnegative integer tokens.');
    }
    if (key === 'value' && typeof value === 'number' && value === 0 && /[1-9]/.test(context.source.split(/[eE]/u, 1)[0])) {
      throw new Error('A nonzero numeric token cannot be counted as observed zero.');
    }
    return value;
  });
  const objects = [];
  let previous;
  for (const [token] of input.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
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
  return data;
}

function checkExtract(row) {
  if (!id(row?.id) || !text(row.revision, 128) || !states.includes(row.status) || !Array.isArray(row.pages) || row.pages.length > 128 ||
      (row.status === 'skipped' ? row.retrievedOn !== null : !date(row.retrievedOn)) ||
      (row.total !== null && !count(row.total)) || (row.status !== 'complete' && !text(row.reason, 512))) {
    throw new Error('Invalid extract record.');
  }
  const coverage = { observed: 0, estimated: 0, unknown: 0, withheld: 0, observedZero: 0 };
  if (['denied', 'failed', 'skipped'].includes(row.status)) {
    if (row.total !== null || row.pages.length) throw new Error('A denied, failed, or skipped extract cannot claim recorded coverage.');
    return { id: row.id, status: row.status, capturedRows: null, confirmedEmpty: false, fieldCounts: coverage, issues: ['extract-not-completed'] };
  }
  const issues = new Set();
  const seen = new Set();
  let capturedRows = 0;
  for (const [index, page] of row.pages.entries()) {
    if (!count(page?.page) || page.page < 1 || typeof page.hasMore !== 'boolean' || !sha(page.captureSha256) ||
        !Array.isArray(page.records) || page.records.length > 1024) throw new Error('Invalid recorded extract page.');
    if (page.page !== index + 1 || (index < row.pages.length - 1 && !page.hasMore)) issues.add('page-chain-break');
    for (const item of page.records) {
      if (!id(item?.id) || !Array.isArray(item.fields) || !item.fields.length || item.fields.length > 128) throw new Error('Invalid captured row.');
      if (seen.has(item.id)) issues.add('duplicate-record-id');
      seen.add(item.id);
      capturedRows++;
      const fields = new Set();
      for (const field of item.fields) {
        if (!id(field?.id) || fields.has(field.id) || !kinds.includes(field.kind)) throw new Error('Invalid or duplicate captured field.');
        fields.add(field.id);
        if (field.kind === 'observed' || field.kind === 'estimated') {
          if (!(typeof field.value === 'number' && Number.isFinite(field.value) && (!Number.isInteger(field.value) || Number.isSafeInteger(field.value))) ||
              !text(field.locator, 256) || !date(field.observedFrom) || !date(field.observedThrough) || field.observedFrom > field.observedThrough ||
              field.observedThrough > row.retrievedOn) throw new Error('A recorded numeric field needs a locator and an ordered observation period.');
          if (field.kind === 'estimated' && !text(field.method, 256)) throw new Error('An estimate needs its method or source label.');
          if (field.kind === 'observed' && field.value === 0) coverage.observedZero++;
        } else if (field.value !== null || !text(field.reason, 256)) throw new Error('Unknown or withheld fields need null and a reason.');
        coverage[field.kind]++;
      }
    }
  }
  if (row.status !== 'complete') issues.add('declared-partial');
  if (!row.pages.length || row.pages.at(-1).hasMore) issues.add('terminal-page-unverified');
  if (row.total === null) issues.add('exact-total-unavailable');
  else if (capturedRows !== row.total) issues.add('recorded-total-mismatch');
  const ready = issues.size === 0;
  return { id: row.id, status: ready ? 'coverage-recorded' : 'incomplete', capturedRows,
    confirmedEmpty: ready && capturedRows === 0, fieldCounts: coverage, issues: [...issues] };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the recorded dataset extract worklist into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Worklist exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const input = parse(bytes);
  if (input?.kind !== 'dataset-extract-worklist' || input.schemaVersion !== 1 || !Array.isArray(input.extracts) ||
      !input.extracts.length || input.extracts.length > 128) throw new Error('Invalid dataset extract worklist.');
  const extracts = input.extracts.map(checkExtract);
  if (new Set(extracts.map(row => row.id)).size !== extracts.length) throw new Error('Extract IDs must be distinct.');
  const ready = extracts.every(row => row.status === 'coverage-recorded');
  console.log(JSON.stringify({ schemaVersion: 1, status: ready ? 'declared-extracts-reconciled' : 'not-complete',
    inputSha256: createHash('sha256').update(bytes).digest('hex'), extracts,
    limits: 'Reconciles supplied numeric extract records; does not fetch data, verify capture bytes, authenticate sources, or echo field values.' }, null, 2));
  if (!ready) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the extract worklist.' : error.message);
  process.exitCode = 1;
}
