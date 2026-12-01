import { open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const statuses = new Set(['active', 'blocked', 'completed', 'failed', 'unreachable']);
const amount = value => record(value) && token(value.unit) && Number.isFinite(value.value) && value.value >= 0;

function readObservation({ at, revision, payload }) {
  let row;
  try { row = JSON.parse(payload); } catch { return null; }
  if (!record(row) || !statuses.has(row.status)) return null;
  if (row.status === 'unreachable') return { at, revision, status: row.status };
  const { output, budget, progress } = row;
  if (budget !== undefined && !amount(budget)) return null;
  if (progress !== undefined && (!Number.isFinite(progress) || progress < 0 || progress > 1)) return null;
  if (output !== undefined && (!record(output) || !token(output.evaluationRevision) ||
      !token(output.metric) || !token(output.unit) || !Number.isFinite(output.value))) return null;
  return { at, revision, status: row.status, progress,
    output: output && { evaluationRevision: output.evaluationRevision, metric: output.metric, unit: output.unit, value: output.value },
    budget: budget && { unit: budget.unit, value: budget.value } };
}

function lastObserved(rows, key) {
  const row = rows.findLast(entry => entry?.[key] !== undefined);
  return row ? { at: row.at, revision: row.revision, value: row[key] } : null;
}

function verified(row, revision) {
  return row?.status === 'completed' && row.revision === revision && row.output !== undefined;
}

function delta(latest, previous, revision) {
  if (!verified(latest, revision) || !verified(previous, revision)) return null;
  const a = latest.output, b = previous.output;
  if (a.evaluationRevision !== b.evaluationRevision || a.metric !== b.metric || a.unit !== b.unit) return null;
  const value = a.value - b.value;
  return Number.isFinite(value) ? { metric: a.metric, unit: a.unit, evaluationRevision: a.evaluationRevision, value } : null;
}

// Reconcile captured local observations; never query a backend or update a run.
export function snapshotExperimentStatus(input) {
  if (input?.schemaVersion !== 1 || !token(input.currentRevision) || !count(input.asOf) ||
      !count(input.staleAfterMs) || !Array.isArray(input.runs) || input.runs.length > 64) {
    throw new Error('Expected a bounded version-1 status snapshot request.');
  }
  const { currentRevision, asOf, staleAfterMs } = input;
  const seen = new Set();
  const runs = input.runs.map(run => {
    if (!token(run?.id) || seen.has(run.id) || !Array.isArray(run.observations) ||
        !run.observations.length || run.observations.length > 64) {
      throw new Error('Expected unique run IDs with bounded observation histories.');
    }
    seen.add(run.id);
    let prior = -1;
    const rows = run.observations.map(entry => {
      if (!count(entry?.at) || entry.at <= prior || entry.at > asOf || !token(entry.revision) ||
          typeof entry.payload !== 'string' || entry.payload.length > 4096) {
        throw new Error('Expected bounded observation envelopes in strictly increasing time order.');
      }
      prior = entry.at;
      return readObservation(entry);
    });
    const latest = rows.at(-1);
    const unknown = !latest || latest.status === 'unreachable';
    const stale = !unknown && (
      ((latest.status === 'active' || latest.status === 'completed') && latest.revision !== currentRevision) ||
      (latest.status === 'active' && asOf - latest.at >= staleAfterMs));
    const isVerified = verified(latest, currentRevision);
    const status = unknown ? 'unknown' : stale ? 'stale' :
      latest.status === 'completed' && !isVerified ? 'unverified' : latest.status;
    return {
      id: run.id, status, reason: !latest ? 'unreadable' : unknown ? 'unreachable' :
        stale ? (latest.revision !== currentRevision ? 'revision-mismatch' : 'old-active') :
        status === 'unverified' ? 'missing-output' : null,
      latestAt: prior,
      verifiedCompletion: isVerified ? { at: latest.at, revision: latest.revision, output: latest.output } : null,
      metricDelta: delta(latest, rows.at(-2), currentRevision),
      current: { metric: unknown || stale ? null : latest.output ?? null,
        budget: unknown || stale ? null : latest.budget ?? null,
        progress: unknown || stale ? null : latest.progress ?? null },
      lastObserved: { metric: lastObserved(rows, 'output'), budget: lastObserved(rows, 'budget') },
    };
  });
  const candidates = runs.filter(run => run.verifiedCompletion !== null);
  candidates.sort((a, b) => b.latestAt - a.latestAt || (a.id < b.id ? -1 : 1));
  const best = candidates[0];
  return { schemaVersion: 1, asOf, currentRevision, runs,
    lastVerifiedResult: best ? { runId: best.id, ...best.verifiedCompletion } : null };
}

// Both the canonical path and the documented v0.2.0 entry point are executable.
const entry = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href;
const legacyEntry = new URL('./check-experiment-status-snapshot.mjs', import.meta.url).href;
if (entry === import.meta.url || entry === legacyEntry) {
  try {
    if (process.argv.length !== 3) {
      const script = entry === legacyEntry ? 'check-experiment-status-snapshot.mjs' : 'check-experiment-status-snapshot.mjs';
      throw new Error(`Usage: node ${script} SNAPSHOT.json`);
    }
    const file = await open(process.argv[2], 'r');
    try {
      const limit = 1024 * 1024;
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > limit) throw new Error('Expected a snapshot file up to 1 MiB.');
      const buffer = Buffer.alloc(limit + 1);
      let total = 0;
      while (total < buffer.length) {
        const { bytesRead } = await file.read(buffer, total, buffer.length - total, total);
        if (!bytesRead) break;
        total += bytesRead;
      }
      if (total > limit) throw new Error('Snapshot exceeds 1 MiB.');
      const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, total)));
      process.stdout.write(`${JSON.stringify(snapshotExperimentStatus(input), null, 2)}\n`);
    } finally { await file.close(); }
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
