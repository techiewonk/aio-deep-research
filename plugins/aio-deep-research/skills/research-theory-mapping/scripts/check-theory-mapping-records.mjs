import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { assessBlend } from './check-model-blend-taxonomy-and-ontology.mjs';
import { assessTransfer } from './check-structural-analogy-transfer.mjs';
import { retrospectiveLedger } from './check-retrospective-comparison-and-evidence.mjs';
import { causalEvidenceMap } from './check-argument-rival-and-causal-handoffs.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const key = (...values) => JSON.stringify(values);
function requireThat(ok, message) {
  if (!ok) throw new TypeError(message);
}
function index(rows, label) {
  const map = new Map();
  for (const row of rows) {
    requireThat(text(row.id) && !map.has(row.id), `Missing or duplicate ${label} ID`);
    map.set(row.id, row);
  }
  return map;
}
const located = row => [row?.source, row?.revision, row?.locator, row?.excerpt].every(text);
const location = ({ source, revision, locator, excerpt }) => ({ source, revision, locator, excerpt });

// No approval is issued here. The binding identifies exactly what a separately supplied review selected.
export function glossaryBinding({ id, term, surfaceForms, sourceLinks }) {
  requireThat([id, term].every(text) && Array.isArray(surfaceForms) && surfaceForms.length > 0 &&
    surfaceForms.every(text) && new Set(surfaceForms).size === surfaceForms.length &&
    Array.isArray(sourceLinks) && sourceLinks.length > 0 && sourceLinks.every(located), 'Invalid glossary proposal');
  return createHash('sha256').update(key(id, term, surfaceForms, sourceLinks.map(location))).digest('hex');
}

export function glossaryWriteback({ entries, proposals, approval }) {
  const prior = index(entries, 'glossary entry');
  const selected = index(proposals, 'proposal').get(approval?.id);
  let binding = null;
  if (selected) {
    try { binding = glossaryBinding(selected); } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }
  }
  if (!binding || binding !== approval.binding) return { status: 'blocked', entries };
  const { id, term, surfaceForms, sourceLinks } = selected;
  const previous = prior.get(id);
  const merged = new Map([...(previous?.sourceLinks ?? []), ...sourceLinks].map(row => [key(location(row)), row]));
  prior.set(id, { ...previous, id, term, surfaceForms: [...surfaceForms], sourceLinks: [...merged.values()] });
  return { status: 'selected-update-preview', entries: [...prior.values()] };
}

export function reviewAnalogy({ transfer, blend }) {
  const structure = assessTransfer(transfer);
  if (!blend) return structure;
  const { factors, outcomes, projections } = blend;
  requireThat(projections.every(row => factors.includes(row.factor) && [row.feature, row.limit].every(text) &&
    located(row.evidence)), 'Expected located projections and their limits');
  return { ...structure, emergence: assessBlend({ factors, outcomes }), projections: projections.map(row => ({
    factor: row.factor, feature: row.feature, limit: row.limit, evidence: location(row.evidence),
  })) };
}

// Each directed why step is traced only until the first evidence gap.
export function drillWhy({ steps, ...map }) {
  const baseline = causalEvidenceMap(map);
  const bySource = sourceIndex([map.source]);
  let stopped = false;
  const trace = steps.map(({ from, to, evidence }, i) => {
    requireThat([from, to].every(text) && from !== to &&
      from === (i === 0 ? map.effect.id : steps[i - 1].to), 'Disconnected why sequence');
    if (stopped) return { from, to, status: 'not-reached' };
    const anchored = evidence == null ? null : resolveEvidence(bySource, evidence);
    if (!anchored) {
      stopped = true;
      return { from, to, status: 'unresolved' };
    }
    return { from, to, status: 'evidence-recorded', evidence: anchored };
  });
  return { ...baseline, trace, rootClaim: 'not-established' };
}

