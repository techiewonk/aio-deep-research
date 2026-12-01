import { planEvidence } from './check-evidence-tiers-and-concept-screening.mjs';

// Read-only evaluators for fictional planning declarations. An eligible plan is not authorization.
const need = (condition, label) => { if (!condition) throw new TypeError(`Invalid ${label}`); };
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const count = value => Number.isSafeInteger(value) && value >= 0;
const number = value => Number.isFinite(value);
const list = (value, label, max = 64) => {
  need(Array.isArray(value) && value.length <= max && Array.from(value).every(row => row !== undefined), label);
  return value;
};
const index = (rows, label) => {
  const out = new Map();
  for (const row of list(rows, label)) {
    need(id(row?.id) && !out.has(row.id), `${label} ID`);
    out.set(row.id, row);
  }
  return out;
};
const refs = (ids, catalog, label) => {
  list(ids, label);
  need(new Set(ids).size === ids.length && ids.every(key => catalog.has(key)), label);
  return [...ids];
};
const evidenceIndex = rows => {
  const result = index(rows, 'evidence');
  for (const row of result.values()) need(text(row.locator), 'evidence locator');
  return result;
};

export function makeReversalBrief({ revision, objectives, evidence, options, observations, resource }) {
  need(id(revision) && id(resource), 'brief revision or resource');
  const targets = index(objectives, 'objectives');
  for (const row of targets.values()) need(text(row.outcome), 'objective outcome');
  const record = evidenceIndex(evidence);
  const designs = index(options, 'options');
  const findings = index(observations, 'observations');
  const usedChecks = new Set();
  const branches = [], rejected = [];
  for (const option of designs.values()) {
    if (!targets.has(option.objective)) {
      rejected.push({ id: option.id, reason: 'unlinked-objective' });
      continue;
    }
    const { id: optionId, objective, bottleneck, impact, cost, weakest, check } = option;
    need(text(bottleneck) && number(impact) && impact >= 0 && number(cost) && cost >= 0, 'bottleneck, impact or cost');
    const anchors = refs(option.evidence, record, 'impact evidence');
    need(anchors.length > 0, 'impact evidence');
    need(id(weakest?.id) && text(weakest.statement) && ['assumption', 'observed'].includes(weakest.basis), 'weakest premise');
    const premiseEvidence = refs(weakest.evidence, record, 'premise evidence');
    need(weakest.basis !== 'observed' || premiseEvidence.length > 0, 'observed premise evidence');
    need(id(check?.id) && !usedChecks.has(check.id) && check.premise === weakest.id && text(check.metric) &&
      number(check.minimum) && text(check.protocol), 'reversal check');
    usedChecks.add(check.id);
    const observation = findings.get(check.id);
    if (observation) need(number(observation.value) && record.has(observation.evidence), 'check observation');
    const status = observation ? (observation.value < check.minimum ? 'falsified' : 'supported') : 'conditional';
    branches.push({ id: optionId, objective, bottleneck, impact, cost, evidence: anchors,
      weakest: { ...weakest, evidence: premiseEvidence }, reversal: { ...check, condition: 'below-minimum',
        observation: observation ? { value: observation.value, evidence: observation.evidence } : null }, status });
  }
  need([...findings.keys()].every(key => usedChecks.has(key)), 'observation without a linked check');
  branches.sort((a, b) => b.impact - a.impact || a.cost - b.cost);
  const chosen = branches.find(row => row.status !== 'falsified');
  const fallback = chosen && branches.filter(row => row.objective === chosen.objective && row.cost < chosen.cost && row.status !== 'falsified')
    .sort((a, b) => a.cost - b.cost || b.impact - a.impact)[0];
  return { schemaVersion: 1, revision, objectives: [...targets.values()].map(({ id, outcome }) => ({ id, outcome })),
    branches, rejected, allocation: chosen ? { resource, to: chosen.id,
      use: chosen.status === 'conditional' ? 'test-only' : 'planned-work', check: chosen.reversal.id } : null,
    firmRecommendation: chosen?.status === 'supported' ? chosen.id : null,
    provisionalFallback: fallback ? { id: fallback.id, use: 'exploratory-only' } : null };
}

