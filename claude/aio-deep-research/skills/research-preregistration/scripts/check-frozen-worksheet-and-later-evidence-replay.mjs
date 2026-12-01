import { createHash } from 'node:crypto';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}(?![\s\S])/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 1000;
const count = value => Number.isSafeInteger(value) && value >= 0;
const interval = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && value[0] <= value[1];

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function timestamp(value) {
  const parsed = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ? Date.parse(value) : NaN;
  requireThat(Number.isFinite(parsed) && new Date(parsed).toISOString() === value, 'Expected canonical UTC timestamp.');
  return parsed;
}

// The existing design-matrix checker owns the per-hypothesis links. This adds
// a cross-rival contrast and compares the logged pilot with the frozen gate.
function reviewPilot(matrix, gate, observation) {
  const { primaryOutcomeId, decisiveControlId, predictions, threshold, cap, plannedOutput } = gate;
  const rivals = matrix.hypotheses.map(row => row.id);
  requireThat(rivals.length === 2 && new Set(rivals).size === 2 && matrix.outcomes.some(row => row.id === primaryOutcomeId) &&
    matrix.controls.some(row => row.id === decisiveControlId) && Array.isArray(predictions) && predictions.length === rivals.length &&
    rivals.every(id => predictions.filter(row => row.hypothesisId === id).length === 1) &&
    predictions.every(row => ['increase', 'no-increase'].includes(row.direction)) &&
    new Set(predictions.map(row => row.direction)).size === rivals.length &&
    rivals.every(id => matrix.contrasts.some(row => row.hypothesisId === id && row.outcomeId === primaryOutcomeId &&
      row.controlIds.includes(decisiveControlId) && row.comparison === gate.comparison)) && text(gate.comparison),
  'Expected rival predictions for a common comparison with a decisive control.');
  requireThat(Number.isFinite(threshold) && count(cap) && cap > 0 && text(plannedOutput), 'Invalid frozen pilot gate.');
  requireThat(observation?.outcomeId === primaryOutcomeId && observation.controlId === decisiveControlId &&
    Number.isFinite(observation.effect) && count(observation.unitsUsed) && observation.unitsUsed > 0,
  'Pilot evidence must match the frozen comparison.');
  const reasons = [];
  if (observation.effect < threshold) reasons.push('pilot-below-threshold');
  if (observation.unitsUsed > cap) reasons.push('pilot-over-cap');
  return { gate, observation, reasons, expensiveStage: reasons.length ? 'blocked' : 'candidate-for-separate-review' };
}

function reviewEquivalence(rule, results) {
  requireThat(Number.isFinite(rule.margin) && rule.margin > 0 && text(rule.unit) && text(rule.justification) &&
    Number.isFinite(rule.confidenceLevel) && rule.confidenceLevel > 0 && rule.confidenceLevel < 1 &&
    Array.isArray(results) && results.length > 0, 'Expected a justified, frozen interval rule and results.');
  return { rule, results: results.map(result => {
    requireThat(interval(result?.interval) && result.unit === rule.unit && result.confidenceLevel === rule.confidenceLevel,
      'Interval does not match the frozen rule.');
    const [lo, hi] = result.interval;
    const decision = lo >= -rule.margin && hi <= rule.margin ? 'practically-equivalent' :
      lo > rule.margin || hi < -rule.margin ? 'outside-equivalence-band' : 'inconclusive';
    return { ...result, decision };
  }) };
}

function reviewQuestion(original, amendment) {
  requireThat(text(original.question) && Array.isArray(original.allowedPostAccessQuestions) &&
    original.allowedPostAccessQuestions.every(row => text(row?.question) && row.question !== original.question && text(row.rationale)) &&
    new Set(original.allowedPostAccessQuestions.map(row => row.question)).size === original.allowedPostAccessQuestions.length &&
    text(amendment?.question) && amendment.question !== original.question && text(amendment.reason), 'Invalid question amendment record.');
  const confirmed = timestamp(original.confirmationRecordedAt);
  const amended = timestamp(amendment.recordedAt);
  requireThat(amended > confirmed, 'Amendment must be recorded after the original framing.');
  const accessed = amendment.outcomeAccessAt === 'unknown' ? null : timestamp(amendment.outcomeAccessAt);
  const exception = original.allowedPostAccessQuestions.find(row => row.question === amendment.question);
  const timing = accessed === null ? 'unknown' : amended < accessed ? 'pre-access' : amended === accessed ? 'at-access' : 'post-access';
  const disposition = accessed === null || confirmed >= accessed ? 'confirmatory-withheld' :
    timing === 'pre-access' ? 'confirmatory-candidate' : exception ? 'predeclared-variant-candidate' : 'exploratory-only';
  return { original, amendment, timing, disposition, matchingFrozenException: exception ?? null,
    accessHistory: 'Declared chronology only; earlier or unrecorded access is not ruled out.' };
}

