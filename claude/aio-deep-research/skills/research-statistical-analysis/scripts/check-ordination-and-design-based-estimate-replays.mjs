import { pathToFileURL } from 'node:url';
import { panelReplay } from './check-within-entity-panel.mjs';

const sum = values => values.reduce((a, b) => a + b, 0);
const mean = values => sum(values) / values.length;
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

// Two categories of fictional classroom supplies, eight inventory snapshots.
export const siteCounts = [2, 0, 2, 1, 2, 3, 2, 4].map((a, i) => ({ id: `s${i + 1}`, counts: [a, 4 - a] }));
export const siteMetadata = siteCounts.map(({ id }, i) => ({ id, block: `b${Math.floor(i / 2)}`, group: i % 2 ? 'B' : 'A' })).reverse();

export function ordination(counts, metadata, permutation = 'none') {
  const ids = counts.map(r => r.id);
  const byId = new Map(metadata.map(r => [r.id, r]));
  requireThat(new Set(ids).size === ids.length && metadata.length === ids.length && byId.size === ids.length &&
    ids.every(id => byId.has(id)), 'Unmatched or duplicate sample ID');
  const blocks = new Map();
  for (const { block, group } of metadata) {
    requireThat(block && ['A', 'B'].includes(group), 'Missing block or invalid group');
    if (!blocks.has(block)) blocks.set(block, []);
    blocks.get(block).push(group);
  }
  requireThat([...blocks.values()].every(g => g.length === 2 && g.includes('A') && g.includes('B')), 'Invalid pair');
  requireThat(permutation === 'none' || permutation === 'within-pair', 'Unrestricted permutation blocked');
  const proportions = counts.map(({ counts: c }) => {
    requireThat(c.length === 2 && c.every(n => Number.isSafeInteger(n) && n >= 0) && sum(c) > 0, 'Invalid composition');
    return c[0] / sum(c);
  });
  const points = ids.map((id, i) => ({ ...byId.get(id), sourceId: id, axis1: Math.SQRT2 * (proportions[i] - mean(proportions)) }));
  const distances = proportions.map(p => proportions.map(q => Math.SQRT2 * Math.abs(p - q)));
  const diversity = proportions.map((p, i) => ({ id: ids[i], shannon: -sum([p, 1 - p].filter(x => x > 0).map(x => x * Math.log(x))) }));
  const groups = ['A', 'B'].map(name => {
    const xs = points.filter(p => p.group === name).map(p => p.axis1);
    const centroid = mean(xs);
    return { name, centroid, meanDistance: mean(xs.map(x => Math.abs(x - centroid))) };
  });
  return { ids, diversity, distances, points, groups, dispersionFlag: Math.abs(groups[0].meanDistance - groups[1].meanDistance) > 1e-12,
    metrics: { diversity: 'Shannon entropy, natural log, from within-snapshot proportions', distance: 'Euclidean on two relative frequencies', ordination: 'exact centered distance embedding, positive axis toward category one' },
    permutation: permutation === 'none' ? 'not run' : 'within-pair candidate only; exchangeability not established; not run' };
}

export function verifyPoints(expected, points) {
  const byId = new Map(points.map(p => [p.id, p]));
  requireThat(points.length === expected.points.length && byId.size === points.length && expected.points.every(row => {
    const p = byId.get(row.id);
    return p && ['sourceId', 'block', 'group', 'axis1'].every(k => p[k] === row[k]);
  }), 'Mislabeled or changed ordination point');
}

