import { createHash, verify } from 'node:crypto';
import { campaignReceipt } from './check-project-scoped-decision-receipts.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const date = value => /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const clone = value => structuredClone(value);
const exact = (a, b) => text(a?.id) && text(a?.revision) && a.id === b?.id && a.revision === b?.revision;
const ref = ({ id, revision }) => ({ id, revision });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const allowed = access => text(access?.project) && Array.isArray(access.allowedProjects) &&
  access.allowedProjects.includes(access.project);

function resolver(records, access) {
  const index = new Map();
  if (allowed(access)) for (const row of records) {
    if (row.project !== access.project || !text(row.id) || !text(row.revision)) continue;
    const key = JSON.stringify([row.id, row.revision]);
    index.set(key, index.has(key) ? null : row);
  }
  return pointer => text(pointer?.id) && text(pointer?.revision)
    ? index.get(JSON.stringify([pointer.id, pointer.revision])) : undefined;
}

export function evidencePack({ access, records, claim, limit }) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new RangeError('Expected a limit of 1–50');
  const find = resolver(records, access);
  const source = find(claim);
  if (source?.kind !== 'claim') return { status: 'unavailable', entries: [] };
  const compatible = new Map([['empirical-support', 'reproduced-result'], ['formal-proof', 'declared-proof'],
    ['discarded-idea', 'discarded-idea']]);
  return { status: 'report-only', claim: ref(source), proofCorrectness: 'not-assessed',
    omitted: Math.max(0, source.links.length - limit), entries: source.links.slice(0, limit).map(link => {
      const target = find(link.target);
      if (!target) return { relation: link.relation, target: ref(link.target),
        status: target === null ? 'ambiguous-revision' : 'unavailable-revision' };
      if (compatible.get(link.relation) !== target.kind || !compatible.has(link.relation)) {
        return { relation: link.relation, target: ref(target), status: 'type-mismatch' };
      }
      if (target.kind === 'discarded-idea' && !text(target.reason)) {
        return { relation: link.relation, target: ref(target), status: 'missing-discard-reason' };
      }
      return { relation: link.relation, target: ref(target), status: 'type-matched',
        ...(target.kind === 'discarded-idea' ? { reason: target.reason } : {}) };
    }) };
}

export function directionReview({ prior, current, alternatives, owner }) {
  if (!text(owner) || !text(prior.criterion) || !text(current.criterion)) throw new TypeError('Missing direction or owner');
  const neglected = alternatives.filter(row => row.previouslyConsidered === false && text(row.id) && text(row.rationale));
  const change = prior.criterion !== current.criterion;
  return { prior: clone(prior), current: clone(current), criterionChanged: change,
    sameInputs: exact(prior.input, current.input), neglected: clone(neglected), owner,
    recommendation: change && neglected.length ? { kind: 'review-pivot', alternative: neglected[0].id } : null,
    approval: 'not-granted' };
}

export function proposeNextTest({ access, records, runRefs, plan, nextTest, nullSnapshot, artifacts }) {
  const find = resolver(records, access);
  const nullReport = campaignReceipt({ access, snapshot: nullSnapshot, artifacts });
  const eligible = [], excluded = [];
  const seen = new Set();
  for (const pointer of runRefs) {
    const run = find(pointer);
    const nullRun = nullReport.runs?.find(row => row.id === run?.attemptId);
    const status = !run || run.kind !== 'run' ? 'unavailable' : !exact(plan, run.plan) ? 'incompatible' :
      run.outcome === 'null' && nullRun?.outcome === 'valid-null' &&
        nullRun.evidence.locator === run.evidence?.locator && nullRun.evidence.sha256 === run.evidence?.sha256 ? 'valid-null' :
      run.outcome === 'completed' && run.checksPassed === true ? 'comparable' : 'unverified';
    const key = JSON.stringify([pointer.id, pointer.revision]);
    if (seen.has(key)) continue;
    seen.add(key);
    (status === 'comparable' || status === 'valid-null' ? eligible : excluded).push({ ...ref(pointer), status });
  }
  const ready = eligible.filter(r => r.status === 'comparable').length >= 2 && eligible.some(r => r.status === 'valid-null');
  return { eligible, excluded, proposal: ready && text(nextTest?.name) && text(nextTest?.rationale)
    ? { name: nextTest.name, rationale: nextTest.rationale, evidence: eligible.map(ref) } : null, executionAuthorized: false };
}

// The caller pins the public key independently of the receipt under inspection.
export function checkSignedReceipt({ bytes, signature, publicKey, pinnedKeySha256, expectedPolicy }) {
  let signatureValid = false, policyMatches = false;
  if (publicKey?.type === 'public' && publicKey.asymmetricKeyType === 'ed25519' &&
      digest(publicKey.export({ type: 'spki', format: 'der' })) === pinnedKeySha256 &&
      Buffer.isBuffer(bytes) && Buffer.isBuffer(signature)) {
    signatureValid = verify(null, bytes, publicKey, signature);
    if (signatureValid) {
      try { policyMatches = exact(expectedPolicy, JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))?.policy); }
      catch { /* A signature may be valid even when its receipt payload is unreadable. */ }
    }
  }
  return { signatureValid, policyMatches, accepted: signatureValid && policyMatches,
    keyOwnership: 'not-assessed', authorization: 'not-assessed' };
}

