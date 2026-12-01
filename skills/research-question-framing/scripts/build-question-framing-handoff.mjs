import { goalCoverage } from './check-boundary-worksheet-and-goal-coverage.mjs';

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
const text = value => typeof value === 'string' && value.trim().length > 0;
const hasText = (...values) => values.every(text);

function evidenceIndex(sources) {
  const entries = new Map();
  for (const source of sources) {
    const { id, revision, locator, excerpt } = source;
    requireThat(hasText(id, revision, locator, excerpt) && !entries.has(id), 'Invalid or duplicate evidence record');
    entries.set(id, { id, revision, locator, excerpt });
  }
  return id => {
    requireThat(entries.has(id), `Unresolved evidence: ${id}`);
    return entries.get(id);
  };
}

function finding(row, cite) {
  requireThat(row && ['direct', 'inference', 'unknown'].includes(row.status), 'Invalid evidence status');
  if (row.status === 'unknown') {
    requireThat(text(row.reason) && row.value == null, 'Unknown must explain the gap without a populated value');
    return { status: 'unknown', reason: row.reason, ...(row.source ? { citation: cite(row.source) } : {}) };
  }
  requireThat(text(row.value) && (row.status !== 'inference' || text(row.bridge)), 'Missing value or inference bridge');
  return { status: row.status, value: row.value, citation: cite(row.source),
    ...(row.status === 'inference' ? { bridge: row.bridge } : {}) };
}

function proposedProbe(row, mechanism, revision) {
  if (!row || row.mechanism !== mechanism || row.revision !== revision) return null;
  const { contrast, measure, controls, rival, expected, rivalExpected, ruleOut, inconclusive } = row;
  requireThat(hasText(contrast, measure, controls, rival, expected, rivalExpected, ruleOut, inconclusive) &&
    expected.trim() !== rivalExpected.trim(), 'Probe needs a controlled contrast, distinct predictions and decision rules');
  return { revision, mechanism, contrast, measure, controls, rival, expected, rivalExpected, ruleOut, inconclusive,
    status: 'proposed-only' };
}

function evidenceBrief({ previous, current, confirmation, assessments, comparison, transfer, probe, search }, cite) {
  requireThat(hasText(previous.revision, previous.scope, previous.mechanism, current.revision, current.scope, current.mechanism) &&
    previous.revision !== current.revision, 'Distinct frames with explicit scope and mechanism required');
  const mechanismChanged = previous.mechanism !== current.mechanism;
  const scopeChanged = previous.scope !== current.scope;
  const matches = (row, frame) => row.revision === frame.revision && row.scope === frame.scope && row.mechanism === frame.mechanism;
  requireThat((matches(confirmation, previous) || matches(confirmation, current)) && hasText(confirmation.by, confirmation.turn),
    'Confirmation must identify the exact frame, researcher and turn');
  const history = assessments.map(row => {
    requireThat((matches(row, previous) || matches(row, current)) && hasText(row.overlap, row.limit, row.rejectionRisk),
      'Closest-work assessment needs an overlap, evidence limit and rejection risk at a known frame');
    return { ...row, citation: cite(row.source), status: matches(row, current) ? 'current' : 'stale-for-current' };
  });
  const closestWork = history.filter(row => row.status === 'current');
  const nextProbe = proposedProbe(probe, current.mechanism, current.revision);
  const comparisonFinding = finding(comparison, cite);
  const transferFinding = finding(transfer, cite);
  const pending = [
    ...(!matches(confirmation, current) ? ['confirm-current-frame'] : []),
    ...(!closestWork.length ? ['refresh-closest-work'] : []),
    ...(!nextProbe ? ['specify-discriminating-probe'] : ['observe-probe-result']),
  ];
  return { previous, current, mechanismChanged, scopeChanged,
    confirmation: { ...confirmation, citation: cite(confirmation.source), status: matches(confirmation, current) ? 'current' : 'prior-only' },
    closestWork, history, comparison: comparisonFinding, transfer: transferFinding, nextProbe, pending, search,
    novelty: 'not-established', transferReadiness: 'provisional' };
}