export function reviewStructure({ nodes, links }) {
  const members = index(nodes, 'node');
  index(links, 'link');
  const parents = new Map(nodes.map(({ id }) => [id, []]));
  const incident = new Set();
  const rows = links.map(({ id, from, to, type, evidence }) => {
    requireThat(members.has(from) && members.has(to) && ['subsumption', 'part-of', 'depends-on'].includes(type),
      'Invalid typed link');
    const anchored = located(evidence) ? location(evidence) : null;
    if (anchored) {
      incident.add(from);
      incident.add(to);
      if (type === 'subsumption') parents.get(from).push({ to, id });
    }
    return { id, type, from, to, evidence: anchored, status: anchored ? 'evidenced' : 'unresolved' };
  });
  function paths(start, excluded = new Set()) {
    const seen = new Map(), pending = [[start, []]];
    for (let i = 0; i < pending.length; i++) {
      const [node, path] = pending[i];
      for (const { to, id } of parents.get(node)) {
        if (seen.has(to) || excluded.has(to)) continue;
        const next = [...path, id];
        seen.set(to, next);
        pending.push([to, next]);
      }
    }
    return seen;
  }
  const cycle = new Set(nodes.filter(({ id }) => paths(id).has(id)).map(({ id }) => id));
  const orphans = nodes.filter(({ id }) => !incident.has(id)).map(({ id }) => id);
  const hierarchical = new Set(rows.filter(row => row.type === 'subsumption' && row.status === 'evidenced')
    .flatMap(({ from, to }) => [from, to]));
  const roots = nodes.map(({ id }) => id).filter(id => hierarchical.has(id) && !parents.get(id).length);
  const depths = [], inferred = [];
  for (const { id } of nodes) {
    if (cycle.has(id) || !hierarchical.has(id)) continue;
    const ancestors = paths(id, cycle);
    const distances = roots.flatMap(root => root === id ? [0] : ancestors.has(root) ? [ancestors.get(root).length] : []);
    depths.push({ id, depth: distances.length ? Math.min(...distances) : null });
    const direct = new Set(parents.get(id).map(row => row.to));
    for (const [to, via] of ancestors) {
      if (!direct.has(to)) inferred.push({ from: id, to, type: 'subsumption', via });
    }
  }
  return {
    components: nodes.filter(node => text(node.function)).map(({ id, function: role, evidence }) => ({
      id, function: role, evidence: located(evidence) ? location(evidence) : null,
    })),
    links: rows.map(row => row.type === 'subsumption' && row.status === 'evidenced' &&
      (cycle.has(row.from) || cycle.has(row.to)) ? { ...row, status: 'quarantined' } : row),
    roots, depths, cycle: [...cycle], orphans, inferred,
  };
}

export function discriminateRivals({ facts, models }) {
  const known = index(facts, 'fact');
  index(models, 'model');
  requireThat(facts.every(row => text(row.outcome) && text(row.origin) && located(row.evidence) &&
    Array.isArray(row.possible) && row.possible.length > 1 && row.possible.every(text) &&
    new Set(row.possible).size === row.possible.length && row.possible.includes(row.outcome) &&
    ['observed', 'held-out'].includes(row.role)), 'Expected facts with outcome space, origin and evidence');
  const observedOrigins = new Set(facts.filter(row => row.role === 'observed').map(row => row.origin));
  return models.map(({ id, inputs, predictions, limits }) => {
    requireThat(text(limits) && inputs.every(fact => known.has(fact)) &&
      predictions.every(row => known.has(row.id) && Array.isArray(row.allows) && row.allows.length &&
        row.allows.every(outcome => known.get(row.id).possible.includes(outcome))), 'Expected known fact IDs, coded predictions and limits');
    const byFact = index(predictions, 'prediction for fact');
    const inputOrigins = new Set(inputs.map(input => known.get(input).origin));
    const predictionsChecked = facts.map(({ id, outcome, possible, origin, role, evidence }) => {
      const allows = byFact.get(id)?.allows ?? [];
      const independent = role === 'held-out' && !observedOrigins.has(origin) && !inputOrigins.has(origin);
      const excluded = allows.length ? possible.filter(value => !allows.includes(value)) : [];
      return { id, role, origin, outcome, allows, excluded, independent, reusedInput: inputOrigins.has(origin),
        status: !allows.length ? 'untested' : allows.includes(outcome) ? 'matches' : 'excludes-observed',
        evidence: location(evidence) };
    });
    const independentCoverage = [...new Set(predictionsChecked.filter(row => row.independent && row.excluded.length > 0 && row.status === 'matches')
      .map(row => row.origin))];
    return { id, limits, predictions: predictionsChecked, independentCoverage };
  });
}

function sourceIndex(sources) {
  requireThat(sources.every(row => text(row.revision) && text(row.text)), 'Expected versioned source text');
  return index(sources, 'source');
}

