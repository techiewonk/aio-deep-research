import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fixture = new URL('../assets/hypothesis-evidence-falsification-and-test-priority.md', import.meta.url);
const token = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const locator = value => typeof value === 'string' && /^[a-z][a-z0-9-]*@r[1-9][0-9]*#[a-z][a-z0-9-]*$/.test(value);
const natural = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => natural(value) && value > 0;

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function rowsById(rows, label) {
  check(Array.isArray(rows) && rows.length > 0, `Missing ${label} records`);
  const index = new Map();
  for (const row of rows) {
    check(token(row?.id) && !index.has(row.id), `Invalid or duplicate ${label} ID`);
    index.set(row.id, row);
  }
  return index;
}

function handoff(review, hypotheses, plans) {
  const sources = rowsById(review.sources, 'source');
  const tests = rowsById(plans, 'planned test');
  check(token(review.id) && locator(review.locator) && positive(review.sourceCap) &&
    sources.size === review.sourceCap && positive(review.remaining) && text(review.stopReason),
  'An incomplete source-cap stop requires a review ID, reached cap, pending sources and a reason');
  for (const source of sources.values()) {
    check(locator(source.locator) && ['metadata-only', 'content-checked'].includes(source.verification), 'Invalid source verification');
  }
  const rows = [...rowsById(hypotheses, 'hypothesis').values()].map(row => {
    check(text(row.claim) && Array.isArray(row.support) && row.support.length > 0 &&
      new Set(row.support).size === row.support.length && row.support.every(id => sources.has(id)), 'Invalid hypothesis support links');
    const support = row.support.map(id => ({ ...sources.get(id) }));
    const verified = support.some(source => source.verification === 'content-checked');
    const test = tests.get(row.testId);
    if (verified) {
      check(test?.hypothesisId === row.id && locator(test.locator) && text(test.measure), 'Supported hypothesis requires a linked planned test');
    } else {
      check(row.testId === null, 'Metadata-only hypothesis cannot enter the test handoff');
    }
    return { id: row.id, reviewId: review.id, claim: row.claim, support,
      status: verified ? 'planned-test-linked' : 'provisional',
      test: verified ? { id: test.id, locator: test.locator, measure: test.measure, status: 'planned' } : null };
  });
  check(tests.size === rows.filter(row => row.test).length, 'Found an unlinked planned test');
  return { review: { id: review.id, locator: review.locator, examined: sources.size, remaining: review.remaining,
    stopCode: 'source-cap', stopReason: review.stopReason, evidenceComplete: false }, hypotheses: rows };
}

function falsifier(claim, proposal) {
  const { scope, measure, upperBound } = claim;
  check(token(claim.id) && claim.quantifier === 'all' && token(scope?.batch) && text(scope?.population) &&
    text(measure?.name) && text(measure?.unit) && Number.isFinite(upperBound) && upperBound >= 0, 'Expected a scoped universal claim with an inclusive upper bound');
  check(Array.isArray(claim.positiveExamples) && claim.positiveExamples.every(text), 'Invalid positive examples');
  const countercase = { quantifier: 'exists', scope: { batch: scope.batch, population: scope.population },
    observable: measure.name, unit: measure.unit, operator: '>', threshold: upperBound };
  if (proposal !== null) {
    check(token(proposal?.id) && proposal.claimId === claim.id && proposal.batch === scope.batch &&
      proposal.population === scope.population && proposal.observable === measure.name && proposal.unit === measure.unit &&
      proposal.operator === countercase.operator && proposal.threshold === upperBound, 'Proposed adverse test changes the scope or countercondition');
    check(text(proposal.samplingFrame) && text(proposal.method) && locator(proposal.feasibilityLocator) &&
      ['available', 'unavailable'].includes(proposal.availability), 'Proposed test needs an observable method, sampling frame and feasibility record');
  }
  const ready = proposal?.availability === 'available';
  return { claimId: claim.id, supportingExamples: claim.positiveExamples.slice(), countercase,
    status: ready ? 'test-ready' : 'open',
    reason: ready ? null : 'No reachable scoped adverse test is documented; selected positive cases cannot close the finding.',
    plannedTest: ready ? { ...proposal, status: 'planned' } : null };
}

