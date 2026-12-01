import { createHash } from 'node:crypto';

const digestFields = ['fixtureSha256', 'protocolSha256'];
const isSha = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const isId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const isText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
const hasKeys = (record, keys) => record !== null && typeof record === 'object' && !Array.isArray(record) &&
  Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record, key));
const boundedList = (value, max) => Array.isArray(value) && value.length <= max;

function parseRecord(bytes) {
  let text, record;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    record = JSON.parse(text);
  } catch {
    throw new Error('Readiness record must be valid UTF-8 JSON.');
  }
  // Syntax is already validated. Scan only strings and structural tokens; a colon
  // always follows an object key. Decode escapes before testing key uniqueness.
  const stack = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]:]/g)) {
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const keys = stack.at(-1);
      if (keys.has(key)) throw new Error('Readiness record contains a duplicate JSON key.');
      keys.add(key);
    }
    previous = token;
  }
  return record;
}

function review(input) {
  if (!hasKeys(input, ['kind', 'schemaVersion', 'plan', 'observations']) ||
      input.kind !== 'pilot-dry-run' || input.schemaVersion !== 1 ||
      !hasKeys(input.plan, [...digestFields, 'requiredChecks']) ||
      !digestFields.every(field => isSha(input.plan[field])) ||
      !boundedList(input.plan.requiredChecks, 256) || !input.plan.requiredChecks.length ||
      !boundedList(input.observations, 2048)) {
    throw new Error('Expected a version 1 pilot dry-run record with pinned digests and required checks.');
  }

  const checks = new Map();
  for (const check of input.plan.requiredChecks) {
    if (!hasKeys(check, ['id', 'criterion']) || !isId(check.id) || !isText(check.criterion) || checks.has(check.id)) {
      throw new Error('Invalid or duplicate required check.');
    }
    checks.set(check.id, []);
  }

  const ids = new Set();
  const blockers = [];
  for (const observation of input.observations) {
    if (!hasKeys(observation, ['id', 'checkId', ...digestFields, 'status', 'detail', 'retestOf', 'retestReason']) ||
        !isId(observation.id) || ids.has(observation.id) || !checks.has(observation.checkId) ||
        !['passed', 'failed', 'unavailable'].includes(observation.status) || !isText(observation.detail) ||
        !digestFields.every(field => isSha(observation[field]))) {
      throw new Error('Invalid, duplicate, or unplanned observation.');
    }
    const history = checks.get(observation.checkId);
    const prior = history.at(-1);
    if (prior ? prior.status === 'passed' || observation.retestOf !== prior.id || !isText(observation.retestReason)
      : observation.retestOf !== null || observation.retestReason !== null) {
      throw new Error('A retest must link to the latest failed or unavailable observation for the same check and give a reason.');
    }
    ids.add(observation.id);
    history.push(observation);
    const mismatchedDigests = digestFields.filter(field => observation[field] !== input.plan[field]);
    if (mismatchedDigests.length) {
      blockers.push({ checkId: observation.checkId, observationId: observation.id, reason: 'stale', mismatchedDigests });
    }
  }
  for (const [checkId, history] of checks) {
    const latest = history.at(-1);
    if (!latest) blockers.push({ checkId, reason: 'missing' });
    else if (latest.status !== 'passed') blockers.push({ checkId, observationId: latest.id, reason: latest.status });
  }
  return {
    kind: 'pilot-readiness-receipt', schemaVersion: 1,
    status: blockers.length ? 'blocked' : 'declared-checks-passed',
    plan: input.plan,
    observations: input.observations,
    blockers,
    limits: 'Checks supplied declarations and digest equality only. Does not verify source bytes, observations, authority, or scientific validity, and does not authorize or start downstream work.',
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the pilot dry-run JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Readiness record exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const receipt = review(parseRecord(bytes));
  console.log(JSON.stringify({ ...receipt, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (receipt.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the readiness record.' : error.message);
  process.exitCode = 1;
}
