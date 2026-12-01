import { createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const bytes = value => Buffer.isBuffer(value) && value.length <= 1024 * 1024;
const dated = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function textOf(value) {
  if (!bytes(value)) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(value);
    return /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text) ? null : text;
  } catch { return null; }
}

// Observes supplied records only. A matching record cannot set completed delivery.
export function reviewRecipientDelivery(artifact, request, approval, observation) {
  const artifactMatches = bytes(artifact) && digest(request.sha256) && sha256(artifact) === request.sha256;
  let access = 'not-recorded';
  if (observation) {
    if (observation.origin !== 'direct-record') access = 'relay-only';
    else if (observation.recipient !== request.recipient) access = 'wrong-recipient';
    else if (observation.sha256 !== request.sha256) access = 'wrong-revision';
    else if (!dated(observation.date)) access = 'invalid-date';
    else if (observation.state === 'denied') access = 'failed-access';
    else if (observation.state === 'granted') access = 'access-recorded';
    else access = 'unknown-state';
  }
  return { request, approval, observation, artifactMatches, access,
    delivery: artifactMatches && access === 'failed-access' ? 'failed-access' : 'unconfirmed', completed: false };
}

// Exact logical path in the caller's snapshot; no filesystem lookup or search.
export function reviewFindingAnchor(snapshot, finding) {
  const { path, line, quote, sha256: pin } = finding;
  const result = status => ({ finding, status });
  if (!snapshot.has(path)) return result('unmatched-path');
  const source = snapshot.get(path);
  if (!bytes(source)) return result('unreadable-source');
  if (!digest(pin) || sha256(source) !== pin) return result('stale-bytes');
  const text = textOf(source);
  if (text === null) return result('unreadable-source');
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  if (!Number.isSafeInteger(line) || line < 1 || line > lines.length) return result('invalid-location');
  return result(typeof quote === 'string' && quote.length > 0 && lines[line - 1] === quote ? 'matched' : 'quote-mismatch');
}

const plain = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9 ,.';!?()-]*[.!?]$/.test(value);

// A synthetic approval pins one plain-prose line, not arbitrary markup or other changes.
export function reviewManuscriptPatch({ path, source, proposed, approval, findingIds }) {
  const result = reason => ({ decision: reason === 'matched' ? 'admitted-for-review' : 'rejected', reason,
    checks: { claims: 'not-run', format: 'not-run' }, openFindings: [...findingIds] });
  if (!approval || approval.decision !== 'approved' || approval.path !== path || !digest(approval.sourceSha256)) {
    return result('no-matching-approval');
  }
  if (!bytes(source) || !bytes(proposed)) return result('invalid-input');
  if (sha256(source) !== approval.sourceSha256) return result('stale-source');
  const text = textOf(source);
  if (text === null || text.includes('\r')) return result('unsupported-source');
  const { line, before, after } = approval;
  const lines = text.split('\n');
  if (!Number.isSafeInteger(line) || line < 1 || lines[line - 1] !== before || !plain(before) || !plain(after) || before === after) {
    return result('invalid-approved-edit');
  }
  lines[line - 1] = after;
  return result(proposed.equals(Buffer.from(lines.join('\n'))) ? 'matched' : 'out-of-scope');
}
