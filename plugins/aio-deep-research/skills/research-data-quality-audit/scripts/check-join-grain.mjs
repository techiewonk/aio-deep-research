import { createHash } from 'node:crypto';

const sha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const count = n => Number.isSafeInteger(n) && n >= 0;
const id = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(s);

function check(input) {
  if (input?.kind !== 'join-grain-worklist' || input.schemaVersion !== 1 ||
      ![input.leftSha256, input.rightSha256, input.outputSha256].every(sha) ||
      !['inner', 'left'].includes(input.join) || !['one-to-one', 'many-to-one', 'one-to-many'].includes(input.cardinality) ||
      !count(input.leftRows) || !count(input.rightRows) || !count(input.outputRows) ||
      !Array.isArray(input.groups) || input.groups.length > 4096) throw new Error('Invalid join grain worklist.');
  const keys = new Set();
  let leftRows = 0n, rightRows = 0n, predicted = 0n;
  let violatingGroups = 0, unmatchedLeftGroups = 0;
  for (const row of input.groups) {
    if (!id(row?.id) || keys.has(row.id) || !count(row.left) || !count(row.right) || (!row.left && !row.right)) {
      throw new Error('Invalid or duplicate recorded key group.');
    }
    keys.add(row.id);
    const left = BigInt(row.left), right = BigInt(row.right);
    leftRows += left;
    rightRows += right;
    predicted += left * (input.join === 'left' && !row.right ? 1n : right);
    if ((input.cardinality !== 'many-to-one' && row.left > 1) || (input.cardinality !== 'one-to-many' && row.right > 1)) violatingGroups++;
    if (row.left && !row.right) unmatchedLeftGroups++;
  }
  const issues = [];
  if (leftRows !== BigInt(input.leftRows) || rightRows !== BigInt(input.rightRows)) issues.push('input-group-coverage-mismatch');
  if (violatingGroups) issues.push('cardinality-violation');
  if (predicted !== BigInt(input.outputRows)) issues.push('output-count-mismatch');
  return { schemaVersion: 1, status: issues.length ? 'discrepancies-recorded' : 'declared-join-counts-match', issues,
    predictedOutputRows: String(predicted), violatingGroups, unmatchedLeftGroups,
    limits: 'Checks supplied key counts for a simple equality join only. Does not read datasets, validate keys or missingness, or certify row contents.' };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the join grain worklist JSON into this checker.');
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
  const result = check(input);
  console.log(JSON.stringify({ ...result, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (result.issues.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the join grain worklist.' : error.message);
  process.exitCode = 1;
}
