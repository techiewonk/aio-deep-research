import { createHash } from 'node:crypto';

const limit = 1000;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const inRange = value => Number.isInteger(value) && value >= 0 && value <= 100;
const opaqueId = value => typeof value === 'string' && /^toy-[a-z0-9-]{1,32}$/.test(value);
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
};
const reference = Object.freeze([9, 9, 10, 10, 11, 11]);
const center = median(reference);
export const cleaningRule = Object.freeze({
  id: 'TOY-MAD-v1', reference, center, mad: median(reference.map(value => Math.abs(value - center))), multiplier: 5,
});

function cleaningRows(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > limit) throw new Error('expected a bounded nonempty toy table');
  const seen = new Set();
  return Array.from(raw, row => {
    if (!row || !opaqueId(row.id) || seen.has(row.id) || typeof row.applicable !== 'boolean' ||
        (!row.applicable ? row.value !== 0 : !(row.value === null || (Number.isInteger(row.value) && Math.abs(row.value) <= 1e8) ||
          (typeof row.value === 'string' && /^\d{1,8}$/.test(row.value))))) throw new Error('invalid toy row');
    seen.add(row.id);
    return { id: row.id, applicable: row.applicable, value: row.value };
  });
}

function findingFor(row) {
  if (!row.applicable) return 'structural-zero';
  if (row.value === null) return 'blank';
  if (typeof row.value !== 'number') return 'inferred-type-conflict';
  if (!inRange(row.value)) return 'impossible';
  if (Math.abs(row.value - cleaningRule.center) > cleaningRule.multiplier * cleaningRule.mad) return 'rare-valid';
  return null;
}

function summarize(rows) {
  const applicable = rows.filter(row => row.applicable);
  const observed = applicable.filter(row => typeof row.value === 'number');
  const sum = observed.reduce((total, row) => total + row.value, 0);
  return {
    rows: rows.length, applicable: applicable.length, denominator: observed.length,
    blanks: applicable.filter(row => row.value === null).length,
    structuralZeros: rows.length - applicable.length,
    mean: observed.length === 0 ? null : sum / observed.length,
  };
}

// Requests and review records are fictional metadata. This never grants permission or exports a file.
export function replayToyCleaning(raw, { requests = [], reviews = [], projectedIds } = {}) {
  const rows = cleaningRows(raw);
  if (!Array.isArray(requests) || !Array.isArray(reviews) || requests.length > limit || reviews.length > limit ||
      (projectedIds !== undefined && (!Array.isArray(projectedIds) || projectedIds.length > limit * 2 ||
        !Array.from(projectedIds).every(opaqueId)))) throw new Error('invalid toy review input');
  const inputSha256 = digest(rows);
  const findings = rows.flatMap(row => {
    const reason = findingFor(row);
    return reason ? [{ rowId: row.id, ruleId: cleaningRule.id, reason }] : [];
  });
  const findingMap = new Map(findings.map(finding => [finding.rowId, finding]));
  const allowed = {
    'rare-valid': ['keep'], impossible: ['correct', 'quarantine'],
    blank: ['correct'], 'inferred-type-conflict': ['correct'],
  };
  const requestedRows = new Set();
  const usedReviewIds = new Set();
  const proposals = [];
  const decisions = [];
  const issues = new Set();
  for (const request of requests) {
    if (!request || !opaqueId(request.rowId) || !['keep', 'correct', 'quarantine', 'delete'].includes(request.action)) {
      throw new Error('invalid toy request');
    }
    const { rowId, action } = request;
    const reason = findingMap.get(rowId)?.reason ?? null;
    if (action === 'correct' && !inRange(request.value)) throw new Error('invalid toy correction');
    const proposal = { rowId, action, reason, ...(action === 'correct' ? { value: request.value } : {}) };
    proposals.push(proposal);
    if (requestedRows.has(rowId)) issues.add('duplicate-request');
    requestedRows.add(rowId);
    if (!Object.hasOwn(allowed, reason) || !allowed[reason].includes(action)) {
      issues.add(action === 'delete' ? 'unapproved-deletion' : 'unsupported-action');
      continue;
    }
    const matches = reviews.filter(review => review?.rowId === rowId && review.action === action &&
      review.inputSha256 === inputSha256 && review.ruleId === cleaningRule.id &&
      (action !== 'correct' || review.value === request.value));
    const [review] = matches;
    if (matches.length !== 1 || review.state !== 'accepted' || !opaqueId(review.id) ||
        usedReviewIds.has(review.id) || typeof review.rationale !== 'string' || !review.rationale.trim()) {
      issues.add('unreviewed-change');
      continue;
    }
    usedReviewIds.add(review.id);
    decisions.push({ ...proposal, ruleId: cleaningRule.id, reviewId: review.id, rationale: review.rationale });
  }
  const byRow = new Map(decisions.map(decision => [decision.rowId, decision]));
  const quarantined = [];
  const copy = rows.flatMap(row => {
    const decision = byRow.get(row.id);
    if (decision?.action === 'quarantine') {
      quarantined.push(row.id);
      return [];
    }
    return [{ ...row, value: decision?.action === 'correct' ? decision.value : row.value }];
  });
  if (projectedIds !== undefined) {
    const projected = new Set(projectedIds);
    const expected = new Set(copy.map(row => row.id));
    if (projected.size !== projectedIds.length) issues.add('reshape-fan-out');
    if ([...expected].some(id => !projected.has(id))) issues.add('unapproved-deletion');
    if ([...projected].some(id => !expected.has(id))) issues.add('unapproved-addition');
  }
  const before = summarize(rows);
  if (issues.size) return {
    state: 'failed', exportAllowed: false, issues: [...issues], findings, proposals, inputSha256, before, output: null, report: null,
  };
  const after = summarize(copy);
  return {
    state: 'verified', exportAllowed: true, issues: [], findings, proposals, inputSha256, before, output: copy,
    report: {
      ruleId: cleaningRule.id, inputSha256, outputSha256: digest(copy), decisions, quarantined, before, after,
      delta: Object.fromEntries(['rows', 'applicable', 'denominator', 'blanks', 'structuralZeros'].map(key => [key, after[key] - before[key]])),
    },
  };
}

