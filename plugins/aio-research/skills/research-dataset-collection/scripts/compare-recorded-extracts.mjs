import { createHash } from 'node:crypto';

const MAX_BYTES = 64 * 1024;
const text = value => typeof value === 'string' && value.length <= 256 && value.length > 0 && value.trim() === value;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const sha256 = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const coverageStates = ['coverage-recorded', 'incomplete', 'partial', 'denied', 'failed', 'skipped'];
const evidenceClasses = ['observed', 'estimated', 'unknown', 'withheld'];

function parseUniqueJson(bytes) {
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const parsed = JSON.parse(source);
  // Syntax is already checked. Scan object boundaries and strings without recursion;
  // a string followed by a colon is a key, including escaped spellings of that key.
  const scopes = [];
  for (const [token, key, separator] of source.matchAll(/("(?:[^"\\]|\\.)*")([ \t\r\n]*:)?|[{}]/gu)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
    else if (separator) {
      const name = JSON.parse(key);
      const keys = scopes.at(-1);
      if (keys.has(name)) throw new Error('Duplicate JSON object key.');
      keys.add(name);
    }
  }
  return parsed;
}

function readSummary(row, side) {
  const field = row?.field;
  if (!text(row?.id) || !text(row.revision) || !coverageStates.includes(row.coverageStatus) ||
      !sha256(row.coverageInputSha256) || (row.coverageStatus === 'skipped' ? row.retrievedOn !== null : !date(row.retrievedOn)) ||
      !date(row.observedFrom) || !date(row.observedThrough) || row.observedFrom > row.observedThrough ||
      !text(row.unit) || !text(row.grain) || !text(field?.id) || !evidenceClasses.includes(field.kind)) {
    throw new Error(`Invalid ${side} extract summary.`);
  }
  const available = field.kind === 'observed' || field.kind === 'estimated';
  if (available) {
    if (!text(field.locator) || row.retrievedOn === null || row.observedThrough > row.retrievedOn ||
        (field.kind === 'estimated' && !text(field.method)) || (field.kind === 'observed' && Object.hasOwn(field, 'method'))) {
      throw new Error(`Invalid ${side} observed or estimated field provenance.`);
    }
  } else if (!text(field.reason)) {
    throw new Error(`The ${side} unavailable field needs a reason.`);
  }
  return {
    id: row.id, revision: row.revision, coverageStatus: row.coverageStatus, coverageInputSha256: row.coverageInputSha256,
    retrievedOn: row.retrievedOn, observedFrom: row.observedFrom, observedThrough: row.observedThrough,
    unit: row.unit, grain: row.grain,
    field: {
      id: field.id, kind: field.kind,
      ...(available ? { locator: field.locator } : { reason: field.reason }),
      ...(field.kind === 'estimated' ? { method: field.method } : {}),
    },
  };
}

function compatibility(left, right) {
  const issues = [];
  for (const [side, summary] of [['left', left], ['right', right]]) {
    if (summary.coverageStatus !== 'coverage-recorded') issues.push(`${side}-coverage-not-recorded`);
    if (!['observed', 'estimated'].includes(summary.field.kind)) issues.push(`${side}-field-unavailable`);
  }
  if (left.observedFrom !== right.observedFrom || left.observedThrough !== right.observedThrough) issues.push('observation-window-mismatch');
  if (left.field.id !== right.field.id) issues.push('field-mismatch');
  if (left.unit !== right.unit) issues.push('unit-mismatch');
  if (left.grain !== right.grain) issues.push('grain-mismatch');
  if (left.field.kind !== right.field.kind) issues.push('evidence-class-mismatch');
  return issues;
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe one pair of recorded extract summaries into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Extract summary pair exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const pair = parseUniqueJson(bytes);
  if (pair?.kind !== 'recorded-extract-summary-pair' || pair.schemaVersion !== 1) throw new Error('Invalid recorded extract summary pair.');
  const left = readSummary(pair.left, 'left');
  const right = readSummary(pair.right, 'right');
  const issues = compatibility(left, right);
  console.log(JSON.stringify({
    schemaVersion: 1, status: issues.length ? 'comparison-withheld' : 'compatible-as-recorded',
    inputSha256: createHash('sha256').update(bytes).digest('hex'), left, right, issues,
    limits: 'Checks supplied summary metadata only; does not verify coverage receipts, infer coverage, or compare numeric values.',
  }, null, 2));
  if (issues.length) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON extract summary pair.' : error.message);
  process.exitCode = 1;
}