export const studyCounts = [
  { id: 'activity-a', subgroup: 'morning', cells: [0, 4, 4, 0] },
  { id: 'activity-b', subgroup: 'afternoon', cells: [4, 4, 2, 8] },
];
const zeroRule = 'add 0.5 to all four cells only in rows containing a zero';
const model = 'fixed inverse variance on log odds ratios; Wald 95%';
export function forestTable(studies) {
  const ids = new Set();
  const rows = studies.map(({ id, subgroup, cells }) => {
    requireThat(/^[a-z0-9-]+$/.test(id) && /^[a-z0-9-]+$/.test(subgroup) && !ids.has(id), 'Invalid or repeated study label');
    ids.add(id);
    requireThat(cells.length === 4 && cells.every(x => Number.isSafeInteger(x) && x >= 0) && cells[0] + cells[1] > 0 && cells[2] + cells[3] > 0, 'Invalid arm counts');
    const correction = cells.includes(0) ? 0.5 : 0;
    const [a, b, c, d] = cells.map(x => x + correction);
    return { id: `study-${id}`, label: id, subgroup, kind: 'study', correction, theta: Math.log(a * d / (b * c)), variance: 1/a + 1/b + 1/c + 1/d };
  });
  function pooled(selected, kind, subgroup) {
    const w = sum(selected.map(r => 1/r.variance));
    requireThat(w > 0, 'Empty pooling set');
    return { id: kind === 'pooled' ? 'pooled' : `subtotal-${subgroup}`, label: kind === 'pooled' ? 'Overall' : subgroup,
      subgroup, kind, correction: null, theta: sum(selected.map(r => r.theta / r.variance)) / w, variance: 1/w };
  }
  const groups = [...new Set(rows.map(r => r.subgroup))];
  return [...groups.flatMap(g => {
    const selected = rows.filter(r => r.subgroup === g);
    return [...selected, pooled(selected, 'subtotal', g)];
  }), pooled(rows, 'pooled', 'all')].map(r => {
    const halfWidth = 1.96 * Math.sqrt(r.variance);
    return { ...r, estimate: Math.exp(r.theta), low: Math.exp(r.theta - halfWidth), high: Math.exp(r.theta + halfWidth) };
  });
}
const csvColumns = ['id', 'label', 'subgroup', 'kind', 'correction', 'theta', 'variance', 'estimate', 'low', 'high'];
export function forestCSV(rows) {
  return [csvColumns.join(','), ...rows.map(row => csvColumns.map(k => row[k]).join(','))].join('\n') + '\n';
}
const ratioX = v => 340 + 20 * Math.log(v);
export function forestProjection(rows) {
  return { axis: 'log ratio', nullRatio: 1, nullX: ratioX(1), rows: rows.map(({ id, label, kind, low, estimate, high }, i) => ({
    id, label, kind, y: 32 + 24 * i, x1: ratioX(low), x: ratioX(estimate), x2: ratioX(high),
  })) };
}
export function verifyForest(csv, plot) {
  const [header, ...lines] = csv.trimEnd().split('\n');
  requireThat(header === csvColumns.join(',') && plot.rows.length === lines.length && plot.axis === 'log ratio' && plot.nullRatio === 1 && plot.nullX === 340, 'Forest scale or row count mismatch');
  requireThat(lines.every((line, i) => {
    const [id, label, , kind, , , , estimate, low, high] = line.split(',');
    const row = plot.rows[i];
    const ratios = [+low, +estimate, +high];
    return row.id === id && row.label === label && row.kind === kind && row.y === 32 + 24*i &&
      ratios.every(v => Number.isFinite(v) && v > 0) && ratios[0] <= ratios[1] && ratios[1] <= ratios[2] &&
      [row.x1, row.x, row.x2].every((x, j) => Math.abs(Math.exp((x - 340) / 20) / ratios[j] - 1) < 1e-12);
  }), 'Forest label, order, or interval mismatch');
}
// This fixture uses controlled labels only; do not pass markup or arbitrary labels to this renderer.
export function forestSVG(csv, plot) {
  verifyForest(csv, plot);
  requireThat(plot.rows.every(r => /^[a-zA-Z0-9-]+$/.test(r.id) && /^[a-zA-Z0-9-]+$/.test(r.label) && ['study', 'subtotal', 'pooled'].includes(r.kind)), 'Unsafe label');
  const h = 65 + 24 * plot.rows.length;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 530 ${h}" role="img" aria-labelledby="forest-title"><title id="forest-title">Fictional classroom activity odds ratios and intervals</title>
<rect width="530" height="${h}" fill="white"/>
<line x1="${plot.nullX}" x2="${plot.nullX}" y1="16" y2="${h-35}" stroke="#777" stroke-dasharray="3 3"/>
${plot.rows.map(r => `<g data-row="${r.id}"><title>${r.label} (${r.kind})</title><text x="12" y="${r.y+4}" font-size="13" fill="#222">${r.label} (${r.kind})</text><line x1="${r.x1}" x2="${r.x2}" y1="${r.y}" y2="${r.y}" stroke="#222" stroke-width="2"/><circle cx="${r.x}" cy="${r.y}" r="4" fill="#222"/></g>`).join('\n')}
<text x="340" y="${h-12}" text-anchor="middle" font-size="13" fill="#222">1 (null) · odds ratio, log spacing</text></svg>`;
}

export function orientEffect(row, contract) {
  requireThat(row.baseline === contract.baseline && row.outcome === contract.outcome && row.scale === 'ratio', 'Incompatible comparison baseline, outcome or scale');
  const values = [row.low, row.estimate, row.high];
  requireThat(values.every(v => Number.isFinite(v) && v > 0) && row.low <= row.estimate && row.estimate <= row.high, 'Invalid ratio interval');
  requireThat(['forward', 'reverse'].includes(row.direction), 'Unknown direction');
  const [low, estimate, high] = row.direction === 'reverse' ? values.reverse().map(v => 1/v) : values;
  return { ...row, original: { direction: row.direction, low: row.low, estimate: row.estimate, high: row.high }, direction: 'forward', low, estimate, high };
}

const vertices = [0, 1, 2, 3, 4, 5];
const edges = vertices.map(i => [i, (i + 1) % 6, i + 1]);
export function spatialAudit(plan) {
  const complement = a => vertices.filter(v => !a.includes(v));
  function connected(a) {
    const seen = new Set([a[0]]);
    for (const _ of a) for (const [i, j] of edges) {
      if (a.includes(i) && a.includes(j) && (seen.has(i) || seen.has(j))) { seen.add(i); seen.add(j); }
    }
    return seen.size === a.length;
  }
  requireThat(plan.length === 3 && new Set(plan).size === 3 && plan.every(v => vertices.includes(v)), 'Invalid reference partition');
  requireThat(connected(plan) && connected(complement(plan)), 'Disconnected district');
  const canonical = a => (a.includes(0) ? [...a] : complement(a)).sort((x, y) => x-y).join(',');
  const ensemble = [];
  for (let a = 1; a < 5; a++) for (let b = a + 1; b < 6; b++) {
    const district = [0, a, b];
    if (!connected(district) || !connected(complement(district))) continue;
    ensemble.push({ key: canonical(district), score: sum(edges.filter(([i, j]) => district.includes(i) !== district.includes(j)).map(e => e[2])) });
  }
  ensemble.sort((a, b) => a.score - b.score || a.key.localeCompare(b.key));
  const reference = ensemble.find(r => r.key === canonical(plan));
  return { constraints: 'two unlabeled connected districts, three unit-weight cells each on six-cell cycle',
    scoreRule: 'sum edge weights across district boundary; ascending competition rank', ensemble, reference,
    rank: 1 + ensemble.filter(r => r.score < reference.score).length };
}

export const tutoring = [
  ['p1', 0, 'both', 0, 2], ['p1', 0, 'both', 0, 4], ['p2', 0, 'both', 1, 7], ['p3', 1, 'both', 0, 4],
  ['p4', 1, 'both', 1, 8], ['p5', 1, 'single', 1, 9], ['p6', 0, 'single', 1, 7],
].map(([person, fold, group, arm, y], i) => ({ id: `r${i+1}`, person, fold, group, arm, y }));
export function tutoringAudit(rows) {
  const people = new Map();
  const ids = new Set();
  for (const r of rows) {
    requireThat(!ids.has(r.id) && r.person && r.group && [0, 1].includes(r.fold) && [0, 1].includes(r.arm) && Number.isFinite(r.y), 'Invalid fold row');
    ids.add(r.id);
    if (!people.has(r.person)) people.set(r.person, { ...r, outcomes: [] });
    const saved = people.get(r.person);
    requireThat(saved.fold === r.fold, 'Participant leakage across folds');
    requireThat(saved.arm === r.arm && saved.group === r.group, 'Inconsistent participant attributes');
    saved.outcomes.push(r.y);
  }
  const participants = [...people.values()];
  const groups = [...new Set(participants.map(p => p.group))];
  return groups.map(group => {
    const members = participants.filter(p => p.group === group);
    if ([0, 1].some(arm => !members.some(p => p.arm === arm))) return { group, status: 'no overlap', predictions: [] };
    const predictions = [0, 1].flatMap(fold => {
      const training = members.filter(p => p.fold !== fold);
      const arms = [0, 1].map(a => training.filter(p => p.arm === a));
      requireThat(arms.every(a => a.length), 'No training overlap in fold');
      return rows.filter(r => r.group === group && r.fold === fold).map(r => ({ id: r.id, person: r.person, fold,
        trainingIds: training.map(p => p.person), propensity: arms[1].length / training.length,
        armMeans: arms.map(a => mean(a.map(p => mean(p.outcomes)))) }));
    });
    return { group, status: 'exploratory; no independent confirmation', predictions };
  });
}

export const panel = [0, 1, 2, 3].flatMap(a => [0, 1, 2].map(time => ({ entity: `e${a}`, time, x: 10 * a + time, y: -20 * a + 3 * time })));
function slope(pairs) {
  const mx = mean(pairs.map(r => r.x));
  const my = mean(pairs.map(r => r.y));
  const sxx = sum(pairs.map(r => (r.x - mx)**2));
  requireThat(sxx > 0, 'No comparison predictor variation');
  return sum(pairs.map(r => (r.x - mx)*(r.y - my))) / sxx;
}
export function panelAudit(rows, question = 'within', variance = 'clustered') {
  requireThat(question === 'within' && variance === 'clustered', 'Within question requires entity dependence; IID substitution blocked');
  const within = panelReplay(rows);
  const means = [...new Set(rows.map(r => r.entity))].map(id => {
    const rs = rows.filter(r => r.entity === id);
    return { x: mean(rs.map(r => r.x)), y: mean(rs.map(r => r.y)) };
  });
  return { within, between: slope(means), pooled: slope(rows),
    decision: 'Within entity: stable entity offsets correlate with regressor; pooled slope mixes contrasts and standard RE exogeneity fails. Repeated rows are not independent.' };
}

const surveyRevision = 'classroom-audit-interaction-v1';
export const survey = [0, 3, 6, 9].flatMap((d, i) => [0, 1].flatMap(a => [0, 1].map(b => ({
  stratum: `s${Math.floor(i / 2)}`, psu: `p${i}`, w: i % 2 + 1, a, b, y: 10 + a + b + a*b*d,
}))));
export const surveyDesign = { revision: surveyRevision, semantics: 'inverse-inclusion weight', variance: 'stratified PSU Taylor WR' };
export function surveyAudit(rows, design) {
  requireThat(design?.revision === surveyRevision && design.semantics === surveyDesign.semantics && design.variance === surveyDesign.variance, 'Survey design mismatch; inference and export blocked');
  const strata = new Map();
  const strataByPSU = new Map();
  for (const r of rows) {
    requireThat(r.stratum && r.psu && [0, 1].includes(r.a) && [0, 1].includes(r.b) && Number.isFinite(r.y) && Number.isFinite(r.w) && r.w > 0, 'Missing or invalid survey field');
    if (!strata.has(r.stratum)) strata.set(r.stratum, new Map());
    const psus = strata.get(r.stratum);
    requireThat(!strataByPSU.has(r.psu) || strataByPSU.get(r.psu) === r.stratum, 'PSU crosses strata');
    strataByPSU.set(r.psu, r.stratum);
    if (!psus.has(r.psu)) psus.set(r.psu, []);
    psus.get(r.psu).push(r);
  }
  requireThat(strata.size >= 2 && [...strata.values()].every(psus => psus.size >= 2), 'Insufficient stratum replication');
  function ratio(selected) {
    const total = sum(selected.map(r => r.w));
    requireThat(total > 0, 'Missing interaction cell');
    const value = sum(selected.map(r => r.w*r.y)) / total;
    return { value, influence: r => r.w*(r.y - value)/total };
  }
  const overall = ratio(rows);
  const cells = [0, 1, 2, 3].map(c => ratio(rows.filter(r => 2*r.a + r.b === c)));
  const signs = [1, -1, -1, 1];
  const interaction = sum(cells.map((c, i) => signs[i]*c.value));
  function se(influence) {
    return Math.sqrt(sum([...strata.values()].map(psus => {
      const scores = [...psus.values()].map(rs => sum(rs.map(influence)));
      return scores.length/(scores.length-1) * sum(scores.map(s => (s - mean(scores))**2));
    })));
  }
  return { design: { ...design }, weights: rows.map(({ stratum, psu, a, b, w }) => ({ stratum, psu, a, b, w })),
    mean: overall.value, meanSE: se(overall.influence), interaction, interactionSE: se(r => signs[2*r.a+r.b]*cells[2*r.a+r.b].influence(r)) };
}

const distance2D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function noisy(points, seed, width) {
  return points.map(p => p.map(x => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return x + width * (2 * seed / 2**32 - 1);
  }));
}
function ripsH1(points) {
  const simplices = [];
  const add = vertices => simplices.push({ vertices, dim: vertices.length - 1,
    scale: Math.max(0, ...vertices.flatMap((v, i) => vertices.slice(i + 1).map(w => distance2D(points[v], points[w])))) });
  for (let i = 0; i < points.length; i++) {
    add([i]);
    for (let j = i + 1; j < points.length; j++) {
      add([i, j]);
      for (let k = j + 1; k < points.length; k++) add([i, j, k]);
    }
  }
  simplices.sort((a, b) => a.scale - b.scale || a.dim - b.dim || a.vertices.join(',').localeCompare(b.vertices.join(',')));
  const indexes = new Map(simplices.map((s, i) => [s.vertices.join(','), i]));
  const pivotColumns = new Map();
  const intervals = [];
  for (const [i, s] of simplices.entries()) {
    if (s.dim === 0) continue;
    let c = s.vertices.reduce((bits, _, j) => bits ^ (1n << BigInt(indexes.get(s.vertices.filter((_, k) => k !== j).join(',')))), 0n);
    while (c > 0n) {
      const pivot = c.toString(2).length - 1;
      if (pivotColumns.has(pivot)) { c ^= pivotColumns.get(pivot); continue; }
      pivotColumns.set(pivot, c);
      const birth = simplices[pivot].scale;
      if (s.dim === 2 && s.scale > birth) intervals.push({ birth, death: s.scale, persistence: s.scale - birth, deathSimplex: i });
      break;
    }
  }
  // With the full 2-skeleton, H1 is zero at the end of the filtration.
  return intervals.sort((a, b) => b.persistence - a.persistence);
}
function mapper(points, bins, overlap, singleLink) {
  const xs = points.map(p => p[0]);
  const min = Math.min(...xs);
  const width = (Math.max(...xs)-min)/(bins - (bins-1)*overlap);
  const nodes = [];
  for (let i = 0; i < bins; i++) {
    const lo = min + i*(1-overlap)*width;
    const remaining = new Set(xs.flatMap((x, j) => x >= lo - 1e-12 && x <= lo + width + 1e-12 ? [j] : []));
    while (remaining.size) {
      const component = [remaining.values().next().value];
      remaining.delete(component[0]);
      for (const m of component) for (const n of remaining) {
        if (distance2D(points[m], points[n]) <= singleLink) { component.push(n); remaining.delete(n); }
      }
      nodes.push({ bin: i, members: component });
    }
  }
  const edges = nodes.flatMap((a, i) => nodes.slice(i+1).flatMap((b, j) => a.members.some(m => b.members.includes(m)) ? [[i, i+j+1]] : []));
  return { bins, nodes, edges };
}
export function topologyReplay() {
  const ring = Array.from({ length: 8 }, (_, i) => [Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);
  const scatter = [[0, 0], [.2, 0], [.2, .2], [0, .2], [.6, .09], [1, .1], [1.4, .09], [1.8, .1]];
  const parameters = { baseSeed: 31, perturbSeed: 93, initialJitter: .005, perturbation: .01, threshold: .5,
    filtration: 'Vietoris–Rips, Euclidean, GF(2), positive finite H1 intervals', lens: 'x coordinate', overlap: .25, singleLink: .85, covers: [2, 3] };
  const cases = [ring, scatter].map(template => {
    const initial = noisy(template, parameters.baseSeed, parameters.initialJitter);
    return [initial, noisy(initial, parameters.perturbSeed, parameters.perturbation)].map(points => ({
      points, intervals: ripsH1(points).map(r => ({ ...r, status: r.persistence >= parameters.threshold ? 'passes' : 'below threshold' })),
      covers: parameters.covers.map(bins => mapper(points, bins, parameters.overlap, parameters.singleLink)),
    }));
  });
  return { parameters, ring: cases[0], scatter: cases[1] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const table = forestTable(studyCounts);
  const csv = forestCSV(table);
  const plot = forestProjection(table);
  console.log(JSON.stringify({ ordination: ordination(siteCounts, siteMetadata, 'within-pair'), forest: { model, zeroRule, csv, plot, svg: forestSVG(csv, plot) },
    spatial: spatialAudit([0, 1, 5]), tutoring: tutoringAudit(tutoring), panel: panelAudit(panel), survey: surveyAudit(survey, surveyDesign),
    topology: topologyReplay() }, null, 2));
}
