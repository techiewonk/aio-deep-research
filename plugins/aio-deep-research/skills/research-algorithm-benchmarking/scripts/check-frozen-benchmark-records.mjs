// Bounded toy-record arithmetic and local round trips; no engine, device or candidate code execution.
export function resourcePreflight(arms, limitMiB) {
  return arms.map(({ id, telemetry, partial }) => ({
    id, snapshot: { ...telemetry }, limitMiB, partial: [...partial],
    decision: telemetry.gpuUsedMiB > limitMiB ? 'reject-arm' : 'eligible',
    completion: 'unobserved',
  }));
}

// Fit continuous broken lines on the fixed grid, then resample repeats within each scale.
export function scalingRegime(trace, forecastScale, seed = 17) {
  const scales = trace.map(row => row.scale);
  const cuts = scales.slice(2, -2);
  function fit(means, cut) {
    const cols = scales.map(x => [1, x, Math.max(0, x - cut)]);
    const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
    const predictors = [0, 1, 2].map(j => cols.map(row => row[j]));
    const m = predictors.map(p => [...predictors.map(q => dot(p, q)), dot(p, means)]);
    for (let j = 0; j < 3; j++) {
      const pivot = m[j][j];
      m[j] = m[j].map(v => v / pivot);
      for (let i = 0; i < 3; i++) if (i !== j) {
        const factor = m[i][j];
        m[i] = m[i].map((v, k) => v - factor * m[j][k]);
      }
    }
    const beta = m.map(row => row[3]);
    return means.reduce((sum, y, i) => sum + (y - dot(cols[i], beta)) ** 2, 0);
  }
  const select = means => cuts.map(cut => ({ cut, error: fit(means, cut) }))
    .sort((a, b) => a.error - b.error || a.cut - b.cut)[0].cut;
  const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const draws = Array.from({ length: 128 }, () => select(trace.map(({ ticks }) =>
    mean(ticks.map(() => ticks[Math.floor(next() * ticks.length)]))))).sort((a, b) => a - b);
  const bounds = [scales[0], scales.at(-1)];
  return { breakpoint: select(trace.map(row => mean(row.ticks))), bounds,
    interval: [draws[3], draws[124]], draws,
    forecast: forecastScale < bounds[0] || forecastScale > bounds[1] ? 'outside-measured-scale' : 'within-measured-scale' };
}

// Exact reference scans all vectors; the toy index restricts search by a stored bucket.
export const encodeIndex = entries => JSON.stringify(entries);
export function compareRetrieval(entries, serialized, query, k) {
  const rank = rows => rows.map(({ id, xy }) => ({ id,
    distance: xy.reduce((sum, v, i) => sum + (v - query[i]) ** 2, 0) }))
    .sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, k).map(row => row.id);
  const approx = rows => rank(rows.filter(row => row.bucket === Math.floor(query[0])));
  const exact = rank(entries);
  const before = approx(entries);
  const reload = JSON.parse(serialized);
  const after = approx(reload);
  const recall = ids => ids.filter(id => exact.includes(id)).length / k;
  const inventory = rows => rows.map(row => row.id).sort();
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return { exact, before, after, recallBefore: recall(before), recallAfter: recall(after),
    sameIds: equal(inventory(entries), inventory(reload)) && equal(before, after),
    sameRecall: recall(before) === recall(after) };
}

export function compressionReport(baseline, candidate) {
  const sparsity = weights => weights.filter(w => w === 0).length / weights.length;
  return { target: candidate.target, observed: sparsity(candidate.weights), baselineSparsity: sparsity(baseline.weights),
    bytesSaved: baseline.bytes - candidate.bytes, latencyGainMs: baseline.latencyMs - candidate.latencyMs,
    qualityDelta: candidate.quality - baseline.quality,
    missingLineage: ['calibrationRevision', 'measurementRevision'].filter(key => !candidate[key]) };
}

