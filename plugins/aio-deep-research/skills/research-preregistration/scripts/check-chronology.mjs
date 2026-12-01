import { createHash } from 'node:crypto';

const isSha = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const isText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
const hasKeys = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function parseRecord(bytes) {
  let text, input;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    input = JSON.parse(text);
  } catch {
    throw new Error('Decision record must be valid UTF-8 JSON.');
  }
  // After syntax validation, consume every string as a unit. Only key strings
  // can be followed by a colon; braces outside strings delimit key scopes.
  const scopes = [];
  for (const [token, quoted, colon] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")(?:[\t\n\r ]*(:))?|[{}]/g)) {
    if (colon !== undefined) {
      const decoded = JSON.parse(quoted);
      const keys = scopes.at(-1);
      if (keys.has(decoded)) throw new Error('Decision record contains a duplicate JSON key.');
      keys.add(decoded);
    } else if (token === '{') scopes.push(new Set());
    else if (token === '}') scopes.pop();
  }
  return input;
}

function utc(value, field) {
  const format = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
  if (typeof value === 'string' && format.test(value)) {
    const canonical = value.length === 20 ? `${value.slice(0, -1)}.000Z` : value;
    const millis = Date.parse(canonical);
    // Reject calendar/clock rollover even if Date.parse accepts it.
    if (Number.isFinite(millis) && new Date(millis).toISOString() === canonical) return millis;
  }
  throw new Error(`${field} must be an exact UTC timestamp (YYYY-MM-DDTHH:mm:ss[.sss]Z).`);
}

function outcomes(rows, label) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 256) throw new Error(`Invalid ${label} outcomes list.`);
  const indexed = new Map();
  for (const row of rows) {
    if (!hasKeys(row, ['id', 'measure']) || typeof row.id !== 'string' ||
        !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}(?![\s\S])/.test(row.id) ||
        !isText(row.measure) || indexed.has(row.id)) throw new Error(`Invalid or duplicate ${label} outcome.`);
    indexed.set(row.id, row.measure);
  }
  return indexed;
}

function review(input) {
  if (!hasKeys(input, ['kind', 'schemaVersion', 'frozenOriginalSha256', 'original', 'amendment', 'outcomeAccessAt']) ||
      input.kind !== 'preregistration-chronology' || input.schemaVersion !== 1 || !isSha(input.frozenOriginalSha256) ||
      !hasKeys(input.original, ['protocolSha256', 'recordedAt', 'outcomes']) ||
      !hasKeys(input.amendment, ['protocolSha256', 'recordedAt', 'outcomes', 'reason']) ||
      !isSha(input.amendment.protocolSha256) || !isText(input.amendment.reason)) {
    throw new Error('Expected a version 1 two-revision decision record with explicit outcomeAccessAt and an amendment reason.');
  }
  const { original, amendment, frozenOriginalSha256, outcomeAccessAt } = input;
  if (original.protocolSha256 !== frozenOriginalSha256 || amendment.protocolSha256 === frozenOriginalSha256) {
    throw new Error('The original must match the frozen digest and the amendment must have a distinct digest.');
  }
  const originalAt = utc(original.recordedAt, 'original.recordedAt');
  const amendedAt = utc(amendment.recordedAt, 'amendment.recordedAt');
  if (amendedAt <= originalAt) throw new Error('The amendment must be recorded strictly after the original.');
  const accessAt = outcomeAccessAt === 'unknown' ? null : utc(outcomeAccessAt, 'outcomeAccessAt');
  const before = outcomes(original.outcomes, 'original');
  const after = outcomes(amendment.outcomes, 'amendment');
  const chronology = recordedAt => accessAt === null ? 'unknown' : recordedAt < accessAt ? 'pre-access' :
    recordedAt === accessAt ? 'at-access' : 'post-access';

  const decisions = [];
  for (const [id, measure] of after) {
    const change = !before.has(id) ? 'added' : before.get(id) === measure ? 'unchanged' : 'modified';
    const timing = chronology(change === 'unchanged' ? originalAt : amendedAt);
    decisions.push({ id, change, timing, disposition: timing === 'pre-access' ? 'confirmatory-candidate' :
      timing === 'unknown' ? 'confirmatory-withheld' : 'exploratory-only' });
  }
  for (const id of before.keys()) {
    if (!after.has(id)) decisions.push({ id, change: 'removed', timing: chronology(amendedAt), disposition: 'removed' });
  }
  return {
    kind: 'preregistration-chronology-receipt', schemaVersion: 1,
    frozenOriginalSha256, originalRecordedAt: original.recordedAt,
    amendmentSha256: amendment.protocolSha256, amendmentRecordedAt: amendment.recordedAt, outcomeAccessAt,
    amendmentTiming: chronology(amendedAt), decisions,
    confirmatoryCandidates: decisions.filter(row => row.disposition === 'confirmatory-candidate').map(row => row.id),
    limits: 'Compares declared timestamps and outcome measures only. Does not authenticate protocol bytes, timestamp provenance, or first access; does not establish confirmatory validity, approve, or register anything.',
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the preregistration chronology JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Decision record exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const report = review(parseRecord(bytes));
  console.log(JSON.stringify({ ...report, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
} catch (error) {
  console.error(error.code ? 'Could not read the decision record.' : error.message);
  process.exitCode = 1;
}
