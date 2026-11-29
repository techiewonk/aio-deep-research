import { replayRegistry } from './check-fragment-201f40adf3c9f29e.mjs';

// Read-only checks over fictional captures. No I/O or run-control interface.
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const bounded = rows => Array.isArray(rows) && rows.length <= 64;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };

export function rcReceipt(plan, capture) {
  const { netlistVersion, modelVersion, expected, tolerance } = plan;
  const pin = { netlistVersion, modelVersion };
  requireThat([netlistVersion, modelVersion, capture?.ref].every(token) &&
    Number.isFinite(expected) && Number.isFinite(tolerance) && tolerance >= 0, 'Invalid RC receipt input');
  const input = { ...pin, evidence: capture.ref, expected, tolerance };
  if (capture.state === 'model-absent') {
    requireThat(capture.observed === undefined, 'An absent model cannot yield a reading');
    return { ...input, status: 'skipped', reason: 'model-absent', observed: null, error: null };
  }
  if (capture.state === 'unknown') {
    requireThat(capture.observed === undefined, 'An unknown capture cannot assert a reading');
    return { ...input, status: 'unknown', reason: 'capture-unverified', observed: null, error: null };
  }
  requireThat(capture.state === 'measured' && Number.isFinite(capture.observed) &&
    capture.netlistVersion === netlistVersion && capture.modelVersion === modelVersion, 'Unpinned RC reading');
  const error = Math.abs(capture.observed - expected);
  const within = error <= tolerance;
  return { ...input, status: within ? 'passed' : 'failed',
    reason: within ? 'within-tolerance' : 'tolerance-mismatch', observed: capture.observed, error };
}

export function trainingHealth(plan, capture) {
  const { start, interval, polls, window, rise } = plan;
  requireThat(count(start) && count(interval) && interval > 0 && count(window) && window >= 2 &&
    count(polls) && polls > window && polls <= 64 && count(start + (polls - 1) * interval) &&
    Number.isFinite(rise) && rise > 0 && token(capture?.ref), 'Invalid health plan or capture reference');
  const receipt = (classification, recommendation, observations) => ({
    classification, recommendation, evidence: capture.ref, observations, action: 'none',
  });
  if (capture.state === 'unreadable') {
    requireThat(capture.rows === undefined, 'Unreadable captures cannot assert polls');
    return receipt('unavailable', 'unknown', { cause: 'unreadable-log' });
  }
  requireThat(['readable', 'truncated'].includes(capture.state) && bounded(capture.rows), 'Invalid poll capture');
  const expected = Array.from({ length: polls }, (_, i) => start + i * interval);
  const slots = new Map(expected.map(at => [at, null]));
  for (const { at, step, loss, ref } of capture.rows) {
    requireThat(slots.has(at) && slots.get(at) === null && count(step) && token(ref) &&
      (Number.isFinite(loss) || ['NaN', 'Infinity', '-Infinity'].includes(loss)), 'Invalid or duplicate poll');
    slots.set(at, { at, step, loss, ref });
  }
  const rows = [...slots.values()].filter(Boolean);
  const nonfinite = rows.filter(row => !Number.isFinite(row.loss));
  const missingAt = expected.filter(at => slots.get(at) === null);
  if (nonfinite.length) return receipt('nonfinite-loss', 'hard-failure', { polls: nonfinite, missingAt });
  if (capture.state === 'truncated') {
    return receipt('insufficient-telemetry', 'unknown', { missingAt, received: rows });
  }
  if (missingAt.length) return receipt('missing-telemetry', 'unknown', { missingAt, received: rows });
  requireThat(rows.every((row, i) => i === 0 || row.step >= rows[i - 1].step), 'Regressing step record');
  const tail = rows.slice(-(window + 1));
  const everyTransition = (series, predicate) => series.slice(1).every((row, i) => predicate(series[i], row));
  if (everyTransition(tail, (a, b) => a.step === b.step)) return receipt('stalled', 'review', { polls: tail });
  if (everyTransition(tail, (a, b) => b.loss - a.loss >= rise)) {
    return receipt('persistent-divergence', 'human-stop-review', { polls: tail, rise });
  }
  if (everyTransition(tail, (a, b) => a.loss === b.loss)) return receipt('persistent-plateau', 'review', { polls: tail });
  const rises = rows.slice(1).map((row, i) => row.loss - rows[i].loss >= rise);
  const spike = rises.indexOf(true);
  if (spike >= 0 && rises.lastIndexOf(true) === spike && rows[spike + 2]?.loss <= rows[spike].loss) {
    return receipt('isolated-spike', 'watch', { polls: rows.slice(spike, spike + 3), rise });
  }
  if (spike >= 0) return receipt('other-rise', 'review', { polls: rows, rise });
  if (rows.some((row, i) => i > 0 && row.loss === rows[i - 1].loss)) {
    return receipt('recovered-plateau', 'continue', { polls: rows });
  }
  return receipt('no-flag', 'continue', { polls: rows });
}

