import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function readLedger(path) {
  if (!lstatSync(path).isFile()) throw new Error('Expected a regular ledger file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('Expected a regular ledger file up to 2 MiB.');
    const bytes = Buffer.alloc(stat.size + 1);
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, null);
      if (n === 0) break;
      count += n;
    }
    if (count !== stat.size) throw new Error('Ledger size changed while reading.');
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}

const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const execution = ['failed', 'completed'];
const quality = ['not-checked', 'failed', 'passed'];
const outcomes = ['not-assessed', 'null', 'other'];

export function checkAttempts(input) {
  if (input?.schemaVersion !== 1 || input.kind !== 'computational-attempt-ledger' ||
      !positive(input.cap) || !Array.isArray(input.conditions) || !input.conditions.length ||
      input.conditions.length > 10000 || !Array.isArray(input.attempts) || input.attempts.length > 10000) {
    throw new Error('Expected a version 1 attempt ledger with a positive cap and bounded condition and attempt lists.');
  }
  const conditions = new Map();
  for (const item of input.conditions) {
    if (!validId(item?.id) || !positive(item.repeats) || conditions.has(item.id)) throw new Error('Invalid or duplicate condition.');
    conditions.set(item.id, { condition: item.id, planned: item.repeats, attempted: new Set(), passing: new Set(), validNullAttempts: 0 });
  }
  const ids = new Set();
  const closed = new Set();
  for (const item of input.attempts) {
    const condition = conditions.get(item?.condition);
    if (!validId(item?.id) || ids.has(item.id) || !condition || !positive(item.repeat) || item.repeat > condition.planned ||
        !execution.includes(item.execution) || !quality.includes(item.qc) || !outcomes.includes(item.outcome)) {
      throw new Error('Invalid, duplicate, or unplanned attempt.');
    }
    if ((item.execution === 'failed' && item.qc !== 'not-checked') ||
        (item.qc !== 'passed' && item.outcome !== 'not-assessed')) throw new Error('Execution, QC, and outcome conflict.');
    const slot = `${item.condition}/${item.repeat}`;
    if (closed.has(slot)) throw new Error('A QC-passed repeat cannot be retried under the same plan.');
    ids.add(item.id);
    condition.attempted.add(item.repeat);
    if (item.qc === 'passed') {
      closed.add(slot);
      condition.passing.add(item.repeat);
      if (item.outcome === 'null') condition.validNullAttempts++;
    }
  }
  return {
    schemaVersion: 1,
    status: input.attempts.length > input.cap ? 'cap-exceeded' : input.attempts.length === input.cap ? 'cap-reached' : 'under-cap',
    cap: input.cap,
    attempts: input.attempts.length,
    remaining: Math.max(0, input.cap - input.attempts.length),
    conditions: [...conditions.values()].map(({ condition, planned, attempted, passing, validNullAttempts }) => ({
      condition, planned, unrun: planned - attempted.size, attemptedWithoutPassingQc: attempted.size - passing.size,
      passedQc: passing.size, validNullAttempts,
    })),
    limits: 'Checks one supplied ledger. Does not execute attempts, authenticate evidence, or authorize further work.',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: check-attempts.mjs ATTEMPT-LEDGER.json');
    const bytes = readLedger(process.argv[2]);
    let data;
    try { data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
    catch { throw new Error('Ledger must be valid UTF-8 JSON.'); }
    const report = checkAttempts(data);
    console.log(JSON.stringify({ ...report, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
    if (report.status === 'cap-exceeded') process.exitCode = 1;
  } catch (error) {
    console.error(error.code ? 'Could not read the selected ledger.' : error.message);
    process.exitCode = 1;
  }
}
