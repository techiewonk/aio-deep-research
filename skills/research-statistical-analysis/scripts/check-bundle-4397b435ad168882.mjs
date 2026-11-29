import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const version = 'normal-contrast-replay@1';
const seed = 71233;
const drawsPerChain = 512;
const replicates = 2048;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sum = values => values.reduce((a, b) => a + b, 0);
const mean = values => sum(values) / values.length;
const ss = (values, center) => sum(values.map(x => (x - center) ** 2));
const variance = values => ss(values, mean(values)) / (values.length - 1);

function normals(stream) {
  let state = Number.parseInt(hash([seed, stream]).slice(0, 8), 16);
  const uniform = () => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) + 0.5) / 2 ** 32;
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

function dataset(hierarchical) {
  const id = hierarchical ? 'school-scores@1' : 'practice-scores@1';
  const normal = normals(id);
  const schoolVariance = hierarchical ? 1 : 0;
  const groups = hierarchical ? 6 : 12; // independent units per arm
  const size = hierarchical ? 4 : 1;
  const planted = 2;
  const rows = [-0.5, 0.5].flatMap(arm => Array.from({ length: groups }, (_, i) => {
    const unit = `${arm > 0 ? 'B' : 'A'}${i + 1}`;
    const effect = hierarchical ? normal() : 0;
    return Array.from({ length: size }, (_, j) => ({ id: `${unit}-${j + 1}`, unit, arm,
      score: arm * planted + effect + normal() }));
  }).flat());
  const observed = mean(rows.filter(row => row.arm > 0).map(row => row.score)) -
    mean(rows.filter(row => row.arm < 0).map(row => row.score));
  return { id, sha256: hash(rows), rows, planted, schoolVariance, individualVariance: 1,
    observed, contrastVariance: 2 * (schoolVariance + 1 / size) / groups };
}

const priors = {
  regular: { mean: 0, sd: 2.5, rationale: 'Allow moderate effects in either arm.' },
  modest: { mean: 1, sd: 1.5, rationale: 'Stress sensitivity to a modest positive effect.' },
  extreme: { mean: 12, sd: 0.2, rationale: 'Negative control: predicts unrealistically large contrasts.' },
  tight: { mean: -3, sd: 0.1, rationale: 'Stress sensitivity to strong, contrary prior information.' },
};

// Classical split R-hat, not rank-normalized. ESS is the minimum of the four
// per-chain lag estimates, not bulk/tail ESS or evidence of convergence by itself.
function diagnostics(chains) {
  const n = drawsPerChain / 2;
  const halves = chains.flatMap(chain => [chain.slice(0, n), chain.slice(n)]);
  const within = mean(halves.map(variance));
  const between = n * variance(halves.map(mean));
  const splitRhat = within > 0 ? Math.sqrt(((n - 1) * within + between) / (n * within)) : null;
  const ess = chains.map(chain => {
    const center = mean(chain);
    const centered = chain.map(x => x - center);
    const energy = ss(centered, 0);
    if (!(energy > 0)) return null;
    let positive = 0;
    for (let lag = 1; lag <= drawsPerChain / 4; lag++) {
      let correlation = 0;
      for (let i = lag; i < drawsPerChain; i++) correlation += centered[i] * centered[i - lag];
      if (correlation <= 0) break;
      positive += correlation / energy;
    }
    return drawsPerChain / (1 + 2 * positive);
  });
  const minChainEss = ess.includes(null) ? null : Math.min(...ess);
  return { splitRhat, minChainEss, chainEss: ess,
    status: splitRhat !== null && splitRhat <= 1.05 && minChainEss !== null && minChainEss >= 100 ? 'pass' : 'fail',
    divergences: { status: 'not-applicable-to-gaussian-ar-kernel', count: null } };
}

function interval(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return [sorted[Math.floor(0.025 * sorted.length)], sorted[Math.floor(0.975 * sorted.length)]];
}

function fit(data, priorId, rho = 0) {
  const prior = priors[priorId];
  const runtime = { node: process.versions.node, v8: process.versions.v8, platform: process.platform, arch: process.arch };
  const fitId = `${data.id}/${priorId}/${rho ? 'slow' : 'iid'}`;
  const info = { version, runtime, seed, fitId, inputSha256: data.sha256, priorId, prior: { ...prior }, rho, drawsPerChain, replicates };
  const de = Math.sqrt(data.contrastVariance);
  const priorPredictiveNormal = normals([fitId, 'prior predictive']);
  const priorPredictive = Array.from({ length: replicates }, () => prior.mean +
    prior.sd * priorPredictiveNormal() + de * priorPredictiveNormal());
  const inBounds = priorPredictive.filter(d => Math.abs(d) <= 6).length;
  const priorCheck = { bounds: [-6, 6], requiredFraction: 0.9, inBounds, total: replicates,
    interval95: interval(priorPredictive), status: inBounds / replicates >= 0.9 ? 'pass' : 'fail' };
  const v = 1 / (1 / data.contrastVariance + 1 / prior.sd ** 2);
  const m = v * (data.observed / data.contrastVariance + prior.mean / prior.sd ** 2);
  const chains = Array.from({ length: 4 }, (_, i) => {
    const normal = normals([fitId, 'chain', i]);
    let state = i % 2 ? 8 : -8;
    return Array.from({ length: drawsPerChain }, () => {
      state = rho * state + Math.sqrt(1 - rho ** 2) * normal();
      return m + Math.sqrt(v) * state;
    });
  });
  const sampling = diagnostics(chains);
  const draws = chains.flat();
  const noise = normals([fitId, 'posterior predictive']);
  const predictiveInterval = interval(draws.map(d => d + de * noise()));
  const posteriorCheck = { observed: data.observed, interval95: predictiveInterval,
    total: draws.length, status: sampling.status !== 'pass' ? 'diagnostic-only' :
      data.observed >= predictiveInterval[0] && data.observed <= predictiveInterval[1] ? 'pass' : 'fail' };
  const blockers = [priorCheck.status === 'fail' && 'implausible-prior-predictive',
    sampling.status === 'fail' && 'poor-mixing', posteriorCheck.status === 'fail' && 'posterior-predictive-misfit'].filter(Boolean);
  const estimand = 'B minus A expected score for a new independent unit';
  return { ...info, estimand, dataId: data.id, drawSha256: hash({ ...info, chains }), chains,
    priorCheck, sampling, posteriorCheck, blockers,
    posterior: blockers.length ? null : { mean: mean(draws), interval95: interval(draws) },
    comparison: { priorSensitivity: blockers.length ? 'blocked' : 'eligible',
      modelRanking: blockers.length ? 'blocked' : 'not-evaluated' } };
}

