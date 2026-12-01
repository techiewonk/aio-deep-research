import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { replayFirst, replaySecond } from './panel-design-replay.mjs';
import { missingDataAudit } from './check-experiment-decision-anomaly-and-pooling-replay.mjs';
import { replay as designChecks } from './check-causal-receipts-and-measurement-handoffs.mjs';

const designAsset = new URL('../assets/panel-design-replay.md', import.meta.url);
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sum = xs => xs.reduce((total, x) => total + x, 0);
const mean = xs => sum(xs) / xs.length;
const unique = xs => new Set(xs).size === xs.length;
const label = x => typeof x === 'string' && x.trim().length > 0;
const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

// One administrative incident per case ID; follow-ups append locators, not counts.
export function signalAudit(reports) {
  const normalized = new Map([['paper-feed', 'feed'], ['feed', 'feed'], ['display', 'display']]);
  const cases = new Map();
  requireThat(unique(reports.map(r => r.locator)), 'Duplicate report locator');
  for (const { id, locator, device, code } of reports) {
    requireThat(label(id) && label(locator) && ['desk-a', 'desk-b'].includes(device) && normalized.has(code), 'Invalid report');
    const event = normalized.get(code);
    if (!cases.has(id)) cases.set(id, { id, device, event, locators: [] });
    const row = cases.get(id);
    requireThat(row.device === device && row.event === event, 'Conflicting follow-up');
    row.locators.push(locator);
  }
  const ledger = [...cases.values()];
  const cells = ['desk-a', 'desk-b'].map(device => ['feed', 'display'].map(event =>
    ledger.filter(row => row.device === device && row.event === event).length));
  const [[a, b], [c, d]] = cells;
  const ratio = a + b && c > 0 ? (a / (a + b)) / (c / (c + d)) : null;
  return { ledger, cells, reports: reports.length, cases: ledger.length, ratio, threshold: { ratio: 2, count: 3 },
    status: ratio === null ? 'unavailable' : ratio >= 2 && a >= 3 ? 'flag' : 'not-flagged', interpretation: 'noncausal' };
}

export function panelAudit() {
  const markdown = readFileSync(designAsset, 'utf8');
  const first = replayFirst(markdown);
  const second = replaySecond(markdown);
  const run = hash(['panel-receipt-v1', first.fixtureSha256, second.review.fixtureSha256]);
  const bind = (variant, horizon, dropped = null) => {
    const sample = { fixtureSha256: first.fixtureSha256, variant, period: horizon.period, ids: horizon.eligible, dropped };
    const sampleSha256 = hash(sample);
    const origin = { run, sampleSha256 };
    const diagnostic = { ...horizon.placebo, ...origin, timing: horizon.comparisonTiming, findings: horizon.blockers };
    const supported = horizon.blockers.length === 0;
    // The only exported clean fit is the frozen four-pair horizon-0 replay.
    const estimate = supported ? { ...origin, point: horizon.matchedPoint } : null;
    const interval = supported ? { ...origin, bounds: [-1, 1].map(sign =>
      horizon.matchedPoint + sign * 3.182446305284263 * horizon.pairSE) } : null;
    const table = supported ? { ...origin, text: `| Period | Pairs | Contrast | 95% interval |\n| --- | --- | --- | --- |\n| ${sample.period} | ${sample.ids.length} | ${estimate.point.toFixed(3)} | [${interval.bounds.map(x => x.toFixed(3)).join(', ')}] |` } : null;
    return { sample, ...origin, diagnostic, estimate, interval, table, causalWording: horizon.causalWording };
  };
  const { primary, sensitivity } = second.robustness;
  return { run, clean: bind('clean', first.did.clean.horizons[0]),
    contaminated: bind('staggered', first.did.staggered.horizons[1]),
    pretrend: bind('placebo', primary), sensitivity: bind('placebo', sensitivity.result, sensitivity.omittedPair) };
}

