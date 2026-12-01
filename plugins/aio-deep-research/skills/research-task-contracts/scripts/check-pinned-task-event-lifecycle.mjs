import { createHash } from 'node:crypto';
import { parsePinnedRecord } from './check-revision-bound-slice-evidence.mjs';

const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const revision = value => Number.isSafeInteger(value) && value > 0;
const text = value => typeof value === 'string' && value.trim() && value.length <= 256;

const fields = {
  plan: { decisionOwner: label, subject: digest, maxAttempts: value => value === 2 },
  claim: { owner: label },
  acknowledge: { owner: label },
  start: { observer: label },
  block: { reason: text },
  fail: {},
  retry: {},
  complete: {},
  artifact: { content: text },
  review: { reviewer: label, subject: digest, outcome: value => ['pass', 'fail'].includes(value) },
  disposition: { actor: label, subject: digest, reviewIndex: value => Number.isSafeInteger(value) && value >= 0 },
  close: {},
  reopen: { owner: label, subject: digest, reason: text },
  continue: { version: revision, recipient: label, relay: label },
  result: { version: revision, output: text },
  approve: { version: revision },
  deliveryAck: { version: revision, recipient: label },
};

function shape(row, validators) {
  if (!row || typeof row !== 'object' || Array.isArray(row) ||
      Object.keys(row).length !== Object.keys(validators).length ||
      !Object.entries(validators).every(([key, valid]) => Object.hasOwn(row, key) && valid(row[key]))) {
    throw new Error('Invalid lifecycle record.');
  }
}

function newRevision(event, decisionOwner, maxAttempts, owner = null, reason = null) {
  return {
    task: event.task, revision: event.revision, subject: event.subject, owner, decisionOwner, maxAttempts, reason,
    state: owner ? 'assigned' : 'proposed', acknowledged: false, observedStart: null,
    attempts: 0, failures: 0, artifact: 'missing', review: null, disposition: null, acceptance: null,
    continuations: [], currentVersion: null, currentOutput: null, handoffApproved: false,
  };
}

