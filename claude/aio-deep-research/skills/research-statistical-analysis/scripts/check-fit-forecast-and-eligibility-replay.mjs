import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { replayClusteredBinarySeparation } from './check-clustered-binary-separation-replay.mjs';

const sum = values => values.reduce((a, b) => a + b, 0);
const mean = values => sum(values) / values.length;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;

function countFit(fitId, revision, rows, excludedId = null) {
  const eligible = rows.filter(r => r.id !== excludedId);
  const eligibleRowIds = eligible.map(r => r.id);
  const stats = [0, 1].map(group => {
    const g = eligible.filter(r => r.group === group);
    const count = sum(g.map(r => r.count));
    return { count, rate: count / sum(g.map(r => r.exposure)) };
  });
  const provenance = { fitId, revision, inputSha256: sha(rows), eligibleRowIds, excludedRowIds: excludedId ? [excludedId] : [] };
  if (stats.some(s => !(s.rate > 0)) || eligible.length <= 2) {
    return { ...provenance, status: 'no-supported-finite-fit', terms: null };
  }
  const pearson = sum(eligible.map(r => {
    const fitted = r.exposure * stats[r.group].rate;
    return (r.count - fitted) ** 2 / fitted;
  }));
  const df = eligible.length - 2;
  const logRateRatio = Math.log(stats[1].rate / stats[0].rate);
  const offset = 'log(exposure)';
  // Deliberately a toy release rule, not a formal dispersion test.
  if (pearson / df > 2) {
    return { ...provenance, offset, pearson, df, logRateRatio, status: 'excess-dispersion', terms: null };
  }
  const widths = [1 / stats[0].count, 1 / stats[0].count + 1 / stats[1].count];
  const terms = ['intercept', 'B-minus-A'].map((term, i) => {
    const estimate = i ? logRateRatio : Math.log(stats[0].rate);
    const half = 1.959963984540054 * Math.sqrt(widths[i]);
    return { term, estimate, interval: [estimate - half, estimate + half] };
  });
  return { ...provenance, offset, pearson, df, logRateRatio, status: 'accepted-for-toy-export',
    intervalMethod: 'model-based 95% Wald on log-rate scale', terms };
}

function compareRows(left, right) {
  const leftOnly = left.eligibleRowIds.filter(id => !right.eligibleRowIds.includes(id));
  const rightOnly = right.eligibleRowIds.filter(id => !left.eligibleRowIds.includes(id));
  const reason = leftOnly.length || rightOnly.length ? 'unequal-eligible-rows' :
    left.inputSha256 !== right.inputSha256 || left.revision !== right.revision ? 'unequal-input-revision' :
      [left, right].some(f => f.status !== 'accepted-for-toy-export') ? 'fit-not-accepted' : null;
  return { fitIds: [left.fitId, right.fitId], leftOnly, rightOnly, reason, status: reason ? 'blocked' : 'row-gate-passed' };
}

const reference = ({ fitId, revision, inputSha256, intervalMethod, eligibleRowIds }) =>
  ({ fitId, revision, inputSha256, intervalMethod, eligibleRowIds });

export function reconcileExports(fit, table, appendix) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const terms = fit.terms;
  return fit.status === 'accepted-for-toy-export' &&
    same(table.reference, reference(fit)) && same(appendix.reference, reference(fit)) &&
    same(table.rows, terms.map(({ term, estimate, interval }) => ({ term, estimate, interval }))) &&
    same(appendix.records, Object.fromEntries(terms.map(({ term, estimate, interval: [lower, upper] }) =>
      [term, { estimate, lower, upper }])));
}

