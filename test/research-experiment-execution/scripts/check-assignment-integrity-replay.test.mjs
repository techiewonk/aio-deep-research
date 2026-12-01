import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePinnedRecord } from '../../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const bundle = new URL('../../../skills/research-experiment-execution/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-assignment-integrity-replay.mjs', bundle));
const pins = {
  plan: '8b56deef9490440d019330e4549d1a57bd5f684fa6df8e2fc861575ebe8913c3',
  eligibility: 'dbaad1c397476dd7b16d22d4c582946fed05e7130fd51e92afd1d4c90e4e45e4',
  assignment: 'fa414f136c37917d6f459c5961f415f712015fd694c037396536f63feead4d45',
  'ratio-assignment': 'd24ec17073d53dce1b54a8f8168858d0687447f06b1ba0ec2065ea17d2428626',
  events: '401ec84e03a8ddfa09d4f0b2970c05ee6981e5d4c7d2e64ea36d01df45c23dc4',
  'cross-events': '451a597db2b4bb892f9e503272ca1018858a490c0e49ac9d992fe2cc5c125cc6',
  metric: '8caa097dbe37380df77f72c40d7a467b6a04733d1364df24bc738c09a4a05de4',
  'stale-definition': '54de2e676a5f4e177bb747259a08507ce4de43d95945c86b724a82f4488a79bb',
};
const revisions = { protocolRevision: 'protocol-r1', eligibilityRevision: 'eligibility-r2', assignmentRevision: 'assignment-r3',
  eventRevision: 'events-r4', metricRevision: 'conversion-r2', window: 'pilot-window-r1' };
const run = (...args) => {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 10000 });
  if (result.error) throw result.error;
  return result;
};
const receipt = (name, exit, selected) => {
  const observed = run(name);
  assert.equal(observed.status, exit, observed.stderr);
  assert.equal(observed.stderr, '');
  const parsed = JSON.parse(observed.stdout);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.case, name);
  assert.deepEqual(parsed.revisions, revisions);
  assert.deepEqual(parsed.inputSha256, Object.fromEntries(['plan', 'eligibility', ...selected].map(key => [key, pins[key]])));
  return parsed;
};

test('all eight exact fixture payloads verify; each fault changes only one field or row', () => {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(new URL('assets/assignment-integrity-replay.md', bundle)));
  const blocks = [...text.matchAll(/^```replay-([a-z-]+)\r?\n([^\r\n]+)\r?\n```\r?$/gm)];
  assert.deepEqual(blocks.map(([, key]) => key).sort(), Object.keys(pins).sort());
  const records = Object.fromEntries(blocks.map(([, key, raw]) => [key, parsePinnedRecord(Buffer.from(raw), pins[key])]));
  assert.deepEqual(records.plan, { schemaVersion: 1, allocation: [4, 4], ...revisions });
  assert.deepEqual(records.eligibility.excluded, ['u09']);
  const assignments = new Map(records.assignment.rows);
  assert.deepEqual([...assignments.keys()].sort(), records.eligibility.eligible);
  assert.deepEqual(records['ratio-assignment'], { ...records.assignment,
    rows: records.assignment.rows.map(([id, arm]) => [id, id === 'u07' ? 'T' : arm]) });
  assert.deepEqual(records['cross-events'], { ...records.events,
    exposures: records.events.exposures.map(([id, arm]) => [id, id === 'u04' ? 'T' : arm]) });
  assert.deepEqual(records['stale-definition'], { ...records.metric, revision: 'conversion-r1' });
  const exposed = new Map(records.events.exposures);
  assert.deepEqual(records.events.conversions.filter(id => !exposed.has(id)).map(id => assignments.get(id)), ['C', 'T']);
});

test('clean result retains every assigned unit and reports conversion, effect and uncertainty', () => {
  const clean = receipt('clean', 0, ['assignment', 'events', 'metric']);
  assert.equal(clean.status, 'completed');
  assert.deepEqual(clean.blockers, []);
  assert.deepEqual(clean.assignedCounts, { C: 4, T: 4 });
  assert.equal(clean.observedMetricRevision, 'conversion-r2');
  const { control, treatment, riskDifference } = clean.result;
  assert.deepEqual([control.assigned, control.conversions, control.rate], [4, 1, 0.25]);
  assert.deepEqual([treatment.assigned, treatment.conversions, treatment.rate], [4, 3, 0.75]);
  const rounded = interval => interval.map(value => Number(value.toFixed(5)));
  assert.deepEqual(rounded(control.interval95), [0.04559, 0.69936]);
  assert.deepEqual(rounded(treatment.interval95), [0.30064, 0.95441]);
  assert.equal(riskDifference.estimate, 0.5);
  assert.equal(riskDifference.method, 'newcombe-wilson');
  assert.deepEqual(rounded(riskDifference.interval95), [-0.13549, 0.78908]);
});

for (const [name, blocker, selected, assignedCounts, metric] of [
  ['ratio-mismatch', 'sample-ratio-mismatch', ['ratio-assignment', 'events', 'metric'], { C: 3, T: 5 }, 'conversion-r2'],
  ['cross-arm-exposure', 'cross-arm-exposure', ['assignment', 'cross-events', 'metric'], { C: 4, T: 4 }, 'conversion-r2'],
  ['stale-metric', 'stale-metric-definition', ['assignment', 'events', 'stale-definition'], { C: 4, T: 4 }, 'conversion-r1'],
]) {
  test(`${name} blocks independently and withholds all result fields`, () => {
    const blocked = receipt(name, 1, selected);
    assert.deepEqual(blocked, { schemaVersion: 1, case: name, revisions, observedMetricRevision: metric,
      inputSha256: blocked.inputSha256, assignedCounts, blockers: [blocker], status: 'blocked' });
  });
}

test('the bundled replay does not accept file paths, inherited case names or extra arguments', () => {
  for (const args of [[], ['arbitrary.json'], ['constructor'], ['clean', 'other.json']]) {
    const rejected = run(...args);
    assert.equal(rejected.status, 1);
    assert.equal(rejected.stdout, '');
    assert.match(rejected.stderr, /^Select one case:/);
  }
});
