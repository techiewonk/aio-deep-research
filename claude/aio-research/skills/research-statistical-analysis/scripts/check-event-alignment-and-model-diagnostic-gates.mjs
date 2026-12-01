import { pathToFileURL } from 'node:url';

const sum = xs => xs.reduce((a, b) => a + b, 0);
const mean = xs => sum(xs) / xs.length;
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

export function accounting() {
  // firm, industry, year, event day, group, contiguous prior-year value, conflicting event offset, daily values (-2…2)
  const ledger = [
    ['A', 'tile', 2031, 20, 'event', 10, null, [10, 11, 14, 16, 19]],
    ['B', 'tile', 2031, 25, 'comparison', 12, null, [12, 13, 14, 15, 16]],
    ['C', 'tile', 2031, 23, 'event', null, null, [30, 31, 32, 33, 34]],
    ['D', 'glass', 2031, 20, 'event', 12, null, [12, 13, 14, 15, 16]],
    ['E', 'tile', 2031, 20, 'comparison', 12, 1, [10, 11, 14, 16, 19]],
    ['F', 'glass', 2030, 20, 'comparison', 10, null, [10, 11, 12, 13, 14]],
  ];
  const exclusionWindow = [-1, 1];
  const aligned = ledger.map(([firm, industry, year, eventDay, group, lag, conflict, values]) => ({
    id: `${firm}:${year}`, firm, industry, year, eventDay, group, lag, conflict,
    days: values.map((value, index) => ({ day: eventDay + index - 2, value })),
  }));
  const initialReason = row => row.lag === null ? 'missing-prior-year' :
    row.conflict !== null && row.conflict >= exclusionWindow[0] && row.conflict <= exclusionWindow[1] ? 'conflicting-event' : null;
  const clean = aligned.filter(row => !initialReason(row));
  const reason = row => initialReason(row) ?? (clean.some(peer => peer.industry === row.industry &&
    peer.year === row.year && peer.group !== row.group) ? null : 'undersized-industry-year');
  const eligible = aligned.filter(row => !reason(row));
  const coefficientTable = [['primary', [-2, 2]], ['sensitivity', [-1, 1]]].map(([fitId, window]) => {
    const changes = eligible.map(row => {
      const daily = row.days.map(d => ({ offset: d.day - row.eventDay, net: d.value - row.lag }));
      return { rowId: row.id, group: row.group, change: mean(daily.filter(d => d.offset > 0 && d.offset <= window[1]).map(d => d.net)) -
        mean(daily.filter(d => d.offset < 0 && d.offset >= window[0]).map(d => d.net)) };
    });
    const groupMean = group => mean(changes.filter(row => row.group === group).map(row => row.change));
    return { fitId, window, changes, coefficient: groupMean('event') - groupMean('comparison'),
      eligibleRowIds: eligible.map(row => row.id), clusterUnit: 'firm', clusteredSE: null };
  });
  return { dataId: 'firm-event-ledger@1', aligned, exclusionWindow,
    exclusions: aligned.filter(reason).map(row => [row.id, reason(row)]), coefficientTable };
}

export function weakIV() {
  const keys = ['A', 'B', 'C', 'D'];
  const changes = keys.map((firm, i) => {
    const z = [-1, -1, 1, 1][i];
    const u = [-1, 1, -1, 1][i];
    return { firm, z, x: z + 4 * u, y: 2 * z + u };
  });
  const rows = changes.flatMap(({ firm, z, x, y }) => [{ firm, year: 2030, z: 0, x: 0, y: 0 }, { firm, year: 2031, z, x, y }]);
  const differences = rows.filter(r => r.year === 2031).map(post => {
    const pre = rows.find(r => r.firm === post.firm && r.year === 2030);
    return { z: post.z - pre.z, x: post.x - pre.x, y: post.y - pre.y };
  });
  const zMean = mean(differences.map(r => r.z));
  const xMean = mean(differences.map(r => r.x));
  const zz = sum(differences.map(r => (r.z - zMean) ** 2));
  const zx = sum(differences.map(r => (r.z - zMean) * (r.x - xMean)));
  const slope = zx / zz;
  const sse = sum(differences.map(r => (r.x - xMean - slope * (r.z - zMean)) ** 2));
  const df = differences.length - 2;
  const statistic = slope ** 2 * zz / (sse / df);
  const minimum = 10;
  const warning = statistic < minimum ? 'weak-first-stage-fixture' : null;
  return { rows, estimate: { fitId: 'first-difference-iv@1', ratio: sum(differences.map(r => (r.z - zMean) * r.y)) / zx,
    firstStage: { slope, statistic, df, minimum, covariance: 'homoskedastic across firm differences' }, warning,
    causalConclusion: null } };
}

