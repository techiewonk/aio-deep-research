import { screenConcepts } from './check-evidence-tiers-and-concept-screening.mjs';

// Evaluates parsed fictional declarations, not access, evidence authenticity, or approval.
const need = (ok, field) => { if (!ok) throw new TypeError(`Invalid feasibility declaration: ${field}`); };
const id = (value, field) => need(typeof value === 'string' && /^syn-[a-z0-9-]{1,60}$/.test(value), field);
const text = (value, field) => need(typeof value === 'string' && value.trim().length > 0 && value.length <= 400, field);
const choice = (value, choices, field) => need(choices.includes(value), field);
function list(value, field) {
  need(Array.isArray(value) && value.length <= 32 && [...value].every(x => x !== undefined), field);
  return value;
}
function index(value, field) {
  const result = new Map();
  for (const row of list(value, field)) {
    id(row?.id, field);
    need(!result.has(row.id), `${field}: duplicate ${row.id}`);
    result.set(row.id, row);
  }
  return result;
}
function refs(value, field) {
  const keys = list(value, field);
  for (const key of keys) id(key, field);
  need(new Set(keys).size === keys.length, `${field}: duplicates`);
  return keys;
}
function get(map, key, field) {
  need(map.has(key), field);
  return map.get(key);
}
function date(value) {
  const ms = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
  need(Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value, 'next review date');
}
function comparisonTask(task) {
  text(task?.measure, 'measure');
  text(task.protocol, 'protocol');
  choice(task.operator, ['>=', '<='], 'operator');
  need(Number.isFinite(task.threshold), 'threshold');
  const { measure, protocol, operator, threshold } = task;
  return { measure, protocol, operator, threshold, status: 'not-run' };
}

function reviewOptions({ premises, options, methods, preferred }) {
  const ledger = index(premises, 'premises');
  for (const row of ledger.values()) {
    choice(row.kind, ['constraint', 'premise'], 'premise kind');
    choice(row.status, ['verified', 'untested'], 'premise status');
    id(row.source, 'premise source');
    text(row.statement, 'premise statement');
  }
  const optionIndex = index(options, 'options');
  const entries = [...optionIndex.values()].map(row => {
    text(row.objective, 'objective');
    choice(row.viability, ['viable', 'rejected'], 'viability');
    text(row.rationale, 'comparison rationale');
    const support = refs(row.premises, 'supporting premises').map(key => get(ledger, key, 'supporting premise'));
    const weakestPremise = support.find(item => item.id === row.weakestPremise);
    need(weakestPremise && (weakestPremise.status === 'untested' || support.every(item => item.status === 'verified')), 'weakest premise');
    const reversalCheck = comparisonTask(row.reversalCheck);
    need(row.reversalCheck.premise === weakestPremise.id, 'reversal premise');
    const { id: option, objective, rationale } = row;
    return { id: option, objective, rationale, support: support.map(({ id, kind, status, source, statement }) => ({ id, kind, status, source, statement })),
      weakestPremise: weakestPremise.id, reversalCheck: { ...reversalCheck, premise: weakestPremise.id, onThreshold: 'reconsider-recommendation' },
      status: row.viability === 'rejected' ? 'rejected' : support.some(item => item.status === 'untested') ? 'conditional' : 'eligible-for-review' };
  });
  const selected = entries.find(row => row.id === preferred);
  need(selected && selected.status !== 'rejected', 'preferred viable option');
  const allocation = [...index(methods, 'methods').values()].map(row => {
    const linked = row.option === null ? null : get(optionIndex, row.option, 'method option');
    return { method: row.id, option: row.option, status: !linked ? 'unallocated-orphan' :
      linked.viability === 'rejected' ? 'unallocated-rejected' :
      entries.find(option => option.id === linked.id).status === 'conditional' ? 'conditional-only' : 'eligible-for-review' };
  });
  return { entries, allocation, recommendation: { option: selected.id, status: selected.status, reversalCheck: selected.reversalCheck },
    rejectedAlternatives: entries.filter(row => row.status === 'rejected').map(({ id, objective, rationale }) => ({ id, objective, rationale })) };
}

