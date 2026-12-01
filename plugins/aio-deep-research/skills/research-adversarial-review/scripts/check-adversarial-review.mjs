// Check that an adversarial review record is complete and internally consistent.
// Usage: node check-adversarial-review.mjs < review.json
// Exit 0: complete. Exit 2: well-formed record with failed checks. Exit 1: malformed input.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const maxBytes = 64 * 1024;
export const challenges = ['core-thesis', 'evidence-selection', 'confirmation-bias', 'logic-chain',
  'overgeneralization', 'alternative-explanations', 'blind-spots', 'so-what'];
export const severities = ['critical', 'major', 'minor'];
const nonblank = value => typeof value === 'string' && value.trim() !== '' && value.length <= 8192;
const timestamp = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/u.test(value) && !Number.isNaN(Date.parse(value));

function fail(message) { throw new Error(message); }
function exactKeys(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object.`);
  if (Object.keys(value).some(key => !keys.includes(key)) || keys.some(key => !Object.hasOwn(value, key))) {
    fail(`${label} has missing or unexpected fields.`);
  }
}
function stringList(value, label) {
  if (!Array.isArray(value) || !value.length || !value.every(nonblank)) fail(`${label} must be a non-empty list of strings.`);
  return value;
}

// Validate structure, then return failed completeness checks (empty when the review is complete).
export function checkAdversarialReview(record) {
  exactKeys(record, ['schemaVersion', 'kind', 'artifact', 'preCommitment', 'challenges', 'findings', 'counterArgument', 'fatalConditionsTested', 'findingsWrittenAt'], 'Record');
  if (record.schemaVersion !== 1 || record.kind !== 'adversarial-review') fail('Unsupported review record.');
  exactKeys(record.artifact, ['id', 'revision'], 'Artifact');
  if (!nonblank(record.artifact.id) || !nonblank(record.artifact.revision)) fail('Artifact needs an id and revision.');
  const pre = record.preCommitment;
  exactKeys(pre, ['writtenAt', 'artifactRevision', 'criteria', 'fatalConditions', 'severityNorm'], 'Pre-commitment');
  if (!timestamp(pre.writtenAt) || !timestamp(record.findingsWrittenAt)) fail('Timestamps must be UTC ISO 8601, for example 2026-11-02T09:30Z.');
  stringList(pre.criteria, 'Pre-commitment criteria');
  stringList(pre.fatalConditions, 'Pre-commitment fatal conditions');
  if (!nonblank(pre.severityNorm) || !nonblank(pre.artifactRevision)) fail('Pre-commitment needs a severity norm and artifact revision.');
  exactKeys(record.challenges, challenges, 'Challenges');
  if (!Array.isArray(record.findings)) fail('Findings must be a list.');
  const findingIds = new Set();
  for (const [index, finding] of record.findings.entries()) {
    const label = `Finding ${index + 1}`;
    exactKeys(finding, ['id', 'challenge', 'severity', 'locator', 'finding', 'resolution'], label);
    if (!nonblank(finding.id) || findingIds.has(finding.id)) fail(`${label} needs a unique id.`);
    findingIds.add(finding.id);
    if (!challenges.includes(finding.challenge)) fail(`${label} names an unknown challenge.`);
    if (typeof finding.severity !== 'string' || typeof finding.locator !== 'string' ||
        typeof finding.finding !== 'string' || typeof finding.resolution !== 'string') fail(`${label} fields must be strings.`);
  }
  for (const name of challenges) {
    const row = record.challenges[name];
    exactKeys(row, ['outcome', 'findingIds', 'note'], `Challenge ${name}`);
    if (!Array.isArray(row.findingIds) || !row.findingIds.every(nonblank)) fail(`Challenge ${name} findingIds must be a list of strings.`);
    if (typeof row.note !== 'string') fail(`Challenge ${name} note must be a string.`);
  }
  if (typeof record.counterArgument !== 'string') fail('Counter-argument must be a string.');
  if (!Array.isArray(record.fatalConditionsTested)) fail('fatalConditionsTested must be a list.');

  const failures = [];
  const add = (check, detail) => failures.push({ check, detail });
  if (pre.artifactRevision !== record.artifact.revision) add('same-revision', 'The pre-commitment names a different artifact revision.');
  if (Date.parse(pre.writtenAt) >= Date.parse(record.findingsWrittenAt)) add('pre-commitment-first', 'The pre-commitment is not dated before the findings.');
  for (const name of challenges) {
    const row = record.challenges[name];
    if (!['finding', 'none', 'blocked'].includes(row.outcome)) { add('challenge-outcome', `${name} has no outcome.`); continue; }
    if (row.outcome === 'finding' && !row.findingIds.length) add('challenge-findings', `${name} reports a finding but lists none.`);
    if (row.outcome !== 'finding' && row.findingIds.length) add('challenge-findings', `${name} lists findings but its outcome is ${row.outcome}.`);
    if (row.outcome !== 'finding' && !nonblank(row.note)) add('challenge-note', `${name} needs a note saying what was run or what blocked it.`);
    for (const id of row.findingIds) {
      const finding = record.findings.find(item => item.id === id);
      if (!finding) add('finding-exists', `${name} references unknown finding ${id}.`);
      else if (finding.challenge !== name) add('finding-challenge', `${id} belongs to ${finding.challenge}, not ${name}.`);
    }
  }
  for (const finding of record.findings) {
    if (!severities.includes(finding.severity)) add('severity', `${finding.id} has no valid severity.`);
    if (!nonblank(finding.locator)) add('locator', `${finding.id} has no locator.`);
    if (!nonblank(finding.finding)) add('finding-text', `${finding.id} has no finding text.`);
    if (!nonblank(finding.resolution)) add('resolution', `${finding.id} has no resolution path.`);
    if (!record.challenges[finding.challenge].findingIds.includes(finding.id)) add('finding-listed', `${finding.id} is not listed under ${finding.challenge}.`);
  }
  if (!nonblank(record.counterArgument)) add('counter-argument', 'The strongest counter-argument is missing.');
  for (const condition of pre.fatalConditions) {
    const tested = record.fatalConditionsTested.find(item => item && item.condition === condition);
    if (!tested || tested.tested !== true || !nonblank(tested.result)) add('fatal-condition', `Fatal condition not tested: ${condition}`);
  }
  return failures;
}

async function readStdin() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > maxBytes) fail('Record exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, length));
  try { return JSON.parse(text); } catch { fail('Expected a JSON record.'); }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const record = await readStdin();
    const failures = checkAdversarialReview(record);
    const bySeverity = Object.fromEntries(severities.map(level => [level, record.findings.filter(item => item.severity === level).length]));
    console.log(JSON.stringify({
      kind: 'adversarial-review-receipt', artifact: record.artifact, status: failures.length ? 'fail' : 'pass',
      findings: bySeverity, failures,
      note: 'Checks completeness and consistency only; it does not judge whether a finding is correct or fairly graded.',
    }, null, 2));
    process.exitCode = failures.length ? 2 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