export function attAudit(rows) {
  requireThat(rows.length && unique(rows.map(([id]) => id)), 'Missing or duplicate ATT rows');
  const strata = new Map();
  for (const [id, stratum, arm, outcome] of rows) {
    requireThat(label(id) && label(stratum) && ['T', 'C'].includes(arm) && Number.isFinite(outcome), 'Invalid ATT row');
    if (!strata.has(stratum)) strata.set(stratum, { T: [], C: [] });
    strata.get(stratum)[arm].push(outcome);
  }
  let supportedTreated = 0, treated = 0, weighted = 0;
  const overlap = [...strata].map(([stratum, { T, C }]) => {
    treated += T.length;
    if (T.length && C.length) {
      supportedTreated += T.length;
      weighted += T.length * (mean(T) - mean(C));
    }
    return { stratum, treated: T.length, comparison: C.length };
  });
  requireThat(treated > 0, 'No treated rows');
  const supportedEstimate = supportedTreated ? weighted / supportedTreated : null;
  const poorOverlap = supportedTreated < treated;
  return { sampleSha256: hash(rows), overlap, supportedTreated, treated, coverage: supportedTreated / treated,
    poorOverlap, estimate: poorOverlap ? null : supportedEstimate, supportedEstimate };
}

function signTest(differences) {
  const n = differences.filter(x => x !== 0).length;
  const k = Math.min(differences.filter(x => x > 0).length, differences.filter(x => x < 0).length);
  let term = 1, tail = 1;
  for (let j = 1; j <= k; j++) { term *= (n - j + 1) / j; tail += term; }
  return Math.min(1, 2 * tail / 2 ** n);
}

// Fixed four-batch administrative count handoff, not a general model fitter.
export function countAudit({ sampleIds, metadata, measure, reference, rows }, [numerator, denominator]) {
  requireThat(sampleIds.length === 8 && unique(sampleIds) && metadata.length === 8 &&
    metadata.every((m, i) => label(m.id) && m.id === sampleIds[i]), 'Sample order mismatch');
  requireThat(label(measure) && label(reference) && metadata.every(m => m.measure === measure && m.reference === reference), 'Measurement or reference mismatch');
  requireThat(['variant', 'baseline'].includes(numerator) && ['variant', 'baseline'].includes(denominator) &&
    numerator !== denominator, 'Invalid contrast direction');
  const batches = [...new Set(metadata.map(m => m.batch))];
  requireThat(batches.length === 4 && batches.every(label), 'Expected four named batches');
  const pairs = batches.map(batch => [numerator, denominator].map(group =>
    metadata.flatMap((m, i) => m.batch === batch && m.group === group ? [i] : [])));
  requireThat(pairs.every(pair => pair.every(indices => indices.length === 1)), 'Aliased or unsupported group/batch design');
  requireThat(rows.length === 2 && unique(rows.map(r => r.id)) && rows.every(r => label(r.id) &&
    r.counts.length === 8 && r.counts.every(x => Number.isSafeInteger(x) && x >= 0 && x <= 10000)), 'Expected two bounded count outcomes');
  const dataSha256 = hash([sampleIds, metadata, measure, reference, rows]);
  const contrast = { id: hash([dataSha256, numerator, denominator]), numerator, denominator };
  const results = rows.map(({ id, counts }) => {
    const differences = pairs.map(([[i], [j]]) => counts[i] - counts[j]);
    return { id, p: signTest(differences), point: mean(differences) };
  });
  const ordered = [...results].sort((a, b) => a.p - b.p || cmp(a.id, b.id));
  const holm = new Map([[ordered[0].id, Math.min(1, 2 * ordered[0].p)],
    [ordered[1].id, Math.min(1, Math.max(2 * ordered[0].p, ordered[1].p))]]);
  return { dataSha256, measure, reference, sampleIds: [...sampleIds], design: 'intercept + group + batch; complete pairs', contrast,
    testing: { method: 'two-sided paired sign test; Holm across both outcomes', contrast,
      rows: results.map(r => ({ id: r.id, p: r.p, adjustedP: holm.get(r.id) })) },
    estimation: { method: 'mean paired count difference; multiply by 1/2 as toy shrinkage', contrast,
      rows: results.map(r => ({ id: r.id, point: r.point, shrunk: r.point / 2 })) } };
}

export function associationAudit({ discovery, validation, multiplicity, structure, summaries }) {
  requireThat([discovery, validation].every(ids => ids.length && unique(ids) && ids.every(label)), 'Invalid cohort IDs');
  const overlap = validation.filter(id => discovery.includes(id));
  const hasMultiplicity = label(multiplicity?.method) && label(multiplicity?.family);
  const hasStructure = label(structure?.method) && label(structure?.basis);
  const findings = [...(overlap.length ? ['validation-overlap'] : []),
    ...(hasMultiplicity ? [] : ['missing-multiplicity']), ...(hasStructure ? [] : ['missing-structure-adjustment'])];
  return { overlap, findings, summaries, multiplicity: multiplicity ?? null, structure: structure ?? null,
    interpretation: findings.length ? 'held' : 'descriptive association only' };
}

