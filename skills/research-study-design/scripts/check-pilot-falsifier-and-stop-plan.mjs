import { createHash } from 'node:crypto';

const MAX_BYTES = 8 * 1024;
const cap = { attempts: 2, pairs: 10, minutes: 30 };
const pairsPerRun = 5;
const minutesPerRun = 18;
const token = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const description = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 240;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function shape(record, names, label) {
  const fields = names.split(' ');
  requireThat(record && typeof record === 'object' && !Array.isArray(record) &&
    Object.keys(record).length === fields.length && fields.every(name => Object.hasOwn(record, name)), `Invalid ${label} fields`);
}

function screen(bytes, reviewedSha256) {
  requireThat(bytes.length > 0, 'Missing reviewed plan');
  const planSha256 = createHash('sha256').update(bytes).digest('hex');
  requireThat(planSha256 === reviewedSha256, 'Reviewed digest mismatch');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const plan = JSON.parse(text);
  requireThat(JSON.stringify(plan, null, 2) === text, 'Expected canonical plan JSON');
  shape(plan, 'case permission inputRevision comparators runs', 'plan');
  const { permission, inputRevision, comparators, runs } = plan;
  requireThat(permission === 'pilot-only', 'Expected pilot-only permission');
  requireThat(['rival-explanations', 'proposal-handoff'].includes(plan.case) && token(inputRevision), 'Invalid fixture case or input revision');

  requireThat(Array.isArray(comparators) && comparators.length >= 2 && comparators.length <= 3, 'Expected two or three comparator records');
  const byId = new Map();
  for (const row of comparators) {
    shape(row, 'id revision availability reason', 'comparator');
    requireThat(token(row.id) && token(row.revision) && ['available', 'unavailable'].includes(row.availability) &&
      description(row.reason) && !byId.has(row.id), 'Comparator requires a unique identity, revision, availability and reason');
    byId.set(row.id, row);
  }
  requireThat(byId.get('paper-only')?.availability === 'unavailable', 'Paper-only comparator must remain unavailable');

  requireThat(Array.isArray(runs) && runs.length === cap.attempts, 'Expected two planned rows');
  for (const run of runs) {
    shape(run, 'id claim intervention role comparator after pairs minutes falsifier stopReason artifact', 'run');
    requireThat(token(run.id) && description(run.claim) && token(run.intervention) && run.intervention !== run.comparator &&
      byId.has(run.comparator), 'Run requires a distinct intervention and a listed comparator');
    requireThat(run.pairs === pairsPerRun && Number.isSafeInteger(run.minutes) && run.minutes > 0 &&
      description(run.falsifier) && description(run.stopReason) && typeof run.artifact === 'string' &&
      /^[a-z][a-z0-9-]{0,63}\.json$/.test(run.artifact), 'Run requires a fixed pair count, time estimate, falsifier, stop reason and artifact');
  }
  const [first, second] = runs;
  for (const key of ['id', 'claim', 'artifact', 'comparator']) {
    requireThat(first[key] !== second[key], `Runs must have distinct ${key} values`);
  }
  requireThat(first.role === 'primary' && first.after === null && (plan.case === 'rival-explanations' ?
    second.role === 'successor' && second.after === first.id : second.role === 'primary' && second.after === null),
  'Invalid primary and successor dependencies');
  requireThat(plan.case !== 'proposal-handoff' || runs.some(run => run.comparator === 'paper-only'),
    'Proposal must retain the paper-only contrast');

  const criteria = {
    metric: 'intervention-minus-comparator-on-time-count', pairsPerRun,
    supportAtLeast: 3, falsifyAtMost: 0, otherwise: 'inconclusive',
    incomplete: 'stop-without-outcome', noShow: 'not-on-time',
  };
  const rows = runs.map(run => {
    const comparator = byId.get(run.comparator);
    const reasons = [];
    if (comparator.availability !== 'available') reasons.push('comparator-unavailable');
    if (run.minutes > minutesPerRun) reasons.push('per-run-minute-cap');
    if (run.role === 'successor') {
      if (byId.get(first.comparator).availability !== 'available' || first.minutes > minutesPerRun) reasons.push('primary-ineligible');
      if (first.minutes + run.minutes > cap.minutes) reasons.push('combined-minute-cap');
    }
    return { ...run, comparatorRevision: comparator.revision, stopAt: { completePairs: run.pairs, minutes: run.minutes, incomplete: criteria.incomplete },
      trigger: run.role === 'successor' ? 'complete-inconclusive-primary-and-separate-review' : null,
      decision: reasons.length ? 'withheld' : run.role === 'successor' ? 'deferred' : 'pilot-handoff', reasons,
      status: 'unrun', outcome: null };
  });
  const handoff = rows.filter(row => row.decision === 'pilot-handoff');
  requireThat(handoff.length <= 1, 'At most one primary may enter pilot handoff');
  return {
    planSha256, case: plan.case, inputRevision, permission, cap, perRunMinuteCap: minutesPerRun,
    fullRun: 'blocked-pilot-only', criteria,
    comparators: comparators.map(row => ({ ...row, decision: row.availability === 'unavailable' ? 'excluded' : 'eligible-for-screening' })),
    rows, handoff, executionApproval: 'not-granted',
  };
}

try {
  const [pin, ...extra] = process.argv.slice(2);
  requireThat(!extra.length && typeof pin === 'string' && pin.length === 64 && /^[a-f0-9]+$/.test(pin), 'Provide one reviewed lowercase SHA-256');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= MAX_BYTES, 'Input exceeds 8 KiB');
    chunks.push(chunk);
  }
  console.log(JSON.stringify(screen(Buffer.concat(chunks), pin)));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