const doi = value => text(value) ? value.trim().toLowerCase().replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/, '') : '';
export function readingLedger({ access, records, reports }) {
  const find = resolver(records, access);
  const seen = new Set();
  const inputs = reports.map(find);
  if (inputs.some(report => report?.kind !== 'shortlist' || !date(report.date))) return { status: 'unavailable', rows: [] };
  inputs.sort((a, b) => a.date.localeCompare(b.date));
  if (new Set(inputs.map(row => row.date)).size !== inputs.length) return { status: 'ambiguous-dates', rows: [] };
  return { status: 'report-only', rows: inputs.flatMap(report => report.items.map(item => {
    const identity = doi(item.doi);
    const note = find(item.note);
    const matched = identity.startsWith('10.') && note?.kind === 'note' && doi(note.doi) === identity;
    const repeated = seen.has(identity);
    if (identity.startsWith('10.')) seen.add(identity);
    return { date: report.date, report: ref(report), doi: identity, note: matched ? ref(note) : null,
      repeated, readingTier: item.readingTier, appraisal: item.appraisal };
  })) };
}

export function reviewRule({ access, records, candidate, scope }) {
  const find = resolver(records, access);
  const rule = find(candidate);
  if (rule?.kind !== 'rule' || rule.scope !== scope || rule.status !== 'current') return { status: 'open' };
  const current = records.filter(row => row.project === access.project && row.kind === 'rule' &&
    row.id === rule.id && row.scope === scope && row.status === 'current');
  const prior = find(rule.supersedes);
  if (current.length !== 1 || prior?.kind !== 'rule' || prior.status !== 'superseded' ||
      prior.id !== rule.id || prior.scope !== scope) return { status: 'open' };
  return { status: 'report-only', cites: ref(rule), historical: ref(prior) };
}

export function beliefUpdate({ prior, likelihoodRatio, threshold, nextTest }) {
  if (![prior, likelihoodRatio, threshold].every(Number.isFinite) || prior <= 0 || prior >= 1 ||
      likelihoodRatio <= 0 || threshold <= 0 || threshold >= 1 || !text(nextTest)) throw new TypeError('Invalid update inputs');
  const logOdds = Math.log(prior) - Math.log1p(-prior) + Math.log(likelihoodRatio);
  const posterior = 1 / (1 + Math.exp(-logOdds));
  return { prior, likelihoodRatio, posterior, threshold, meetsThreshold: posterior >= threshold,
    nextTest, executionAuthorized: false };
}

export function obligationChange({ access, records, amendment }) {
  const find = resolver(records, access);
  const current = find(amendment);
  const previous = find(current?.supersedes);
  if (current?.kind !== 'clause' || previous?.kind !== 'clause' || previous.id !== current.id ||
      exact(current, previous) || !text(current.excerpt) || !text(previous.excerpt) ||
      !date(current.effectiveDate) || !date(current.internalDate) || !text(current.owner) ||
      find(current.study)?.kind !== 'study') return { status: 'open', issue: 'missing-pinned-input' };
  return { status: 'open', applicability: 'requires-institutional-review', study: ref(current.study),
    prior: { ...ref(previous), text: previous.excerpt }, amendment: { ...ref(current), text: current.excerpt },
    effectiveDate: current.effectiveDate, internalDate: current.internalDate, owner: current.owner };
}

export function revisitAccessPivot({ decision, asOf, scope, check, trigger, accessRecord }) {
  if (!date(asOf) || !date(decision.expiresOn)) throw new TypeError('Invalid fixture date');
  const expired = asOf >= decision.expiresOn;
  const matches = expired && exact(trigger, decision.requiredAccessTrigger) && exact(accessRecord, trigger) &&
    accessRecord.scope === scope && accessRecord.status === 'synthetic-recorded-grant';
  return { originalObjective: decision.objective, parkedTest: decision.parkedTest,
    priorScope: decision.scope, currentScope: scope, scopeChanged: scope !== decision.scope,
    diagnosis: expired && check?.measurement === 'defective' ? { blocker: 'measurement-defect',
      causalPremise: 'untested', proposedReplacementTest: check.replacementTest } : null,
    status: matches ? 'fixture-reopened-for-review' : expired ? 'parked' : 'not-expired', executionAuthorized: false };
}

export function glossaryDecision({ access, records, schema, prior, scope, terms }) {
  const find = resolver(records, access);
  const definition = find(schema), decision = find(prior);
  const aligned = definition?.kind === 'schema' && decision?.kind === 'decision' &&
    definition.scope === scope && decision.scope === scope && decision.unit === definition.unit;
  return { scope, terms: terms.map(term => aligned && term.candidates.includes(definition.unit) &&
    term.name === definition.term ? { name: term.name, status: 'recorded-definition', definition: definition.unit,
    evidence: [ref(definition), ref(decision)] } : { name: term.name, status: 'open' }) };
}

export function stageBrief({ stages, history }) {
  return { blocks: stages.map(stage => {
    const matches = history.filter(row => row.stage === stage.id && exact(row.artifact, stage));
    return { stage: stage.id, artifact: ref(stage), decision: matches.length === 1 ? clone(matches[0]) : null,
      status: matches.length === 1 ? 'recorded' : 'undecided' };
  }), history: clone(history) };
}

export function coauthorReview({ prior, candidate, proposals, owner }) {
  if (!text(owner) || !text(prior.claimScope) || !text(candidate.claimScope) || !exact(ref(candidate), candidate) ||
      prior.id !== candidate.id) throw new TypeError('Missing owner or revision-bound claim scope');
  const materialChange = prior.claimScope !== candidate.claimScope;
  return { owner, candidate: ref(candidate), proposals: clone(proposals), materialChange,
    previousAcceptance: prior.acceptance?.status === 'accepted' && exact(prior.acceptance.target, prior)
      ? { ...clone(prior.acceptance), applicable: !materialChange && exact(prior, candidate) } : null,
    disposition: 'undecided' };
}
