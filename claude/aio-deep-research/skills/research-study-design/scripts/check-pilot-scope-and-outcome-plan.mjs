import { createHash } from 'node:crypto';

const MAX_BYTES = 16 * 1024;
const OUTPUT = 'pilot-outcome-summary.json';
const requireThat = (condition, message) => {
  if (!condition) throw new Error(message);
};
const exactKeys = (value, fields) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === fields.length &&
  fields.every(field => Object.hasOwn(value, field));
const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const reason = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 240;
const count = value => Number.isSafeInteger(value) && value > 0 && value <= 1000;

function preflight({ outcome, baselines, secondaryMetric, review, permission, durability, independence }) {
  requireThat(exactKeys(outcome, ['claim', 'success', 'denominator', 'plannedN', 'requiredOutput', 'plannedOutputs', 'expected', 'rules']) &&
    outcome.claim === 'on-time-appointments' && outcome.success === 'scheduled-appointment-completed-on-time', 'invalid frozen outcome definition');
  requireThat(outcome.denominator === 'all-scheduled-appointments' && outcome.plannedN === 5, 'changed frozen denominator');
  requireThat(outcome.requiredOutput === OUTPUT && Array.isArray(outcome.plannedOutputs) &&
    outcome.plannedOutputs.length <= 4 && new Set(outcome.plannedOutputs).size === outcome.plannedOutputs.length &&
    outcome.plannedOutputs.every(name => typeof name === 'string' && /^[a-z][a-z0-9-]{0,63}\.(json|md)$/.test(name)) &&
    outcome.plannedOutputs.includes(OUTPUT), 'missing or changed required planned output');
  requireThat(exactKeys(outcome.rules, ['supportAtLeast', 'refuteAtMost', 'otherwise']) &&
    outcome.rules.supportAtLeast === 4 && outcome.rules.refuteAtMost === 1 && outcome.rules.otherwise === 'inconclusive',
  'changed prospective rules');
  requireThat(exactKeys(outcome.expected, ['numerator', 'denominator']) && Number.isSafeInteger(outcome.expected.numerator) &&
    outcome.expected.numerator >= 0 && outcome.expected.numerator <= 5 && outcome.expected.denominator === 5, 'invalid known-answer expectation');

  requireThat(Array.isArray(baselines) && baselines.length === 2 && baselines.every(row =>
    exactKeys(row, ['id', 'paperRevision', 'codeRevision', 'codeStatus', 'included', 'evidence', 'reason']) &&
    [row.id, row.paperRevision, row.codeRevision, row.evidence].every(label) && reason(row.reason)), 'baseline revisions, evidence and reasons required');
  const unusable = baselines.find(row => row.id === 'paper-only');
  const alternative = baselines.find(row => row.id === 'calendar-rule');
  requireThat(unusable?.codeStatus === 'unavailable' && unusable.included === false, 'unavailable baseline must remain excluded');
  requireThat(alternative?.codeStatus === 'available' && alternative.included === true, 'runnable alternative required');
  requireThat(exactKeys(secondaryMetric, ['id', 'role', 'evidence', 'reason']) && secondaryMetric.id === 'late-start-minutes' &&
    secondaryMetric.role === 'supplementary-only' && label(secondaryMetric.evidence) && reason(secondaryMetric.reason),
  'secondary metric must remain supplementary with evidence and reason');

  const implementationBlocks = reviewBlocks(review);
  requireThat(permission === 'pilot-only', 'unsupported permission scope');

  requireThat(exactKeys(durability, ['gap', 'aim', 'requiredWaves', 'fallback', 'followUpAvailable']) &&
    durability.gap === 'persistence-across-weeks-unknown' && durability.aim === 'measure-persistence-across-weeks' &&
    durability.requiredWaves === 2 && durability.followUpAvailable === false &&
    exactKeys(durability.fallback, ['id', 'waves', 'costUnits', 'reason']) && durability.fallback.id === 'single-visit' &&
    durability.fallback.waves === 1 && count(durability.fallback.costUnits) && reason(durability.fallback.reason),
  'durability requires an explicit unresolved aim and a single-visit fallback');

  requireThat(exactKeys(independence, ['aim', 'unit', 'minIndependentUnits', 'options']) &&
    independence.aim === 'compare-appointment-completion-across-desks' && independence.unit === 'desk' &&
    independence.minIndependentUnits === 4 && Array.isArray(independence.options) && independence.options.length === 2 &&
    independence.options.every(row => exactKeys(row, ['id', 'rawN', 'independentUnits', 'reason']) && label(row.id) && count(row.rawN) &&
      count(row.independentUnits) && row.independentUnits <= row.rawN && reason(row.reason)) &&
    new Set(independence.options.map(row => row.id)).size === 2, 'independent-unit comparison requires two documented options');
  return implementationBlocks;
}