function reviewShortlist(shortlist) {
  return [...index(shortlist, 'shortlist').values()].map(row => {
    // The prior screen owns the overlap, access, resource fit, and scope decision.
    const [base] = screenConcepts([{ id: row.id, ...row.concept }]);
    need(base.id === row.id, 'concept ID');
    const missingFields = [...index(row.fields, 'cohort fields').values()].filter(field => {
      choice(field.availability, ['confirmed', 'pending', 'unavailable'], 'field availability');
      choice(field.necessary, [true, false], 'field necessity');
      id(field.evidence, 'field evidence');
      return field.necessary && field.availability !== 'confirmed';
    }).map(({ id, availability, evidence }) => ({ id, availability, evidence }));
    const blockers = [
      ...(base.disposition === 'stop' ? ['prior-coverage'] : []),
      ...(base.access === 'granted' ? [] : [`access-${base.access}`]),
      ...(base.resourceFit === 'fits' ? [] : [`resource-${base.resourceFit}`]),
      ...missingFields.map(field => `necessary-field-${field.availability}:${field.id}`),
    ];
    let proof = null, change = null;
    if (row.change !== undefined) {
      const { prerequisite, benefit, coreFunctions, recruitment } = row.change;
      id(prerequisite?.id, 'prerequisite'); id(prerequisite.evidence, 'prerequisite evidence');
      choice(prerequisite.status, ['verified', 'unverified', 'unavailable'], 'prerequisite status');
      if (prerequisite.status !== 'verified') blockers.push(`prerequisite-${prerequisite.status}`);
      need(benefit?.baseline === base.closestWork, 'proof baseline');
      const task = comparisonTask(benefit.task);
      const observed = benefit.result;
      let passed = false;
      if (observed !== null) {
        need(Number.isFinite(observed?.delta), 'benefit delta'); id(observed.evidence, 'benefit evidence');
        passed = task.operator === '>=' ? observed.delta >= task.threshold : observed.delta <= task.threshold;
      }
      proof = { ...task, baseline: benefit.baseline, result: observed === null ? null : { delta: observed.delta, evidence: observed.evidence },
        passWhen: { operator: task.operator, threshold: task.threshold }, failWhen: { operator: task.operator === '>=' ? '<' : '>', threshold: task.threshold },
        status: observed === null ? 'required-not-run' : passed ? 'declared-pass' : 'declared-fail' };
      if (!passed) blockers.push(observed === null ? 'benefit-proof-required' : 'benefit-below-target');
      const core = [...index(coreFunctions, 'core functions').values()].map(fn => {
        need(Number.isFinite(fn.minimum) && (fn.observed === null || Number.isFinite(fn.observed)), 'core performance');
        if (fn.observed !== null) id(fn.evidence, 'core function evidence');
        const status = fn.observed === null ? 'unknown' : fn.observed >= fn.minimum ? 'meets-minimum' : 'below-minimum';
        if (status !== 'meets-minimum') blockers.push(`core-function-${status}:${fn.id}`);
        return { id: fn.id, minimum: fn.minimum, observed: fn.observed, evidence: fn.observed === null ? null : fn.evidence, status };
      });
      need(core.length > 0, 'indispensable core functions');
      let route = null;
      if (recruitment !== null) {
        choice(recruitment.status, ['authorized', 'pending', 'denied'], 'route status');
        id(recruitment.evidence, 'route evidence'); text(recruitment.route, 'route'); text(recruitment.measure, 'route measure');
        need(Number.isSafeInteger(recruitment.target) && recruitment.target > 0, 'route target');
        const { status, evidence, route: name, measure, target } = recruitment;
        route = { status, evidence, route: name, measure, target };
      }
      if (route?.status !== 'authorized') blockers.push('no-authorized-recruitment-route');
      change = { prerequisite: { id: prerequisite.id, evidence: prerequisite.evidence, status: prerequisite.status }, core, route };
    }
    return { ...base, disposition: base.disposition === 'stop' ? 'stop' : blockers.length ? 'hold' : base.disposition,
      blockers, missingFields, proof, change, validation: row.prediction === undefined ? null : predictionDesign(row.prediction, missingFields) };
  });
}

