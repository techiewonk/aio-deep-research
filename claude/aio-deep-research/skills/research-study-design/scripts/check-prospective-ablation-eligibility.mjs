import { createHash } from 'node:crypto';

const MAX_BYTES = 8 * 1024;
const token = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(value);
const int = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function shape(value, fields, label) {
  const keys = fields.split(' ');
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)), `Invalid ${label} fields`);
}

const settings = record => ['priority', 'fifo'].includes(record.routing) && int(record.batchWindow, 1, 60);
const changes = (base, arm) => ['routing', 'batchWindow'].filter(key => arm[key] !== base[key]);

// A receipt is a design screen, not an authorization or a run receipt.
export function checkProspectiveAblation(bytes, expectedSha256) {
  requireThat(bytes instanceof Uint8Array && bytes.byteLength > 0 && bytes.byteLength <= MAX_BYTES, 'Expected 1–8192 bytes');
  requireThat(typeof expectedSha256 === 'string' && /^[a-f0-9]{64}$/.test(expectedSha256), 'Expected reviewed SHA-256');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  requireThat(sha256 === expectedSha256, 'Reviewed digest mismatch');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const opening = '```json prospective-ablation-v1\n';
  const normalized = text.replaceAll('\r\n', '\n');
  const blocks = [...normalized.matchAll(/^```json prospective-ablation-v1\n([\s\S]*?)\n```$/gm)];
  requireThat(blocks.length === 1 && normalized.split(opening).length === 2, 'Expected exactly one prospective decision block');
  const plan = JSON.parse(blocks[0][1]);
  // One canonical spelling rules out duplicate JSON keys and ambiguous revisions.
  requireThat(JSON.stringify(plan, null, 2) === blocks[0][1], 'Expected canonical decision JSON');
  shape(plan, 'baseline split criteria pilotEstimate cap permissions comparator runs cell', 'plan');
  const { baseline, split, criteria, cap, permissions, comparator, runs, cell } = plan;
  shape(baseline, 'revision routing batchWindow', 'baseline');
  requireThat(token(baseline.revision) && settings(baseline) && baseline.routing === 'priority', 'Invalid frozen baseline');
  shape(split, 'revision seed tuning holdout', 'split');
  const partition = ids => Array.isArray(ids) && ids.length > 0 && ids.length <= 16 && ids.every(token);
  requireThat(token(split.revision) && int(split.seed, 0, 99999) && partition(split.tuning) && partition(split.holdout), 'Invalid frozen split');
  const members = [...split.tuning, ...split.holdout];
  requireThat(new Set(members).size === members.length, 'Split members must be distinct and non-overlapping');
  shape(criteria, 'metric signalPoints quietPoints', 'criteria');
  requireThat(criteria.metric === 'late-request-rate' && int(criteria.signalPoints, 1, 100) &&
    int(criteria.quietPoints, 0, criteria.signalPoints - 1), 'Invalid prospective thresholds');
  shape(cap, 'attempts cost', 'cap');
  requireThat(token(plan.pilotEstimate) && int(cap.attempts, 1, 12) && int(cap.cost, 1, 12000), 'Invalid pilot estimate or cap');
  shape(permissions, 'scope tuning confirmation implementation', 'permissions');
  const stages = ['tuning', 'confirmation', 'implementation'];
  requireThat(permissions.scope === 'pilot-only' && stages.every(stage => ['pending', 'recorded'].includes(permissions[stage])), 'Invalid pilot-only permission record');
  const gates = Object.fromEntries(stages.map(stage => [stage, permissions[stage] === 'pending' ? 'pending-separate-review' : 'blocked-pilot-only']));
  shape(comparator, 'id availability reason', 'comparator');
  requireThat(token(comparator.id) && comparator.availability === 'unavailable' &&
    typeof comparator.reason === 'string' && comparator.reason.trim() && comparator.reason.length <= 200, 'Unavailable comparator must carry an exclusion reason');
  shape(cell, 'id run', 'cell');
  requireThat(token(cell.id) && token(cell.run), 'Invalid planned display cell');
  requireThat(Array.isArray(runs) && runs.length >= 3 && runs.length <= 12, 'Invalid number of planned rows');
  for (const run of runs) {
    shape(run, 'id rank role routing batchWindow cost', 'run');
    requireThat(token(run.id) && settings(run) && int(run.rank, 0, runs.length - 1) && int(run.cost, 1, 1000) &&
      ['main', 'ablation', 'repeat'].includes(run.role), 'Invalid planned run');
    requireThat(run.id !== comparator.id, 'Unavailable comparator cannot enter the run list');
  }
  requireThat(new Set(runs.map(run => run.id)).size === runs.length &&
    new Set(runs.map(run => run.rank)).size === runs.length, 'Run identifiers and ranks must be unique');
  const ranked = [...runs].sort((a, b) => a.rank - b.rank);
  const [main] = ranked;
  requireThat(main.role === 'main' && changes(baseline, main).length === 0 &&
    ranked.slice(1).every(run => run.role !== 'main'), 'Rank zero must match the frozen main arm');
  requireThat(ranked.some(run => run.id === cell.run && run.role === 'ablation'), 'Display cell must reference a planned ablation');

  let attempts = 0;
  let cost = 0;
  const reservedAblations = new Set();
  const signature = run => `${run.routing}:${run.batchWindow}`;
  const rows = ranked.map(run => {
    const changed = changes(baseline, run);
    const estimate = { ...run, changed };
    const fits = (decision, reasons) => ({ ...estimate, decision, reasons });
    if (run.role !== 'main') {
      if (changed.length === 0) return fits('withheld', ['no-op']);
      if (changed.length > 1) return fits('withheld', ['confounded']);
      if (changed[0] === 'batchWindow' && run.batchWindow < baseline.batchWindow) return fits('withheld', ['not-the-widening-contrast']);
      if (run.role === 'repeat' && !reservedAblations.has(signature(run))) return fits('withheld', ['no-reserved-parent']);
      if (!attempts) return fits('withheld', ['no-reserved-main']);
    }
    const reasons = [];
    if (attempts + 1 > cap.attempts) reasons.push('attempt-cap');
    if (cost + run.cost > cap.cost) reasons.push('cost-cap');
    if (reasons.length) return fits('skipped', reasons);
    attempts++;
    cost += run.cost;
    if (run.role === 'ablation') reservedAblations.add(signature(run));
    return fits('within-cap', []);
  });

  return {
    sha256, baseline, split, pilotEstimate: plan.pilotEstimate,
    criteria: {
      ...criteria, contrast: 'arm-minus-frozen-main-percentage-points',
      supportsRoutingIf: { routingRemovalIncreaseAtLeast: criteria.signalPoints, absoluteWideningAtMost: criteria.quietPoints },
      supportsRivalIf: { wideningIncreaseAtLeast: criteria.signalPoints, absoluteRoutingRemovalAtMost: criteria.quietPoints },
      otherwise: 'unresolved',
    },
    comparator: { ...comparator, decision: 'excluded' },
    cap, reserved: { attempts, cost }, rows,
    permissions, gates, fullRun: 'blocked-pilot-only',
    cell: { ...cell, status: 'pending-unrun', value: null },
    mechanismClaim: 'withheld-no-held-out-evidence',
  };
}
