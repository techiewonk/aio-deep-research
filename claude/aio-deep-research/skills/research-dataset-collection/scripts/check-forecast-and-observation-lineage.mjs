import { createHash } from 'node:crypto';

const limit = 64 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^(?:[a-f0-9]{64})$/u.test(value) && value.length === 64;
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(value) && value === value.trim();
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && value === value.trim() && !/\p{Cc}/u.test(value);
const date = value => typeof value === 'string' && value.length === 10 && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const bounded = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const classes = ['measured', 'forecast', 'assumed', 'unknown'];

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function keys(value, expected, message) {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key)), message);
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  // On valid JSON the bounded token pass sees only object keys here, never text within strings.
  const data = JSON.parse(text, (key, value, context) => {
    if (['version', 'page', 'total', 'nextPage'].includes(key) && typeof value === 'number') {
      requireThat(/^(?:0|[1-9]\d*)$/u.test(context.source), 'Expected an exact nonnegative integer token.');
    }
    if (key === 'value' && typeof value === 'number' && value === 0) {
      requireThat(!/[1-9]/u.test(context.source.split(/[eE]/u, 1)[0]), 'Nonzero numeric token underflowed to zero.');
    }
    return value;
  });
  const scopes = [];
  for (const [token, key] of text.matchAll(/("(?:\\.|[^"\\])*")[\t\r\n ]*:|"(?:\\.|[^"\\])*"|[{}]/gu)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (key) {
      const decoded = JSON.parse(key);
      requireThat(!scopes.at(-1).has(decoded), 'Duplicate JSON object key.');
      scopes.at(-1).add(decoded);
    }
  }
  return data;
}

function readField(field, periods, capturedOn) {
  const kind = field?.evidenceClass;
  requireThat(classes.includes(kind), 'Invalid evidence class.');
  const detail = kind === 'measured' ? [] : kind === 'unknown' ? ['reason', 'expectedClass'] : ['basis'];
  keys(field, ['id', 'periodId', 'evidenceClass', 'value', ...detail], 'Unexpected field keys.');
  const period = periods.get(field.periodId);
  requireThat(id(field.id) && period, 'Invalid field identity or unrequested period.');
  if (kind === 'unknown') {
    requireThat(field.value === null && label(field.reason) &&
      (field.expectedClass === null || ['measured', 'forecast', 'assumed', 'estimate'].includes(field.expectedClass)),
    'Unknown fields need null, a reason, and an optional expected class.');
  } else {
    requireThat(Number.isFinite(field.value) && (!Number.isInteger(field.value) || Number.isSafeInteger(field.value)) &&
      (kind === 'measured' ? period.through <= capturedOn : label(field.basis)), 'Invalid value or evidence basis.');
  }
  return { fieldId: field.id, periodId: field.periodId, period, evidenceClass: kind, value: field.value,
    ...(kind === 'unknown' ? { reason: field.reason, expectedClass: field.expectedClass } :
      kind === 'measured' ? { explicitZero: field.value === 0 } : { basis: field.basis }) };
}