function reviewForecast(original, later) {
  const predicted = timestamp(original.recordedAt);
  requireThat(interval(original.interval) && text(original.outcomeId) && Array.isArray(original.unknownInputs) &&
    original.unknownInputs.every(text) && new Set(original.unknownInputs).size === original.unknownInputs.length &&
    later?.outcomeId === original.outcomeId && timestamp(later.recordedAt) > predicted &&
    Number.isFinite(later.value) && Array.isArray(later.learnedInputs), 'Expected a frozen forecast and later matching observation.');
  const seen = new Set();
  for (const input of later.learnedInputs) {
    requireThat(original.unknownInputs.includes(input?.id) && !seen.has(input.id) && text(input.value) &&
      timestamp(input.learnedAt) > predicted && input.learnedAt <= later.recordedAt, 'Invalid later input chronology.');
    seen.add(input.id);
  }
  const [lo, hi] = original.interval;
  return { original, later, assessment: later.value < lo || later.value > hi ? 'miss' : 'inside-interval',
    stillUnknown: original.unknownInputs.filter(id => !seen.has(id)) };
}

function reviewRuns(runs, pins) {
  requireThat(Array.isArray(runs) && runs.length > 0, 'Expected recorded runs.');
  let priorTime = -Infinity;
  let firstRecordedOutcome = null;
  const seen = new Set();
  const decisions = runs.map(run => {
    const time = timestamp(run?.recordedAt);
    requireThat(time > priorTime && text(run.id) && !seen.has(run.id) && digest(run.protocolSha256) && digest(run.inputSha256) &&
      (run.outcomeLocator === null || text(run.outcomeLocator)), 'Invalid or unordered run evidence.');
    priorTime = time;
    seen.add(run.id);
    const reasons = [];
    if (run.protocolSha256 !== pins.protocolSha256) reasons.push('protocol-digest-mismatch');
    if (run.inputSha256 !== pins.inputSha256) reasons.push('input-digest-mismatch');
    const decision = { ...run, status: reasons.length ? 'rejected' : 'matches-recorded-pins', reasons };
    if (firstRecordedOutcome === null && run.outcomeLocator !== null) firstRecordedOutcome = decision;
    return decision;
  });
  return { pins, decisions, firstRecordedOutcome,
    accessHistory: 'First recorded outcome in this log only; earlier or unrecorded access is not ruled out.' };
}

// The caller retains the exact frozen plan and input bytes and an independent
// copy of their pins. This checks local records, not the truth of any event.
export function reviewPreregistration(planText, inputBytes, pins, evidence) {
  requireThat(typeof planText === 'string' && Buffer.byteLength(planText) <= 64 * 1024 &&
    digest(pins?.protocolSha256) && sha256(planText) === pins.protocolSha256, 'Frozen protocol digest mismatch.');
  requireThat(Buffer.isBuffer(inputBytes) && digest(pins.inputSha256) && sha256(inputBytes) === pins.inputSha256,
    'Frozen input digest mismatch.');
  const plan = JSON.parse(planText);
  requireThat(plan?.kind === 'grouped-preregistration' && plan.version === 1 && JSON.stringify(plan) === planText,
    'Expected compact version 1 grouped preregistration JSON.');
  return structuredClone({ protocolSha256: pins.protocolSha256,
    pilot: reviewPilot(plan.matrix, plan.pilotGate, evidence.pilot),
    equivalence: reviewEquivalence(plan.equivalence, evidence.intervals),
    framing: reviewQuestion(plan.framing, evidence.amendment),
    forecast: reviewForecast(plan.forecast, evidence.observation),
    runBinding: reviewRuns(evidence.runs, pins),
    limits: 'Checks local records only; does not verify actual access, confirmation authority, randomization, statistical adequacy, or disclosure.' });
}
