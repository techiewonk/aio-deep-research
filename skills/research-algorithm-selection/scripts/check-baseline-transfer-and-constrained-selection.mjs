import { createHash } from 'node:crypto';
import { dominanceLedger } from './dominance-ledger.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 240;
const byId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function bounded(rows, max) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > max) throw new TypeError(`Expected 1–${max} rows`);
}

function index(rows, max = 16) {
  bounded(rows, max);
  const result = new Map();
  for (const row of rows) {
    if (!text(row?.id) || result.has(row.id)) throw new TypeError('Missing or duplicate row ID');
    result.set(row.id, row);
  }
  return result;
}

const protocolKeys = ['split', 'evaluator', 'budget'];
const validProtocol = p => protocolKeys.every(key => text(p?.[key]));
const protocolDiff = (p, q) => protocolKeys.filter(key => p[key] !== q[key]);
const roles = ['simple', 'strong', 'control', 'oracle'];

export function claimBaselines(claims, arms) {
  index(claims);
  index(arms);
  for (const arm of arms) {
    if (!validProtocol(arm.protocol) || !Array.isArray(arm.roles) || !arm.roles.length ||
        arm.roles.length > roles.length || !arm.roles.every(role => roles.includes(role))) {
      throw new TypeError('Invalid arm protocol or baseline roles');
    }
  }
  return claims.map(claim => {
    if (!['effectiveness', 'feasibility'].includes(claim.kind) || !validProtocol(claim.protocol) ||
        typeof claim.oracleRelevant !== 'boolean') throw new TypeError('Invalid claim');
    const required = claim.kind === 'effectiveness' ? ['simple', 'strong', 'control'] : ['simple', 'control'];
    const applicable = [...required, ...(claim.oracleRelevant ? ['oracle'] : [])];
    const decisions = arms.map(arm => {
      const differences = protocolDiff(claim.protocol, arm.protocol);
      const candidates = applicable.filter(role => arm.roles.includes(role));
      const reason = differences.length ? `incompatible protocol: ${differences.join(', ')}`
        : candidates.length ? null : 'no relevant role for this claim';
      return { id: arm.id, roles: reason ? [] : candidates, reason };
    });
    const missing = required.filter(role => !decisions.some(arm => arm.roles.includes(role)));
    return { claimId: claim.id, decisions, missing };
  });
}

const labelsDigest = labels => createHash('sha256').update(JSON.stringify(labels)).digest('hex');

// Exact-match rerun of explicitly supplied predictions against a bounded locked toy split.
export function scoreTransfer(reference, target, predictions) {
  if (!text(reference?.id) || !text(reference.version) || !validProtocol(target?.protocol) ||
      target.protocol.evaluator !== 'exact-match-v1') throw new TypeError('Unknown rerun identity or evaluator');
  bounded(target.labels, 32);
  if (!Array.isArray(predictions) || predictions.length !== target.labels.length ||
      !Array.from(predictions).every(text) || !Array.from(target.labels).every(text)) {
    throw new TypeError('Rerun must cover the full split');
  }
  const correct = target.labels.filter((label, i) => label === predictions[i]).length;
  return { id: reference.id, version: reference.version, protocol: { ...target.protocol },
    labelsSha256: labelsDigest(target.labels), correct, total: target.labels.length };
}