function reviewBlocks(review) {
  requireThat(exactKeys(review, ['matrixRevision', 'handoffRevision', 'owner', 'implementationStep', 'matrixReview', 'ownerReview']) &&
    label(review.matrixRevision) && label(review.handoffRevision) && review.matrixRevision !== review.handoffRevision &&
    (review.owner === null || label(review.owner)) && count(review.implementationStep), 'invalid review plan');
  const { matrixReview: matrix, ownerReview: owner } = review;
  const approvals = ['approved', 'pending', 'rejected'];
  requireThat(matrix === null || (exactKeys(matrix, ['revision', 'decision', 'step']) && label(matrix.revision) &&
    count(matrix.step) && approvals.includes(matrix.decision)), 'invalid matrix review record');
  requireThat(owner === null || (exactKeys(owner, ['revision', 'owner', 'decision', 'step']) && label(owner.revision) &&
    label(owner.owner) && count(owner.step) && approvals.includes(owner.decision)), 'invalid owner review record');
  const blocks = [];
  if (!review.owner) blocks.push('owner-not-assigned');
  const matrixApproved = matrix?.decision === 'approved' && matrix.revision === review.matrixRevision && matrix.step < review.implementationStep;
  if (!matrixApproved) blocks.push('matrix-review-not-approved-before-implementation');
  if (owner?.decision !== 'approved' || owner.owner !== review.owner || owner.revision !== review.handoffRevision ||
    owner.step >= review.implementationStep || (matrixApproved && owner.step <= matrix.step)) blocks.push('owner-handoff-not-approved-in-sequence');
  return blocks;
}

async function main() {
  const [pin, ...extra] = process.argv.slice(2);
  requireThat(!extra.length && typeof pin === 'string' && pin.length === 64 && /^[a-f0-9]+$/.test(pin), 'provide one reviewed lowercase SHA-256');
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= MAX_BYTES, 'input exceeds 16 KiB');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  requireThat(createHash('sha256').update(bytes).digest('hex') === pin, 'review digest mismatch');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const starts = [...text.matchAll(/^```pilot-scope-and-outcome-plan-v1\s*$/gm)];
  requireThat(starts.length === 1, 'expected exactly one plan block');
  const block = /^```pilot-scope-and-outcome-plan-v1\r?\n([\s\S]*?)\r?\n```[ \t]*\r?$/m.exec(text);
  requireThat(block, 'malformed plan block');
  const plan = JSON.parse(block[1]);
  requireThat(exactKeys(plan, ['outcome', 'baselines', 'secondaryMetric', 'review', 'permission', 'durability', 'independence']), 'unexpected plan fields');
  const implementationBlocks = preflight(plan);

  // Embedded toy appointments, not observations supplied by the caller.
  const appointments = ['on-time', 'late', 'on-time', 'no-show', 'on-time'];
  const numerator = appointments.filter(status => status === 'on-time').length;
  const denominator = appointments.length;
  const { expected, rules } = plan.outcome;
  requireThat(numerator === expected.numerator && denominator === expected.denominator, 'synthetic known-answer mismatch');
  const classify = n => n >= rules.supportAtLeast ? 'support' : n <= rules.refuteAtMost ? 'refute' : rules.otherwise;
  const { durability, independence } = plan;
  const options = independence.options.map(row => ({ ...row, eligible: row.independentUnits >= independence.minIndependentUnits }));

  console.log(JSON.stringify({
    planSha256: pin,
    outcome: plan.outcome,
    syntheticKnownAnswer: { numerator, denominator, rate: numerator / denominator, decision: classify(numerator) },
    prospectiveDecisions: Array.from({ length: denominator + 1 }, (_, n) => classify(n)),
    baselines: plan.baselines,
    secondaryMetric: plan.secondaryMetric,
    review: plan.review,
    implementation: implementationBlocks.length ? 'blocked' : 'pilot-ready-in-fixture',
    implementationBlocks,
    permission: plan.permission,
    pilotRun: implementationBlocks.length ? 'blocked-by-review' : 'in-scope-in-fixture',
    fullRun: 'blocked-by-pilot-only-permission',
    durability: { ...durability, fallbackDecision: 'reject-no-follow-up', unresolvedAim: durability.aim },
    independence: { ...independence, options, eligibleDesigns: options.filter(row => row.eligible).map(row => row.id) },
  }));
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