function pearson(x, y) {
  const mx = mean(x), my = mean(y);
  const xc = x.map(v => v - mx), yc = y.map(v => v - my);
  const scale = Math.sqrt(sum(xc.map(v => v * v)) * sum(yc.map(v => v * v)));
  return scale > 0 ? sum(xc.map((v, i) => v * yc[i])) / scale : null;
}

function rank(xs) {
  const order = xs.map((_, i) => i).sort((i, j) => xs[i] - xs[j]);
  const out = [];
  for (let lo = 0; lo < order.length;) {
    let hi = lo + 1;
    while (hi < order.length && xs[order[hi]] === xs[order[lo]]) hi++;
    for (let j = lo; j < hi; j++) out[order[j]] = (lo + 1 + hi) / 2;
    lo = hi;
  }
  return out;
}

export function correlationAudit(rows) {
  requireThat(unique(rows.map(([id]) => id)) && rows.every(([id, x, y]) => label(id) &&
    [x, y].every(v => v === null || Number.isFinite(v))), 'Invalid pair rows');
  const kept = rows.filter(([, x, y]) => x !== null && y !== null);
  const x = kept.map(r => r[1]), y = kept.map(r => r[2]);
  const rx = rank(x), ry = rank(y);
  return { pairCount: kept.length, ids: kept.map(r => r[0]), excluded: rows.filter(r => r[1] === null || r[2] === null).map(r => r[0]),
    tiePolicy: 'average one-based ranks within ties, after pairwise deletion', ranks: [rx, ry],
    pearson: pearson(x, y), spearman: pearson(rx, ry) };
}

export function reusedAudits() {
  const { iv, did, rd } = replayFirst(readFileSync(designAsset, 'utf8'));
  return { missing: missingDataAudit(), diagnostics: { weak: iv.weak, pretrend: did.placebo.horizons[0],
    cutoff: rd.manipulated, covariance: designChecks().iv.covariance } };
}

export function examples() {
  const reports = Array.from({ length: 10 }, (_, i) => ({ id: `i${i + 1}`, locator: `log:${i + 1}`,
    device: i < 5 ? 'desk-a' : 'desk-b', code: i < 4 || i === 5 ? 'feed' : 'display' }));
  reports.push({ ...reports[0], locator: 'log:11', code: 'paper-feed' });
  const att = [['a', 'low', 'T', 7], ['b', 'low', 'T', 9], ['c', 'low', 'C', 6],
    ['d', 'high', 'T', 15], ['e', 'high', 'C', 11]];
  const measure = 'items processed per shift', reference = 'counter-spec-v1';
  const sampleIds = Array.from({ length: 8 }, (_, i) => `shift-${i + 1}`);
  const counts = { measure, reference, sampleIds, metadata: sampleIds.map((id, i) => ({
    id, batch: `batch-${Math.floor(i / 2) + 1}`, group: i % 2 ? 'variant' : 'baseline', measure, reference,
  })), rows: [{ id: 'forms', counts: [2, 3, 3, 5, 6, 9, 4, 6] }, { id: 'folders', counts: [2, 1, 3, 5, 6, 7, 5, 4] }] };
  const association = { discovery: ['team-a', 'team-b'], validation: ['team-b', 'team-c'],
    summaries: [{ id: 'completion-metric', point: 0.2, adjustedP: 0.4 }] };
  const pairs = [['a', 1, 1], ['b', 2, 4], ['c', 2, 4], ['d', 4, 16], ['e', 5, 25], ['f', null, 7], ['g', 6, null]];
  return { reports, att, counts, association, pairs };
}

// Compare real paths: an installed copy can be reached through a symlinked folder (macOS /var → /private/var).
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  requireThat(process.argv.length === 2, 'This checkout demo takes no arguments.');
  const { reports, att, counts, association, pairs } = examples();
  console.log(JSON.stringify({ signal: signalAudit(reports), panel: panelAudit(), att: attAudit(att),
    lowOverlap: attAudit(att.slice(0, -1)), count: countAudit(counts, ['variant', 'baseline']),
    association: associationAudit(association), correlation: correlationAudit(pairs), ...reusedAudits() }, null, 2));
}