function predictionDesign({ development, cohorts }, missingFields) {
  const ledger = index(cohorts, 'prediction cohorts');
  const dev = get(ledger, development, 'development cohort');
  const availability = ['confirmed', 'pending', 'unavailable'];
  for (const row of ledger.values()) {
    choice(row.availability, availability, 'cohort availability'); id(row.evidence, 'cohort evidence');
    choice(row.independence, ['development', 'confirmed', 'unknown', 'overlap'], 'cohort independence');
    need((row === dev) === (row.independence === 'development'), 'development role');
  }
  const externalCandidates = [...ledger.values()].filter(row => row !== dev).map(({ id, availability, independence, evidence }) => ({ id, availability, independence, evidence }));
  const external = externalCandidates.filter(row => row.availability === 'confirmed' && row.independence === 'confirmed');
  return { development, externalCandidates, eligibleExternalCohorts: external.map(row => row.id),
    design: dev.availability !== 'confirmed' ? 'validation-blocked' : external.length ? 'external-design-review' : 'internal-only',
    externalClaims: 'blocked-not-observed',
    missingData: [...(dev.availability === 'confirmed' ? [] : ['development-cohort']),
      ...(external.length ? [] : ['independent-external-cohort']), ...missingFields.map(row => row.id)] };
}

function reviewRegister({ constraints, resources, branches, fallback = null, relaxations = [], importFailure = null }) {
  const ruleIndex = index(constraints, 'constraints');
  const rules = [...ruleIndex.values()].map(row => {
    choice(row.kind, ['requirement', 'preference', 'limit'], 'constraint kind');
    choice(row.status, ['verified', 'unverified'], 'constraint status');
    id(row.source, 'constraint source'); text(row.statement, 'constraint statement');
    const scope = refs(row.scope, 'constraint scope'); need(scope.length > 0, 'constraint scope');
    const classification = row.kind === 'preference' ? 'preference' : row.status === 'unverified' ? 'assumption' : 'binding';
    let removal = null;
    if (classification === 'binding') {
      choice(row.removal?.mode, ['approval-only', 'fixed'], 'removal mode');
      id(row.removal.dependency, 'removal dependency'); date(row.removal.nextReview);
      const { mode, dependency, nextReview } = row.removal;
      removal = { mode, dependency, nextReview, status: 'not-cleared' };
    }
    return { id: row.id, classification, status: row.status, source: row.source, statement: row.statement, scope: [...scope], removal };
  });
  const resourceIndex = index(resources, 'resources');
  const resourceRows = [...resourceIndex.values()].map(row => {
    choice(row.availability, ['confirmed', 'pending', 'unavailable'], 'resource availability');
    id(row.evidence, 'resource evidence');
    const authorizedUses = refs(row.authorizedUses, 'declared authorized uses');
    need(row.availability === 'confirmed' || !authorizedUses.length, 'authorization on unconfirmed resource');
    return { id: row.id, availability: row.availability, evidence: row.evidence, authorizedUses: [...authorizedUses] };
  });
  const branchIndex = index(branches, 'branches');
  for (const rule of rules) for (const branch of rule.scope) get(branchIndex, branch, 'constraint branch');
  const decisions = [...branchIndex.values()].map(row => {
    id(row.use, 'branch use'); text(row.design, 'branch design'); text(row.claim, 'claim ceiling');
    const needed = refs(row.resources, 'needed resources').map(key => get(resourceIndex, key, 'branch resource'));
    need(needed.length > 0, 'needed resources');
    const binding = rules.filter(rule => rule.scope.includes(row.id) && rule.classification === 'binding');
    const assumptions = rules.filter(rule => rule.scope.includes(row.id) && rule.classification === 'assumption');
    const blockers = needed.flatMap(resource => resource.availability !== 'confirmed' ? [{ resource: resource.id,
      reason: resource.availability, evidence: resource.evidence }] : resource.authorizedUses.includes(row.use) ? [] :
      [{ resource: resource.id, reason: 'use-not-authorized', evidence: resource.evidence }]);
    const { id: branchId, use, design, claim } = row;
    return { id: branchId, use, design, claim, blockers, binding, assumptions, status: binding.length ? 'held' :
      blockers.some(item => item.reason === 'use-not-authorized') ? 'held' :
      blockers.some(item => item.reason === 'unavailable') ? 'dropped' : blockers.length ? 'deferred' :
      assumptions.length ? 'conditional' : 'eligible-for-review' };
  });
  const relaxationDecisions = list(relaxations, 'relaxations').map(({ rule, branch }) => {
    const item = rules.find(row => row.id === rule);
    need(item?.scope.includes(branch), 'relaxation scope');
    return { rule, branch, status: item.classification === 'binding' ? 'rejected' : 'review-only' };
  });
  let reduction = null;
  if (fallback !== null) {
    const from = decisions.find(row => row.id === fallback.from);
    const to = decisions.find(row => row.id === fallback.to);
    need(from && to && from.status !== 'eligible-for-review' && to.status === 'eligible-for-review' && from.use !== to.use, 'fallback scope');
    need(from.claim !== to.claim && from.design !== to.design, 'reduced design and claim');
    text(fallback.question, 'substitute question'); id(fallback.reviewer, 'reviewer');
    reduction = { from: from.id, to: to.id, kind: 'scoped-change', question: fallback.question, design: to.design,
      claimCeiling: to.claim, reviewer: fallback.reviewer, signOff: 'pending-not-approval' };
  }
  return { constraints: rules, resources: resourceRows, branches: decisions, relaxations: relaxationDecisions, reduction,
    diagnosis: importFailure === null ? null : diagnoseImport(importFailure) };
}