export function transferLedger(references, target, reruns = []) {
  const refs = index(references);
  if (!validProtocol(target?.protocol) || target.protocol.evaluator !== 'exact-match-v1') {
    throw new TypeError('Missing frozen target protocol');
  }
  bounded(target.labels, 32);
  if (!Array.from(target.labels).every(text) || !Array.isArray(reruns)) throw new TypeError('Invalid target or reruns');
  const byRef = reruns.length ? index(reruns) : new Map();
  if ([...byRef.keys()].some(id => !refs.has(id))) throw new TypeError('Rerun has no reference');
  const labelsSha256 = labelsDigest(target.labels);
  return references.map(ref => {
    if (!text(ref.reportLocator) || (ref.version !== null && !text(ref.version)) ||
        (ref.exclusion !== undefined && !text(ref.exclusion))) throw new TypeError('Invalid reference');
    const receipt = byRef.get(ref.id);
    const reported = { id: ref.id, version: ref.version, reportLocator: ref.reportLocator, rank: ref.rank ?? null };
    const finish = (state, reason, rerun = null) => ({ ...reported, state, reason, rerun });
    if (ref.exclusion) return finish('excluded', ref.exclusion);
    if (ref.version === null) return finish('unknown-version', 'source method version unresolved');
    if (!receipt) return finish('reported-only', 'no target rerun recorded');
    if (!validProtocol(receipt.protocol) || protocolDiff(target.protocol, receipt.protocol).length ||
        receipt.version !== ref.version || receipt.labelsSha256 !== labelsSha256 || receipt.total !== target.labels.length ||
        !Number.isInteger(receipt.correct) || receipt.correct < 0 || receipt.correct > receipt.total) {
      return finish('reported-only', 'recorded rerun does not match the frozen target and method version');
    }
    return finish('verified', 'matched local rerun recorded', receipt);
  });
}

// Resolve supplied mock anchors, not live sources or plain citation strings.
export function recommendationChain(claimId, papers, anchors, { asOfYear, maxAge, primaryException } = {}) {
  const known = index(papers);
  bounded(anchors, 16);
  if (!text(claimId) || !Number.isSafeInteger(asOfYear) || !Number.isSafeInteger(maxAge) || maxAge < 0) {
    throw new TypeError('Declare a claim and recency window');
  }
  const accepted = [], rejected = [];
  for (const anchor of anchors) {
    const paper = known.get(anchor?.id);
    if (!paper || !text(paper.revision) || !Number.isSafeInteger(paper.year) || paper.year > asOfYear ||
        !['method', 'application', 'review'].includes(paper.role)) throw new TypeError('Invalid paper snapshot');
    index(paper.passages);
    const exact = text(anchor.locator) && anchor.revision === paper.revision &&
      paper.passages.some(p => p.id === anchor.locator && p.claimId === claimId && text(p.excerpt));
    const stale = asOfYear - paper.year > maxAge;
    const exception = stale && paper.role === 'method' && primaryException?.id === paper.id &&
      primaryException.revision === paper.revision && primaryException.locator === anchor.locator &&
      text(primaryException.reason) ? primaryException.reason : null;
    const reason = !exact ? 'no exact supporting passage at this revision'
      : stale && !exception ? 'outside recency window' : paper.role === 'review' ? 'not primary evidence' : null;
    const record = { id: paper.id, revision: paper.revision, locator: anchor.locator, role: paper.role };
    if (reason) rejected.push({ ...record, reason });
    else accepted.push({ ...record, exception });
  }
  const missing = ['method', 'application'].filter(role => !accepted.some(a => a.role === role));
  return { claimId, asOfYear, maxAge, accepted, rejected, missing };
}

const direction = { cost: 1, coverage: -1 };
const other = key => key === 'cost' ? 'coverage' : 'cost';
const validProfile = profile => profile === 'cost' || profile === 'coverage';

