import { pathToFileURL } from 'node:url';
import { continuousReport, scoringReport } from './check-scoring-invariance-and-screener-routing.mjs';

const sum = values => values.reduce((total, value) => total + value, 0);
const mean = values => sum(values) / values.length;
const ss = values => {
  const center = mean(values);
  return sum(values.map(value => (value - center) ** 2));
};

export function validityReview() {
  // Separate synthetic consistency sample; not the routing/invariance sample.
  const raw = [[1, 5, 1], [2, 4, 2], [3, 3, 4], [4, 2, 4], [5, 1, 5]];
  const keyed = raw.map(([a, b, c]) => [a, 6 - b, c]);
  const alpha = 1.5 * (1 - sum([0, 1, 2].map(i => ss(keyed.map(row => row[i])))) / ss(keyed.map(sum)));
  const { denominator, scored } = scoringReport();
  return {
    reliability: { version: 'consistency-sample@1', completeCases: keyed.length, alpha, floor: 0.8, passes: alpha >= 0.8 },
    responseProcess: {
      locator: 'fictional-cognitive-notes@1/B#1', item: 'B', status: 'mismatch',
      intended: 'Whether a card could be found after filing',
      interpreted: 'Whether a card could be found before filing',
    },
    intendedUse: 'interpret the total as a filing-recovery score',
    scoreUse: 'withheld',
    required: ['structural evidence for the intended total', 'new response-process evidence for B'],
    denominator,
    keyedRows: scored.map(({ id, rawReverse, keyed, answered, score }) => ({ id, rawReverse, keyed, answered, score })),
    invariance: continuousReport(),
  };
}

function day(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms / 86400000 : null;
}

export function calibrationReview(asOf = '2031-05-20') {
  const snapshot = day(asOf);
  if (snapshot === null) throw new RangeError('asOf must be a valid YYYY-MM-DD date');
  const register = [
    { device: 'desk-counter-A', record: 'desk-register@1/A', checkedOn: '2031-04-20', dueOn: '2031-05-20' },
    { device: 'desk-counter-B', record: 'desk-register@1/B', checkedOn: '2031-03-19', dueOn: '2031-05-19' },
  ];
  const measurements = [
    { id: 'cards-1', device: 'desk-counter-A' }, { id: 'cards-2', device: 'desk-counter-B' },
    { id: 'cards-3', device: null },
  ];
  return { asOf, register, readiness: measurements.map(({ id, device }) => {
    const entry = register.find(row => row.device === device);
    const checked = day(entry?.checkedOn), due = day(entry?.dueOn);
    const status = checked === null || due === null || checked > snapshot || checked > due ? 'unknown' :
      snapshot > due ? 'overdue' : 'in-date';
    return { id, device, status, calibrationRecord: entry?.record ?? null,
      daysUntilDue: status === 'unknown' ? null : due - snapshot,
      readiness: status === 'in-date' ? 'clears-calibration-check-only' : 'blocked' };
  }) };
}

const z = 1.959963984540054;
function rate(yes, n) {
  const estimate = yes / n;
  const scale = 1 + z ** 2 / n;
  const center = (estimate + z ** 2 / (2 * n)) / scale;
  const margin = z * Math.sqrt(estimate * (1 - estimate) / n + z ** 2 / (4 * n ** 2)) / scale;
  return { yes, n, estimate, interval95: [center - margin, center + margin] };
}

function contrast(low, high) {
  const estimate = high.estimate - low.estimate;
  const lower = Math.hypot(high.estimate - high.interval95[0], low.interval95[1] - low.estimate);
  const upper = Math.hypot(high.interval95[1] - high.estimate, low.estimate - low.interval95[0]);
  return { estimate, interval95: [Math.max(-1, estimate - lower), Math.min(1, estimate + upper)] };
}

