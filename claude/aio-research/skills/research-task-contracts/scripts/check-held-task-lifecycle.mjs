import { createHash } from 'node:crypto';
import { parsePinnedRecord } from './check-revision-bound-slice-evidence.mjs';

const id = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};
function require(ok, message) {
  if (!ok) throw new Error(message);
}
function shape(row, fields) {
  require(row && typeof row === 'object' && !Array.isArray(row) &&
    Object.keys(row).length === fields.length && fields.every(key => Object.hasOwn(row, key)), 'Unexpected record fields.');
}

// Local replay only: no dispatch, retries, authorization or evidence execution.
export function replayHeldTask({ contractBytes, contractSha256, logBytes, logSha256,
  artifactBytes = null, reviewBytes = null, reviewSha256 = null }) {
  const contract = parsePinnedRecord(contractBytes, contractSha256);
  shape(contract, ['schemaVersion', 'id', 'revision', 'owner', 'reviewer', 'objective', 'dueDate',
    'maxAttempts', 'artifact', 'subjectSha256', 'check']);
  require(contract.schemaVersion === 1 && id(contract.id) && Number.isSafeInteger(contract.revision) &&
    contract.revision > 0 && id(contract.owner) && id(contract.reviewer) && contract.owner !== contract.reviewer &&
    typeof contract.objective === 'string' && contract.objective.trim() && contract.objective.length <= 240 &&
    date(contract.dueDate) && contract.maxAttempts === 2 && id(contract.artifact) &&
    digest(contract.subjectSha256) && id(contract.check), 'Invalid held-task contract.');

  const log = parsePinnedRecord(logBytes, logSha256);
  shape(log, ['contractSha256', 'events']);
  require(log.contractSha256 === contractSha256, 'Log does not name the selected contract.');
  require(Array.isArray(log.events) && log.events.length <= 16, 'Expected at most 16 lifecycle events.');

  let started = 0;
  let failures = 0;
  let acknowledged = false;
  let reminders = 0;
  const rejected = [];
  for (const [index, event] of log.events.entries()) {
    shape(event, event?.type === 'reschedule' ? ['type', 'dueDate'] : ['type']);
    switch (event.type) {
      case 'dispatch':
        require(started === 0, 'Duplicate dispatch.');
        started++;
        break;
      case 'acknowledge':
        require(started > 0 && !acknowledged, 'Unexpected acknowledgement.');
        acknowledged = true;
        break;
      case 'remind':
        require(started > 0, 'Reminder before dispatch.');
        reminders++;
        break;
      case 'reschedule':
        require(started > 0 && date(event.dueDate), 'Invalid reschedule request.');
        rejected.push({ index, reason: 'reschedule-not-authorized' });
        break;
      case 'attempt-failed':
        require(started > failures, 'No active attempt to fail.');
        failures++;
        break;
      case 'retry':
        require(failures > 0 && started === failures, 'Retry requires a failed attempt and no active attempt.');
        if (failures === contract.maxAttempts) rejected.push({ index, reason: 'attempt-cap' });
        else started++;
        break;
      default:
        throw new Error('Unknown lifecycle event.');
    }
  }

  require(artifactBytes === null || (Buffer.isBuffer(artifactBytes) && artifactBytes.length <= 16 * 1024),
    'Expected at most 16 KiB of artifact bytes.');
  require((reviewBytes === null) === (reviewSha256 === null), 'Review bytes and independent pin must be supplied together.');
  const activeAttempt = started > failures ? started : null;
  const artifact = artifactBytes === null ? 'missing' :
    createHash('sha256').update(artifactBytes).digest('hex') === contract.subjectSha256 ? 'bytes-match' : 'changed';
  let review = 'missing';
  if (reviewBytes !== null) {
    const receipt = parsePinnedRecord(reviewBytes, reviewSha256);
    shape(receipt, ['contractSha256', 'task', 'revision', 'attempt', 'artifact', 'subjectSha256', 'check', 'reviewer', 'outcome']);
    require(['pass', 'fail'].includes(receipt.outcome), 'Invalid review outcome.');
    if (receipt.contractSha256 !== contractSha256 || artifact !== 'bytes-match' ||
        activeAttempt === null || receipt.attempt !== activeAttempt ||
        receipt.task !== contract.id || receipt.revision !== contract.revision || receipt.artifact !== contract.artifact ||
        receipt.subjectSha256 !== contract.subjectSha256 || receipt.check !== contract.check || receipt.reviewer !== contract.reviewer) {
      review = 'not-current';
    } else review = receipt.outcome;
  }
  return {
    task: contract.id, revision: contract.revision, dueDate: contract.dueDate,
    status: failures === contract.maxAttempts ? 'stopped-at-cap' : review === 'pass' ? 'review-evidence-matches' : 'outstanding',
    started, failures, activeAttempt, acknowledged, reminders, rejected, artifact, review,
  };
}
