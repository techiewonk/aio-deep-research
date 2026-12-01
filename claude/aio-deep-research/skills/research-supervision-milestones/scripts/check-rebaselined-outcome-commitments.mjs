// Offline scorer for the synthetic commitment record. No file or tool access.
function requireField(valid, field) {
  if (!valid) throw new TypeError(`Invalid ${field}`);
}

const text = value => typeof value === 'string' && value.trim().length > 0;
const natural = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => natural(value) && value > 0;
const within = (value, limit) => natural(value) && value <= limit;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function readObservation(observation, denominator, field) {
  if (observation === null) return null;
  requireField(within(observation?.count, denominator) && text(observation?.evidence), field);
  return { count: observation.count, denominator, evidence: observation.evidence };
}

function compareMinimum(target, observed) {
  const delta = observed === null ? null : observed.count - target.minimum;
  return { ...target, delta, status: delta === null ? 'unmeasured' : delta >= 0 ? 'met' : 'unmet' };
}

function outcome(comparison, guardrail) {
  if (comparison.status === 'unmet' || guardrail.status === 'breached') return 'unmet';
  if (comparison.status === 'met' && guardrail.status === 'within-ceiling') return 'met';
  return 'unmeasured';
}

export function checkRebaselinedOutcome(record) {
  requireField(record?.synthetic === true && text(record?.milestone), 'synthetic milestone');
  const { milestone, delivery, uptake, throughput, falseExclusions } = record;
  requireField((delivery?.status === 'complete' && text(delivery.receipt)) ||
    (delivery?.status === 'pending' && delivery.receipt === null), 'delivery receipt');
  requireField(text(uptake?.definition) && text(uptake?.cohort) && positive(uptake?.denominator), 'uptake metric');
  const { definition, cohort, window, denominator, original, revised } = uptake;
  requireField(date(window?.start) && date(window?.end) && window.start <= window.end, 'uptake window');
  requireField(text(original?.id) && within(original?.minimum, denominator) && date(original?.decidedOn), 'original target');
  requireField(text(revised?.id) && revised.id !== original.id && revised.supersedes === original.id &&
    within(revised.minimum, denominator) && revised.minimum !== original.minimum &&
    text(revised.reason) && text(revised.authority) && date(revised.decidedOn) &&
    original.decidedOn < revised.decidedOn && revised.decidedOn < window.start, 'revision decision');

  const observed = readObservation(uptake.observation, denominator, 'uptake observation');
  const againstOriginal = compareMinimum(original, observed);
  const againstRevised = compareMinimum(revised, observed);

  requireField(natural(throughput?.before) && natural(throughput?.after) && text(throughput?.evidence), 'throughput evidence');
  requireField(positive(falseExclusions?.denominator) && within(falseExclusions.maximum, falseExclusions.denominator), 'quality ceiling');
  const qualityObserved = readObservation(falseExclusions.observation, falseExclusions.denominator, 'quality observation');
  const guardrail = {
    maximum: falseExclusions.maximum,
    denominator: falseExclusions.denominator,
    observed: qualityObserved,
    status: qualityObserved === null ? 'unmeasured' :
      qualityObserved.count > falseExclusions.maximum ? 'breached' : 'within-ceiling',
  };
  return {
    milestone,
    delivery: { ...delivery },
    uptake: { definition, cohort, window: { ...window }, denominator, observed, againstOriginal, againstRevised },
    throughput: { ...throughput, delta: throughput.after - throughput.before },
    guardrail,
    outcome: { againstOriginal: outcome(againstOriginal, guardrail), againstRevised: outcome(againstRevised, guardrail) },
  };
}
