import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const limit = 64 * 1024;
const checker = fileURLToPath(new URL('check-recorded-extract.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const id = value => typeof value === 'string' && value.length <= 96 && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/u.test(value) && value === value.trim();
const locator = value => typeof value === 'string' && value.length <= 256 && /^\/(?:[^/~\s\p{Cc}]|~[01]|\/)+$/u.test(value) && value === value.trim();
const date = value => typeof value === 'string' && value.length === 10 && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const windowOf = field => ({ observedFrom: field.observedFrom, observedThrough: field.observedThrough });
const sameWindow = (a, b) => a.observedFrom === b.observedFrom && a.observedThrough === b.observedThrough;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function keys(object, expected) {
  requireThat(object && typeof object === 'object' && !Array.isArray(object) &&
    Object.keys(object).length === expected.length && expected.every(key => Object.hasOwn(object, key)),
  'Unexpected evidence worklist keys.');
}

function replay(bytes, inputSha256) {
  // Replay the original bytes, including strict UTF-8 and duplicate-key checks (also for extensions).
  const result = spawnSync(process.execPath, [checker], { input: bytes, encoding: 'utf8', timeout: 30_000, maxBuffer: limit });
  requireThat(!result.error && [0, 1].includes(result.status) && !result.stderr && result.stdout,
    'Coverage replay rejected the worklist.');
  const receipt = JSON.parse(result.stdout);
  requireThat(receipt.schemaVersion === 1 && receipt.inputSha256 === inputSha256 && Array.isArray(receipt.extracts) &&
    receipt.status === (result.status === 0 ? 'declared-extracts-reconciled' : 'not-complete'), 'Invalid coverage replay receipt.');
  return receipt.extracts;
}

function readWorklist(bytes, scenario, receipts) {
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), (key, value, context) => {
    if (key === 'schemaVersion') requireThat(context.source === '1', 'Expected exact schema version 1.');
    if (key === 'value' || key === 'nextPage') requireThat(typeof value === 'number' && Number.isSafeInteger(value) &&
      /^(?:0|[1-9]\d*)$/u.test(context.source), 'Expected an exact nonnegative safe integer token.');
    return value;
  });
  keys(input, ['kind', 'schemaVersion', 'extracts']);
  requireThat(input.extracts.length === (scenario === 'item-period' ? 3 : 1) && receipts.length === input.extracts.length,
    'Unexpected number of extracts for this diagnostic.');
  return input.extracts.map((extract, index) => {
    const { id: extractId, revision, retrievedOn, status, pages } = extract;
    const complete = scenario === 'item-period';
    keys(extract, ['id', 'revision', 'retrievedOn', 'status', 'total', 'pages', ...(!complete ? ['reason'] : []),
      ...(scenario === 'failed-next-page' ? ['nextAttempt'] : [])]);
    requireThat(status === (complete ? 'complete' : 'partial') && date(retrievedOn) && pages.length === 1,
      'Expected a single recorded page per extract with the required capture status.');
    const [page] = pages;
    keys(page, ['page', 'hasMore', 'captureSha256', 'records']);
    const { id: replayId, status: coverageStatus, capturedRows, confirmedEmpty, issues } = receipts[index];
    requireThat(replayId === extractId && page.page === 1 && page.hasMore === !complete && digest(page.captureSha256) &&
      capturedRows === (complete ? 1 : 2) && confirmedEmpty === false &&
      coverageStatus === (complete ? 'coverage-recorded' : 'incomplete') &&
      JSON.stringify(issues) === JSON.stringify(complete ? [] : ['declared-partial', 'terminal-page-unverified', 'recorded-total-mismatch']) &&
      (complete || extract.total > capturedRows), 'Recorded coverage does not match this diagnostic.');
    const coverage = { status: coverageStatus, capturedRows, confirmedEmpty, issues };
    const source = { extractId, revision, retrievedOn, page: page.page, captureSha256: page.captureSha256 };
    const rows = page.records.map(row => {
      keys(row, ['id', 'fields', ...(scenario === 'failed-next-page' ? ['rowLocator'] : [])]);
      if (scenario === 'failed-next-page') requireThat(locator(row.rowLocator), 'Invalid row locator.');
      requireThat(row.fields.length === 1, 'Expected one recorded field per row.');
      const [field] = row.fields;
      const modeled = field.kind === 'estimated';
      keys(field, ['id', 'kind', 'value', 'locator', 'observedFrom', 'observedThrough', ...(modeled ? ['method'] : []),
        ...(scenario === 'channel-share' ? ['channel', 'keywordId'] : [])]);
      requireThat((modeled || field.kind === 'observed') && locator(field.locator) && date(field.observedFrom) && date(field.observedThrough),
        'Invalid recorded evidence field.');
      return { row, field, entry: { ...source, recordId: row.id, fieldId: field.id, locator: field.locator,
        ...windowOf(field), evidenceClass: field.kind, state: modeled ? 'estimated' : field.value === 0 ? 'observed-zero' : 'observed',
        value: field.value, ...(modeled ? { method: field.method } : {}) } };
    });
    return { extract, coverage, source, rows };
  });
}

