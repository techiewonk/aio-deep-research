import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const checkValues = fileURLToPath(new URL('../../research-claim-audit/scripts/check-reported-values.mjs', import.meta.url));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && !/[^0-9a-f]/.test(value);
const id = value => typeof value === 'string' && value.length <= 96 && /^[a-z0-9]/.test(value) && !/[^a-z0-9._-]/.test(value);
const requestText = value => typeof value === 'string' && value.length <= 500 && value.trim() && !/[^ -~]/.test(value);
const shape = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const record = JSON.parse(text);
  // JSON.parse validates syntax. Tokenize quoted strings whole so delimiters inside them are inert.
  const containers = [];
  let quoted;
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]:]/g)) {
    switch (token) {
      case '{': containers.push(new Set()); break;
      case '[': containers.push(null); break;
      case '}': case ']': containers.pop(); break;
      case ':': {
        const keys = containers.at(-1);
        const key = JSON.parse(quoted);
        requireThat(!keys.has(key), 'Duplicate JSON object key.');
        keys.add(key);
        break;
      }
      default: quoted = token;
    }
    requireThat(containers.length <= 16, 'Handoff exceeds the supported JSON depth.');
  }
  return record;
}

function count(artifact, pattern, label) {
  const match = typeof artifact === 'string' && artifact.match(pattern);
  requireThat(match && match[0] === artifact, `Invalid synthetic ${label} bytes.`);
  return match[1];
}

function reconcileValues(thesisSha256, evidenceSha256, expected, observed) {
  const metric = { metricId: 'retained-count', unit: 'samples', denominator: null };
  const worklist = {
    schemaVersion: 1, kind: 'reported-values-worklist', manuscriptSha256: thesisSha256, resultsSha256: evidenceSha256,
    expected: [{ ...metric, displayValue: expected, requiredIn: ['prose'] }],
    observed: [{ ...metric, id: 'chapter-2-count', displayValue: observed, location: 'prose', locator: 'chapter-2' }],
  };
  const run = spawnSync(process.execPath, [checkValues], {
    input: JSON.stringify(worklist), encoding: 'utf8', timeout: 5000, maxBuffer: 65536, windowsHide: true,
  });
  requireThat(!run.error && run.stdout && !run.stderr, 'Local reported-values check did not return a result.');
  const result = JSON.parse(run.stdout);
  requireThat(result.schemaVersion === 1 && result.manuscriptSha256 === thesisSha256 && result.resultsSha256 === evidenceSha256 &&
    ((run.status === 0 && result.status === 'declared-values-match') ||
     (run.status === 1 && result.status === 'discrepancies-recorded')), 'Unexpected local reported-values result.');
  return result;
}

const bindingKeys = ['requestSha256', 'thesisSha256', 'evidenceSha256'];
const isBoundRecord = (row, otherKeys) => shape(row, [...bindingKeys, ...otherKeys]) && bindingKeys.every(key => digest(row[key]));

function check(input) {
  requireThat(shape(input, ['schemaVersion', 'kind', 'request', 'thesis', 'priorEvidence', 'evidence', 'recheck', 'decision']) &&
    input.schemaVersion === 1 && input.kind === 'synthetic-defense-correction-handoff', 'Expected a version 1 synthetic correction handoff.');
  const { request, thesis, priorEvidence, evidence, recheck, decision } = input;
  requireThat(shape(request, ['id', 'text', 'owner', 'locator', 'ruleId']) && id(request.id) && requestText(request.text) &&
    id(request.owner) && request.locator === 'chapter-2' && id(request.ruleId), 'Invalid synthetic request.');
  requireThat(recheck === null || (isBoundRecord(recheck, ['status']) && ['checked', 'failed', 'pending'].includes(recheck.status)),
    'Invalid recheck record.');
  requireThat(decision === null || (isBoundRecord(decision, ['ruleId', 'outcome']) && id(decision.ruleId) &&
    ['accepted', 'rejected', 'pending'].includes(decision.outcome)), 'Invalid decision record.');

  const observed = count(thesis, /^Synthetic thesis revision\nChapter 2 retained sample count: (0|[1-9][0-9]{0,8})\n/, 'thesis');
  const evidencePattern = /^Synthetic retained samples: (0|[1-9][0-9]{0,8})\n/;
  count(priorEvidence, evidencePattern, 'prior evidence');
  const expected = evidence === null ? null : count(evidence, evidencePattern, 'current evidence');
  const priorEvidenceSha256 = sha256(priorEvidence);
  const requestSha256 = sha256(JSON.stringify([request.id, request.text, request.owner, request.locator, request.ruleId, priorEvidenceSha256]));
  const thesisSha256 = sha256(thesis);
  const evidenceSha256 = evidence === null ? null : sha256(evidence);
  const current = { requestSha256, thesisSha256, evidenceSha256 };
  const bindsCurrent = row => evidenceSha256 !== null && bindingKeys.every(key => row[key] === current[key]);
  const evidenceCheck = evidence === null ? null : reconcileValues(thesisSha256, evidenceSha256, expected, observed);

  const issues = [];
  if (evidence === null) issues.push('evidence-missing');
  else if (evidenceSha256 === priorEvidenceSha256) issues.push('evidence-not-new');
  if (evidenceCheck?.status === 'discrepancies-recorded') issues.push('evidence-value-mismatch');
  if (recheck === null) issues.push('recheck-missing');
  else if (!bindsCurrent(recheck)) issues.push('recheck-stale');
  else if (recheck.status !== 'checked') issues.push('recheck-not-passed');
  if (decision === null) issues.push('decision-missing');
  else if (!bindsCurrent(decision)) issues.push('decision-stale');
  else if (decision.ruleId !== request.ruleId) issues.push('decision-rule-mismatch');
  else if (decision.outcome !== 'accepted') issues.push('decision-not-accepted');

  return {
    schemaVersion: 1, kind: 'synthetic-defense-correction-check', status: issues.length ? 'open' : 'declared-closed',
    request, ...current, priorEvidenceSha256, issues, evidenceCheck,
    recheckOwner: issues.some(code => code.startsWith('evidence-') || code.startsWith('recheck-')) ? request.owner : null,
    limits: 'Synthetic single-request count reconciliation only. Does not authenticate decisions, verify source provenance, generate a presentation, or authorize examiner closure or degree sign-off.',
  };
}

try {
  requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe the synthetic correction handoff JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= 65536, 'Handoff exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const report = check(parse(bytes));
  console.log(JSON.stringify({ ...report, inputSha256: sha256(bytes) }, null, 2));
  if (report.status === 'open') process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid handoff JSON.' : error.message);
  process.exitCode = 1;
}
