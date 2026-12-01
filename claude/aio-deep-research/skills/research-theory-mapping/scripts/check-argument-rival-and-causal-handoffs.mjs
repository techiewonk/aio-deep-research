// Offline transformations for reviewed, synthetic theory-mapping records.
const text = value => typeof value === 'string' && value.trim().length > 0;

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}

function index(rows) {
  const result = new Map();
  for (const row of rows) {
    requireThat(text(row.id) && !result.has(row.id), 'Expected unique record IDs');
    result.set(row.id, row);
  }
  return result;
}

function span(source, quote) {
  requireThat(text(source.id) && text(source.revision) && text(source.text) && text(quote), 'Expected source and quote');
  const start = source.text.indexOf(quote);
  requireThat(start >= 0 && source.text.indexOf(quote, start + 1) < 0, 'Expected a unique exact quote');
  return { sourceId: source.id, revision: source.revision, start, end: start + quote.length, quote };
}

const roles = new Map([
  ['supports', ['premise', 'conclusion']], ['rebuts', ['rebuttal', 'conclusion']],
  ['objects', ['objection', 'premise']], ['contradicts', ['objection', 'objection']],
]);

export function argumentGraph({ source, nodes, links, issues }) {
  const anchored = nodes.map(({ quote, ...node }) => {
    requireThat(text(node.strength) && text(node.rationale), 'Expected strength and rationale');
    return { ...node, span: span(source, quote) };
  });
  const byId = index(anchored);
  return {
    nodes: anchored,
    links: links.map(({ from, to, type }) => {
      const a = byId.get(from), b = byId.get(to), pair = roles.get(type);
      requireThat(a && b && a !== b && pair && a.role === pair[0] && b.role === pair[1], 'Invalid typed argument link');
      return { from, to, type, spans: [a.span, b.span] };
    }),
    issues: issues.map(({ type, nodes: ids, missing }) => {
      requireThat(['inference', 'contradiction'].includes(type) && ids.length >= 2 &&
        ids.every(id => byId.has(id)) && text(missing), 'Expected a grounded open issue');
      return { type, nodes: [...ids], missing, status: 'unresolved' };
    }),
  };
}

const probability = value => Number.isFinite(value) && value >= 0 && value <= 1;

export function thresholdTradeoff({ rows, settings, requirements: { min, max }, check }) {
  requireThat(settings.length === 2 && settings.every(probability) && settings[0] < settings[1] &&
    probability(min) && probability(max) && text(check), 'Expected ordered settings, threshold bounds and a proposed check');
  requireThat(rows.every(row => probability(row.score) && typeof row.positive === 'boolean') &&
    rows.some(row => row.positive) && rows.some(row => !row.positive), 'Expected labeled positive and negative rows');
  const comparisons = settings.map(threshold => ({
    threshold,
    falseAlerts: rows.filter(row => !row.positive && row.score >= threshold).length,
    missedPositives: rows.filter(row => row.positive && row.score < threshold).length,
  }));
  const [low, high] = comparisons;
  const coupled = high.falseAlerts < low.falseAlerts && high.missedPositives > low.missedPositives;
  return {
    comparisons,
    settingsDisposition: coupled ? 'competing-settings' : 'no-observed-tradeoff',
    coupledHarm: coupled ? { metric: 'missedPositives', increase: high.missedPositives - low.missedPositives } : null,
    requirements: { min, max, disposition: min > max ? 'internally-conflicting' : 'compatible-bounds' },
    disconfirmingCheck: { description: check, status: 'proposed-not-observed' },
  };
}

