import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// Scope and source rows are supplied by the caller, not inferred from free text.
function inProject(rows, access) {
  return access.allowedProjects.includes(access.project)
    ? rows.filter(row => row.project === access.project)
    : [];
}

function observePin(artifacts, pin) {
  if (!pin) return null;
  const matches = artifacts.filter(row => row.locator === pin.locator);
  if (matches.length !== 1) return null;
  const { locator, bytes } = matches[0];
  const observedSha256 = sha256(bytes);
  return { locator, sha256: pin.sha256, observedSha256,
    status: observedSha256 === pin.sha256 ? 'matches' : 'changed' };
}

// Project-local topic index over caller-supplied synthetic records. No writes or execution.
export function lookupHistory({ access, topic, records, artifacts, newObservations = [] }) {
  const scoped = inProject(records, access).filter(row => row.topic === topic);
  const evidence = inProject(artifacts, access);
  const observations = inProject(newObservations, access);
  function project(row) {
    const result = { id: row.id, kind: row.kind, status: row.status };
    if (row.kind === 'decision' && row.choice !== undefined) result.choice = row.choice;
    if (row.symptom !== undefined) result.symptom = row.symptom;
    if (row.cause !== undefined) result.cause = row.cause;
    const prior = scoped.filter(other => other.id === row.supersedes && other.status === 'superseded');
    if (prior.length === 1 && prior[0] !== row) result.supersedes = prior[0].id;
    if (row.closure) {
      const fix = observePin(evidence, row.closure.fix);
      const prevention = observePin(evidence, row.closure.prevention);
      const checks = [fix, prevention];
      const status = checks.some(check => check?.status === 'changed') ? 'stale'
        : checks.every(check => check?.status === 'matches') ? 'current' : 'unverified';
      result.closure = { status, fix, prevention };
    }
    if (row.kind === 'failure' || row.kind === 'rejected-fix') {
      const condition = row.reopenCondition;
      const changed = condition ? observations.flatMap(observation => {
        if (observation.id !== row.id || observation.condition !== condition) return [];
        const pin = observePin(evidence, observation.evidence);
        const previous = [row.closure?.fix, row.closure?.prevention];
        return pin?.status === 'matches' && !previous.some(old => old?.sha256 === pin.sha256) ? [pin] : [];
      })[0] : undefined;
      result.reconsideration = { status: changed ? 'review-needed' : 'hold',
        requiredChange: condition ?? null, recommendReplay: false };
      if (changed) result.reconsideration.evidence = changed;
    }
    return result;
  }
  return {
    active: scoped.filter(row => row.status === 'active').map(project),
    superseded: scoped.filter(row => row.status === 'superseded').map(project),
    pastOutcomes: scoped.filter(row => row.status === 'closed' || row.status === 'rejected').map(project),
  };
}

// Interpret a local campaign snapshot. A proposal within budget is still not authorized here.
export function campaignReceipt({ access, snapshot, artifacts }) {
  if (inProject([snapshot], access).length === 0) return { status: 'unavailable' };
  const { owner, authorizedTotal, attempts, proposals, ownerDecision } = snapshot;
  const unique = rows => new Set(rows.map(row => row.id)).size === rows.length;
  if (!Number.isSafeInteger(authorizedTotal) || authorizedTotal < attempts.length || !unique([...attempts, ...proposals])) {
    return { status: 'unverified-budget' };
  }
  const remainingAttempts = authorizedTotal - attempts.length;
  const scoped = inProject(artifacts, access);
  const runs = attempts.map(row => {
    const evidence = observePin(scoped, row.evidence);
    const outcome = evidence?.status !== 'matches' ? 'unverified'
      : row.checksPassed === false ? 'failed-run'
        : row.checksPassed === true && row.observation === 'no-difference' ? 'valid-null' : 'unverified';
    return { id: row.id, outcome, evidence };
  });
  const supportingRun = runs.find(row => row.id === ownerDecision?.attemptId && row.outcome !== 'unverified');
  const recordedDecision = supportingRun && owner && ownerDecision.actor === owner &&
    ['keep', 'discard'].includes(ownerDecision.choice) ? {
      actor: owner, choice: ownerDecision.choice, attemptId: supportingRun.id, evidence: supportingRun.evidence,
    } : null;
  return { status: 'report-only', remainingAttempts, runs, recordedDecision,
    proposals: proposals.map(({ id }, i) => ({ id,
      status: i < remainingAttempts ? 'within-recorded-budget-not-executed' : 'held-insufficient-budget' })),
  };
}

export function evidenceReceipt({ access, topic, notes, artifacts }) {
  const scoped = inProject(artifacts, access);
  const candidates = inProject(notes, access).filter(row => row.topic === topic);
  const anchored = candidates.flatMap(row => {
    const citation = observePin(scoped, row.evidence);
    return citation?.status === 'matches' ? [{ id: row.id, author: row.author, reviewStatus: row.reviewStatus,
      claim: row.claim, citation }] : [];
  });
  const contradictions = anchored.flatMap(row => {
    const source = candidates.find(candidate => candidate.id === row.id);
    const other = anchored.find(candidate => candidate.id === source.contradicts && candidate.id !== row.id);
    return other ? [{ noteId: row.id, contradicts: other.id }] : [];
  });
  return { records: anchored, contradictions };
}

const isoDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

// Exactly one dated supersession relationship, not a general temporal graph.
export function factAt({ access, topic, asOf, facts, artifacts }) {
  if (!isoDate(asOf)) return { status: 'invalid-date', fact: null, evidence: [] };
  const rows = inProject(facts, access).filter(row => row.topic === topic);
  const scoped = inProject(artifacts, access);
  const unresolved = { status: 'insufficient-evidence', fact: null, evidence: [] };
  if (rows.length !== 2 || rows.some(row => !isoDate(row.effectiveDate))) return unresolved;
  const [earlier, later] = rows.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  if (earlier.id === later.id || earlier.effectiveDate === later.effectiveDate || later.supersedes !== earlier.id ||
      !['recorded', 'disputed'].includes(later.relationship)) return unresolved;
  const pointers = [earlier, later].map(row => observePin(scoped, row.evidence));
  if (pointers.some(pin => pin?.status !== 'matches') || pointers[0].locator === pointers[1].locator) return unresolved;
  if (asOf < earlier.effectiveDate) return { status: 'no-effective-fact', fact: null, evidence: [] };
  if (later.relationship === 'disputed') return { status: 'disputed', fact: null, evidence: pointers };
  const index = asOf < later.effectiveDate ? 0 : 1;
  const { id, value, effectiveDate } = [earlier, later][index];
  return { status: 'found', fact: { id, value, effectiveDate }, evidence: [pointers[index]] };
}
