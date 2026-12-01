import { createHash } from 'node:crypto';

const sha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const id = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(s);
const text = (s, n) => typeof s === 'string' && s.length <= n && Boolean(s.trim());
const decimal = s => typeof s === 'string' && s.length <= 64 && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(s);
const value = row => decimal(row?.displayValue) && text(row.unit, 80) && (row.denominator === null ||
    (Number.isSafeInteger(row.denominator) && row.denominator > 0));
const locations = ['prose', 'table', 'figure'];

function reconcile(input) {
  if (input?.kind !== 'reported-values-worklist' || input.schemaVersion !== 1 || !sha(input.manuscriptSha256) ||
      !sha(input.resultsSha256) || !Array.isArray(input.expected) || !input.expected.length || input.expected.length > 1024 ||
      !Array.isArray(input.observed) || input.observed.length > 4096) throw new Error('Invalid reported values worklist.');
  const expected = new Map();
  for (const row of input.expected) {
    if (!id(row?.metricId) || expected.has(row.metricId) || !value(row) || !Array.isArray(row.requiredIn) ||
        !row.requiredIn.length || new Set(row.requiredIn).size !== row.requiredIn.length || !row.requiredIn.every(x => locations.includes(x))) {
      throw new Error('Invalid or duplicate expected metric.');
    }
    expected.set(row.metricId, row);
  }
  const seen = new Set();
  const observed = new Map();
  const findings = [];
  for (const row of input.observed) {
    if (!id(row?.id) || seen.has(row.id) || !id(row.metricId) || !locations.includes(row.location) || !value(row) ||
        !text(row.locator, 240)) throw new Error('Invalid or duplicate observed occurrence.');
    seen.add(row.id);
    const source = expected.get(row.metricId);
    const issues = !source ? ['result-not-declared'] : ['displayValue', 'unit', 'denominator'].filter(key => row[key] !== source[key]);
    if (issues.length) findings.push({ occurrenceId: row.id, metricId: row.metricId, location: row.location, issues });
    if (!observed.has(row.metricId)) observed.set(row.metricId, new Set());
    observed.get(row.metricId).add(row.location);
  }
  for (const row of expected.values()) {
    for (const location of row.requiredIn) {
      if (!observed.get(row.metricId)?.has(location)) findings.push({ metricId: row.metricId, location, issues: ['required-occurrence-not-recorded'] });
    }
  }
  return { schemaVersion: 1, manuscriptSha256: input.manuscriptSha256, resultsSha256: input.resultsSha256,
    status: findings.length ? 'discrepancies-recorded' : 'declared-values-match', findings,
    limits: 'Compares supplied values only. Does not parse exhibits, recompute results or rounding, authenticate revisions, or verify extraction completeness.' };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the reported values worklist JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Worklist exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  let input;
  try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Error('Worklist must be valid UTF-8 JSON.'); }
  const report = reconcile(input);
  console.log(JSON.stringify({ ...report, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (report.findings.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the worklist.' : error.message);
  process.exitCode = 1;
}