export function rivalCoverage({ scope, space, variants, observed }) {
  requireThat(text(scope) && space.every(text) && new Set(space).size === space.length, 'Expected a scoped explanation space');
  const declared = space.includes('null') ? space : [...space, 'null'];
  index(variants);
  requireThat(variants.every(v => declared.includes(v.mechanism) && text(v.wording) &&
    ['available', 'inaccessible'].includes(v.access) && (v.prediction === null || text(v.prediction))), 'Invalid rival variant');
  const mechanisms = declared.map(id => {
    const members = variants.filter(v => v.mechanism === id);
    if (!members.length) return {
      id, coverage: id === 'null' ? 'default-null' : 'unrepresented', status: 'untested', prediction: null, variants: [],
    };
    const { access, prediction } = members[0];
    requireThat(members.every(v => v.access === access && v.prediction === prediction), 'Variants disagree; review the mechanism grouping');
    return {
      id, coverage: access === 'inaccessible' ? 'inaccessible' : 'represented',
      status: 'untested', prediction, variants: members.map(v => ({ id: v.id, wording: v.wording })),
    };
  });
  const indistinguishable = [];
  for (const [i, a] of mechanisms.entries()) {
    if (a.prediction === null) continue;
    for (const b of mechanisms.slice(i + 1)) {
      if (a.prediction === b.prediction) indistinguishable.push({ rivals: [a.id, b.id], prediction: a.prediction });
    }
  }
  let observation = null;
  if (observed != null) {
    requireThat(text(observed.predictionCode), 'Expected a coded synthetic observation');
    observation = {
      code: observed.predictionCode,
      span: span(observed.source, observed.quote),
      classification: indistinguishable.some(pair => pair.prediction === observed.predictionCode)
        ? 'non-discriminating' : 'no-shared-match',
    };
  }
  return { scope, mechanisms, indistinguishable, observation };
}

const andCases = { '00': false, '10': false, '01': false, '11': true };

function assessToyAnd(inputs, cases) {
  requireThat(Array.isArray(inputs) && inputs.length === 2 && inputs.every(text) &&
    new Set(inputs).size === 2, 'Expected two distinct joint inputs');
  requireThat(Object.entries(cases).every(([key, value]) => Object.hasOwn(andCases, key) &&
    typeof value === 'boolean'), 'Expected boolean toy cases keyed by two bits');
  const rows = Object.entries(andCases).map(([state, expected]) => ({
    state, expected, result: Object.hasOwn(cases, state) ? cases[state] : null,
  }));
  const disposition = rows.some(row => row.result !== null && row.result !== row.expected) ? 'does-not-match-AND'
    : rows.some(row => row.result === null) ? 'unresolved' : 'matches-AND-in-toy-cases';
  return { inputs: [...inputs], rows, disposition };
}

export function causalEvidenceMap({ source, effect, space, routes }) {
  requireThat(text(effect.id) && space.every(text) && new Set(space).size === space.length, 'Expected effect and cause families');
  const effectSpan = span(source, effect.quote);
  index(routes);
  const branches = routes.map(({ id, family, kind, inputs, toyCases, check }) => {
    requireThat(space.includes(family) && text(check?.description) &&
      ['independent-candidate', 'joint-and', 'unresolved-path'].includes(kind), 'Expected a family, route type and edge check');
    const observation = check.quote == null ? null : span(source, check.quote);
    requireThat(kind !== 'unresolved-path' || !observation, 'An unresolved path cannot claim an observation');
    const branch = {
      id, family, kind, to: effect.id, causalStatus: 'not-established',
      check: { description: check.description, evidenceStatus: observation ? 'observation-recorded' : 'untested', observation },
    };
    if (kind === 'joint-and') branch.toyComparison = assessToyAnd(inputs, toyCases ?? {});
    if (kind === 'unresolved-path') branch.path = { origin: null, intermediate: null, status: 'unresolved' };
    return branch;
  });
  const families = space.map(family => {
    const members = branches.filter(branch => branch.family === family);
    return {
      family, routes: members.map(branch => branch.id),
      status: members.some(branch => branch.check.observation) ? 'observation-recorded' : 'provisional',
    };
  });
  return { effect: { id: effect.id, observation: effectSpan, originStatus: 'unresolved' }, branches, families };
}
