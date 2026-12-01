import { createHash } from 'node:crypto';
import { caseLedger } from './check-revision-evaluation-evidence-register.mjs';

const text = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 256;
const bool = x => typeof x === 'boolean';
const rows = x => Array.isArray(x) && x.length <= 500;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function requireThat(ok, message) {
  if (!ok) throw new TypeError(message);
}
function index(values, key, valid, message) {
  requireThat(rows(values), message);
  const result = new Map();
  for (const row of values) {
    const id = row?.[key];
    requireThat(text(id) && !result.has(id) && valid(row), message);
    result.set(id, row);
  }
  return result;
}
function idSet(values, message) {
  requireThat(rows(values) && values.every(text) && new Set(values).size === values.length, message);
  return new Set(values);
}

export function compareReferences({ left, right, expected, aliases }) {
  function doi(value) {
    requireThat(text(value), 'Invalid DOI');
    const id = value.trim().toLowerCase().replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/, '');
    requireThat(/^10\.\d{4,9}\/\S+$/.test(id), 'Invalid DOI');
    return id;
  }
  requireThat(rows(aliases) && rows(left) && rows(right) && rows(expected), 'Invalid reference lists');
  const direct = new Map();
  for (const pair of aliases) {
    requireThat(Array.isArray(pair) && pair.length === 2, 'Expected alias and canonical DOI');
    const [alias, target] = pair.map(doi);
    requireThat(alias !== target && !direct.has(alias), 'Invalid or duplicate DOI alias');
    direct.set(alias, target);
  }
  requireThat([...direct.values()].every(target => !direct.has(target)), 'Alias targets must be canonical');
  const resolve = values => [...new Set(values.map(value => { const id = doi(value); return direct.get(id) ?? id; }))].sort();
  const a = resolve(left), b = resolve(right), required = resolve(expected);
  const aSet = new Set(a), bSet = new Set(b);
  const shared = a.filter(id => bSet.has(id));
  const unionSize = new Set([...a, ...b]).size;
  return { shared, unionSize, overlap: unionSize ? shared.length / unionSize : null,
    missingFromLeft: required.filter(id => !aSet.has(id)), missingFromRight: required.filter(id => !bSet.has(id)),
    missingFromBoth: required.filter(id => !aSet.has(id) && !bSet.has(id)) };
}

// Resolve position votes to identity; an absent, tied, or inconsistent result never names a winner.
export function pairedPreference(forward, reversed) {
  const valid = row => Array.isArray(row?.order) && row.order.length === 2 && row.order.every(text) &&
    row.order[0] !== row.order[1] && [0, 1, null].includes(row.pick);
  requireThat(valid(forward) && valid(reversed) && forward.order[0] === reversed.order[1] &&
    forward.order[1] === reversed.order[0], 'Expected reversed presentation of the same candidates');
  const picks = [forward, reversed].map(row => row.pick === null ? null : row.order[row.pick]);
  if (picks.includes(null)) return { status: picks.every(x => x === null) ? 'tie' : 'inconclusive', picks, winner: null };
  return { status: picks[0] === picks[1] ? 'stable' : 'unstable', picks, winner: picks[0] === picks[1] ? picks[0] : null };
}