function index(rows, kind, cap = 24) {
  requireThat(Array.isArray(rows) && rows.length <= cap, `Too many or invalid ${kind} rows`);
  const items = new Map();
  for (const row of rows) {
    requireThat(token(row?.id) && !items.has(row.id), `Invalid or duplicate ${kind} ID`);
    items.set(row.id, row);
  }
  return items;
}

function attemptsIndex(attempts) {
  const byId = index(attempts, 'attempt');
  for (const { metric, revision, split } of byId.values()) {
    requireThat([metric, revision, split].every(token), 'Attempt must pin metric, revision and split');
  }
  return byId;
}

// Return a fresh append-only snapshot; do not write files or overwrite a run ID.
export function appendAttempt(attempts, attempt) {
  requireThat(Array.isArray(attempts) && attempts.length < 24, 'Attempt limit reached or invalid log');
  const next = [...attempts, attempt];
  attemptsIndex(next);
  return structuredClone(next);
}

export function registryReview(capture, { metric, revision, split, runId }) {
  requireThat(capture?.schemaVersion === 1 && [metric, revision, split, runId].every(token), 'Invalid registry query');
  const attempts = attemptsIndex(capture.attempts);
  const histories = index(capture.histories, 'history');
  for (const history of histories.values()) {
    const attempt = attempts.get(history.runId);
    requireThat(attempt && history.metric === attempt.metric && history.split === attempt.split,
      'History must match its run metric and split');
  }
  const compatible = [], refused = new Map();
  const comparisons = index(capture.comparisons, 'comparison');
  for (const query of comparisons.values()) {
    const left = attempts.get(histories.get(query.leftHistoryId)?.runId);
    const right = attempts.get(histories.get(query.rightHistoryId)?.runId);
    requireThat(left && right, 'Comparison must identify two recorded histories');
    if (left.split === right.split && left.metric === right.metric && left.revision !== right.revision) {
      const { id, leftHistoryId, rightHistoryId } = query;
      refused.set(id, { id, leftHistoryId, rightHistoryId, status: 'refused', reason: 'metric-revision-mismatch', rows: [] });
    } else compatible.push(query);
  }
  const replay = replayRegistry({ schemaVersion: 1, runs: capture.attempts, histories: capture.histories,
    evaluations: capture.evaluations, comparisons: compatible, decisions: [], exports: [] });
  for (const comparison of replay.comparisons) refused.set(comparison.id, comparison);

  const sweeps = new Map();
  for (const { id, runId: trialRunId, sweepId, label, proxy } of index(capture.trials, 'trial').values()) {
    requireThat(attempts.has(trialRunId) && token(sweepId) && token(label) && Number.isFinite(proxy), 'Invalid sweep trial');
    if (!sweeps.has(sweepId)) sweeps.set(sweepId, { sweepId, label, trials: [], promotion: 'not-assessed' });
    const sweep = sweeps.get(sweepId);
    requireThat(sweep.label === label, 'Conflicting labels for one sweep');
    sweep.trials.push({ id, runId: trialRunId, proxy });
  }
  const events = [...index(capture.events, 'event', 64).values()].map(({ id, runId: eventRunId, code, ref }) => {
    requireThat([eventRunId, code, ref].every(token), 'Invalid diagnostic event');
    return { id, runId: eventRunId, code, ref, status: attempts.has(eventRunId) ? 'linked' : 'orphan-run' };
  });
  const matches = replay.runs.filter(run => {
    const pin = attempts.get(run.id);
    return pin.metric === metric && pin.revision === revision && pin.split === split;
  }).map(run => ({ ...run, metric, revision, split }));
  return { attempts: matches, selected: { runId, status: attempts.has(runId) ? 'found' : 'absent',
    histories: replay.histories.filter(h => h.runId === runId),
    events: events.filter(e => e.status === 'linked' && e.runId === runId) },
    sweeps: [...sweeps.values()], evaluations: replay.evaluations,
    comparisons: [...comparisons.keys()].map(id => refused.get(id)),
    orphanEvents: events.filter(e => e.status === 'orphan-run') };
}