function sensitivity(left, right) {
  const fitIds = [left.fitId, right.fitId];
  if (left.inputSha256 !== right.inputSha256 || left.dataId !== right.dataId || left.estimand !== right.estimand) {
    return { fitIds, status: 'blocked', reason: 'data-or-estimand-mismatch', meanShift: null };
  }
  const blocked = [left, right].filter(run => run.comparison.priorSensitivity !== 'eligible');
  if (blocked.length) return { fitIds, status: 'blocked', blockedFitIds: blocked.map(run => run.fitId), meanShift: null };
  return { fitIds, status: 'eligible', meanShift: right.posterior.mean - left.posterior.mean };
}

export function replayFirst() {
  const school = dataset(true);
  const simple = dataset(false);
  const schoolGood = fit(school, 'regular');
  const schoolSlow = fit(school, 'regular', 0.9999);
  const good = fit(simple, 'regular');
  const alternative = fit(simple, 'modest');
  const slow = fit(simple, 'regular', 0.9999);
  const dualFailure = fit(simple, 'extreme', 0.9999);
  return { school, simple, schoolGood, schoolSlow, good, alternative, slow, dualFailure,
    healthyComparison: sensitivity(good, alternative), withheldComparison: sensitivity(good, slow),
    dualFailureComparison: sensitivity(good, dualFailure), mismatch: sensitivity(good, schoolGood) };
}

function groupedOls() {
  const dataId = 'clustered-practice-scores@1';
  const next = normals(dataId);
  const rows = [-1, 1].flatMap(z => Array.from({ length: 4 }, (_, pair) => {
    const sign = next() < 0 ? -1 : 1;
    return [sign, -sign].flatMap((u, i) => {
      const cluster = `${z}:${pair}:${i}`;
      const e = next() < 0 ? -0.5 : 0.5;
      return [-1, 1].flatMap(w => [e, -e].map((noise, j) => {
        const x = z + w;
        return { id: `${cluster}:${w}:${j}`, cluster, z, x, score: 2 * x + 0.5 * z + 3 * u + noise };
      }));
    });
  }).flat());
  const x = rows.map(row => row.x);
  const y = rows.map(row => row.score);
  const z = rows.map(row => row.z);
  const cross = (a, b) => {
    const ma = mean(a), mb = mean(b);
    return sum(a.map((v, i) => (v - ma) * (b[i] - mb)));
  };
  const sxx = cross(x, x), sxz = cross(x, z), sxy = cross(x, y), szz = cross(z, z);
  const slope = sxy / sxx;
  const intercept = mean(y) - slope * mean(x);
  const residuals = rows.map(row => row.score - intercept - slope * row.x);
  const rss = ss(residuals, 0);
  const clusterScores = new Map();
  const xMean = mean(x);
  rows.forEach(({ cluster, x }, i) => {
    clusterScores.set(cluster, (clusterScores.get(cluster) ?? 0) + (x - xMean) * residuals[i]);
  });
  const n = rows.length;
  const clusters = clusterScores.size;
  const cr1Factor = clusters / (clusters - 1) * (n - 1) / (n - 2);
  const fitId = `${dataId}/pooled`;
  return { seed, dataId, inputSha256: hash(rows), rows, clusters, fitId, eligibleRowIds: rows.map(row => row.id),
    iid: { fitId, slope, standardError: Math.sqrt(rss / ((n - 2) * sxx)) },
    cluster: { fitId, slope, standardError: Math.sqrt(cr1Factor * ss([...clusterScores.values()], 0) / sxx ** 2),
      convention: 'one-way CR1', unit: 'cluster', cr1Factor },
    adjustment: { fitId: `${dataId}/adjust-z`, covariate: 'z',
      slope: (sxy - sxz * cross(z, y) / szz) / (sxx - sxz ** 2 / szz) },
    interpretation: 'descriptive-only', identification: 'not-justified-by-fit-or-covariance' };
}

export function replaySecond() {
  const first = replayFirst();
  const { simple, good } = first;
  const implausible = fit(simple, 'extreme');
  const misfit = { ...fit(simple, 'tight'), previousFitId: good.fitId, previousDrawSha256: good.drawSha256 };
  return { ...first, implausible, misfit, revisionHistory: [good.fitId, misfit.fitId],
    predictiveFailureComparison: sensitivity(good, misfit), implausibleComparison: sensitivity(good, implausible),
    groupedOls: groupedOls() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.slice(2).some(arg => arg !== '--draws') || process.argv.length > 3) {
    console.error('Usage: node check-bundle-4397b435ad168882.mjs [--draws]');
    process.exitCode = 1;
  } else {
    const includeDraws = process.argv.includes('--draws');
    console.log(JSON.stringify(replaySecond(), (key, value) => !includeDraws && key === 'chains' ? undefined : value, 2));
  }
}