// The sealed toy reference is distinct from the grader opinions and weighted rubric scores.
export function adjudicate({ cases, rubric, threshold }) {
  requireThat(Number.isFinite(threshold) && threshold >= 0 && threshold <= 1, 'Invalid score threshold');
  const weights = index(rubric, 'id', row => Number.isSafeInteger(row.weight) && row.weight > 0 && row.weight <= 1000, 'Invalid rubric');
  requireThat(weights.size > 0, 'Empty rubric');
  const ledgerCases = [...index(cases, 'id', row => text(row.difficulty) && text(row.expectedValue) && text(row.reportedValue) &&
    row.artifact === `Value: ${row.reportedValue}` && rows(row.grades) && row.grades.length >= 2 && text(row.referenceId), 'Invalid adjudication case').values()];
  requireThat(ledgerCases.length > 0, 'Empty adjudication');
  const denominator = [...weights.values()].reduce((sum, item) => sum + item.weight, 0);
  const ledger = caseLedger({ cases: ledgerCases.map(row => ({ id: row.id, fixture: `Sealed toy value: ${row.expectedValue}`,
    artifact: row.artifact, expected: true, activated: true, usedForRevision: false, assertions: [{ id: 'provenance',
      evidence: row.artifact, passed: row.expectedValue === row.reportedValue, grades: row.grades }] })), holdout: [] });
  const scored = ledgerCases.map((row, i) => {
    const scores = index(row.scores, 'id', item => weights.has(item.id) && bool(item.passed), 'Invalid criterion scores');
    requireThat(scores.size === weights.size, 'Missing criterion score');
    const numerator = [...scores.values()].reduce((sum, item) => sum + (item.passed ? weights.get(item.id).weight : 0), 0);
    const [provenance] = ledger.cases[i].assertions;
    const score = numerator / denominator;
    return { id: row.id, difficulty: row.difficulty, referenceId: row.referenceId, scores: [...scores.values()], score,
      weightedPass: score >= threshold, provenance, unsupported: !provenance.passed };
  });
  return { cases: scored, promotion: scored.some(row => row.unsupported || !row.weightedPass) ? 'blocked' : 'not-assessed' };
}

const metrics = new Set(['cost', 'quality']);
const safeCount = n => Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000_000;
const validBytes = x => x instanceof Uint8Array && x.byteLength <= 65536;
export function rankRevisions({ rubric, seeds, secondary, arms }) {
  const expected = idSet(seeds, 'Invalid expected seeds');
  requireThat(text(rubric) && expected.size > 0, 'Ranking pins required');
  const criteria = [...index(secondary, 'metric', row => ['asc', 'desc'].includes(row.direction), 'Invalid secondary criteria').values()];
  requireThat(criteria.every(row => metrics.has(row.metric)), 'Unknown ranking metric');
  const revisions = index(arms, 'id', row => text(row.rubric) && text(row.evidence) && validBytes(row.bytes), 'Invalid revision');
  const eligible = [], excluded = [];
  for (const row of revisions.values()) {
    const trials = index(row.trials, 'seed', trial => bool(trial.passed) && safeCount(trial.cost) && safeCount(trial.quality), 'Invalid trial');
    const reasons = [];
    if (row.rubric !== rubric) reasons.push('rubric-mismatch');
    if ([...expected].some(seed => !trials.has(seed))) reasons.push('missing-seeds');
    if ([...trials.keys()].some(seed => !expected.has(seed))) reasons.push('extra-seeds');
    const entry = { id: row.id, sha256: digest(row.bytes), evidence: row.evidence };
    if (reasons.length) excluded.push({ ...entry, disposition: 'excluded', reasons });
    else eligible.push([...trials.values()].reduce((acc, trial) => ({ ...acc,
      passes: acc.passes + Number(trial.passed), cost: acc.cost + trial.cost, quality: acc.quality + trial.quality }),
    { ...entry, passes: 0, cost: 0, quality: 0 }));
  }
  const compare = (a, b) => (b.passes - a.passes) || criteria.reduce((result, { metric, direction }) =>
    result || (direction === 'asc' ? a[metric] - b[metric] : b[metric] - a[metric]), 0);
  const tiers = [];
  for (const row of eligible.sort(compare)) {
    if (tiers.length && compare(tiers.at(-1)[0], row) === 0) tiers.at(-1).push(row);
    else tiers.push([row]);
  }
  return { rubric, seeds: [...expected], secondary: criteria, tiers: tiers.map((tier, i) => tier.map(row => ({ ...row,
    disposition: i !== 0 ? 'not-selected' : tier.length > 1 ? 'tied' : 'selected-for-review' }))), excluded };
}

export function checkSelection(receipt, currentBytes) {
  const top = receipt.tiers[0];
  if (top?.length !== 1 || top[0].disposition !== 'selected-for-review') return 'no-selection';
  requireThat(validBytes(currentBytes), 'Expected selected revision bytes');
  return top[0].sha256 === digest(currentBytes) ? 'bytes-match' : 'invalidated';
}