export function constrainedComparison(points, cap, { profile, previousProfile = null, claimed = [], proposedChoice = null } = {}) {
  index(points, 5);
  if (!Number.isSafeInteger(cap) || cap < 0 || !validProfile(profile) ||
      (previousProfile !== null && !validProfile(previousProfile))) throw new TypeError('Invalid cap or preference');
  if (!Array.isArray(claimed) || claimed.length > 5 || !claimed.every(text)) throw new TypeError('Invalid claimed frontier');
  for (const row of points) {
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/u.test(row.id)) throw new TypeError('Invalid point ID');
    if (![row.cost, row.coverage, row.material].every(n => Number.isSafeInteger(n) && n >= 0)) {
      throw new TypeError('Expected complete nonnegative integer scores and material');
    }
  }
  const eligible = points.filter(p => p.material <= cap);
  const excluded = points.filter(p => p.material > cap).map(p => ({ id: p.id, material: p.material, cap }));
  const { pairs } = eligible.length ? dominanceLedger(eligible) : { pairs: [] };
  const dominated = eligible.flatMap(p => {
    const by = pairs.filter(x => x.dominator && x.dominator !== p.id && (x.left === p.id || x.right === p.id))
      .map(x => x.dominator);
    return by.length ? [{ id: p.id, by }] : [];
  });
  const frontier = eligible.filter(p => !dominated.some(d => d.id === p.id));
  const membership = frontier.map(p => p.id);
  const ties = pairs.filter(p => p.status === 'tie').map(p => [p.left, p.right]);
  const rejectedClaims = claimed.filter(id => !membership.includes(id)).map(id => ({ id,
    reason: excluded.some(x => x.id === id) ? 'infeasible' : dominated.some(x => x.id === id) ? 'dominated' : 'unknown' }));
  const secondary = other(profile);
  const cmp = (a, b, key) => direction[key] * (a[key] - b[key]);
  const next = [...frontier].sort((a, b) => cmp(a, b, profile) || cmp(a, b, secondary) || byId(a, b))[0];
  const choice = next ? {
    id: next.id, profile, scores: { cost: next.cost, coverage: next.coverage },
    reason: `Prioritize ${profile}, then ${secondary}, then stable ID for exact ties`,
    sacrifices: { extraCost: next.cost - Math.min(...eligible.map(p => p.cost)),
      lostCoverage: Math.max(...eligible.map(p => p.coverage)) - next.coverage },
  } : null;
  const proposal = proposedChoice === null ? null : {
    id: proposedChoice.id,
    accepted: Boolean(choice && proposedChoice.id === choice.id && proposedChoice.profile === profile),
  };
  return { frontier: membership, rejectedClaims, dominated, excluded, ties, choice, proposal,
    reopened: previousProfile !== null && previousProfile !== profile };
}

// Finite coefficient vectors only, lowest power first; no expression execution.
export function rankExpressions(candidates, training, heldOut, { maxTerms, heldOutMaeMax } = {}) {
  index(candidates, 16);
  if (!Number.isSafeInteger(maxTerms) || maxTerms < 1 || maxTerms > 4 ||
      !Number.isFinite(heldOutMaeMax) || heldOutMaeMax < 0) throw new TypeError('Freeze valid complexity and error limits');
  for (const split of [training, heldOut]) {
    bounded(split, 32);
    for (const p of split) {
      if (![p?.x, p?.y].every(n => Number.isFinite(n) && Math.abs(n) <= 1000)) throw new TypeError('Invalid observation');
    }
  }
  const start = Math.min(...heldOut.map(p => p.x));
  const end = Math.max(...heldOut.map(p => p.x));
  if (start <= Math.max(...training.map(p => p.x))) throw new TypeError('Hold out an upper, disjoint range');
  const mae = (coeffs, split) => split.reduce((sum, { x, y }) => sum + Math.abs(y -
    coeffs.reduceRight((acc, coeff) => acc * x + coeff, 0)), 0) / split.length;
  const rows = candidates.map(({ id, coeffs }) => {
    bounded(coeffs, 4);
    if (!Array.from(coeffs).every(n => Number.isFinite(n) && Math.abs(n) <= 1000) ||
        (coeffs.length > 1 && coeffs.at(-1) === 0)) throw new TypeError('Invalid coefficient vector');
    const complexity = coeffs.length;
    if (complexity > maxTerms) return { id, complexity, status: 'over-complexity' };
    const trainingMae = mae(coeffs, training), heldOutMae = mae(coeffs, heldOut);
    return { id, complexity, trainingMae, heldOutMae, status: heldOutMae <= heldOutMaeMax ? 'eligible' : 'held-out-fail' };
  });
  const ranked = rows.filter(r => r.status !== 'over-complexity')
    .sort((a, b) => a.trainingMae - b.trainingMae || a.complexity - b.complexity || byId(a, b));
  return { heldOutRange: [start, end], bestTraining: ranked[0]?.id ?? null,
    selected: ranked.find(r => r.status === 'eligible')?.id ?? null, ranked,
    excluded: rows.filter(r => r.status === 'over-complexity') };
}
