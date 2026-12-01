import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const limit = 1024 * 1024;
const helper = fileURLToPath(new URL('check-recorded-extract.mjs', import.meta.url));
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const exactKeys = (object, keys) => Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
const available = field => field.kind === 'observed' || field.kind === 'estimated';
const windowOf = ({ observedFrom, observedThrough }) => ({ observedFrom, observedThrough });
const sameWindow = (a, b) => a.observedFrom === b.observedFrom && a.observedThrough === b.observedThrough;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function monthWindows(first) {
  requireThat(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(first) && first >= '0001-01' && first <= '9999-10', 'Invalid starting month.');
  const start = new Date(`${first}-01T00:00:00Z`);
  return Array.from({ length: 3 }, () => {
    const observedFrom = start.toISOString().slice(0, 10);
    start.setUTCMonth(start.getUTCMonth() + 1);
    const observedThrough = new Date(start.getTime() - 86_400_000).toISOString().slice(0, 10);
    return { observedFrom, observedThrough };
  });
}

function strictWorklist(bytes) {
  // The coverage helper checks JSON syntax, UTF-8, and duplicate keys (including
  // escaped equivalents) before this function reads the same, pinned bytes.
  const numericTokens = new WeakMap();
  const worklist = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), function (key, value, context) {
    if (key === 'schemaVersion') requireThat(context.source === '1', 'Expected exact schema version 1.');
    if (key === 'value' && typeof value === 'number') numericTokens.set(this, context.source);
    return value;
  });
  requireThat(exactKeys(worklist, ['kind', 'schemaVersion', 'extracts']), 'Unexpected worklist keys.');
  for (const extract of worklist.extracts) {
    requireThat(exactKeys(extract, ['id', 'revision', 'retrievedOn', 'status', 'total', 'pages',
      ...(extract.status !== 'complete' ? ['reason'] : [])]), 'Unexpected extract keys.');
    for (const page of extract.pages) {
      requireThat(exactKeys(page, ['page', 'hasMore', 'captureSha256', 'records']), 'Unexpected page keys.');
      for (const row of page.records) {
        requireThat(exactKeys(row, ['id', 'fields']), 'Unexpected record keys.');
        for (const field of row.fields) {
          const located = Object.hasOwn(field, 'locator');
          const details = available(field) ? ['locator', 'observedFrom', 'observedThrough',
            ...(field.kind === 'estimated' ? ['method'] : [])] : ['reason', ...(located ? ['locator'] : [])];
          requireThat(exactKeys(field, ['id', 'kind', 'value', ...details]), 'Unexpected field keys.');
          if (!available(field) && located) {
            requireThat(typeof field.locator === 'string' && Boolean(field.locator.trim()) && field.locator.length <= 256,
              'Invalid unavailable-cell locator.');
          }
        }
      }
    }
  }
  return { extracts: new Map(worklist.extracts.map(row => [row.id, row])), numericTokens };
}

function replay(bytes, inputSha256) {
  const result = spawnSync(process.execPath, [helper], { input: bytes, encoding: 'utf8', timeout: 30_000, maxBuffer: limit });
  requireThat(!result.error && [0, 1].includes(result.status) && !result.stderr && result.stdout,
    'Coverage replay rejected the worklist.');
  const receipt = JSON.parse(result.stdout);
  requireThat(receipt.schemaVersion === 1 && receipt.inputSha256 === inputSha256 && Array.isArray(receipt.extracts) &&
    receipt.status === (result.status === 0 ? 'declared-extracts-reconciled' : 'not-complete'), 'Invalid coverage replay receipt.');
  return new Map(receipt.extracts.map(row => [row.id, row]));
}

function rowsOf(extract, fieldId) {
  return extract.pages.flatMap(page => page.records.map((row, index) => ({ recordId: row.id,
    field: row.fields.find(field => field.id === fieldId), page: page.page, row: index + 1, captureSha256: page.captureSha256 })));
}

function reference({ page, row, captureSha256, field }) {
  return { page, row, captureSha256, locator: field?.locator ?? null };
}

function metadata(extract, { status, capturedRows, confirmedEmpty, issues }) {
  return { extractId: extract.id, revision: extract.revision, retrievedOn: extract.retrievedOn,
    coverage: { status, capturedRows, confirmedEmpty, issues } };
}

function duplicate(extract, coverage, recordId, fieldId) {
  const matches = rowsOf(extract, fieldId).filter(row => row.recordId === recordId);
  requireThat(matches.length > 1 && coverage.issues.includes('duplicate-record-id'), 'No duplicate record found by coverage replay.');
  return { status: 'completeness-rejected', recordId, fieldId, ...metadata(extract, coverage),
    selectedField: null, candidateReferences: matches.map(reference) };
}