export function predictiveInfluence() {
  const rows = [0, 0, 0, 0, 0, 0, 0, 0, 8];
  const influenceLimit = 0.5;
  const closeLimit = 0.1;
  const models = [1, 1.05].map((priorVariance, index) => {
    const location = values => sum(values) / (values.length + 1 / priorVariance);
    const full = location(rows);
    const variance = 1 + 1 / (rows.length - 1 + 1 / priorVariance);
    const cases = rows.map((value, i) => {
      const fit = location(rows.filter((_, j) => j !== i));
      return { rowId: `score-${i}`, shift: Math.abs(full - fit),
        logScore: -0.5 * (Math.log(2 * Math.PI * variance) + (value - fit) ** 2 / variance) };
    });
    return { fitId: `score-model-${index + 1}@1`, priorVariance, totalLogScore: sum(cases.map(row => row.logScore)),
      flaggedCases: cases.filter(row => row.shift > influenceLimit) };
  });
  const gap = Math.abs(models[0].totalLogScore - models[1].totalLogScore);
  const warning = models.some(m => m.flaggedCases.length) ? 'influential-case' : null;
  return { rows, models, gap, closeLimit, influenceLimit, warning, rankingStatus: warning ? 'blocked' : 'not-evaluated', rank: null };
}

export function holdoutCalibration() {
  const seed = 617;
  let state = seed;
  const uniform = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) + 0.5) / 2 ** 32;
  const scores = n => Array.from({ length: n }, () => 3 + Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform()));
  const train = scores(12);
  const heldOut = scores(64);
  const minimumCoverage = 0.8;
  const fits = [[4, 'Allow a broad location range around zero'], [0.01, 'Stress-test an overly tight location prior around zero']]
    .map(([priorVariance, rationale], index) => {
      const variance = 1 / (train.length + 1 / priorVariance);
      const location = variance * sum(train);
      const halfWidth = 1.96 * Math.sqrt(1 + variance);
      const bounds = [location - halfWidth, location + halfWidth];
      const hits = heldOut.filter(value => value >= bounds[0] && value <= bounds[1]).length;
      const coverage = hits / heldOut.length;
      const warning = coverage < minimumCoverage ? 'failed-holdout-coverage' : null;
      return { fitId: `calibration-fit-${index + 1}@1`, priorVariance, rationale, bounds, hits, n: heldOut.length, coverage,
        warning, interpretation: warning ? 'diagnostic-only' : 'fixture-coverage-only' };
    });
  return { seed, train, heldOut, minimumCoverage, nominalCoverage: 0.95, fits, previousFitId: fits[0].fitId };
}

export function heterogeneity(rows, folds) {
  const groups = [...new Set(rows.map(r => r.group))];
  const support = groups.map(group => [0, 1].map(arm => rows.filter(r => r.group === group && r.arm === arm).length));
  const known = new Set(rows.map(r => r.id));
  const checked = folds.map(({ id, train, heldOut }) => ({ id,
    overlap: [...new Set(heldOut.filter(key => train.includes(key)))],
    unknown: [...new Set([...train, ...heldOut].filter(key => !known.has(key)))],
    malformed: !train.length || !heldOut.length || new Set(train).size !== train.length || new Set(heldOut).size !== heldOut.length }));
  const allHeld = folds.flatMap(fold => fold.heldOut);
  const repeated = [...known].filter(key => allHeld.filter(test => test === key).length > 1);
  const omitted = [...known].filter(key => !allHeld.includes(key));
  const foldFailure = repeated.length > 0 || omitted.length > 0 || known.size !== rows.length ||
    checked.some(fold => fold.overlap.length || fold.unknown.length || fold.malformed);
  return { rows, assignments: folds, folds: checked, repeated, omitted, foldFailure, subgroups: groups.map((group, i) => ({
    group, counts: support[i], supported: Math.min(...support[i]) >= 2,
    status: foldFailure || Math.min(...support[i]) < 2 ? 'blocked' : 'eligible-not-fitted', effect: null, interval: null,
  })) };
}