function regression() {
  const make = counts => counts.map((count, i) => ({ id: `ticket-${i + 1}`, group: Number(i >= 4),
    exposure: [1, 2, 1, 2, 2, 1, 2, 1][i], count }));
  const spread = make([1, 2, 1, 2, 0, 0, 18, 0]);
  const clean = make([1, 2, 1, 2, 5, 4, 7, 2]);
  const overdispersed = countFit('count-wide', 'ticket-spread-v1', spread);
  const incomplete = countFit('count-trimmed', 'ticket-spread-v1', spread, 'ticket-2');
  const accepted = countFit('count-clean', 'ticket-control-v1', clean);
  const table = { reference: reference(accepted), rows: structuredClone(accepted.terms) };
  const appendix = { reference: reference(accepted), records: Object.fromEntries(accepted.terms.map(
    ({ term, estimate, interval: [lower, upper] }) => [term, { estimate, lower, upper }])) };
  const binary = replayClusteredBinarySeparation(readFileSync(new URL('../assets/clustered-binary-separation-replay.md', import.meta.url)));
  return { binary, overdispersed, incomplete, accepted, comparison: compareRows(overdispersed, incomplete),
    table, appendix, reconciled: reconcileExports(accepted, table, appendix) };
}

// The join key includes the outcome version. A forecast must be frozen before the target deadline,
// and the matching outcome must have matured and become available by the evaluation date.
export function scoreForecasts(trials, asOf, { training = [], trainedThrough = null } = {}) {
  const trained = new Set(training);
  const records = trials.map(({ id, target, due, revision, forecast: f, outcome: o }) => {
    const reason = !f ? 'absent-forecast' :
      f.target !== target || f.due !== due || f.revision !== revision ||
      (o && (o.target !== target || o.due !== due || o.revision !== revision)) ? 'mismatched-target-or-revision' :
        !day(f.issued) || !day(due) || f.issued >= due || !Number.isFinite(f.p) || f.p < 0 || f.p > 1 ? 'invalid-forecast' :
          !day(asOf) || due > asOf || !o || !day(o.available) || o.available > asOf || o.available < due ||
          ![0, 1].includes(o.value) ? 'unresolved-outcome' :
            trained.has(id) || (trainedThrough !== null && (!day(trainedThrough) || f.issued <= trainedThrough)) ? 'not-out-of-training' : null;
    const lineage = { id, target, due, revision, asOf, issued: f?.issued ?? null,
      forecastRevision: f?.revision ?? null, outcomeRevision: o?.revision ?? null, available: o?.available ?? null };
    return reason ? { ...lineage, status: 'untestable', reason } :
      { ...lineage, status: 'scorable', forecaster: f.forecaster, p: f.p, observed: o.value, brier: (f.p - o.value) ** 2 };
  });
  const bands = [...new Set(trials.flatMap(t => t.forecast ? [t.forecast.forecaster] : []))].flatMap(forecaster =>
    [false, true].map(high => {
      const r = records.filter(r => r.forecaster === forecaster && (r.p >= 0.5) === high);
      return { forecaster, band: high ? '[0.5,1]' : '[0,0.5)', n: r.length, meanProbability: r.length ? mean(r.map(x => x.p)) : null,
        eventFraction: r.length ? mean(r.map(x => x.observed)) : null };
    }));
  return { records, bands };
}

function forecasting() {
  const key = (target, due) => ({ target, due, revision: 'v1' });
  const first = key('early', '2030-01-10');
  const later = key('later', '2030-02-10');
  const future = key('future', '2030-03-10');
  const trial = (id, k, issued, p, value, forecaster = 'A') => ({ id, ...k,
    forecast: issued ? { ...k, issued, p, forecaster } : null,
    outcome: value === null ? null : { ...k, available: k.due, value } });
  const a = trial('early-a', first, '2030-01-05', 0.8, 1);
  const absent = trial('absent', first, null, null, 1);
  const mismatch = trial('mismatch', first, '2030-01-05', 0.7, 1);
  mismatch.outcome.revision = 'v2';
  const b = trial('early-b', first, '2030-01-05', 0.2, 1, 'B');
  const next = trial('later', later, '2030-02-05', 0.6, 0);
  const unresolved = trial('future', future, '2030-02-05', 0.3, null);
  const asOf = '2030-02-15';
  const fit = scoreForecasts([a, b], '2030-01-10').records;
  const shift = mean(fit.map(r => r.observed - r.p));
  const corrected = [a, b, next, unresolved].map(t => ({ ...t, forecast: { ...t.forecast,
    p: Math.max(0, Math.min(1, t.forecast.p + shift)), forecaster: 'shared-offset-v2' } }));
  return { trialGate: scoreForecasts([a, absent, mismatch], asOf),
    original: scoreForecasts([a, b, next, unresolved], asOf),
    refit: { shift, trainedThrough: '2030-01-10', training: [a.id, b.id],
      ...scoreForecasts(corrected, asOf, { training: [a.id, b.id], trainedThrough: '2030-01-10' }) } };
}

