import { record, id, list } from './synthetic-integrity-fixture-guards.mjs';

// Only the toy task/sub/run hierarchy is supported; this is not a BIDS validator.
const entities = key => {
  const match = typeof key === 'string' && /^(?:sub-([a-zA-Z0-9]+)_)?task-([a-zA-Z0-9]+)(?:_run-([0-9]+))?$/.exec(key);
  if (!match || (!match[1] && match[3])) throw new TypeError('Invalid toy sidecar/recording key');
  return match.slice(1);
};
export function auditRecordings(recordings, sidecars, events, derivatives) {
  const index = new Map();
  for (const { key, metadata } of list(sidecars)) {
    entities(key);
    if (index.has(key) || !record(metadata) || Object.keys(metadata).length > 64) throw new TypeError('Invalid or ambiguous sidecar');
    index.set(key, metadata);
  }
  const result = list(recordings).map(({ key, duration }) => {
    const [sub, task, run] = entities(key);
    if (!sub || !run || !Number.isFinite(duration) || duration <= 0) throw new TypeError('Invalid recording');
    const candidates = [`task-${task}`, `sub-${sub}_task-${task}`, key];
    const entries = new Map();
    for (const candidate of candidates) {
      for (const [field, value] of Object.entries(index.get(candidate) ?? {})) entries.set(field, { value, source: candidate });
    }
    return { key, duration, metadata: Object.fromEntries(entries), state: entries.size ? 'resolved' : 'absent' };
  });
  const byKey = new Map(result.map(row => [row.key, row]));
  if (byKey.size !== result.length) throw new TypeError('Duplicate recording');
  const issues = [];
  for (const { recording, id: row, onset, duration } of list(events)) {
    if (!id(row)) throw new TypeError('Invalid event ID');
    const parent = byKey.get(recording);
    if (!parent) issues.push({ recording, row, reason: 'unknown-recording' });
    else if (!Number.isFinite(onset) || !Number.isFinite(duration) || onset < 0 || duration < 0 || onset + duration > parent.duration) {
      issues.push({ recording, row, reason: 'invalid-event' });
    }
  }
  for (const { recording, id: row, label } of list(derivatives)) {
    if (!id(row)) throw new TypeError('Invalid derivative ID');
    if (!byKey.has(recording)) issues.push({ recording, row, reason: 'unknown-recording' });
    else if (recording !== label) issues.push({ recording, row, reason: 'mislabeled-derivative' });
  }
  return { recordings: result, issues };
}