const clinicalTiers = ['lab-usability', 'human-usability', 'derivation', 'independent-validation', 'effectiveness', 'administration-burden', 'workflow-fit'];
export function assessReadiness({ use, kind, evidence }) {
  need(text(use) && ['questionnaire', 'assistive-device'].includes(kind), 'intended use or record kind');
  const observations = evidenceIndex(evidence);
  for (const row of observations.values()) need(clinicalTiers.includes(row.tier) && text(row.use) && text(row.finding), 'readiness evidence');
  const tiers = clinicalTiers.map(tier => ({ tier, evidence: [...observations.values()].filter(row => row.use === use && row.tier === tier)
    .map(({ id, locator, finding }) => ({ id, locator, finding })) }));
  const required = [...(kind === 'assistive-device' ? ['human-usability'] : ['derivation']),
    'independent-validation', 'effectiveness', 'administration-burden', 'workflow-fit'];
  const missing = required.filter(tier => !tiers.find(row => row.tier === tier).evidence.length);
  return { use, tiers, missing, status: missing.length ? 'exploratory' : 'eligible-for-review', clinicalRecommendation: null };
}

export function reviewDesignFit({ submitter, reviewer, requiredFields, candidates }) {
  need(id(submitter) && id(reviewer) && reviewer !== submitter, 'separate reviewer');
  list(requiredFields, 'required fields');
  need(requiredFields.length && new Set(requiredFields).size === requiredFields.length && requiredFields.every(id), 'required fields');
  const rows = [...index(candidates, 'datasets').values()].map(row => {
    need(number(row.coverage) && row.coverage >= 0 && row.coverage <= 1 && text(row.locator), 'dataset coverage and locator');
    need(list(row.fields, 'data fields').every(id), 'data fields');
    const missing = requiredFields.filter(field => !row.fields.includes(field));
    return { id: row.id, coverage: row.coverage, locator: row.locator, missing,
      rationale: missing.length ? 'missing-required-fields' : 'meets-design-fields' };
  }).sort((a, b) => b.coverage - a.coverage);
  const eligible = rows.filter(row => !row.missing.length).map((row, i) => ({ ...row, rank: i + 1 }));
  const rejected = rows.filter(row => row.missing.length);
  return { reviewer, initialLead: rows[0]?.id ?? null, eligible, rejected,
    primary: eligible[0]?.id ?? null, fallback: (rows[0]?.missing.length ? eligible[0] : eligible[1])?.id ?? null };
}

export function compareScenarioWorlds({ axes, options, cases }) {
  need(Array.isArray(axes) && axes.length === 2, 'two uncertainty axes');
  const levels = [...index(axes, 'axes').values()].map(row => {
    need(list(row.levels, 'levels', 2).length === 2 && row.levels.every(id) && new Set(row.levels).size === 2, 'binary uncertainty');
    return row.levels;
  });
  const optionIds = [...index(options, 'options').keys()];
  need(optionIds.length >= 2, 'competing options');
  const declared = new Map();
  const keyOf = values => JSON.stringify(values);
  for (const row of list(cases, 'cases', 4)) {
    need(Array.isArray(row.levels) && row.levels.length === 2 && levels.every((axis, i) => axis.includes(row.levels[i])), 'scenario combination');
    const key = keyOf(row.levels);
    need(!declared.has(key), 'duplicate scenario');
    declared.set(key, row);
  }
  const admissible = [], excluded = [];
  for (const a of levels[0]) for (const b of levels[1]) {
    const combination = [a, b];
    const row = declared.get(keyOf(combination));
    need(row && typeof row.consistent === 'boolean', 'missing scenario judgment');
    if (!row.consistent) {
      need(text(row.rationale), 'exclusion rationale');
      excluded.push({ combination, rationale: row.rationale });
      continue;
    }
    need(text(row.indicator) && text(row.rationale), 'scenario indicator or rationale');
    const scores = index(row.scores, 'scenario scores');
    need(scores.size === optionIds.length && optionIds.every(key => number(scores.get(key)?.score)), 'scores for all options');
    const ranked = optionIds.map(key => ({ id: key, score: scores.get(key).score })).sort((x, y) => y.score - x.score);
    const leaders = ranked.filter(x => x.score === ranked[0].score).map(x => x.id);
    admissible.push({ combination, rationale: row.rationale, indicator: { measure: row.indicator, status: 'proposed' }, ranked, leaders });
  }
  const reversals = [];
  for (let i = 0; i < admissible.length; i++) for (let j = i + 1; j < admissible.length; j++) {
    const a = admissible[i], b = admissible[j];
    if (a.leaders.length === 1 && b.leaders.length === 1 && a.leaders[0] !== b.leaders[0]) {
      reversals.push({ from: a.combination, to: b.combination, preferred: [a.leaders[0], b.leaders[0]] });
    }
  }
  return { axes: axes.map(row => row.id), admissible, excluded, reversals };
}

