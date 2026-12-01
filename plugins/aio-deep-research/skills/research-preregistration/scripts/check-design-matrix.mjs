import { createHash } from 'node:crypto';

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/;
const isId = value => typeof value === 'string' && ID.test(value);
const isText = value => typeof value === 'string' && Boolean(value.trim()) && value.length <= 2000;
const isSha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function index(rows, label) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 256) throw new Error(`Invalid ${label} list.`);
  const result = new Map();
  for (const row of rows) {
    if (!isId(row?.id) || result.has(row.id)) throw new Error(`Invalid or duplicate ${label} ID.`);
    result.set(row.id, row);
  }
  return result;
}

function review(input) {
  if (input?.kind !== 'preregistration-design-matrix' || input.schemaVersion !== 1 || !isSha(input.protocolSha256)) {
    throw new Error('Expected a version 1 preregistration design matrix.');
  }
  const hypotheses = index(input.hypotheses, 'hypothesis');
  const outcomes = index(input.outcomes, 'outcome');
  const controls = index(input.controls, 'control');
  const contrasts = index(input.contrasts, 'contrast');
  const covered = new Set();
  if (![...hypotheses.values()].every(row => isText(row.statement)) ||
      ![...outcomes.values()].every(row => isText(row.measure)) || ![...controls.values()].every(row => isText(row.purpose))) {
    throw new Error('Hypotheses, outcome measures, and control purposes must be stated.');
  }
  for (const row of contrasts.values()) {
    if (!hypotheses.has(row.hypothesisId) || !outcomes.has(row.outcomeId) || !Array.isArray(row.controlIds) ||
        !row.controlIds.length || row.controlIds.length > controls.size || !row.controlIds.every(key => controls.has(key)) ||
        new Set(row.controlIds).size !== row.controlIds.length || !isText(row.comparison) ||
        !isText(row.countsAgainst)) throw new Error('Each contrast needs a declared hypothesis, outcome, controls, comparison, and disconfirming observation.');
    covered.add(row.hypothesisId);
  }
  const uncovered = [...hypotheses.keys()].filter(key => !covered.has(key));
  return { schemaVersion: 1, protocolSha256: input.protocolSha256,
    status: uncovered.length ? 'uncovered-hypotheses' : 'links-recorded', uncovered,
    hypotheses: hypotheses.size, contrasts: contrasts.size,
    limits: 'Checks declared links only. Does not establish test adequacy, protocol authenticity, timing, or authorization to preregister.' };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the preregistration design matrix JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Design matrix exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  let input;
  try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Error('Design matrix must be valid UTF-8 JSON.'); }
  const report = review(input);
  console.log(JSON.stringify({ ...report, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (report.status !== 'links-recorded') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the design matrix.' : error.message);
  process.exitCode = 1;
}