function objectiveMap({ id, unit, desired, agreement, features }) {
  const dimensions = ['speed', 'throughput', 'agreement'];
  requireThat(hasText(id, unit) && desired.length === 2 &&
    desired.some(row => row.dimension === 'speed' && row.direction === 'decrease') &&
    desired.some(row => row.dimension === 'throughput' && row.direction === 'increase') &&
    agreement.floor >= 0 && agreement.floor <= 1 && Number.isFinite(agreement.floor) &&
    typeof agreement.noDegradation === 'boolean', 'Expected separate speed, throughput and fixed agreement criteria');
  const checks = [...desired, { ...agreement, dimension: 'agreement' }].map(({ id: check, dimension, measure, direction, floor, noDegradation }) => {
    requireThat(hasText(check, measure) && check !== 'agreement-guardrail' && check !== id, 'Invalid objective check');
    return { id: check, parent: id, dimension, measure, ...(dimension === 'agreement' ? { floor, noDegradation } : { direction }) };
  });
  const coverage = goalCoverage({ id, dimensions,
    allOf: [...checks.slice(0, 2).map(row => row.id), 'agreement-guardrail'],
    choice: { id: 'agreement-guardrail', anyOf: [checks[2].id] },
    leaves: checks.map(row => ({ ...row, kind: 'objective-check', unit, outcome: row.measure })), resources: {}, precedence: [] });
  const [speed, throughput] = ['speed', 'throughput'].map(dimension => checks.find(row => row.dimension === dimension));
  return { id, unit, objective: `Decrease ${speed.measure} and increase ${throughput.measure} for ${unit}, with ${agreement.measure} at or above ${agreement.floor}${agreement.noDegradation ? ' and no lower than baseline' : ''}.`,
    checks, edges: coverage.edges, requiresAll: checks.map(row => row.id),
    features: features.map(({ id: feature, links }) => {
      requireThat(text(feature), 'Feature needs an identifier');
      const supportedLinks = links.filter(row => checks.some(check => check.id === row.check) && text(row.why));
      return { id: feature, supportedLinks, unmatchedLinks: links.filter(row => !supportedLinks.includes(row)),
        status: supportedLinks.length ? 'proposed-link' : 'unrelated-to-objective' };
    }) };
}

const frameworks = new Map(Object.entries({
  causal: { slots: ['exposure', 'comparator', 'timing', 'outcome', 'identification'], claim: 'effect only under supported identification' },
  descriptive: { slots: ['measure', 'denominator', 'coverage', 'window'], claim: 'describe observed records, not effects' },
  interpretive: { slots: ['phenomenon', 'context', 'accounts', 'interpretation'], claim: 'interpret observed accounts, not prevalence or effects' },
  exploratory: { slots: ['signal', 'measure'], claim: 'explore observable signals, not validated constructs or effects' },
}));

function optionRecord({ aim, options, wording }, cite) {
  requireThat(text(aim) && options.length >= 2 && new Set(options.map(row => row.id)).size === options.length,
    'At least two distinct formulations of the same aim required');
  const ranked = options.map(row => {
    const schema = frameworks.get(row.kind);
    requireThat(schema && hasText(row.id, row.question, row.schemaWhy, row.design, row.reopen), 'Incomplete option or unknown framework');
    const slots = Object.fromEntries(['population', ...schema.slots].map(key => [key, finding(row.slots[key], cite)]));
    const criteria = Object.fromEntries(['contribution', 'policyStakes', 'dataAccess', 'scopeLimits'].map(key => [key, finding(row.criteria[key], cite)]));
    const gaps = [...Object.entries(slots), ['dataAccess', criteria.dataAccess], ['scopeLimits', criteria.scopeLimits]]
      .filter(([, value]) => value.status !== 'direct').map(([key]) => key);
    const ready = gaps.length === 0;
    return { id: row.id, question: row.question, kind: row.kind, schemaWhy: row.schemaWhy, slots, criteria, gaps,
      readiness: ready ? 'ready-for-bounded-design-review' : 'pending-with-current-evidence',
      allowedClaim: ready ? schema.claim : 'no proposed result claim while required evidence is missing',
      claimLimit: schema.claim, design: row.design, reopen: ready ? null : row.reopen };
  }).sort((a, b) => Number(b.gaps.length === 0) - Number(a.gaps.length === 0) ||
    Number(b.criteria.contribution.status === 'direct') - Number(a.criteria.contribution.status === 'direct') || a.gaps.length - b.gaps.length)
    .map((row, i) => ({ ...row, rank: i + 1 }));
  const choice = ranked.find(row => !row.gaps.length);
  return { aim, ranked, selection: choice ? { id: choice.id, design: choice.design, allowedClaim: choice.allowedClaim,
    rationale: 'Required slots, access and scope limits are documented for the recorded design' } : null,
    wording: wording ? repairWording(wording, cite) : null };
}

function repairWording({ question, population, source, edits }, cite) {
  const citation = cite(source);
  const populationStart = question.indexOf(population);
  requireThat(text(population) && populationStart >= 0 && citation.excerpt.includes(question), 'Missing draft or population anchor');
  const spans = edits.map(({ phrase, criterion, reason, replacement }) => {
    requireThat(hasText(phrase, criterion, reason) && typeof replacement === 'string' && phrase !== replacement, 'Invalid wording edit');
    const start = question.indexOf(phrase);
    const end = start + phrase.length;
    requireThat(start >= 0 && question.indexOf(phrase, start + 1) < 0 &&
      (end <= populationStart || start >= populationStart + population.length), 'Edit must be uniquely anchored outside the population');
    return { phrase, criterion, reason, replacement, start, end };
  }).sort((a, b) => a.start - b.start);
  let cursor = 0;
  let revision = '';
  for (const span of spans) {
    requireThat(span.start >= cursor, 'Wording edits overlap');
    revision += question.slice(cursor, span.start) + span.replacement;
    cursor = span.end;
  }
  return { question, population, citation, spans, revision: revision + question.slice(cursor) };
}