function eventStudy() {
  const raw = [100, 100, 51, 51, 54, 54];
  const splitDay = 2;
  const adjusted = raw.map((p, day) => day < splitDay ? p / 2 : p);
  const benchmarks = [
    ['alpha', [100, 100, 102, 102, null, 102]],
    ['beta', [100, 100, 100, 101, 102, null]],
  ];
  const windows = [[2, 3], [2, 5]];
  return { adjustment: { splitDay, factorBeforeEvent: 0.5, raw, adjusted },
    rawSplitReturn: raw[2] / raw[1] - 1, adjustedSplitReturn: adjusted[2] / adjusted[1] - 1,
    comparisons: benchmarks.flatMap(([benchmark, closes]) => windows.map(window => {
      const days = Array.from({ length: window[1] - window[0] + 1 }, (_, i) => i + window[0]);
      const rows = days.map(end => closes[end] === null || closes[end - 1] === null ?
        { end, excess: null, reason: 'benchmark-close-missing-on-edge' } :
        { end, excess: adjusted[end] / adjusted[end - 1] - closes[end] / closes[end - 1] });
      const observed = rows.filter(r => r.excess !== null);
      return { benchmark, window, rows, alignedDays: observed.map(r => r.end),
        cumulativeAbnormalReturn: observed.length ? sum(observed.map(r => r.excess)) : null };
    })) };
}

function retention() {
  // Absolute days on the same fictional workshop calendar; lastSeen is a coverage cutoff, not an event.
  const cohorts = [
    ['earlier', 0, [['a1', 50, [0, 1, 7, 31]], ['a2', 50, [30]], ['a3', 50, []], ['a4', 50, []]]],
    ['later', 20, [['b1', 50, [22, 23]], ['b2', 50, [51]], ['b3', 40, [25]], ['b4', 49, []]]],
  ].map(([cohort, entry, entrants]) => {
    const mature = entrants.filter(([, lastSeen]) => lastSeen >= entry + 30);
    const retained = mature.filter(([, , events]) => events.some(d => d > entry && d <= entry + 30));
    return { cohort, entry, matureIds: mature.map(([id]) => id), retainedIds: retained.map(([id]) => id),
      immatureIds: entrants.filter(r => !mature.includes(r)).map(([id]) => id),
      rate: retained.length / mature.length, allEntrantsDenominatorSensitivity: retained.length / entrants.length };
  });
  return { cohorts, laterMinusEarlier: cohorts[1].rate - cohorts[0].rate,
    laterMinusEarlierAllEntrants: cohorts[1].allEntrantsDenominatorSensitivity - cohorts[0].allEntrantsDenominatorSensitivity };
}

function estimation() {
  const objective = x => (x * x - 1) ** 2 + 0.2 * (x ** 3 / 3 - x);
  const gradient = x => (x * x - 1) * (4 * x + 0.2);
  const fits = [-1.5, 1.5].map((start, i) => {
    let x = start, iterations = 0;
    while (Math.abs(gradient(x)) > 1e-8 && iterations < 1000) {
      x -= 0.03 * gradient(x);
      iterations++;
    }
    return { fitId: `opt-${i}`, start, x, objective: objective(x), gradient: gradient(x), iterations,
      converged: Math.abs(gradient(x)) <= 1e-8 };
  });
  const objectiveGap = Math.abs(fits[0].objective - fits[1].objective);
  const materiallyDifferent = objectiveGap > 0.1 || Math.abs(fits[0].x - fits[1].x) > 0.1;
  const blockers = ['interval-method-not-reviewed'];
  if (materiallyDifferent) blockers.push('material-optimum-disagreement');
  if (fits.some(f => !f.converged)) blockers.push('convergence-not-met');
  return { fits, objectiveGap, materiallyDifferent, blockers, inference: 'withheld', interval: null };
}