// UTF-16 offsets, as in String.slice. Missing, stale, or nonmatching spans stay unverified.
function resolveEvidence(sources, ref) {
  const row = sources.get(ref?.source);
  if (!row || !located(ref) || row.revision !== ref.revision || !Number.isInteger(ref.start) ||
      !Number.isInteger(ref.end) || ref.start < 0 || ref.end <= ref.start || ref.end > row.text.length ||
      row.text.slice(ref.start, ref.end) !== ref.excerpt) return null;
  return { ...location(ref), start: ref.start, end: ref.end };
}

export function graphPathReceipt({ release, sources, edges, path }) {
  requireThat(text(release) && path.length > 0, 'Expected graph release and path');
  const bySource = sourceIndex(sources), byEdge = index(edges, 'edge');
  const hops = path.map((id, i) => {
    const row = byEdge.get(id);
    requireThat(row && [row.from, row.to].every(text) && ['cites', 'supports'].includes(row.type) &&
      (!i || byEdge.get(path[i - 1]).to === row.from), 'Unknown, untyped or disconnected hop');
    const evidence = resolveEvidence(bySource, row.evidence);
    return { id, from: row.from, to: row.to, type: row.type, release, evidence,
      status: evidence && (row.type === 'cites' || row.reviewed === true) ? 'recorded' : 'unverified' };
  });
  return { release, hops, inferredRelevance: 'not-assessed' };
}

export function theoryCodeTrace({ factors, branches, links, happyPath }) {
  const byFactor = index(factors, 'factor'), byBranch = index(branches, 'branch');
  const checked = links.map(({ factor, branch, code, premise }) => {
    requireThat(byFactor.has(factor) && byBranch.has(branch), 'Unknown trace endpoint');
    return { factor, branch, code: located(code) ? location(code) : null,
      premise: located(premise) ? location(premise) : null };
  });
  return { happyPath,
    links: checked,
    unmappedFactors: factors.filter(({ id }) => !checked.some(row => row.factor === id && row.code)).map(row => row.id),
    unsupportedBranches: branches.filter(({ id }) => !checked.some(row => row.branch === id && row.premise && row.code))
      .map(row => row.id),
  };
}

export function revisePrinciple({ principle, observations, countercase, revision, tradeoff }) {
  requireThat([principle, revision, tradeoff, countercase?.challenge].every(text) && principle !== revision &&
    located(countercase.evidence) && observations.every(located), 'Expected countercase, observations and a changed principle');
  return { prior: principle, revision, observations: observations.map(location),
    countercase: { challenge: countercase.challenge, evidence: location(countercase.evidence) },
    tradeoff: { description: tradeoff, status: 'unresolved' }, scope: 'normative-review-only' };
}

export function reviewRetrospective({ earlierTrend, focalChangeEvidence, ...input }) {
  const baseline = retrospectiveLedger(input);
  const isoDate = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  const focalDate = baseline.focal?.date;
  const trend = located(earlierTrend?.source) && text(earlierTrend.rival) && isoDate(earlierTrend.date) &&
    isoDate(focalDate) && earlierTrend.date < focalDate ? { ...earlierTrend, source: location(earlierTrend.source) } : null;
  const counter = baseline.sameSeasonCountercase;
  const rival = baseline.concurrentChange;
  const heldOut = rival && counter && isoDate(counter.date) && text(counter.site) && text(baseline.focal.site) &&
    counter.site !== baseline.focal.site && counter.heldConstant?.factor === rival.rival &&
    located(counter.heldConstant.evidence) ? { ...counter, heldConstant: {
      factor: rival.rival, evidence: location(counter.heldConstant.evidence),
    }, status: 'recorded-countercase-not-causal-proof' } : null;
  return { ...baseline, earlierTrend: trend,
    focalChangeEvidence: located(focalChangeEvidence) ? location(focalChangeEvidence) : null,
    rivals: [
      ...(trend ? [{ rival: trend.rival, observation: trend }] : []),
      ...(rival ? [{ rival: rival.rival, observation: rival, heldOut }] : []),
    ],
  };
}

const evidenceTypes = ['direct', 'asserted', 'inferred', 'correlation'];
const strength = { unresolved: 0, disputed: 1, inferred: 2, asserted: 3, observed: 4 };

