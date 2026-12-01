// Bounded checks for declared toy records. No inference from prose or approval of revisions.
const text = value => typeof value === 'string' && value.trim().length > 0;
const hasSpan = span => !!span && ['source', 'revision', 'locator', 'excerpt'].every(key => text(span[key]));
const tuple = (...parts) => JSON.stringify(parts);
const relationKey = ({ from, predicate, to }) => tuple(from, predicate, to);

export function compareModels(models) {
  if (models.length !== 2 || !models.every(({ source, revision }) => text(source) && text(revision)) ||
      models[0].source === models[1].source) throw new TypeError('Expected two distinct model sources');
  const relations = models.map(({ source, revision, relations }) => relations.map(row => {
    const { locator, excerpt, from, predicate, to, term } = row;
    const span = { source, revision, locator, excerpt };
    if (!hasSpan(span) || ![from, predicate, to, term].every(text)) throw new TypeError('Missing relation or source span');
    return { from, predicate, to, term, span };
  }));
  const shared = [], excluded = [];
  for (const left of relations[0]) for (const right of relations[1]) {
    if (relationKey(left) === relationKey(right)) {
      const { from, predicate, to } = left;
      shared.push({ from, predicate, to, spans: [left.span, right.span] });
    } else if (left.term === right.term) {
      excluded.push({ term: left.term, reason: 'different-directed-relations', spans: [left.span, right.span] });
    }
  }
  return { shared, excluded, scope: 'declared-model-structure-only' };
}

export function assessBlend({ factors, outcomes }) {
  if (factors.length !== 2 || new Set(factors).size !== 2 || !factors.every(text)) {
    throw new TypeError('Expected two distinct toy factors');
  }
  return outcomes.map(({ id, measure, sourceMeasures, blendMeasure, rule, requires }) => {
    const record = { id, measure };
    if (!text(measure) || sourceMeasures?.length !== 2 || !sourceMeasures.every(value => value === measure) ||
        blendMeasure !== measure || !Array.isArray(requires) || !requires.length ||
        new Set(requires).size !== requires.length || !requires.every(factor => factors.includes(factor)) ||
        !['all', 'any'].includes(rule)) return { ...record, status: 'open' };
    const evaluate = enabled => requires[rule === 'all' ? 'every' : 'some'](factor => enabled.includes(factor));
    const sourceAlone = factors.map(factor => ({ factor, outcome: evaluate([factor]) }));
    const combined = evaluate(factors);
    return { ...record, sourceAlone, combined,
      status: sourceAlone.some(row => row.outcome) ? 'already-in-source' : combined ? 'interaction-in-toy-rule' : 'open',
      interaction: combined && sourceAlone.every(row => !row.outcome) ? { rule, requires } : null };
  });
}

export function draftTaxonomy({ draftRevision, approvedPrior, branches, records }) {
  const leaves = new Map();
  const tree = branches.map(({ id, leaves: children }) => ({ id, leaves: children.map(leafId => {
    if (leaves.has(leafId)) throw new TypeError('Duplicate leaf ID');
    const leaf = { id: leafId, evidence: [] };
    leaves.set(leafId, leaf);
    return leaf;
  }) }));
  const seen = new Map(), placements = [];
  for (const { id, reviewed, term, candidates, span } of records) {
    const choices = Array.isArray(candidates) ? [...new Set(candidates)].sort() : [];
    const signature = tuple(reviewed, term, choices, span?.source, span?.revision, span?.locator, span?.excerpt);
    if (!text(id)) throw new TypeError('Missing paper identity');
    if (seen.has(id)) {
      if (seen.get(id) !== signature) throw new TypeError('Conflicting paper records');
      continue;
    }
    seen.set(id, signature);
    if (reviewed !== true || !hasSpan(span) || !choices.length || !choices.every(key => leaves.has(key))) {
      placements.push({ id, term, status: 'open', candidates: choices });
    } else if (choices.length > 1) {
      placements.push({ id, term, status: 'ambiguous', candidates: choices, span });
    } else {
      leaves.get(choices[0]).evidence.push({ id, span });
      placements.push({ id, term, status: 'placed', leaf: choices[0] });
    }
  }
  for (const leaf of leaves.values()) leaf.status = leaf.evidence.length ? 'sourced' : 'unsupported';
  // This tool never promotes drafts and does not authenticate a supplied prior approval.
  return { draftRevision, draftStatus: 'unreviewed', active: approvedPrior ?? null, tree, placements };
}