function channelShare({ rows, coverage }) {
  const organic = rows.find(({ field }) => field.channel === 'organic');
  const paid = rows.find(({ field }) => field.channel === 'paid');
  requireThat(organic?.field.kind === 'observed' && paid?.field.kind === 'estimated' &&
    id(organic.field.keywordId) && organic.field.keywordId === paid.field.keywordId &&
    organic.field.id === paid.field.id && sameWindow(organic.field, paid.field),
  'Expected one observed organic and one modeled paid row for the same keyword, field and period.');
  return { coverage, entries: [organic, paid].map(({ field, entry }) => ({ ...entry, channel: field.channel, keywordId: field.keywordId })),
    combinedShare: { status: 'withheld', reasons: ['incomplete-coverage', 'mixed-evidence-classes'] } };
}

function itemPeriod(extracts) {
  const entries = extracts.map(({ rows: [row] }) => row.entry);
  const first = entries[0];
  const estimates = entries.filter(entry => entry.evidenceClass === 'estimated');
  requireThat(entries.every(entry => entry.recordId === first.recordId && entry.fieldId === first.fieldId && sameWindow(entry, first)) &&
    estimates.length === 2 && estimates[0].method.trim() !== estimates[1].method.trim(),
  'Expected one item and period with one observation and two distinctly labeled estimates.');
  return { entries, combinedFact: { status: 'withheld', reasons: ['mixed-evidence-classes'] } };
}

function failedNextPage({ rows, coverage, source, extract }) {
  const [zero, missing] = rows;
  const attempt = extract.nextAttempt;
  keys(attempt, ['nextPage', 'status', 'locator', 'attemptedOn']);
  requireThat(attempt.nextPage === source.page + 1 && attempt.status === 'failed' && locator(attempt.locator) &&
    date(attempt.attemptedOn) && attempt.attemptedOn >= source.retrievedOn, 'Invalid failed next-page receipt.');
  requireThat(zero.entry.state === 'observed-zero' && missing.field.id !== zero.field.id &&
    zero.field.locator.startsWith(`${zero.row.rowLocator}/`) && missing.field.locator.startsWith(`${missing.row.rowLocator}/`) &&
    zero.row.rowLocator !== missing.row.rowLocator, 'Expected an observed zero and a different row lacking that field.');
  return { coverage, entries: [{ ...zero.entry, rowLocator: zero.row.rowLocator }, { ...source, recordId: missing.row.id,
    rowLocator: missing.row.rowLocator, fieldId: zero.field.id, state: 'field-not-found', locator: null }],
    nextAttempt: { extractId: source.extractId, ...attempt } };
}

try {
  const [inputSha256, scenario, ...extra] = process.argv.slice(2);
  requireThat(digest(inputSha256) && ['channel-share', 'item-period', 'failed-next-page'].includes(scenario) &&
    !extra.length && !process.stdin.isTTY, 'Pipe the pinned worklist into this checker with SHA256 and a diagnostic name.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= limit, 'Evidence worklist exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  requireThat(sha(bytes) === inputSha256, 'Evidence worklist digest mismatch.');
  const extracts = readWorklist(bytes, scenario, replay(bytes, inputSha256));
  const report = scenario === 'channel-share' ? channelShare(extracts[0]) :
    scenario === 'item-period' ? itemPeriod(extracts) : failedNextPage(extracts[0]);
  console.log(JSON.stringify({ schemaVersion: 1, scenario, inputSha256, ...report }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