export function reviewMechanism({ nodes, sources, claims, paths = [], loops = [], projections = [] }) {
  const nodeIndex = index(nodes, 'node'), bySource = sourceIndex(sources);
  requireThat(nodes.every(row => text(row.type)), 'Expected typed nodes');
  index(claims, 'claim');
  const adjudicated = claims.map(row => {
    const { id, from, to, mechanism, sign, delay, evidence, sufficiency } = row;
    requireThat(nodeIndex.has(from) && nodeIndex.has(to) && (sign == null || [-1, 1].includes(sign)) &&
      (delay == null || (Number.isFinite(delay) && delay >= 0)), 'Invalid causal claim');
    const items = evidence.map(({ ref, type, stance }) => {
      requireThat(evidenceTypes.includes(type) && ['supports', 'contradicts'].includes(stance), 'Invalid evidence annotation');
      return { type, stance, ref, span: resolveEvidence(bySource, ref) };
    });
    const usable = items.filter(item => item.span && item.type !== 'correlation');
    const supports = usable.filter(item => item.stance === 'supports');
    const contradicts = usable.filter(item => item.stance === 'contradicts');
    const direct = supports.some(item => item.type === 'direct');
    const confidence = !supports.length ? 'unresolved' : contradicts.length ? 'disputed'
      : direct ? 'observed' : supports.some(item => item.type === 'asserted') ? 'asserted' : 'inferred';
    const sufficiencySpan = ['sufficient', 'insufficient'].includes(sufficiency?.verdict)
      ? resolveEvidence(bySource, sufficiency.ref) : null;
    return { id, from, to, mechanism: text(mechanism) ? mechanism : null, proposedSign: sign ?? null,
      sign: text(mechanism) && !['unresolved', 'disputed'].includes(confidence) ? sign ?? null : null,
      delay: delay ?? null, confidence, supports, contradicts,
      excluded: items.filter(item => item.type === 'correlation' || !item.span),
      clarity: text(mechanism) ? 'clear' : 'unspecified',
      existence: confidence === 'disputed' ? 'disputed' : direct ? 'observed-as-annotated' : 'not-directly-observed',
      sufficiency: sufficiencySpan ? { verdict: sufficiency.verdict, evidence: sufficiencySpan } : { verdict: 'unresolved' },
      completeness: text(mechanism) && supports.length ? 'mechanism-and-evidence-recorded' : 'unresolved',
    };
  });
  const byClaim = index(adjudicated, 'reviewed claim');
  const chain = (ids, loop = false) => {
    requireThat(ids.length > 0, 'Expected ordered claim path');
    const rows = ids.map(id => byClaim.get(id));
    requireThat(rows.every((row, i) => row && (!i || rows[i - 1].to === row.from)) &&
      (!loop || rows.at(-1).to === rows[0].from), 'Disconnected mechanism path');
    return rows;
  };
  return {
    nodes,
    edges: adjudicated.filter(row => row.supports.length > 0),
    unresolved: adjudicated.filter(row => row.supports.length === 0),
    paths: paths.map(({ id, claims: ids, rival }) => {
      const rows = chain(ids);
      const weakest = Math.min(...rows.map(row => strength[row.confidence]));
      return { id, claims: ids, rival: rival === true, weakest: rows.filter(row => strength[row.confidence] === weakest)
        .map(row => row.id), confidence: rows.find(row => strength[row.confidence] === weakest).confidence };
    }),
    loops: loops.map(({ id, claims: ids }) => {
      const rows = chain(ids, true);
      return { id, claims: ids, delays: rows.map(row => row.delay), polarity: rows.some(row => row.sign == null)
        ? 'indeterminate' : rows.reduce((product, row) => product * row.sign, 1) === 1 ? 'reinforcing' : 'balancing' };
    }),
    projections: projections.map(({ id, kind, outcome, assumptions, claims: ids }) => {
      requireThat(['intended', 'unintended'].includes(kind) && text(outcome) && assumptions.length > 0 &&
        assumptions.every(text), 'Expected projection, direction and assumptions');
      const rows = chain(ids);
      return { id, kind, outcome, assumptions, claims: ids, status: 'projected-not-observed',
        downstreamUnresolved: rows.filter(row => row.confidence !== 'observed').map(row => row.id) };
    }),
  };
}

const operations = new Map(Object.entries({ glossaryWriteback, reviewAnalogy, drillWhy, reviewStructure,
  discriminateRivals, graphPathReceipt, theoryCodeTrace, revisePrinciple, reviewRetrospective, reviewMechanism }));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { version, operation, input } = JSON.parse(readFileSync(0, 'utf8'));
    requireThat(version === 1 && operations.has(operation), 'Unknown version or operation');
    console.log(JSON.stringify(operations.get(operation)(input), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