// Replays pinned synthetic records only. Identities and observations are declarations,
// not authenticated receipts. No command, worker, host, filesystem, or network action.
export function replayBundle(bytes, sha256) {
  const record = parsePinnedRecord(bytes, sha256);
  shape(record, { schemaVersion: value => value === 1, events: value => Array.isArray(value) && value.length <= 96 });
  const tasks = new Map();
  const revisions = [];
  const rejected = [];
  const deliveries = [];
  for (const [index, event] of record.events.entries()) {
    if (!Object.hasOwn(fields, event?.type)) throw new Error('Unknown lifecycle event.');
    shape(event, { type: labelOrEventType, task: label, revision, ...fields[event.type] });
    const reject = reason => rejected.push({ index, task: event.task, revision: event.revision, reason });
    const current = tasks.get(event.task);
    if (event.type === 'plan') {
      if (current || event.revision !== 1) { reject('invalid-initial-revision'); continue; }
      const first = newRevision(event, event.decisionOwner, event.maxAttempts);
      tasks.set(event.task, first);
      revisions.push(first);
      continue;
    }
    if (event.type === 'reopen') {
      if (!current?.acceptance || event.revision !== current.revision + 1 || event.subject === current.subject) {
        reject('reopen-needs-closed-predecessor-and-changed-evidence');
        continue;
      }
      const next = newRevision(event, current.decisionOwner, current.maxAttempts, event.owner, event.reason);
      tasks.set(event.task, next);
      revisions.push(next);
      continue;
    }
    if (event.type === 'result') {
      const source = revisions.find(row => row.task === event.task && row.revision === event.revision);
      const handoff = source?.continuations.find(row => row.version === event.version);
      if (!handoff) { reject('unknown-continuation'); continue; }
      if (handoff.received) { reject('duplicate-result'); continue; }
      const late = source !== current || event.version !== source.currentVersion || !!source.acceptance;
      deliveries.push({ task: event.task, revision: event.revision, version: event.version,
        recipient: handoff.recipient, relay: handoff.relay, output: event.output, late });
      handoff.received = true;
      if (!late) source.currentOutput = event.output;
      continue;
    }
    if (current?.revision !== event.revision) { reject('stale-or-unknown-revision'); continue; }
    if (current.acceptance) { reject('revision-closed'); continue; }
    switch (event.type) {
      case 'claim':
        if (current.owner) reject('ownership-conflict');
        else { current.owner = event.owner; current.state = 'assigned'; }
        break;
      case 'acknowledge':
        if (current.state !== 'assigned' || event.owner !== current.owner) reject('no-matching-assignment');
        else { current.acknowledged = true; current.state = 'acknowledged'; }
        break;
      case 'start':
        if (current.state !== 'acknowledged' || event.observer === current.owner) reject('start-not-independent');
        else { current.observedStart = event.observer; current.attempts++; current.state = 'running'; }
        break;
      case 'block':
        if (!['acknowledged', 'running'].includes(current.state)) reject('no-work-to-block');
        else { current.state = 'blocked'; current.blocker = event.reason; }
        break;
      case 'fail':
        if (current.state !== 'running') reject('no-active-attempt');
        else {
          current.failures++;
          current.state = current.failures === current.maxAttempts ? 'exhausted' : 'failed';
        }
        break;
      case 'retry':
        if (current.failures >= current.maxAttempts) reject('attempt-cap');
        else if (current.state !== 'failed') reject('no-failed-attempt');
        else { current.attempts++; current.state = 'running'; }
        break;
      case 'complete':
        if (current.state !== 'running' || !current.observedStart) reject('no-observed-active-start');
        else current.state = 'completed-unverified';
        break;
      case 'artifact': {
        const matching = hash(event.content) === current.subject;
        current.artifact = matching ? 'bytes-match' : 'changed';
        if (!matching) { current.review = null; current.disposition = null; }
        break;
      }
      case 'review':
        if (!current.owner || event.reviewer === current.owner) reject('review-not-independent');
        else if (current.state !== 'completed-unverified' || event.subject !== current.subject ||
            current.artifact !== 'bytes-match') reject('review-not-current');
        else {
          current.review = { index, reviewer: event.reviewer, subject: event.subject, outcome: event.outcome };
          current.disposition = null;
        }
        break;
      case 'disposition':
        if (event.actor !== current.decisionOwner || event.subject !== current.subject ||
            current.review?.outcome !== 'pass' || event.reviewIndex !== current.review.index) reject('disposition-not-authorized-or-current');
        else current.disposition = { index, actor: event.actor, subject: event.subject, reviewIndex: event.reviewIndex };
        break;
      case 'close':
        if (current.state !== 'completed-unverified' || current.artifact !== 'bytes-match' ||
            current.review?.outcome !== 'pass' || !current.disposition) reject('closure-needs-review-and-disposition');
        else {
          current.state = 'closed';
          current.acceptance = { owner: current.owner, subject: current.subject,
            review: current.review, disposition: current.disposition };
        }
        break;
      case 'continue': {
        if (event.version !== (current.currentVersion ?? 0) + 1) { reject('invalid-continuation-version'); break; }
        const previous = current.continuations.at(-1);
        if (previous) previous.superseded = true;
        current.continuations.push({ version: event.version, recipient: event.recipient, relay: event.relay,
          received: false, acknowledged: false, superseded: false, isolation: 'unverified' });
        current.currentVersion = event.version;
        current.currentOutput = null;
        current.handoffApproved = false;
        break;
      }
      case 'deliveryAck': {
        const handoff = current.continuations.at(-1);
        if (!handoff?.received || event.version !== current.currentVersion || event.recipient !== handoff.recipient) {
          reject('no-current-recipient-delivery');
        } else handoff.acknowledged = true;
        break;
      }
      case 'approve':
        if (event.version !== current.currentVersion) reject('stale-approval');
        else reject('no-host-approval-evidence');
        break;
    }
  }
  const resume = [...tasks.values()].filter(row => !row.acceptance).map(row => ({
    task: row.task, revision: row.revision, state: row.state, owner: row.owner, verified: row.review?.outcome === 'pass',
    routeTo: row.state === 'exhausted' ? row.decisionOwner : null,
    issues: row.continuations.length && !row.continuations.at(-1).acknowledged ? ['recipient-ack-missing'] : [],
  }));
  return { revisions, rejected, deliveries, resume, publishingAuthority: false };
}

function labelOrEventType(value) {
  return typeof value === 'string' && Object.hasOwn(fields, value);
}