export function measurement() {
  const scale = { version: 'completion-score-short@1', validationEvidence: null };
  const practicalThreshold = 0.5;
  const effects = [0.18, 0.20, 0.22, 0.20];
  const estimate = mean(effects);
  const se = 0.10 / Math.sqrt(effects.length); // known toy SD by design
  const interval95 = [estimate - 1.96 * se, estimate + 1.96 * se];
  return { scale, effects, estimate, interval95, practicalThreshold, detectable: interval95[0] > 0,
    practicalEstablished: interval95[0] >= practicalThreshold && Boolean(scale.validationEvidence),
    measurementValidated: Boolean(scale.validationEvidence) };
}

export function structural(memo) {
  const observations = [[10, 100], [11, 98]];
  if (!memo?.id || !memo.moments || !memo.restriction || !memo.unresolved) {
    return { estimation: 'blocked-missing-memo', inference: 'pending', runs: [], policy: null };
  }
  const prediction = (price, curvature) => 100 - 2 * (price - 10) + curvature * (price - 10) * (price - 11);
  const runs = [0, -1].map((curvature, i) => ({ id: `demand-${i + 1}@1`, curvature, status: 'evaluated-on-grid',
    loss: sum(observations.map(([price, quantity]) => (prediction(price, curvature) - quantity) ** 2)),
    counterfactual: prediction(15, curvature) }));
  let iterate = 1;
  const iterates = [iterate];
  for (let i = 0; i < 6; i++) iterates.push(iterate *= 2);
  runs.push({ id: 'demand-iterative@1', status: 'iteration-budget-exhausted', iterates, loss: null, counterfactual: null });
  const lossGap = Math.abs(runs[0].loss - runs[1].loss);
  const predictionGap = Math.abs(runs[0].counterfactual - runs[1].counterfactual);
  return { memo, observations, runs, estimation: 'diagnostic-only', uncertainty: null, inference: 'pending',
    counterfactualPrice: 15, lossGap, predictionGap, reasons: [lossGap <= 0.01 && predictionGap >= 5 && 'competing-counterfactuals',
      'failed-run', 'missing-uncertainty'].filter(Boolean), policy: null };
}

export function ordination(permutation) {
  const samples = [
    { id: 'A1', site: 'A', visit: 1, counts: [8, 2] }, { id: 'A2', site: 'A', visit: 2, counts: [5, 5] },
    { id: 'B1', site: 'B', visit: 1, counts: [2, 8] }, { id: 'B2', site: 'B', visit: 2, counts: [4, 6] },
  ];
  const distances = samples.map(a => samples.map(b => sum(a.counts.map((value, i) => Math.abs(value - b.counts[i]))) /
    (sum(a.counts) + sum(b.counts))));
  // With equal totals over two bins, the first sample is an extreme; its distance row is a 1-D embedding.
  const origin = mean(distances[0]);
  const points = samples.map(({ id, site, visit }, i) => ({ id, site, visit, axis1: distances[0][i] - origin }));
  const diversity = samples.map(({ id, counts }) => ({ id, giniSimpson: 1 - sum(counts.map(n => (n / sum(counts)) ** 2)) }));
  return { samples, distances, diversity, points, permutation: permutation === 'unrestricted' ? 'blocked-repeated-sites' : 'not-run' };
}