export function triageFailure({ missed, evidence, hypotheses }) {
  need(text(missed), 'assumed missed completion');
  const catalog = evidenceIndex(evidence);
  const rows = [...index(hypotheses, 'hypotheses').values()].map(row => {
    const anchors = refs(row.evidence, catalog, 'hypothesis evidence');
    need(text(row.mechanism) && count(row.delayDays) && text(row.impactBasis), 'hypothesis impact');
    need(list(row.path, 'downstream path').length >= 2 && row.path.every(text), 'downstream path');
    need(text(row.check?.action) && text(row.check.signal) && text(row.check.before) && text(row.check.undo), 'early reversible check');
    return { id: row.id, mechanism: row.mechanism, evidence: anchors,
      confidence: anchors.length ? 'documented-risk-signal' : 'unsupported', impact: { delayDays: row.delayDays, basis: row.impactBasis },
      path: [...row.path], earlyCheck: { ...row.check }, status: 'prospective-hypothesis' };
  });
  const confidenceOrder = [...rows].sort((a, b) => Number(b.evidence.length > 0) - Number(a.evidence.length > 0));
  return { assumedFailure: missed, hypotheses: rows,
    byConfidence: confidenceOrder.map(row => row.id),
    byImpact: [...rows].sort((a, b) => b.impact.delayDays - a.impact.delayDays).map(row => row.id),
    firstCheck: [...confidenceOrder].sort((a, b) => Number(b.evidence.length > 0) - Number(a.evidence.length > 0) ||
      b.impact.delayDays - a.impact.delayDays)[0]?.id ?? null };
}

export function reconcileReconnaissance({ records, scopes, exports, readCap }) {
  need(count(readCap), 'reading cap');
  const catalog = index(records, 'canonical records');
  const angles = index(scopes, 'scopes');
  const sources = index(exports, 'dated exports');
  need(angles.size >= 2, 'competing scopes');
  const known = new Set();
  const perScope = new Map([...angles.keys()].map(key => [key, new Set()]));
  const sourceCounts = [...sources.values()].map(row => {
    need(angles.has(row.scope) && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && count(row.reported) && typeof row.complete === 'boolean', 'dated export');
    const rows = list(row.records, 'export rows');
    need(rows.every(key => catalog.has(key)) && row.reported >= rows.length && (!row.complete || row.reported === rows.length), 'export count reconciliation');
    const unique = new Set(rows);
    for (const key of unique) { known.add(key); perScope.get(row.scope).add(key); }
    return { id: row.id, scope: row.scope, date: row.date, reported: row.reported, imported: rows.length,
      knownUnique: unique.size, duplicates: rows.length - unique.size, notImported: row.reported - rows.length,
      countBasis: row.complete ? 'complete-export' : 'lower-bound' };
  });
  const comparisons = [...angles.values()].map(angle => {
    need(text(angle.angle), 'scope angle');
    const listed = [...perScope.get(angle.id)].map(key => {
      const row = catalog.get(key);
      const rating = row.screen?.[angle.id];
      need(['include', 'unclear', 'exclude'].includes(rating) && count(row.priority), 'screening declaration');
      return { id: key, rating, priority: row.priority };
    });
    const include = listed.filter(row => row.rating === 'include').length;
    const unclear = listed.filter(row => row.rating === 'unclear').length;
    const logs = sourceCounts.filter(row => row.scope === angle.id);
    need(logs.length, 'scope without a search export');
    return { id: angle.id, angle: angle.angle, knownUnique: listed.length, include, unclear,
      countBasis: logs.some(row => row.countBasis === 'lower-bound') ? 'lower-bound' : 'complete-exports',
      fitsReadCap: include + unclear <= readCap, listed };
  }).sort((a, b) => Number(b.fitsReadCap) - Number(a.fitsReadCap) ||
    Number(b.include > 0) - Number(a.include > 0) || Number(a.countBasis === 'lower-bound') - Number(b.countBasis === 'lower-bound') ||
    b.include - a.include || a.unclear - b.unclear);
  const selected = comparisons.find(row => row.include || row.unclear);
  const queue = (selected?.listed ?? []).filter(row => row.rating !== 'exclude')
    .sort((a, b) => b.priority - a.priority || Number(b.rating === 'unclear') - Number(a.rating === 'unclear'));
  const imported = sourceCounts.reduce((sum, row) => sum + row.imported, 0);
  return { sourceCounts, imported, knownUnique: known.size, duplicates: imported - known.size,
    comparisons: comparisons.map(({ listed, ...row }) => row), selectedScope: selected?.id ?? null,
    status: 'provisional-reconnaissance', scopeApproved: false, readCap,
    readNext: queue.slice(0, readCap), deferred: queue.slice(readCap) };
}