// Windows include all load (even failed requests); only valid responses earn token credit.
const nearestRank = (xs, p) => xs.length ? [...xs].sort((a, b) => a - b)[Math.ceil(p * xs.length) - 1] : null;
export function servingTrace(expected, runs) {
  const rows = runs.map(run => {
    const { id, policy, state, precision, parallelism, windowMs } = run;
    const row = { id, policy, state, precision, parallelism };
    if (run.engine !== expected.engine || run.schema !== expected.schema || run.model !== expected.model) {
      return { ...row, status: 'incompatible-manifest' };
    }
    const valid = request => Number.isSafeInteger(request.id) && request.response?.id === request.id &&
      typeof request.response.text === 'string' &&
      request.response.text.length > 0 && Number.isSafeInteger(request.response.tokens) && request.response.tokens > 0 &&
      [request.sentMs, request.firstMs, request.doneMs].every(Number.isFinite) &&
      0 <= request.sentMs && request.sentMs <= request.firstMs && request.firstMs <= request.doneMs && request.doneMs <= windowMs;
    const accepted = run.requests.filter(valid);
    return { ...row, status: 'ok', accepted: accepted.map(r => r.id),
      rejected: run.requests.filter(r => !accepted.includes(r)).map(r => r.id),
      ttftP50Ms: nearestRank(accepted.map(r => r.firstMs - r.sentMs), 0.5),
      tailP95Ms: nearestRank(accepted.map(r => r.doneMs - r.sentMs), 0.95),
      tokensPerSecond: accepted.reduce((sum, r) => sum + r.response.tokens, 0) * 1000 / windowMs };
  });
  return rows;
}

export function factorialAblation(arms, frozenControls) {
  const byCell = new Map(arms.map(arm => [arm.cell, arm]));
  const cells = ['00', '10', '01', '11'];
  if (arms.length !== 4 || !cells.every(key => byCell.has(key) && Number.isFinite(byCell.get(key).score))) {
    throw new Error('four distinct scored cells required');
  }
  const [off, a, b, both] = cells.map(key => byCell.get(key));
  const mismatches = arms.flatMap(arm => Object.entries(frozenControls)
    .filter(([field, value]) => !Object.hasOwn(arm.controls, field) || arm.controls[field] !== value)
    .map(([field]) => ({ cell: arm.cell, field })));
  const contrast = both.score - a.score - b.score + off.score;
  return { contrast, mismatches, attributedInteraction: mismatches.length ? null : contrast };
}

export const tuningView = records => records.filter(row => row.split === 'development')
  .map(({ id, score }) => ({ id, score }));

// Grading outcomes are booleans, not candidate bodies. Reject k per task; never mix languages.
export function passAtK(tasks, k) {
  if (!Number.isSafeInteger(k) || k < 1) throw new Error('invalid k');
  const rows = tasks.map(({ id, language, grades, generationRevision, gradingRevision, suiteRevision }) => {
    if (!grades.every(g => typeof g === 'boolean')) throw new Error('pregraded outcomes required');
    const n = grades.length;
    const c = grades.filter(Boolean).length;
    const row = { id, language, n, c, generationRevision, gradingRevision, suiteRevision };
    if (k > n) return { ...row, status: 'insufficient-samples', pass: null };
    let miss = 1;
    for (let i = 0; i < k; i++) miss *= Math.max(0, n - c - i) / (n - i);
    return { ...row, status: 'ok', pass: 1 - miss };
  });
  const byLanguage = Array.from(new Set(rows.map(row => row.language)), language => {
    const all = rows.filter(row => row.language === language);
    const valid = all.filter(row => row.status === 'ok');
    return { language, included: valid.length, excluded: all.length - valid.length,
      mean: valid.length ? valid.reduce((sum, row) => sum + row.pass, 0) / valid.length : null };
  });
  return { rows, byLanguage };
}

export function scoreFrozenFirst(tasks) {
  const rows = tasks.map(({ id, candidates, frozenCandidateId }) => {
    const candidate = candidates.find(row => row.id === frozenCandidateId);
    if (!candidate) return { id, status: 'missing', scored: 0, correct: null };
    if (typeof candidate.correct !== 'boolean') throw new Error('pregraded outcome required');
    return { id, status: 'scored', scored: 1, correct: candidate.correct };
  });
  return { rows, missing: rows.filter(row => row.status === 'missing').length,
    correct: rows.filter(row => row.correct === true).length, total: rows.length };
}