function compare(criteria, rivals) {
  const weights = rowsById(criteria, 'criterion');
  check(criteria.every(row => Number.isSafeInteger(row.weight) && row.weight >= 1 && row.weight <= 100 && text(row.definition)), 'Declare every criterion and its weight');
  check(Array.isArray(rivals) && rivals.length >= 2, 'Comparison needs multiple rivals');
  const ranked = [...rowsById(rivals, 'rival').values()].map(rival => {
    check(text(rival.explanation) && text(rival.readinessReason) && locator(rival.readinessLocator) &&
      ['test-ready', 'untestable'].includes(rival.readiness), 'Each rival needs an explicit readiness judgment');
    const judgments = rowsById(rival.judgments, 'judgment');
    check(judgments.size === weights.size && criteria.every(({ id }) => judgments.has(id)), 'Every rival needs one judgment per declared criterion');
    let score = 0;
    for (const { id, score: points, locator: ref, rationale } of judgments.values()) {
      check(natural(points) && points <= 4 && locator(ref) && text(rationale), 'Every judgment needs a 0–4 score, locator and rationale');
      score += points * weights.get(id).weight;
    }
    return { ...rival, score, eligible: rival.readiness === 'test-ready' };
  });
  ranked.sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score || (a.id < b.id ? -1 : 1));
  return { ordering: 'test-ready-first; weighted-score-within-tier; id-breaks-ties',
    criteria, ranked, recommended: ranked.find(row => row.eligible)?.id ?? null };
}

function predictionLedger(plan, observation, amendments, rivals) {
  check(token(plan.id) && locator(plan.locator) && positive(plan.sequence) && token(plan.measure) && text(plan.unit), 'Invalid prediction freeze');
  check(token(observation.id) && locator(observation.locator) && natural(observation.sequence) && observation.sequence > plan.sequence &&
    observation.measure === plan.measure && observation.unit === plan.unit && Number.isFinite(observation.value), 'Observation must follow the freeze and match the measure and unit');
  const predictions = rowsById(plan.predictions, 'prediction');
  const ids = new Set(rivals.map(row => row.id));
  const operators = new Map([['<=', (value, bound) => value <= bound], ['>=', (value, bound) => value >= bound]]);
  const tested = new Set();
  for (const row of predictions.values()) {
    check(ids.has(row.rivalId) && !tested.has(row.rivalId) && operators.has(row.operator) && Number.isFinite(row.bound), 'Invalid or competing frozen rows for one rival');
    tested.add(row.rivalId);
  }
  const rows = [...predictions.values()];
  check(rows.some(a => rows.some(b => a.operator === '<=' && b.operator === '>=' && a.bound < b.bound)), 'A freeze needs different predictions with disjoint support ranges');
  const original = rows.map(row => ({ ...row, status: operators.get(row.operator)(observation.value, row.bound) ? 'supported' : 'failed' }));
  const exploratory = [...rowsById(amendments, 'amendment').values()].map(row => {
    check(predictions.has(row.predictionId) && !predictions.has(row.id) && natural(row.sequence) && row.sequence > observation.sequence &&
      locator(row.locator) && text(row.reason) && operators.has(row.operator) && Number.isFinite(row.bound), 'Amendment needs a distinct ID, frozen parent and post-observation provenance');
    const parent = predictions.get(row.predictionId);
    return { ...row, rivalId: parent.rivalId, status: 'exploratory',
      matchesSeenObservation: operators.get(row.operator)(observation.value, row.bound) };
  });
  return { freeze: { id: plan.id, locator: plan.locator, sequence: plan.sequence }, observation, original, amendments: exploratory };
}

export function checkRecord(record) {
  check(record?.version === 'hypothesis-design-v1', 'Unknown record version');
  const comparison = compare(record.criteria, record.rivals);
  return { version: record.version, handoff: handoff(record.review, record.hypotheses, record.tests),
    falsification: falsifier(record.universal, record.adverseTest),
    comparison, predictions: predictionLedger(record.freeze, record.observation, record.amendments, record.rivals) };
}

export function parseFixture(markdown) {
  const blocks = [...markdown.matchAll(/^```json hypothesis-design-v1\r?\n([\s\S]*?)\r?\n```[ \t]*\r?$/gm)];
  check(blocks.length === 1, 'Expected exactly one hypothesis-design-v1 fixture block');
  return JSON.parse(blocks[0][1]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    check(process.argv.length <= 3, 'Usage: node check-hypothesis-evidence-falsification-and-test-priority.mjs [fixture.md]');
    const file = process.argv[2] ?? fixture;
    console.log(JSON.stringify(checkRecord(parseFixture(readFileSync(file, 'utf8'))), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