export function planEffortTiers(dossier) {
  const reviewed = planEvidence(dossier);
  const exploratory = reviewed.outputs.map(row => ({ ...row }));
  const gates = {
    integration: reviewed.integration.map(row => ({ id: row.layer, status: row.status })),
    validation: reviewed.validation.map(row => ({ id: row.cohort, status: row.milestone })),
  };
  const tiers = [['minimum-exploratory', []], ['extension', ['integration']], ['validation', ['validation']],
    ['combined', ['integration', 'validation']]].map(([id, requirements]) => {
    const planned = requirements.flatMap(kind => gates[kind].filter(row => row.status === 'eligible-for-review')
      .map(row => ({ id: row.id, kind, label: 'proposed-not-performed' })));
    const withheld = requirements.flatMap(kind => gates[kind].filter(row => row.status !== 'eligible-for-review')
      .map(row => ({ id: row.id, kind, status: row.status })));
    return { id, exploratory, planned, withheld };
  });
  return { revision: reviewed.revision, tiers, preferred: exploratory.length ? 'minimum-exploratory' : null,
    scope: reviewed.scope, validation: reviewed.validation, integration: reviewed.integration };
}

export function assessPilotFit({ coverage, observations, priorities, proposals }) {
  if (coverage !== null) need(count(coverage?.observed) && count(coverage.eligible) && coverage.eligible > 0 &&
    coverage.observed <= coverage.eligible, 'coverage denominator');
  const ledger = evidenceIndex(observations);
  for (const row of ledger.values()) {
    need(id(row.actor) && text(row.finding) && ['workaround', 'preference', 'complaint', 'emotional-outcome'].includes(row.kind), 'need observation');
    if (row.kind === 'workaround') need(id(row.bearer) && text(row.task) && text(row.burden), 'transferred burden');
    if (row.kind === 'preference') need(id(row.issue) && text(row.choice), 'competing preference');
  }
  const goals = index(priorities, 'priorities');
  for (const row of goals.values()) need(id(row.actor) && text(row.need), 'actor priority');
  const tests = new Set();
  const actions = [...index(proposals, 'proposals').values()].map(row => {
    need(goals.has(row.priority) && text(row.change) && text(row.barrier), 'proposal priority or barrier');
    const anchors = refs(row.evidence, ledger, 'proposal evidence');
    need(anchors.length > 0 && anchors.some(key => ledger.get(key).actor === goals.get(row.priority).actor ||
      ledger.get(key).bearer === goals.get(row.priority).actor), 'evidence linked to affected actor');
    const { check } = row;
    need(id(check?.id) && !tests.has(check.id) && check.actor === goals.get(row.priority).actor && text(check.behavior) &&
      text(check.measure) && number(check.passMinimum) && text(check.setup) && text(check.discriminator), 'behavioral access check');
    tests.add(check.id);
    const observed = check.observed ?? null;
    if (observed !== null) need(number(observed.value) && text(observed.locator), 'behavioral test observation');
    const access = observed === null ? 'test-required' : observed.value >= check.passMinimum ? 'supported' : 'barrier-remains';
    const emotional = row.emotionalBenefit ?? null;
    if (emotional !== null) need(text(emotional), 'emotional benefit');
    return { id: row.id, priority: row.priority, change: row.change, barrier: row.barrier, evidence: anchors,
      check: { ...check, observed }, access, emotionalBenefit: emotional === null ? null : { claim: emotional, status: 'tentative' } };
  });
  const unmet = [...goals.values()].filter(goal => !actions.some(row => row.priority === goal.id && row.access === 'supported'))
    .map(({ id, actor, need }) => ({ id, actor, need }));
  const preferenceGroups = new Map();
  for (const row of ledger.values()) if (row.kind === 'preference') {
    const group = preferenceGroups.get(row.issue) ?? [];
    group.push({ actor: row.actor, choice: row.choice, evidence: row.id });
    preferenceGroups.set(row.issue, group);
  }
  const conflicts = [...preferenceGroups].filter(([, group]) => new Set(group.map(row => row.choice)).size > 1)
    .map(([issue, positions]) => ({ issue, positions }));
  return { coverage: coverage === null ? { status: 'unknown' } : { status: 'declared', ...coverage }, actions, unmet, conflicts,
    burdens: [...ledger.values()].filter(row => row.kind === 'workaround').map(({ id, actor, bearer, task, burden }) =>
      ({ evidence: id, actor, bearer, task, burden, transferred: actor !== bearer })),
    complaints: [...ledger.values()].filter(row => row.kind === 'complaint').map(({ id, actor, finding }) =>
      ({ evidence: id, actor, finding, status: 'unconfirmed-report' })),
    inference: 'local-only', status: coverage && coverage.observed > 0 && actions.length && actions.every(row => row.access === 'supported') && !unmet.length
      ? 'eligible-for-pilot-review' : 'exploratory' };
}