export function preferenceReview({ weakCheck = true, wrongPayout = true } = {}) {
  const endowment = 6;
  const arms = [
    { price: 2, assigned: 50, statedYes: 44, choiceYes: 30, observedAcceptBalance: 4 },
    { price: 4, assigned: 50, statedYes: 37, choiceYes: 15, observedAcceptBalance: wrongPayout ? 3 : 2 },
  ].map(arm => ({ ...arm, expectedAcceptBalance: endowment - arm.price, rejectBalance: endowment,
    stated: rate(arm.statedYes, arm.assigned), choice: rate(arm.choiceYes, arm.assigned) }));
  const comprehension = weakCheck ? 'Is your choice recorded?' : 'If you accept, what balance remains; if you decline, what balance remains?';
  const issues = arms.filter(a => a.observedAcceptBalance !== a.expectedAcceptBalance)
    .map(a => ({ issue: 'payout-mismatch', price: a.price, expected: a.expectedAcceptBalance, recorded: a.observedAcceptBalance }));
  if (weakCheck) issues.push({ issue: 'comprehension-check-omits-payout-consequences' });
  return {
    assignment: 'fictional independent assigned-price arms; both endpoints recorded for all assigned rows',
    prompts: { stated: 'Would you trade P points for a worksheet tab? No points change.',
      choice: 'Choose a worksheet tab for P points or keep all six points.', comprehension },
    payout: { unit: 'fictional classroom points', endowment, accepts: 'one tab and six minus P points', declines: 'no tab and six points' },
    estimands: { stated: 'high minus low price difference in stated yes proportion',
      choice: 'high minus low assigned-price difference in point-backed acceptance proportion' },
    arms, issues,
    contrasts: { stated: contrast(arms[0].stated, arms[1].stated), choice: contrast(arms[0].choice, arms[1].choice) },
    inference: issues.length ? 'descriptive-only; intended incentive contrast compromised' : 'synthetic fixture only',
    statedDemandForecast: 'prohibited',
  };
}

const routes = { labels: ['choose', 'labels', 'review'], folders: ['choose', 'folderStyle', 'folderSize', 'review'] };

export function branchReview({ expiresOn = '2031-05-19', retentionPermission = false } = {}) {
  let route = 'labels';
  let answers = { choose: route, labels: 'alphabetical' };
  const counts = { choose: 1, labels: 1, folderStyle: 0, folderSize: 0, review: 0 };
  const progress = () => ({ completed: routes[route].filter(step => Object.hasOwn(answers, step)).length,
    total: routes[route].length, next: routes[route].find(step => !Object.hasOwn(answers, step)) ?? null });
  const before = progress();
  // Backtrack. Count a repeat completion as an event, not a unique respondent.
  route = 'folders';
  counts.choose++;
  const removedFields = Object.keys(answers).filter(step => !routes[route].includes(step));
  answers = Object.fromEntries(Object.entries({ ...answers, choose: route }).filter(([step]) => routes[route].includes(step)));
  const afterSwitch = progress();
  const expiry = day(expiresOn);
  const expired = expiry === null || expiry <= day('2031-05-20');
  const reasons = [];
  if (expired) reasons.push('expired-or-missing-expiry');
  if (retentionPermission !== true) reasons.push('no-retention-permission');
  return { before, afterSwitch, removedFields, currentFields: Object.keys(answers),
    resume: { status: reasons.length ? 'denied' : 'eligible-for-local-resume', reasons },
    retainedTelemetry: { completedStepEvents: counts } };
}

export function designTradeoff() {
  const analogs = [
    { id: 'burr-card', locator: 'fictional-observation-cards@1/burr', description: 'Tiny hooks catch on looped cloth',
      condition: 'dry', measurement: { releaseN: 5 } },
    { id: 'ripple-card', locator: 'fictional-observation-cards@1/ripple', description: 'Grooves resemble the panel texture',
      condition: 'dry', measurement: null },
  ];
  const selected = analogs.find(row => row.condition === 'dry' && Number.isFinite(row.measurement?.releaseN));
  const target = { application: 'removable bulletin-board teaching panel', locator: 'fictional-bench-log@1/panel-dry',
    dry: { loadN: 14, releaseN: 6 }, wet: null };
  const criteria = { minLoadN: 12, releaseRangeN: [4, 8] };
  return { analogs, selected: selected.id, rejected: analogs.filter(row => !row.measurement)
    .map(row => ({ id: row.id, reason: 'visual resemblance without measured function' })),
    transfer: 'dry hook-and-loop attachment principle mapped to a removable panel', target, criteria,
    dryPass: target.dry.loadN >= criteria.minLoadN && target.dry.releaseN >= criteria.releaseRangeN[0] &&
      target.dry.releaseN <= criteria.releaseRangeN[1],
    reuseMismatch: 'Repeated removal after wet cleaning is not represented by the dry observation or dry bench record',
    wetTransfer: 'unverified' };
}