export function monteCarlo() {
  const seed = 291;
  let state = seed;
  const iid = Array.from({ length: 256 }, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state >= 2 ** 31 ? 1 : -1;
  });
  const stuck = Array(iid.length).fill(1);
  const chains = [iid, stuck].map((draws, i) => ({ id: `sampler-${i + 1}`, draws, stuck: new Set(draws).size === 1 }));
  return { seed, target: { values: [-1, 1], mean: 0, variance: 1 }, chains,
    reference: { chainId: chains[0].id, mean: mean(iid), exactIidMCSE: 1 / Math.sqrt(iid.length) },
    pooled: null, convergence: chains.some(chain => chain.stuck) ? 'blocked' : 'not-established' };
}

export function temporal() {
  const definitions = [
    { id: 'east', months: [1, 2, 3, 4, 5], meaning: 'visits-v1', cycles: [[1, 4, 8, 3, 2], [1, 4, 7, 8, 23], [1, 3, 9, 4, 2]] },
    { id: 'west', months: [2, 3, 4, 5, 6], meaning: 'requests-v2', cycles: [[1, 2, 5, 9, 3], [1, 2, 4, 8, 3], [1, 2, 13, 8, 3]] },
    { id: 'east-proxy', months: [1, 2, 3, 4, 5], meaning: 'counter-v1', cycles: [[1, 2, 3, 8, 3], [1, 2, 3, 7, 3], [1, 2, 3, 9, 3]] },
  ];
  const summaries = definitions.map(({ id, months, cycles }) => {
    const summarize = selected => {
      const profile = months.map((month, i) => ({ month, value: mean(selected.map(cycle => cycle[i])) }));
      return profile.reduce((best, item) => item.value > best.value ? item : best).month;
    };
    const surges = cycles.flatMap((cycle, i) => cycle.flatMap((value, j) => {
      const others = cycles.filter((_, k) => k !== i).map(row => row[j]);
      return value - Math.max(...others) >= 10 ? [{ cycle: i + 1, month: months[j], value }] : [];
    }));
    const profile = months.map((month, i) => ({ month, median: median(cycles.map(row => row[i])) }));
    const peak = profile.reduce((best, item) => item.median > best.median ? item : best).month;
    const omittedCyclePeaks = cycles.map((_, i) => summarize(cycles.filter((__, j) => j !== i)));
    return { id, peak, profile, allCycleMeanPeak: summarize(cycles), omittedCyclePeaks,
      sensitivityRange: [Math.min(...omittedCyclePeaks), Math.max(...omittedCyclePeaks)], surges };
  });
  const [east, west] = definitions;
  const reasons = [JSON.stringify(east.months) !== JSON.stringify(west.months) && 'unequal-windows',
    east.meaning !== west.meaning && 'different-measurement-meaning'].filter(Boolean);
  return { definitions, summaries, commonCutoff: null, reasons };
}

export function replay() {
  const rows = [
    { id: 'A0', group: 'north', arm: 0 }, { id: 'A1', group: 'north', arm: 0 },
    { id: 'A2', group: 'north', arm: 1 }, { id: 'A3', group: 'north', arm: 1 },
    { id: 'B0', group: 'south', arm: 0 }, { id: 'B1', group: 'south', arm: 0 },
  ];
  const folds = [
    { id: 'one', train: ['A1', 'A3', 'B1'], heldOut: ['A0', 'A2', 'B0'] },
    { id: 'two', train: ['A0', 'A2', 'B0'], heldOut: ['A1', 'A3', 'B1'] },
  ];
  const leaking = [folds[0], { ...folds[1], heldOut: [...folds[1].heldOut, 'A0'] }];
  const memo = { id: 'toy-demand-identification@1', moments: 'Mean quantities at prices 10 and 11',
    restriction: 'Shared intercept and adjacent-price slope; compare two fixed curvature candidates',
    unresolved: 'Observed price support does not identify curvature or the large price change' };
  return { accounting: accounting(), weakIV: weakIV(), predictiveInfluence: predictiveInfluence(), holdoutCalibration: holdoutCalibration(),
    heterogeneity: { valid: heterogeneity(rows, folds), leaking: heterogeneity(rows, leaking) }, measurement: measurement(),
    structural: { missingMemo: structural(null), withMemo: structural(memo) },
    ordination: ordination('unrestricted'), monteCarlo: monteCarlo(), temporal: temporal() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(replay(), null, 2));
}