function diagnoseImport({ resource, permissionEvidence, expected, reported }) {
  id(resource, 'import resource'); id(permissionEvidence, 'permission evidence');
  choice(expected, ['json-list', 'json-record'], 'expected format');
  choice(reported, ['json-list', 'json-record', 'unknown'], 'reported format');
  // Never read or accept the failed import payload. Exercise the format check on owned, fixed fixtures only.
  const sample = reported === 'json-list' ? '[{"item":"paper-moon"}]' : '{"item":"paper-moon"}';
  const matches = value => expected === 'json-list' ? Array.isArray(value) : value !== null && typeof value === 'object' && !Array.isArray(value);
  return { resource, importStatus: 'blocked-no-permission', explanations: [
    { cause: 'missing-permission', status: 'declared-blocker', evidence: permissionEvidence },
    { cause: 'format-mismatch', status: 'hypothesis-not-checked-on-import', expected, reported },
  ], probe: { scope: 'fixed-synthetic-only', result: reported === 'unknown' ? 'not-run-no-format' :
    matches(JSON.parse(sample)) ? 'matches-expected' : 'mismatch-reproduced' } };
}

export function reviewTopicFeasibility({ revision, optionReview = null, shortlist = [], register = null }) {
  id(revision, 'revision');
  return { schema: 'topic-feasibility-review/v1', revision, authority: 'planning-only',
    optionReview: optionReview === null ? null : reviewOptions(optionReview), shortlist: reviewShortlist(shortlist),
    register: register === null ? null : reviewRegister(register) };
}