export const datasetContract = Object.freeze({
  id: 'TOY-EXTRACT-v1', evaluatedAt: '2040-04-10T12:00:00.000Z', maxAgeMs: 86_400_000,
  kinds: Object.freeze(['tile', 'block']),
});

export function checkToyContract(rows) {
  const base = { contractId: datasetContract.id, evaluatedAt: datasetContract.evaluatedAt };
  if (rows == null || (Array.isArray(rows) && rows.length === 0)) return {
    ...base, state: rows == null ? 'unknown' : 'absent', inferenceAllowed: false, findings: null,
  };
  if (!Array.isArray(rows) || rows.length > limit) throw new Error('expected a bounded toy extract');
  const counts = new Map();
  const flag = id => counts.set(id, (counts.get(id) ?? 0) + 1);
  const required = ['observedAt', 'quantity', 'kind'];
  const now = Date.parse(datasetContract.evaluatedAt);
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      flag('ROW_TYPE');
      continue;
    }
    for (const key of required) {
      const value = row[key];
      const field = key.toUpperCase();
      if (!Object.hasOwn(row, key) || value == null || (typeof value === 'string' && !value.trim())) {
        flag(`REQUIRED_${field}`);
      } else if (key === 'quantity') {
        if (!Number.isSafeInteger(value)) flag('TYPE_QUANTITY');
      } else if (typeof value !== 'string') {
        flag(`TYPE_${field}`);
      } else if (key === 'kind') {
        if (!datasetContract.kinds.includes(value)) flag('CATEGORY_KIND');
      } else {
        const timestamp = Date.parse(value);
        if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== value) flag('FORMAT_OBSERVEDAT');
        else if (timestamp > now) flag('FRESHNESS_FUTURE');
        else if (now - timestamp > datasetContract.maxAgeMs) flag('FRESHNESS_STALE');
      }
    }
  }
  const findings = [...counts].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([ruleId, count]) => ({ ruleId, count }));
  return {
    ...base, state: findings.length ? 'failed' : 'verified', inferenceAllowed: findings.length === 0,
    evaluatedRows: rows.length, violationCount: findings.reduce((sum, { count }) => sum + count, 0), findings,
  };
}
