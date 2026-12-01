import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/.test(value);
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function index(rows, kind, parse) {
  requireThat(Array.isArray(rows) && rows.length <= 24, `Expected at most 24 ${kind} records`);
  const byId = new Map();
  for (const row of rows) {
    requireThat(token(row?.id) && !byId.has(row.id), `Invalid or duplicate ${kind} ID`);
    byId.set(row.id, parse(row));
  }
  return byId;
}

const mismatch = (left, right) => ['split', 'metric', 'axis'].find(key => left[key] !== right[key]);

// Pure local replay: indexes supplied captures, not executable jobs. The caller may save the snapshot.
export function replayRegistry(capture) {
  requireThat(capture?.schemaVersion === 1, 'Expected registry capture schemaVersion 1');
  const models = new Map();
  const runs = index(capture.runs, 'run', row => {
    const { id, execution, outcome, rerunOf, model } = row;
    requireThat((execution === 'failed' && outcome === 'not-assessed' && model === undefined) ||
      (execution === 'completed' && ['null', 'other'].includes(outcome) && (model === undefined || token(model))),
    'Inconsistent execution, outcome or model record');
    requireThat(record(row.config), 'Expected a run config');
    const entries = Object.entries(row.config).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    requireThat(entries.length > 0 && entries.length <= 16 && entries.every(([key, value]) => token(key) && token(value)),
      'Expected bounded string config settings');
    requireThat(rerunOf === undefined || token(rerunOf), 'Invalid rerun reference');
    const config = Object.fromEntries(entries);
    const configDigest = sha256(JSON.stringify(entries));
    const modelDigest = model === undefined ? null : sha256(model);
    const run = { id, config, configDigest, execution, outcome, rerunOf: rerunOf ?? null, modelDigest };
    run.runDigest = sha256(JSON.stringify(run));
    if (modelDigest) {
      requireThat(!models.has(modelDigest), 'Model digest has ambiguous training provenance');
      models.set(modelDigest, run);
    }
    return run;
  });
  const seen = new Map();
  for (const run of runs.values()) {
    const prior = seen.get(run.rerunOf);
    requireThat(run.rerunOf === null || prior, 'Rerun must reference an earlier recorded run');
    run.configChanged = prior ? prior.configDigest !== run.configDigest : null;
    seen.set(run.id, run);
  }

  const histories = index(capture.histories, 'history', ({ id, runId, split, metric, axis, ablation, samples }) => {
    requireThat(runs.get(runId)?.execution === 'completed' && [split, metric, axis, ablation].every(token),
      'History requires a completed run, split, metric, step axis and ablation');
    requireThat(typeof samples === 'string' && samples.length <= 2048, 'Expected bounded original history text');
    const observations = JSON.parse(samples);
    requireThat(Array.isArray(observations) && observations.length > 0 && observations.length <= 64 &&
      observations.every((pair, i) => Array.isArray(pair) && pair.length === 2 &&
        Number.isSafeInteger(pair[0]) && pair[0] >= 0 && Number.isFinite(pair[1]) &&
        (i === 0 || observations[i - 1][0] < pair[0])), 'Expected ordered, unique steps with finite observations');
    return { id, runId, split, metric, axis, ablation, historyDigest: sha256(samples), observations };
  });

  const evaluations = index(capture.evaluations, 'evaluation', ({ id, modelDigest, historyId }) => {
    requireThat(digest(modelDigest) && histories.has(historyId), 'Evaluation requires a model digest and recorded history');
    const training = models.get(modelDigest);
    return { id, historyId, modelDigest, status: training ? 'resolved' : 'unresolved-model',
      trainingRunId: training?.id ?? null, trainingRunDigest: training?.runDigest ?? null };
  });

  const decisions = index(capture.decisions, 'decision', ({ id, acceptedRunId }) => {
    const accepted = runs.get(acceptedRunId);
    requireThat(accepted?.execution === 'completed', 'Decision must identify a completed accepted run');
    return { id, acceptedRunId, acceptedRunDigest: accepted.runDigest };
  });

  const comparisons = index(capture.comparisons, 'comparison', ({ id, leftHistoryId, rightHistoryId }) => {
    const left = histories.get(leftHistoryId);
    const right = histories.get(rightHistoryId);
    requireThat(left && right, 'Comparison must identify two recorded histories');
    const key = mismatch(left, right);
    const reference = { id, leftHistoryId, rightHistoryId };
    if (key) return { ...reference, status: 'refused', reason: `${key}-mismatch`, rows: [] };
    const a = new Map(left.observations);
    const b = new Map(right.observations);
    const steps = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y);
    const rows = steps.map(step => ({ step, left: a.get(step) ?? null, right: b.get(step) ?? null,
      status: !a.has(step) ? 'missing-left' : !b.has(step) ? 'missing-right' : 'paired' }));
    return { ...reference, status: 'comparable', split: left.split, rows };
  });

  const exports = index(capture.exports, 'export', ({ id, ablation, split, metric, axis }) => {
    requireThat([ablation, split, metric, axis].every(token), 'Export must specify ablation, split, metric and step axis');
    const included = [], excluded = [];
    for (const history of histories.values()) {
      if (history.ablation !== ablation) continue;
      const key = mismatch({ split, metric, axis }, history);
      if (key) excluded.push({ historyId: history.id, reason: `${key}-mismatch` });
      else included.push({ historyId: history.id, runId: history.runId, historyDigest: history.historyDigest,
        observations: history.observations });
    }
    return { id, ablation, split, metric, axis, included, excluded };
  });

  return { schemaVersion: 1, runs: [...runs.values()], histories: [...histories.values()],
    evaluations: [...evaluations.values()], decisions: [...decisions.values()],
    comparisons: [...comparisons.values()], exports: [...exports.values()] };
}

// Both the canonical path and the documented v0.2.0 entry point are executable.
const entry = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (entry === import.meta.url || entry === new URL('./check-local-multi-run-registry.mjs', import.meta.url).href) {
  try {
    const chunks = [];
    let length = 0;
    for await (const chunk of process.stdin) {
      length += chunk.length;
      requireThat(length <= 65536, 'Registry capture exceeds 64 KiB');
      chunks.push(chunk);
    }
    const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    process.stdout.write(`${JSON.stringify(replayRegistry(JSON.parse(text)), null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