function threshold(row, observed, cite) {
  const { metric, atLeast, action, source } = row;
  requireThat(hasText(metric, action) && Number.isFinite(atLeast), 'Invalid review threshold');
  const value = Object.hasOwn(observed, metric) && Number.isFinite(observed[metric]) ? observed[metric] : null;
  return { metric, atLeast, action, citation: cite(source), value,
    status: value === null ? 'unobserved' : value >= atLeast ? 'reached' : 'below' };
}

function stakeholderMap({ roles, conflicts, dynamics, poles, revisit, observed = {} }, cite) {
  requireThat(new Set(roles.map(row => row.id)).size === roles.length && poles.length === 2 && poles[0].id !== poles[1].id,
    'Expected unique roles and two distinct poles');
  const outcomes = roles.map(({ id, task, outcome, request, dimensions }) => ({ id, task: finding(task, cite), outcome: finding(outcome, cite),
    featureRequest: request ? finding(request, cite) : null,
    salience: Object.fromEntries(['power', 'legitimacy', 'urgency', 'dependency'].map(key => [key, finding(dimensions[key], cite)])) }));
  const tradeoffs = poles.map(row => ({ id: row.id, benefit: finding(row.benefit, cite), harm: finding(row.harm, cite),
    warning: threshold(row.warning, observed, cite) }));
  const stopReview = threshold(revisit, observed, cite);
  return { outcomes, conflicts: conflicts.map(({ dimension, positions }) => {
    requireThat(text(dimension) && new Set(positions.map(row => row.role)).size >= 2 &&
      positions.every(row => roles.some(role => role.id === row.role)), 'Conflict needs two known stakeholder positions');
    return { dimension, status: 'unresolved', positions: positions.map(row => ({ role: row.role, ...finding(row, cite) })) };
  }), dynamics: Object.fromEntries(Object.entries(dynamics).map(([key, row]) => {
    requireThat(['changing', 'stable', 'unknown'].includes(row.state) && (row.state === 'unknown') === (row.status === 'unknown'),
      'Distinguish documented dynamics from unknown');
    return [key, { state: row.state, ...finding(row, cite) }];
  })), tradeoffs, stopReview, practiceReview: tradeoffs.filter(row => row.warning.status === 'reached').map(row => row.warning.action) };
}

function reframing({ original, alternatives, disagreement }, cite) {
  requireThat(hasText(original.revision, original.wording, original.population, original.construct) &&
    alternatives.length >= 2 && new Set(alternatives.map(row => row.id)).size === alternatives.length, 'Need an original frame and distinct alternatives');
  return { original: { ...original, citation: cite(original.source) },
    disagreement: { status: 'unresolved', positions: disagreement.map(row => finding(row, cite)) },
    alternatives: alternatives.map(row => {
      requireThat(row.population === original.population && hasText(row.id, row.wording, row.construct, row.changedAssumption,
        row.observationBoundary, row.scopeEffect, row.mechanism), 'Reframe needs a preserved population and explicit changes');
      const premises = row.premises.map(premise => {
        requireThat(text(premise.role), 'Premise needs a mechanism role');
        return { role: premise.role, ...finding(premise, cite) };
      });
      requireThat(premises.length && (!row.borrowed || hasText(row.violatedAssumption, row.unsupportedBridge)),
        'Borrowed mechanism needs cited premises, a violated assumption and an unsupported bridge');
      const nextProbe = proposedProbe(row.probe, row.mechanism, row.id);
      return { id: row.id, fromRevision: original.revision, population: original.population, wording: row.wording,
        constructChange: { from: original.construct, to: row.construct }, changedAssumption: row.changedAssumption,
        observationBoundary: row.observationBoundary, scopeEffect: row.scopeEffect, mechanism: row.mechanism,
        premises, ...(row.borrowed ? { transfer: 'untested', violatedAssumption: row.violatedAssumption } : {}),
        unsupportedBridge: row.unsupportedBridge ?? null, nextProbe,
        readiness: nextProbe && !row.borrowed ? 'candidate-for-probe-review' : 'provisional' };
    }) };
}

// Pure, local framing handoff; omit sections that are not part of the current decision.
export function planQuestionFraming(input) {
  const cite = evidenceIndex(input.sources ?? []);
  return {
    ...(input.brief ? { brief: evidenceBrief(input.brief, cite) } : {}),
    ...(input.objective ? { objective: objectiveMap(input.objective) } : {}),
    ...(input.options ? { options: optionRecord(input.options, cite) } : {}),
    ...(input.stakeholders ? { stakeholders: stakeholderMap(input.stakeholders, cite) } : {}),
    ...(input.reframing ? { reframing: reframing(input.reframing, cite) } : {}),
  };
}