export function auditOntology({ revision, prior, classes, subclasses, relations, edges, queries }) {
  const index = (rows, key) => {
    const map = new Map(rows.map(row => [row[key], row]));
    if (map.size !== rows.length || ![...map.keys()].every(text)) throw new TypeError(`Missing or duplicate ${key}`);
    return map;
  };
  if (!text(revision) || !text(prior.revision)) throw new TypeError('Missing schema revision');
  const byClass = index(classes, 'id'), byTerm = index(relations, 'term'), priorByTerm = index(prior.relations, 'term');
  index(queries, 'id');
  const issues = [];
  const mark = (code, detail) => issues.push({ code, ...detail });
  const aliases = new Map(), parents = new Map(classes.map(({ id }) => [id, []]));
  for (const { id, span, aliases: names } of classes) {
    if (!hasSpan(span)) mark('unsupported-class', { classId: id });
    for (const name of names) {
      if (!aliases.has(name)) aliases.set(name, new Set());
      aliases.get(name).add(id);
    }
  }
  const unresolvedAliases = [];
  for (const [alias, ids] of aliases) if (ids.size > 1) {
    const conflict = { alias, candidates: [...ids], status: 'unresolved' };
    unresolvedAliases.push(conflict);
    mark('conflicting-alias', conflict);
  }
  for (const [child, parent] of subclasses) {
    if (!byClass.has(child) || !byClass.has(parent)) throw new TypeError('Unknown subclass endpoint');
    parents.get(child).push(parent);
  }
  const ancestors = start => {
    const seen = new Set(), pending = [...parents.get(start)];
    while (pending.length) {
      const next = pending.pop();
      if (seen.has(next)) continue;
      seen.add(next);
      pending.push(...parents.get(next));
    }
    return seen;
  };
  const cycleClasses = [...byClass.keys()].filter(id => ancestors(id).has(id));
  if (cycleClasses.length) mark('subclass-cycle', { classes: cycleClasses });
  for (const { term, domain, range } of relations) {
    if (!byClass.has(domain)) mark('missing-or-unknown-domain', { term });
    if (!byClass.has(range)) mark('missing-or-unknown-range', { term });
    const before = priorByTerm.get(term);
    if (before && domain !== range && before.domain === range && before.range === domain) {
      mark('reversed-term', { term, before: [before.domain, before.range], after: [domain, range] });
    }
  }
  const results = queries.map(({ id, term, from, to, hierarchy }) => {
    const blockers = issues.filter(issue => issue.term === term).map(issue => issue.code);
    const type = byTerm.get(term);
    if (hierarchy?.some(id => byClass.has(id) && [id, ...ancestors(id)].some(key => cycleClasses.includes(key)))) {
      blockers.push('subclass-cycle');
    }
    if (!type || type.domain !== from || type.range !== to) blockers.push('no-matching-directed-type');
    if ([from, to, ...(hierarchy ?? [])].some(key => !hasSpan(byClass.get(key)?.span))) blockers.push('unsupported-class');
    const evidence = blockers.length ? [] : edges.filter(edge =>
      edge.term === term && edge.from === from && edge.to === to && hasSpan(edge.span)).map(edge => edge.span);
    if (!evidence.length && !blockers.length) blockers.push('no-evidence-for-directed-edge');
    return { id, status: evidence.length ? 'answered-in-fixture' : 'unanswered', blockers, evidence };
  });
  return { revision, priorRevision: prior.revision, validation: issues.length ? 'failed' : 'passed-local-checks',
    semanticCompleteness: 'not-assessed', issues, unresolvedAliases, queries: results,
    unanswered: results.filter(query => query.status === 'unanswered').map(query => query.id) };
}

export function reviewPatternTransfer(entries, { source, revision, locator, proposedConditions }) {
  const matches = entries.filter(({ span }) => hasSpan(span) &&
    span.source === source && span.revision === revision && span.locator === locator);
  if (matches.length !== 1) return { entries, selected: null, status: 'open', reason: 'no-unique-source-span' };
  const [selected] = matches;
  const unsupported = Object.entries(selected.conditions).flatMap(([condition, required]) => {
    const present = Object.hasOwn(proposedConditions ?? {}, condition);
    const supplied = present ? proposedConditions[condition] : null;
    return present && supplied === required ? [] : [{ condition, required, supplied, reason: present ? 'mismatch' : 'missing' }];
  });
  return { entries, selected, unsupported,
    status: unsupported.length ? 'unsupported-transfer' : 'declared-conditions-match-only' };
}
