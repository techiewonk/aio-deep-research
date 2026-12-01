import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(value);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const fields = (value, names) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));

function localBytes(path, limit) {
  const selected = lstatSync(path);
  requireThat(selected.isFile() && selected.size <= limit, 'Select a regular synthetic file within the size limit.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    requireThat(opened.isFile() && opened.dev === selected.dev && opened.ino === selected.ino && opened.size <= limit,
      'Selected file changed before reading.');
    const bytes = Buffer.alloc(opened.size + 1);
    let count = 0;
    for (let n; count < bytes.length && (n = readSync(fd, bytes, count, bytes.length - count)) > 0;) count += n;
    const after = fstatSync(fd);
    requireThat(count === opened.size && after.size === opened.size && after.mtimeMs === opened.mtimeMs,
      'Selected file changed while reading.');
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text);
  const stack = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else if (token === ':') {
      const name = JSON.parse(previous);
      const keys = stack.at(-1);
      requireThat(!keys.has(name), 'Duplicate JSON object key.');
      keys.add(name);
    }
    previous = token;
  }
  return data;
}

function replay(priorSha256, currentSha256, bytes) {
  const input = parse(bytes);
  requireThat(fields(input, ['schemaVersion', 'kind', 'runId', 'producerId', 'finding', 'repairCap', 'events']) &&
    input.schemaVersion === 1 && input.kind === 'retained-review-dissent' && id(input.runId) && id(input.producerId) &&
    input.repairCap === 1 && Array.isArray(input.events) && input.events.length === 4 && priorSha256 !== currentSha256,
  'Expected a synthetic dissent record with a one-repair cap and two distinct revisions.');
  const { finding, events, runId } = input;
  requireThat(fields(finding, ['id', 'findingSha256', 'closureCriterionSha256']) && id(finding.id) &&
    digest(finding.findingSha256) && digest(finding.closureCriterionSha256), 'Invalid finding pins.');
  const [first, second, disclosure, repair] = events;
  const sameFinding = row => row.findingId === finding.id && row.findingSha256 === finding.findingSha256 &&
    row.closureCriterionSha256 === finding.closureCriterionSha256;
  const firstLooks = [first, second];
  const labels = new Set([input.producerId.toLowerCase()]);
  for (const row of firstLooks) {
    requireThat(fields(row, ['type', 'runId', 'candidateSha256', 'findingId', 'findingSha256', 'closureCriterionSha256',
      'reviewerId', 'verdict', 'reason']) && row.type === 'first-look' && row.runId === runId &&
      row.candidateSha256 === priorSha256 && sameFinding(row) && id(row.reviewerId) &&
      ['closed', 'open'].includes(row.verdict) && typeof row.reason === 'string' && row.reason.trim() && row.reason.length <= 512,
    'Expected two pinned first-look declarations before cross-disclosure.');
    const label = row.reviewerId.toLowerCase();
    requireThat(!labels.has(label), 'Expected distinct non-producer reviewer labels.');
    labels.add(label);
  }
  requireThat(first.verdict !== second.verdict, 'The first-look declarations do not disagree.');
  requireThat(fields(disclosure, ['type', 'runId', 'candidateSha256']) && disclosure.type === 'cross-disclosure' &&
    disclosure.runId === runId && disclosure.candidateSha256 === priorSha256, 'Expected cross-disclosure after both first looks.');
  requireThat(fields(repair, ['type', 'runId', 'attempt', 'priorSha256', 'currentSha256', 'findingId', 'findingSha256',
    'closureCriterionSha256', 'outcome']) && repair.type === 'repair' && repair.runId === runId && repair.attempt === 1 &&
    repair.priorSha256 === priorSha256 && repair.currentSha256 === currentSha256 && sameFinding(repair) && repair.outcome === 'unresolved',
  'Expected one unresolved repair declaration pinned to both selected revisions and the finding.');
  return { schemaVersion: 1, status: 'still-open', runId, priorSha256, currentSha256, recordSha256: sha(bytes),
    finding, repairCap: 1, attemptsUsed: 1, budgetExhausted: true, retainedFirstLooks: firstLooks,
    limits: 'Declared sequence only. Does not establish actual timing, isolation, reviewer identity or independence, verify the repair, close the finding, or authorize release.' };
}

try {
  const [priorFile, currentFile, recordFile, ...extra] = process.argv.slice(2);
  requireThat(priorFile && currentFile && recordFile && !extra.length,
    'Usage: check-retained-review-dissent.mjs PRIOR CURRENT RECORD');
  const prior = sha(localBytes(priorFile, 1024));
  const current = sha(localBytes(currentFile, 1024));
  const report = replay(prior, current, localBytes(recordFile, 16 * 1024));
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid dissent record JSON.' : error.code ? 'Could not read a synthetic file.' : error.message);
  process.exitCode = 2;
}
