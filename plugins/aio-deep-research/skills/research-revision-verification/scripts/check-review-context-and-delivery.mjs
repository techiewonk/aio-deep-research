import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(value);
const list = (value, max) => Array.isArray(value) && value.length <= max;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const pins = row => object(row) && id(row.runId) && digest(row.candidateSha256);
const samePins = (a, b) => a.runId === b.runId && a.candidateSha256 === b.candidateSha256;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function localBytes(path, limit) {
  const selected = lstatSync(path);
  requireThat(selected.isFile() && selected.size <= limit, 'Select a regular local file within the size limit.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const before = fstatSync(fd);
    requireThat(before.isFile() && before.dev === selected.dev && before.ino === selected.ino && before.size <= limit,
      'Selected file changed before reading.');
    const bytes = Buffer.alloc(before.size + 1);
    let count = 0;
    for (let n; count < bytes.length && (n = readSync(fd, bytes, count, bytes.length - count)) > 0;) count += n;
    const after = fstatSync(fd);
    requireThat(count === before.size && after.size === before.size && after.mtimeMs === before.mtimeMs,
      'Selected file changed while reading.');
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const input = JSON.parse(text);
  const tokens = text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|[^\s{}\[\]:,"]+/gs);
  const next = () => tokens.next().value?.[0];
  function visit(token, depth) {
    requireThat(depth <= 24, 'Record JSON is nested too deeply.');
    if (token === '{') {
      const keys = new Set();
      for (let key = next(); key !== '}'; key = next()) {
        const decoded = JSON.parse(key);
        requireThat(!keys.has(decoded), 'Duplicate JSON object key.');
        keys.add(decoded);
        next(); // colon
        visit(next(), depth + 1);
        if (next() === '}') break;
      }
    } else if (token === '[') {
      for (let item = next(); item !== ']'; item = next()) {
        visit(item, depth + 1);
        if (next() === ']') break;
      }
    }
  }
  visit(next(), 0);
  return input;
}

function checkRequests(input, selectedRevision) {
  const ids = new Set();
  return input.requests.map(request => {
    requireThat(selectedRevision(request) && id(request.id) && !ids.has(request.id) && id(request.reviewerLabel) &&
      list(request.claimIds, 32) && request.claimIds.length && request.claimIds.every(id) &&
      new Set(request.claimIds).size === request.claimIds.length, 'Invalid or duplicate review request.');
    ids.add(request.id);
    const response = request.response;
    const observations = new Map();
    let status = 'queued';
    if (response !== null) {
      requireThat(pins(response) && id(response.requestId) && id(response.reviewerLabel) && date(response.recordedOn) &&
        ['responded', 'unavailable'].includes(response.state) && list(response.observations, request.claimIds.length) &&
        (response.state === 'unavailable' ? response.observations.length === 0 : response.observations.length > 0), 'Invalid review response.');
      const bound = samePins(request, response) && request.id === response.requestId && request.reviewerLabel === response.reviewerLabel;
      for (const row of response.observations) {
        requireThat(object(row) && request.claimIds.includes(row.claimId) && !observations.has(row.claimId) &&
          ['accepted', 'rejected'].includes(row.verdict) && pins(row.evidence) && id(row.evidence.claimId) &&
          id(row.evidence.reviewerLabel) && digest(row.evidence.sha256), 'Invalid, duplicate or out-of-scope claim observation.');
        const current = samePins(request, row.evidence) && row.claimId === row.evidence.claimId &&
          request.reviewerLabel === row.evidence.reviewerLabel;
        observations.set(row.claimId, bound ? (current ? row.verdict : 'stale-evidence') : 'stale-response');
      }
      status = !bound ? 'stale-response' : response.state === 'unavailable' ? 'unavailable' :
        request.claimIds.every(claimId => ['accepted', 'rejected'].includes(observations.get(claimId))) ? 'responded' : 'partial';
    }
    return { request, status, claims: request.claimIds.map(claimId => ({ claimId,
      status: observations.get(claimId) ?? (['unavailable', 'stale-response'].includes(status) ? status : 'unanswered') })) };
  });
}

function checkHandback(handback, selectedRevision) {
  if (handback === null) return { status: 'not-proposed', proposal: null, attempt: null };
  requireThat(object(handback) && selectedRevision(handback.proposal) && id(handback.proposal.id) &&
    id(handback.proposal.destinationLabel), 'Invalid handback proposal.');
  const { proposal, attempt } = handback;
  if (attempt === null) return { status: 'proposed', proposal, attempt };
  requireThat(pins(attempt) && id(attempt.proposalId) && id(attempt.destinationLabel) &&
    ['failed', 'receipt-recorded'].includes(attempt.state) &&
    (attempt.state === 'failed' ? attempt.receiptSha256 === null && id(attempt.failureCode) : digest(attempt.receiptSha256)),
  'Invalid handback attempt.');
  const bound = samePins(proposal, attempt) && proposal.id === attempt.proposalId && proposal.destinationLabel === attempt.destinationLabel;
  return { status: bound ? attempt.state : 'stale-attempt', proposal, attempt };
}

function check(priorSha256, currentSha256, bytes) {
  const input = parse(bytes);
  requireThat(object(input) && input.kind === 'review-context-and-delivery' && input.schemaVersion === 1 && id(input.runId) &&
    priorSha256 !== currentSha256 && input.priorSha256 === priorSha256 && input.currentSha256 === currentSha256 &&
    list(input.requests, 64), 'Invalid record or revision pins do not match the selected files.');
  const selectedRevision = row => pins(row) && row.runId === input.runId && [priorSha256, currentSha256].includes(row.candidateSha256);
  const requests = checkRequests(input, selectedRevision);
  const producerCheck = input.producerCheck;
  requireThat(producerCheck === null || (selectedRevision(producerCheck) &&
    ['passed', 'failed'].includes(producerCheck.state) && digest(producerCheck.evidenceSha256)), 'Invalid producer check.');
  const handback = checkHandback(input.handback, selectedRevision);
  const restartPoints = requests.filter(row => row.request.candidateSha256 === currentSha256)
    .flatMap(({ request, claims }) => claims.filter(claim => claim.status !== 'accepted').map(claim => ({
      runId: request.runId, candidateSha256: request.candidateSha256, requestId: request.id,
      reviewerLabel: request.reviewerLabel, claimId: claim.claimId, reason: claim.status,
    })));
  return { schemaVersion: 1, runId: input.runId, recordSha256: sha(bytes), priorSha256, currentSha256,
    requests, producerCheck, handback, restartPoints,
    limits: 'Recorded states only. Does not verify evidence contents, authenticate reviewer labels or independence, close findings, perform transfers, prove delivery, or authorize release.' };
}

try {
  const [prior, current, record, ...extra] = process.argv.slice(2);
  requireThat(prior && current && record && extra.length === 0,
    'Usage: check-review-context-and-delivery.mjs PRIOR CURRENT RECORD');
  console.log(JSON.stringify(check(sha(localBytes(prior, 1024 * 1024)), sha(localBytes(current, 1024 * 1024)),
    localBytes(record, 256 * 1024)), null, 2));
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid record JSON.' : error.code ? 'Could not read the selected local files.' : error.message);
  process.exitCode = 2;
}