function checkAttempt(attempt, allPeriods, history) {
  const status = attempt?.status;
  requireThat(['complete', 'partial', 'denied', 'failed'].includes(status), 'Invalid attempt status.');
  const hasCapture = status === 'complete' || status === 'partial';
  keys(attempt, ['revision', 'attemptedOn', 'status', 'requested',
    ...(hasCapture ? ['total', 'pages'] : ['reason']), ...(status === 'partial' ? ['nextAttempt'] : [])], 'Unexpected attempt keys.');
  requireThat(id(attempt.revision) && date(attempt.attemptedOn) && bounded(attempt.requested, 1, allPeriods.size) &&
    new Set(attempt.requested).size === attempt.requested.length && attempt.requested.every(key => allPeriods.has(key)),
  'Invalid attempt identity, date, or requested periods.');
  const periods = new Map(attempt.requested.map(key => [key, allPeriods.get(key)]));
  const { revision, attemptedOn } = attempt;
  const rows = new Map();
  const entries = [];
  let nextAttempt = null;
  if (hasCapture) {
    requireThat(bounded(attempt.pages, 1, 8) && Number.isSafeInteger(attempt.total) && attempt.total >= 0 && attempt.total <= 256,
      'Invalid page count or declared total.');
    for (const [index, page] of attempt.pages.entries()) {
      keys(page, ['page', 'hasMore', 'records', 'recordsSha256'], 'Unexpected page keys.');
      requireThat(page.page === index + 1 && page.hasMore === (index < attempt.pages.length - 1 || status === 'partial') &&
        bounded(page.records, 0, 32) && digest(page.recordsSha256) && sha(JSON.stringify(page.records)) === page.recordsSha256,
      'Invalid page chain, record bound, or records digest.');
      for (const [rowIndex, row] of page.records.entries()) {
        keys(row, ['id', 'parentId', 'fields'], 'Unexpected row keys.');
        requireThat(id(row.id) && !rows.has(row.id) && (row.parentId === null || id(row.parentId)) && bounded(row.fields, 1, 8),
          'Invalid or duplicate captured row.');
        rows.set(row.id, row.parentId);
        const fields = new Set();
        for (const [index, field] of row.fields.entries()) {
          const entry = readField(field, periods, attemptedOn);
          const key = JSON.stringify([row.id, entry.fieldId, entry.periodId]);
          requireThat(!fields.has(key), 'Duplicate captured field for a period.');
          fields.add(key);
          const item = { ...entry, recordId: row.id, parentId: row.parentId, revision, retrievedOn: attemptedOn,
            reference: { page: page.page, recordsSha256: page.recordsSha256, pointer: `/records/${rowIndex}/fields/${index}` } };
          entries.push(item);
          if (!history.has(key)) history.set(key, []);
          history.get(key).push(item);
        }
      }
    }
    requireThat(status === 'complete' ? rows.size === attempt.total : rows.size < attempt.total,
      'Declared total does not match capture coverage.');
    if (status === 'partial') {
      nextAttempt = attempt.nextAttempt;
      keys(nextAttempt, ['nextPage', 'attemptedOn', 'status'], 'Unexpected next-page receipt keys.');
      requireThat(nextAttempt.nextPage === attempt.pages.length + 1 && ['timeout', 'denied', 'failed'].includes(nextAttempt.status) &&
        date(nextAttempt.attemptedOn) && nextAttempt.attemptedOn >= attemptedOn, 'Invalid next-page failure receipt.');
    }
  } else requireThat(label(attempt.reason), 'An unsuccessful attempt needs a reason.');

  const groups = new Map();
  for (const entry of entries) {
    if (entry.parentId === null) {
      groups.set(JSON.stringify([entry.recordId, entry.fieldId, entry.periodId]), { parent: entry, components: [] });
    }
  }
  for (const [recordId, parentId] of rows) {
    if (parentId !== null) requireThat(rows.has(parentId) && rows.get(parentId) === null, 'Component needs a captured top-level parent.');
  }
  for (const entry of entries) {
    if (entry.parentId === null) continue;
    const group = groups.get(JSON.stringify([entry.parentId, entry.fieldId, entry.periodId]));
    if (group) group.components.push(entry.recordId);
  }
  const overlappingRows = [...groups.values()].filter(group => group.components.length).map(({ parent, components }) => ({
    parentId: parent.recordId, fieldId: parent.fieldId, periodId: parent.periodId, componentIds: components,
    combined: { status: 'withheld-overlap', value: null },
  }));
  const represented = new Set(entries.map(entry => entry.periodId));
  const unrepresentedPeriods = [...periods].filter(([key]) => !represented.has(key)).map(([periodId, period]) => ({
    periodId, period, evidenceClass: 'unknown', value: null, reason: 'no-captured-field-for-period',
  }));
  return { revision, attemptedOn, coverage: { status, capturedPages: hasCapture ? attempt.pages.map(page => page.page) : [],
    capturedRows: hasCapture ? rows.size : null, confirmedEmpty: status === 'complete' && rows.size === 0, nextAttempt },
  ...(hasCapture ? {} : { reason: attempt.reason }), entries, unrepresentedPeriods, overlappingRows };
}

function check(data) {
  keys(data, ['kind', 'version', 'periods', 'attempts'], 'Unexpected worklist keys.');
  requireThat(data.kind === 'observation-lineage-worklist' && data.version === 1 && bounded(data.periods, 1, 12) &&
    bounded(data.attempts, 1, 8), 'Invalid worklist kind, version, or bounds.');
  const periods = new Map();
  for (const period of data.periods) {
    keys(period, ['id', 'from', 'through'], 'Unexpected period keys.');
    requireThat(id(period.id) && !periods.has(period.id) && date(period.from) && date(period.through) && period.from <= period.through,
      'Invalid or duplicate period.');
    periods.set(period.id, { from: period.from, through: period.through });
  }
  const history = new Map();
  const revisions = new Set();
  let priorEnd = '';
  const attempts = data.attempts.map(attempt => {
    const receipt = checkAttempt(attempt, periods, history);
    requireThat(!revisions.has(receipt.revision) && receipt.attemptedOn > priorEnd, 'Expected distinct and chronologically ordered attempts.');
    revisions.add(receipt.revision);
    priorEnd = receipt.coverage.nextAttempt?.attemptedOn ?? receipt.attemptedOn;
    return receipt;
  });
  return { attempts, histories: [...history.values()].map(versions => ({
    recordId: versions[0].recordId, fieldId: versions[0].fieldId, periodId: versions[0].periodId,
    versions: versions.map(({ revision, retrievedOn, evidenceClass, value }) => ({ revision, retrievedOn, evidenceClass, value })),
    latestCapturedRevision: versions.at(-1).revision,
  })) };
}

try {
  const [pin, ...extra] = process.argv.slice(2);
  requireThat(digest(pin) && !extra.length && !process.stdin.isTTY, 'Pass the retained SHA-256 pin and pipe in the local worklist.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= limit, 'Worklist exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  requireThat(sha(bytes) === pin, 'Worklist digest mismatch.');
  const report = check(parse(bytes));
  console.log(JSON.stringify({ version: 1, inputSha256: pin, ...report }));
} catch (error) {
  // Syntax errors can quote raw input; do not print that input to diagnostics.
  console.error(error instanceof SyntaxError || error instanceof TypeError ? 'Invalid worklist encoding or JSON.' : error.message);
  process.exitCode = 1;
}
