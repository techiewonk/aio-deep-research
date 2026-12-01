import { createHash } from 'node:crypto';

const sha256 = data => createHash('sha256').update(data).digest('hex');
const fingerprint = '2bd0708927b35d1cf10ff2f4c641188cabeb568d6630256f3072c41c4c7f7d65';
const ids = ['P1', 'P2', 'P3', 'P4'];
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const sum = values => values.reduce((total, value) => total + value, 0);
const mean = values => sum(values) / values.length;
const sorted = values => [...values].sort((a, b) => a - b);
const median = values => mean([values[Math.floor((values.length - 1) / 2)], values[Math.floor(values.length / 2)]]);
const intervalDifference = (left, right) => [right[0] - left[1], right[1] - left[0]];

function parse(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const fences = lines.flatMap((line, i) => line.trim() === '```json' ? [i] : []);
  const [start] = fences;
  requireThat(fences.length === 1 && lines[start] === '```json' && lines[start + 2] === '```',
    'Expected one canonical single-line JSON declaration.');
  const payload = lines[start + 1];
  const value = JSON.parse(payload);
  requireThat(JSON.stringify(value) === payload, 'Expected canonical JSON.');
  const bootstrap = value?.bootstrap;
  requireThat(bootstrap?.unit === 'participant-id', 'The resampling unit must be participant-id, not a visit row.');
  requireThat(Array.isArray(bootstrap.firstDraw) && bootstrap.firstDraw.length === ids.length &&
    bootstrap.firstDraw.every(id => ids.includes(id)), 'Draw checkpoint must contain only participant IDs, not visit-row IDs.');
  requireThat(sha256(payload) === fingerprint, 'Frozen synthetic declaration differs.');
  return value;
}

function stream(seed) {
  let state = seed;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
}

function choose(n, k) {
  let coefficient = 1;
  for (let i = 1; i <= k; i++) coefficient = coefficient * (n - i + 1) / i;
  return coefficient;
}

function medianArm(values) {
  const n = values.length;
  const outcomes = 2 ** n;
  let tailCount = 0;
  let rank = 0;
  for (let k = 0; k < n / 2; k++) {
    const nextTail = tailCount + choose(n, k);
    if (80 * nextTail > outcomes) break; // at most .0125 per tail
    tailCount = nextTail;
    rank = k + 1;
  }
  requireThat(rank > 0, 'No finite rank interval for this replay size.');
  const ordered = sorted(values);
  const estimate = median(ordered);
  return { observations: values, n, estimate, leftTail: estimate - ordered[0], rightTail: ordered[n - 1] - estimate,
    ranks: [rank, n + 1 - rank], interval: [ordered[rank - 1], ordered[n - rank]],
    coverage: 1 - 2 * tailCount / outcomes };
}

function skewedFallback({ seeds, sizes }) {
  const arms = seeds.map((seed, i) => {
    const next = stream(seed);
    return medianArm(Array.from({ length: sizes[i] }, () => 2 * i + 100 * (next() / 2 ** 32) ** 4));
  });
  const gate = { minimumSizeForNonFallback: 10, rightToLeftThreshold: 3,
    sparse: Math.min(...sizes) < 10, rightSkewed: arms.map(a => a.rightTail > 3 * a.leftTail) };
  requireThat(gate.sparse && gate.rightSkewed.every(Boolean), 'Prespecified rank fallback did not trigger.');
  const [a, b] = arms;
  return { method: 'conservative rank interval for independent medians', gate, estimand: 'median B minus median A',
    unit: 'points', arms, estimate: b.estimate - a.estimate, interval: intervalDifference(a.interval, b.interval),
    coverageLowerBound: a.coverage + b.coverage - 1 };
}

function resample({ unit, seed, replicates, firstDraw, rows }) {
  const people = ids.map(id => rows.filter(row => row[1] === id));
  const endpoints = [['latency-change', 'ms'], ['score-change', 'points']];
  const participantMeans = endpoints.map((_, i) => people.map(visits => mean(visits.map(row => row[i + 2]))));
  const next = stream(seed);
  const picks = Array.from({ length: replicates }, () => ids.map(() => next() >>> 30));
  const draws = picks.map(draw => draw.map(i => ids[i]));
  requireThat(draws[0].every((id, i) => id === firstDraw[i]), 'First draw does not match the seed checkpoint.');
  const familyAlpha = 0.05;
  const tail = familyAlpha / (2 * endpoints.length);
  const quantile = (ordered, p) => ordered[Math.ceil(ordered.length * p) - 1];
  return { method: 'participant percentile bootstrap', unit, seed, replicates, participantCount: ids.length, rowCount: rows.length,
    firstDraw: draws[0], firstDrawRows: picks[0].map(i => people[i].map(row => row[0])),
    drawsSha256: sha256(JSON.stringify(draws)),
    family: { ids: endpoints.map(([id]) => id), nominalLevel: 1 - familyAlpha,
      adjustment: 'Bonferroni nominal percentile levels', perEndpointLevel: 1 - 2 * tail },
    results: endpoints.map(([id, effectUnit], i) => {
      const values = participantMeans[i];
      const ordered = sorted(picks.map(draw => mean(draw.map(j => values[j]))));
      return { id, effectUnit, estimate: mean(values), interval: [quantile(ordered, tail), quantile(ordered, 1 - tail)] };
    }) };
}

function binomialLower(n, x) {
  if (x === 0) return 0;
  let lo = 0;
  let hi = 1;
  for (let step = 0; step < 52; step++) {
    const p = (lo + hi) / 2;
    let tail = 0;
    for (let k = x; k <= n; k++) tail += choose(n, k) * p ** k * (1 - p) ** (n - k);
    if (tail < 0.0125) lo = p;
    else hi = p;
  }
  return (lo + hi) / 2;
}

function plannedPrecision({ sparse, continuous }) {
  return {
    sparse: { method: 'conservative risk-difference interval at anticipated counts', unit: 'percentage points',
      rates: sparse.rates, targetHalfWidth: sparse.targetHalfWidth, scenarios: sparse.designs.map(sizes => {
        const counts = sizes.map((n, i) => n * sparse.rates[i][0] / sparse.rates[i][1]);
        const [a, b] = sizes.map((n, i) => [binomialLower(n, counts[i]), 1 - binomialLower(n, n - counts[i])]);
        const interval = intervalDifference(a, b).map(x => 100 * x);
        const halfWidth = (interval[1] - interval[0]) / 2;
        return { sizes, counts, interval, halfWidth, meetsTarget: halfWidth <= sparse.targetHalfWidth };
      }) },
    continuous: { method: 'known-SD normal half-width', unit: 'points', sigmas: continuous.sigmas,
      targetHalfWidth: continuous.targetHalfWidth, scenarios: continuous.designs.map(sizes => {
        const halfWidth = 1.959963984540054 * Math.sqrt(sum(sizes.map((n, i) => continuous.sigmas[i] ** 2 / n)));
        return { sizes, halfWidth, meetsTarget: halfWidth <= continuous.targetHalfWidth };
      }) },
  };
}

try {
  requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe the bundled Markdown replay into the checker.');
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    requireThat(length <= 8192, 'Replay exceeds 8 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('Replay must be valid UTF-8.'); }
  const { skewed, bootstrap, planning } = parse(text);
  console.log(JSON.stringify({ schemaVersion: 1, kind: 'synthetic-resampling-and-precision',
    inputSha256: sha256(bytes), fixtureSha256: fingerprint, skewed: skewedFallback(skewed),
    bootstrap: resample(bootstrap), planning: plannedPrecision(planning) }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