function association() {
  const rows = Array.from({ length: 32 }, (_, i) => {
    const schedule = i < 16 ? -1 : 1;
    const noise = i % 2 ? -1 : 1;
    const other = i % 4 < 2 ? -1 : 1;
    return { schedule, outcome: 3 * schedule + 0.25 * noise,
      reminder: 2 * schedule, handout: schedule + 2 * other, roomCode: other };
  });
  const corr = (a, b) => {
    const ac = mean(a), bc = mean(b);
    const u = a.map(x => x - ac), v = b.map(x => x - bc);
    return sum(u.map((x, i) => x * v[i])) / Math.sqrt(sum(u.map(x => x ** 2)) * sum(v.map(x => x ** 2)));
  };
  const rank = r => ['reminder', 'handout', 'roomCode'].map(name => ({ name,
    r: corr(r.map(x => x[name]), r.map(x => x.outcome)) })).sort((a, b) => Math.abs(b.r) - Math.abs(a.r) || a.name.localeCompare(b.name));
  const seed = 41;
  let state = seed;
  const resamples = Array.from({ length: 100 }, (_, i) => {
    const sample = rows.map(() => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return rows[state >>> 27];
    });
    const ranked = rank(sample);
    return { id: i + 1, ranks: ranked.every(x => Number.isFinite(x.r)) ? ranked.map(x => x.name) : null };
  });
  const strata = [...new Set(rows.map(r => r.schedule))].map(schedule => ({ schedule,
    reminderValues: [...new Set(rows.filter(r => r.schedule === schedule).map(r => r.reminder))] }));
  return { seed, full: rank(rows), resamples, scorable: resamples.filter(r => r.ranks !== null).length,
    reminderTop: resamples.filter(r => r.ranks?.[0] === 'reminder').length, strata,
    treatmentOverlap: strata.every(r => r.reminderValues.length > 1), commonCause: 'schedule', causalClaim: 'withheld' };
}

function methodSelection() {
  const durations = [{ id: 'lab-1', exitDay: 4, event: true }, { id: 'lab-2', exitDay: 8, event: false }];
  const terminal = { total: 20, completed: 12 };
  const staggered = ['early', 'late'].flatMap((id, i) => [0, 1, 2].map(period => ({ id, period, adopted: period >= i + 1 })));
  const route = ({ records, requested, dependency }) => {
    if (Array.isArray(records) && records.every(r => Number.isFinite(r.exitDay) && typeof r.event === 'boolean')) {
      return { status: 'review-time-to-event', missingChecks: ['common time origin', 'censoring mechanism', 'risk sets and follow-up'] };
    }
    if (!Array.isArray(records)) return { status: 'insufficient-for-survival', missing: ['unit-level durations', 'event and censoring times', 'risk sets'] };
    if (requested === 'independent-pooled' && new Set(records.map(r => r.id)).size < records.length) {
      return { status: 'reject-independent-pooled', assumptions: ['eligible untreated comparators by period',
        'parallel untreated trends', 'no anticipation', 'dependence-aware uncertainty by unit'],
      dependency: { name: dependency, status: 'unverified-unsupported' } };
    }
    return { status: 'unassessed' };
  };
  return { durations: route({ records: durations }), terminal: route({ records: terminal }),
    staggered: route({ records: staggered, requested: 'independent-pooled', dependency: 'fictional-panel-engine' }) };
}

export function replay() {
  return { scope: 'fictional local replay', regression: regression(), forecasting: forecasting(), market: eventStudy(),
    retention: retention(), estimation: estimation(), association: association(), methodSelection: methodSelection() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(replay(), null, 2));
}