export function operationsReview(asOf = '2031-05-20') {
  const snapshot = day(asOf);
  if (snapshot === null) throw new RangeError('asOf must be a valid YYYY-MM-DD date');
  const inputs = [
    { id: 'on-time-screening', unit: 'proportion within one day', denominator: 'all due fictional screening cards',
      count: 28, n: 40, recordedOn: '2031-05-19', cadence: 'daily', maxAgeDays: 2, dataOwner: 'queue desk',
      checkOwner: 'review desk', contributors: ['sorting team', 'review team'], minimum: 0.9,
      source: 'fictional-queue-log@1/screening', escalation: 'review delayed queue' },
    { id: 'disagreement', unit: 'proportion disagreeing', denominator: 'fictional screening cards with two ratings',
      count: 12, n: 30, recordedOn: '2031-05-10', cadence: 'weekly', maxAgeDays: 7, dataOwner: 'ratings desk',
      checkOwner: null, contributors: ['sorting team', 'review team'], maximum: 0.15,
      source: 'fictional-queue-log@1/ratings', escalation: 'assign checker; refresh and review rating disagreements' },
  ];
  return { asOf, indicators: inputs.map(row => {
    const ageDays = snapshot - day(row.recordedOn);
    const observed = row.count / row.n;
    const fresh = ageDays >= 0 && ageDays <= row.maxAgeDays;
    const ownership = row.dataOwner && row.checkOwner ? 'assigned' : 'unresolved';
    const outside = observed < (row.minimum ?? -Infinity) || observed > (row.maximum ?? Infinity);
    return { ...row, ageDays, observed, current: fresh ? observed : null,
      freshness: fresh ? 'current' : 'unknown', ownership,
      status: !fresh || ownership !== 'assigned' ? 'not-scored' : outside ? 'escalate' : 'on-target' };
  }), attribution: { sharedMetric: inputs[0].id, identificationEvidence: null, causalCredit: 'withheld' } };
}

export function surveyReview() {
  const original = { wording: 'How easy was it to find and sort the class cards?',
    constructs: ['finding', 'sorting'], anchors: ['Very easy', 'Easy', 'Neither easy nor difficult', 'Difficult', 'Very difficult'] };
  const items = [
    { id: 'find', construct: 'finding', wording: 'How easy or difficult was it to find the class cards?' },
    { id: 'sort', construct: 'sorting', wording: 'How easy or difficult was it to sort the class cards?' },
  ];
  const anchors = [...original.anchors].reverse().map((label, i) => ({ score: i + 1, label }));
  const pilot = [
    { order: ['find', 'sort'], assigned: 3, failedDelivery: 1, completed: 2, source: 'fictional-pilot-log@1/AB' },
    { order: ['sort', 'find'], assigned: 3, failedDelivery: 0, completed: 2, source: 'fictional-pilot-log@1/BA' },
  ].map(row => ({ ...row, delivered: row.assigned - row.failedDelivery }));
  const total = field => sum(pilot.map(row => row[field]));
  return { original, items, anchors, originalPositionToScore: anchors.map(({ score }) => score).reverse(),
    pilot, pooling: 'withheld; report by assigned order', logistics: {
      attempted: total('assigned'), failedDelivery: total('failedDelivery'), delivered: total('delivered'),
      completed: total('completed'), deliveredNotCompleted: total('delivered') - total('completed'),
      completionOverAttempted: total('completed') / total('assigned'),
    } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ kind: 'fictional-fixture-review', validity: validityReview(),
    calibration: calibrationReview(), preference: preferenceReview(), branch: branchReview(),
    tradeoff: designTradeoff(), operations: operationsReview(), survey: surveyReview(),
    renderedAccessibility: 'open; no keyboard or assistive-technology observations' }, null, 2));
}