export function workflowRetrospective({ events, changes }) {
  const eventsById = index(events, 'id', row => text(row.evidence) && (row.kind === 'failure' ? text(row.cause) :
    row.kind === 'planned-repeat' ? text(row.planRef) : row.kind === 'uncorroborated-complaint'), 'Invalid event');
  const friction = new Map(), repeats = [], complaints = [];
  for (const row of eventsById.values()) {
    const link = { id: row.id, evidence: row.evidence };
    if (row.kind === 'failure') {
      const group = friction.get(row.cause) ?? [];
      group.push(link);
      friction.set(row.cause, group);
    } else if (row.kind === 'planned-repeat') repeats.push({ ...link, planRef: row.planRef });
    else complaints.push(link);
  }
  const followUps = [...index(changes, 'id', row => text(row.cause), 'Invalid proposed change').values()].map(row => {
    const missing = [];
    if (!friction.has(row.cause)) missing.push('corroborated-cause');
    if (!text(row.owner)) missing.push('owner');
    if (!text(row.check?.fixture) || !text(row.check?.observedField) || !bool(row.check?.expected)) missing.push('regression-check');
    return { id: row.id, cause: row.cause, owner: row.owner, check: row.check, missing,
      status: missing.length ? 'open' : 'ready-to-test' };
  });
  return { friction: [...friction].map(([cause, events]) => ({ cause, events })), repeats, complaints, followUps };
}

export function reconcileWorkerReports(reports) {
  const workers = index(reports, 'worker', row => safeCount(row.workCost) && safeCount(row.coordinationCost) &&
    text(row.evidence), 'Invalid worker receipt');
  const findings = new Map();
  let workCost = 0, coordinationCost = 0;
  for (const row of workers.values()) {
    workCost += row.workCost;
    coordinationCost += row.coordinationCost;
    for (const id of idSet(row.findings, 'Invalid worker findings')) {
      const refs = findings.get(id) ?? [];
      refs.push({ worker: row.worker, evidence: row.evidence });
      findings.set(id, refs);
    }
  }
  return { findings: [...findings].map(([id, reports]) => ({ id, reports })), workCost, coordinationCost,
    grossCost: workCost + coordinationCost, workerCosts: [...workers.values()].map(({ worker, workCost, coordinationCost }) =>
      ({ worker, workCost, coordinationCost })) };
}

export function completionErrors(cases) {
  const judged = [...index(cases, 'id', row => bool(row.completed) && (bool(row.expected) || row.expected === null || row.expected === undefined),
    'Invalid completion case').values()];
  const measure = (expect, erroneous) => {
    const eligible = judged.filter(row => row.expected === expect);
    const errors = eligible.filter(row => row.completed === erroneous).map(row => row.id);
    return { errors, denominator: eligible.length, rate: eligible.length ? errors.length / eligible.length : null };
  };
  return { falseCompletion: measure(false, true), falseBlock: measure(true, false),
    unjudged: judged.filter(row => row.expected == null).map(row => row.id) };
}

export function inspectBlindRerun({ frozen, reruns, armLabels }) {
  const expected = idSet(frozen, 'Invalid frozen cases'), labels = idSet(armLabels, 'Invalid arm labels');
  requireThat(expected.size && labels.size, 'Frozen case and arm pins required');
  const seen = index(reruns, 'id', row => expected.has(row.id) && rows(row.visibleTokens) && row.visibleTokens.every(text), 'Invalid rerun');
  const findings = [...expected].flatMap(id => {
    const row = seen.get(id);
    if (!row) return [{ id, kind: 'missing-rerun' }];
    const leaked = [...new Set(row.visibleTokens.filter(token => labels.has(token)))];
    return leaked.length ? [{ id, kind: 'arm-label-leak', leaked }] : [];
  });
  return { findings, independentValidation: findings.length ? 'withheld' : 'not-established' };
}

export function validateLocalizedReview(review) {
  return Boolean(review && Object.keys(review).length === 3 &&
    ['explanation', 'severity', 'status'].every(key => Object.hasOwn(review, key)) &&
    ['pass', 'fail'].includes(review.status) && ['none', 'major'].includes(review.severity) && text(review.explanation));
}