function monthly(extracts, coverage, recordId, fieldId, windows) {
  return { status: 'monthly-states-retained', recordId, fieldId, months: extracts.map((extract, i) => {
    const matches = rowsOf(extract, fieldId).filter(row => row.recordId === recordId);
    requireThat(matches.length <= 1, 'Monthly record is ambiguous.');
    const row = matches[0];
    const field = row?.field;
    const period = windows[i];
    const base = { requestedWindow: period, ...metadata(extract, coverage.get(extract.id)), reference: row ? reference(row) : null };
    if (!field || !available(field)) {
      return { ...base, state: field?.kind === 'withheld' ? 'withheld' : 'missing', observedWindow: null,
        reason: field?.reason ?? (row ? 'field-not-found' : 'record-not-found') };
    }
    requireThat(sameWindow(field, period), 'Captured field does not match requested month.');
    return { ...base, state: field.kind === 'estimated' ? 'estimated' : field.value === 0 ? 'observed-zero' : 'observed',
      observedWindow: windowOf(field), ...(field.kind === 'estimated' ? { method: field.method } : {}) };
  }) };
}

function topK(prior, current, coverage, recordId, fieldId, k, tokens) {
  const priorCoverage = coverage.get(prior.id);
  const currentCoverage = coverage.get(current.id);
  requireThat(priorCoverage.status === 'coverage-recorded' && current.status === 'partial' &&
    currentCoverage.issues.includes('terminal-page-unverified') &&
    currentCoverage.issues.every(issue => ['declared-partial', 'terminal-page-unverified', 'exact-total-unavailable', 'recorded-total-mismatch'].includes(issue)) &&
    current.pages.at(-1)?.hasMore === true && (current.total === null || current.total > k), 'Expected reconciled prior and nonterminal top-K capture.');
  const priorRow = rowsOf(prior, fieldId).find(row => row.recordId === recordId);
  const rank = field => field?.kind === 'observed' && Number.isSafeInteger(field.value) && /^[1-9]\d*$/.test(tokens.get(field));
  requireThat(rank(priorRow?.field), 'Prior rank needs an observed positive integer.');
  const prefix = rowsOf(current, fieldId);
  requireThat(prefix.length === k && prefix.every((row, i) => row.recordId !== recordId && rank(row.field) &&
    row.field.value === i + 1 && sameWindow(row.field, prefix[0].field)) &&
    priorRow.field.observedThrough < prefix[0].field.observedFrom, 'Current capture is not a later, ordered top-K prefix missing the record.');
  return { status: 'rank-unknown-in-truncated-capture', recordId, fieldId, k,
    prior: { ...metadata(prior, priorCoverage), state: 'observed', rank: priorRow.field.value,
      observedWindow: windowOf(priorRow.field), reference: reference(priorRow) },
    current: { ...metadata(current, currentCoverage), state: 'unknown', rank: null,
      snapshotWindow: windowOf(prefix[0].field), reference: null, reason: 'not-in-captured-prefix' } };
}

try {
  const [pin, mode, recordId, fieldId, ...args] = process.argv.slice(2);
  requireThat(!process.stdin.isTTY && typeof pin === 'string' && /^[a-f0-9]{64}$/.test(pin) && id(recordId) && id(fieldId),
    'Pass a prior SHA-256 pin, mode, record ID, field ID, and mode arguments; pipe in the saved worklist.');
  let extractIds, windows, k;
  if (mode === 'duplicate' && args.length === 1) extractIds = args;
  else if (mode === 'monthly' && args.length === 4) {
    windows = monthWindows(args[0]);
    extractIds = args.slice(1);
  } else if (mode === 'top-k' && args.length === 3 && /^(?:[1-9]\d?|100)$/.test(args[2])) {
    k = Number(args[2]);
    extractIds = args.slice(0, 2);
  } else throw new Error('Invalid mode or mode arguments.');
  requireThat(extractIds.every(id) && new Set(extractIds).size === extractIds.length, 'Extract IDs must be valid and distinct.');

  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= limit, 'Worklist exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const inputSha256 = createHash('sha256').update(bytes).digest('hex');
  requireThat(inputSha256 === pin, 'Worklist digest does not match the retained pin.');
  const coverage = replay(bytes, inputSha256);
  const { extracts, numericTokens } = strictWorklist(bytes);
  const picked = extractIds.map(name => extracts.get(name));
  requireThat(picked.every(row => row && coverage.has(row.id)), 'Requested extract is absent.');
  const result = mode === 'duplicate' ? duplicate(picked[0], coverage.get(picked[0].id), recordId, fieldId)
    : mode === 'monthly' ? monthly(picked, coverage, recordId, fieldId, windows)
      : topK(picked[0], picked[1], coverage, recordId, fieldId, k, numericTokens);
  console.log(JSON.stringify({ schemaVersion: 1, inputSha256, ...result }, null, 2));
  if (mode === 'duplicate') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
