import { createHash } from 'node:crypto';

export function replaySha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const pin = record => replaySha256(JSON.stringify(record));
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const text = (value, cap) => typeof value === 'string' && value.length > 0 && value.length <= cap;
const id = value => text(value, 48) && /^[a-z][a-z0-9-]*$/.test(value);
const date = value => {
  if (!text(value, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = new Date(value);
  return Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === value;
};
const list = (rows, min, max) => Array.isArray(rows) && rows.length >= min && rows.length <= max;
const requireInput = (condition, label) => {
  if (!condition) throw new TypeError(`Invalid replay input: ${label}`);
};

// Local, bounded replay of held records. No search, retrieval, or review is performed.
export function checkQueryIterationAndClaimReplay(input) {
  const { cutoff, queries, attempts, draft, final, audit } = input;
  requireInput(input.schemaVersion === 1 && date(cutoff), 'version/cutoff');
  requireInput(list(queries, 2, 2), 'two query iterations');
  requireInput(list(attempts, 2, 8), 'retrieval attempts');
  const searches = new Map();
  let priorSha256 = null;
  for (const [i, row] of queries.entries()) {
    requireInput(row?.iteration === i + 1 && id(row.id) && !searches.has(row.id) &&
      row.approval === 'held-approved' && row.priorSha256 === priorSha256 && text(row.query, 256), 'query chain');
    const querySha256 = pin([row.iteration, row.id, row.approval, row.priorSha256, row.query]);
    requireInput(querySha256 === row.querySha256, 'query digest');
    searches.set(row.id, querySha256);
    priorSha256 = querySha256;
  }

  const retrievals = new Map();
  const searched = new Set();
  for (const row of attempts) {
    requireInput(id(row?.id) && !retrievals.has(row.id) && id(row.targetId) &&
      searches.has(row.queryId) && searches.get(row.queryId) === row.querySha256, 'retrieval/query binding');
    const base = { id: row.id, targetId: row.targetId, queryId: row.queryId, querySha256: row.querySha256 };
    searched.add(row.queryId);
    if (row.status === 'failed') {
      requireInput(text(row.reason, 160) && row.source === null, 'failed retrieval');
      retrievals.set(row.id, { ...base, status: 'failed', reason: row.reason, source: null });
    } else {
      const source = row.source;
      requireInput(row.status === 'checked' && source && row.reason === null && date(source.publishedOn) &&
        text(source.text, 2048) && digest(source.sha256) && replaySha256(source.text) === source.sha256, 'checked source bytes');
      retrievals.set(row.id, { ...base, status: 'checked', reason: null,
        source: { publishedOn: source.publishedOn, sha256: source.sha256, text: source.text } });
    }
  }
  requireInput(searched.size === searches.size, 'attempt from each query');

  function trace(report, stage) {
    requireInput(report?.stage === stage && text(report.title, 120) && list(report.claims, 1, 8), stage);
    const seen = new Set();
    const claims = report.claims.map(row => {
      requireInput(id(row?.id) && !seen.has(row.id) && text(row.text, 256) && id(row.attemptId) &&
        id(row.queryId) && digest(row.querySha256) && (row.sourceSha256 === null || digest(row.sourceSha256)) &&
        (row.span === null || (list(row.span, 2, 2) && row.span.every(Number.isSafeInteger))), `${stage} claim`);
      seen.add(row.id);
      const attempt = retrievals.get(row.attemptId);
      const claim = { id: row.id, text: row.text, attemptId: row.attemptId, queryId: row.queryId,
        querySha256: row.querySha256, sourceSha256: row.sourceSha256, span: row.span && [...row.span] };
      let reason;
      if (!attempt || attempt.queryId !== claim.queryId || attempt.querySha256 !== claim.querySha256) {
        reason = 'retrieval-query-mismatch';
      } else if (attempt.status === 'failed') {
        reason = 'failed-retrieval';
      } else if (attempt.source.sha256 !== claim.sourceSha256) {
        reason = 'source-pin-mismatch';
      } else if (attempt.source.publishedOn > cutoff) {
        reason = 'after-cutoff';
      } else {
        const bytes = Buffer.from(attempt.source.text);
        const [start, end] = claim.span ?? [];
        if (!(start >= 0 && start < end && end <= bytes.length &&
          bytes.subarray(start, end).equals(Buffer.from(claim.text)))) reason = 'held-span-mismatch';
      }
      return { claim, status: reason ? 'unresolved' : 'traced', reason: reason ?? null };
    });
    return { reportSha256: pin([stage, report.title, claims.map(row => row.claim)]), claims };
  }

  const draftTrace = trace(draft, 'draft');
  const finalTrace = trace(final, 'final');
  const scopeSha256 = pin([cutoff, [...searches], [...retrievals.values()].map(({ source, ...row }) =>
    [row, source && [source.publishedOn, source.sha256]])]);
  requireInput(audit === null || (digest(audit?.draftSha256) && digest(audit.finalSha256) &&
    digest(audit.scopeSha256) && ['pass', 'findings'].includes(audit.verdict)), 'audit receipt');
  const blockers = [];
  if (!audit) blockers.push('missing-audit');
  else if (audit.draftSha256 !== draftTrace.reportSha256 || audit.finalSha256 !== finalTrace.reportSha256 ||
    audit.scopeSha256 !== scopeSha256) blockers.push('stale-audit');
  else if (audit.verdict !== 'pass') blockers.push('audit-findings');
  if (finalTrace.claims.some(row => row.status === 'unresolved')) blockers.push('unresolved-final-claims');
  return { draft: draftTrace, final: finalTrace, scopeSha256,
    failedAttempts: [...retrievals.values()].filter(row => row.status === 'failed'),
    gate: { status: blockers.length ? 'blocked' : 'clear-on-held-records', blockers } };
}
