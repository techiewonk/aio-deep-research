import { createHash } from 'node:crypto';

const maxBytes = 16 * 1024;
const scopeKeys = ['artifactId', 'artifactRevision', 'transformationId', 'transformationRevision', 'intendedUseId'];
const limits = 'Synthetic declarations only: checks scope and the declared validity window at checkedAt. Does not verify artifact bytes, identities, authority, consent, revocation, evidence contents, or de-identification. Never authorizes or transfers data.';

function parseUniqueJson(bytes) {
  let text, value;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    value = JSON.parse(text);
  } catch {
    throw new Error('Expected valid UTF-8 JSON.');
  }
  // Once syntax is known valid, only strings followed by a colon can be keys.
  // Tokenize whole strings so delimiters inside values never change object scope.
  const objects = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")(?=[ \t\r\n]*:)|"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (key !== undefined) {
      const decoded = JSON.parse(key);
      const keys = objects.at(-1);
      if (keys.has(decoded)) throw new Error('Duplicate JSON key.');
      keys.add(decoded);
    }
  }
  return value;
}

const exactKeys = (value, keys) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const isToken = value => typeof value === 'string' && value.length <= 80 &&
  /^[A-Za-z0-9]/.test(value) && !/[^A-Za-z0-9._-]/.test(value);
const isRecipientList = value => Array.isArray(value) && value.length <= 32 &&
  value.every(isToken) && new Set(value).size === value.length;
function isTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value.replace('Z', '.000Z');
}
const validScope = value => scopeKeys.every(key => isToken(value[key]));

function check(input) {
  if (!exactKeys(input, ['kind', 'schemaVersion', 'checkedAt', 'proposal', 'decision']) ||
      input.kind !== 'data-scope-handoff' || input.schemaVersion !== 1 || !isTimestamp(input.checkedAt)) {
    throw new Error('Expected a version 1 data-scope handoff and a canonical UTC check time.');
  }
  const { proposal, decision, checkedAt } = input;
  if (!exactKeys(proposal, [...scopeKeys, 'recipientIds']) || !validScope(proposal) ||
      !isRecipientList(proposal.recipientIds) || !proposal.recipientIds.length) {
    throw new Error('Invalid proposed scope or recipient list.');
  }

  const blockers = [];
  let decisionTrace = null;
  if (decision === null) {
    blockers.push({ reason: 'decision-missing' });
  } else {
    const traceKeys = ['decisionId', 'ownerId', 'evidenceId', 'reasonCode'];
    if (!exactKeys(decision, [...scopeKeys, ...traceKeys, 'status', 'validFrom', 'expiresAt', 'authorizedRecipientIds']) ||
        !validScope(decision) || !traceKeys.every(key => isToken(decision[key])) ||
        !['allow', 'deny'].includes(decision.status) || !isRecipientList(decision.authorizedRecipientIds) ||
        !isTimestamp(decision.validFrom) || !isTimestamp(decision.expiresAt) || decision.validFrom >= decision.expiresAt) {
      throw new Error('Invalid steward decision, evidence reference, or validity interval.');
    }
    decisionTrace = Object.fromEntries(traceKeys.map(key => [key, decision[key]]));
    const mismatchedFields = scopeKeys.slice(0, 4).filter(key => proposal[key] !== decision[key]);
    if (mismatchedFields.length) blockers.push({ reason: 'decision-stale', mismatchedFields });
    if (checkedAt >= decision.expiresAt) blockers.push({ reason: 'decision-expired' });
    if (checkedAt < decision.validFrom) blockers.push({ reason: 'decision-not-yet-effective' });
    if (decision.status === 'deny') blockers.push({ reason: 'steward-denied' });
    if (proposal.intendedUseId !== decision.intendedUseId) blockers.push({ reason: 'use-out-of-scope' });
    const outOfScope = proposal.recipientIds.filter(id => !decision.authorizedRecipientIds.includes(id));
    if (outOfScope.length) blockers.push({ reason: 'recipient-out-of-scope', recipientIds: outOfScope });
  }

  return {
    kind: 'data-scope-handoff-receipt', schemaVersion: 1,
    status: blockers.length ? 'blocked' : 'declared-scope-match',
    checkedAt, proposal, decision: decisionTrace, blockers, limits,
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe one synthetic handoff record into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Handoff record exceeds 16 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const receipt = check(parseUniqueJson(bytes));
  console.log(JSON.stringify({ ...receipt, inputSha256: createHash('sha256').update(bytes).digest('hex') }, null, 2));
  if (receipt.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
