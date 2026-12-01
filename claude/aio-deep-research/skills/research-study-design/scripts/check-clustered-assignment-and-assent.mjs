import { createHash } from 'node:crypto';

const MAX_BYTES = 16 * 1024;
const TAG = '```clustered-assignment-and-assent-v1';
const REVISIONS = {
  designRevision: 'synthetic-school-allocation-r1',
  instrumentRevision: 'synthetic-three-item-r1',
  assentRevision: 'synthetic-assent-register-r1',
};
const SCHOOL_IDS = ['toy-01', 'toy-02', 'toy-03', 'toy-04'];
const CLASSROOMS = ['A', 'B'];
const ARMS = ['activity', 'usual'];

function requireCheck(condition, message) {
  if (!condition) throw new Error(message);
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactKeys = (value, keys) => record(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));

function reliability(rows) {
  // The common sample-variance denominator cancels in the ratio for alpha.
  const ss = values => values.length * values.reduce((sum, x) => sum + x * x, 0) -
    values.reduce((sum, x) => sum + x, 0) ** 2;
  const itemSumSquares = [0, 1, 2].map(i => ss(rows.map(scores => scores[i])));
  const totalSumSquares = ss(rows.map(scores => scores[0] + scores[1] + scores[2]));
  const alpha = totalSumSquares === 0 ? null :
    3 / 2 * (1 - itemSumSquares.reduce((sum, x) => sum + x, 0) / totalSumSquares);
  return {
    statistic: 'cronbach-alpha',
    basis: 'authored-scores-only',
    rows: rows.length,
    items: 3,
    status: alpha === null ? 'not-estimable-zero-total-variance' : 'toy-calculation-only',
    alpha: alpha === null ? null : Number(alpha.toFixed(6)),
    limitations: ['small-nested-toy-sample', 'no-population-reliability', 'no-validity-or-test-retest-evidence'],
  };
}

function evaluate(plan, fixtureSha256) {
  requireCheck(exactKeys(plan, [...Object.keys(REVISIONS), 'schools', 'assent']) &&
    Object.entries(REVISIONS).every(([key, value]) => plan[key] === value), 'Unexpected fixture schema or revision.');
  requireCheck(Array.isArray(plan.schools) && plan.schools.length === 4, 'Expected four fictional schools.');

  const seen = new Set();
  const byArm = { activity: [], usual: [] };
  const slotIds = new Set();
  const rows = [];
  for (const school of plan.schools) {
    requireCheck(exactKeys(school, ['id', 'arm', 'classrooms']) && SCHOOL_IDS.includes(school.id) &&
      !seen.has(school.id) && ARMS.includes(school.arm), 'Expected a unique fictional school with one school-level arm.');
    seen.add(school.id);
    byArm[school.arm].push(school.id);
    requireCheck(exactKeys(school.classrooms, CLASSROOMS), 'Expected two classrooms per school.');
    for (const classroom of CLASSROOMS) {
      const scores = school.classrooms[classroom];
      requireCheck(Array.isArray(scores) && scores.length === 3 && scores.every(score => score === 0 || score === 1),
        'Expected three binary item scores per fictional student slot; no classroom or student arm override.');
      rows.push(scores);
      slotIds.add(`${school.id}-${classroom}`);
    }
  }
  requireCheck(ARMS.every(arm => byArm[arm].length === 2), 'Expected two schools per arm.');
  requireCheck(record(plan.assent) && Object.entries(plan.assent).every(([slot, value]) =>
    slotIds.has(slot) && value === 'recorded'), 'Expected only affirmative mock assent records for known slots.');
  const missingRequiredAssent = [...slotIds].filter(slot => !Object.hasOwn(plan.assent, slot)).sort();
  return {
    fixtureSha256,
    ...REVISIONS,
    assignment: {
      unit: 'school', observationUnit: 'student-item', nesting: ['student', 'classroom', 'school'],
      schools: seen.size, classrooms: rows.length, schoolsByArm: byArm,
    },
    reliability: reliability(rows),
    collection: {
      decision: missingRequiredAssent.length ? 'hold' : 'no-missing-required-assent-in-fixture',
      missingRequiredAssent,
      authorized: false,
    },
    analysisHandoff: {
      status: 'planning-only', inferenceUnit: 'school', independentAssignments: seen.size,
      plannedContrast: 'equal-weight-school-means: activity-minus-usual',
      uncertaintyPlan: 'exact-school-level-randomization-test-over-six-allocations-if-documented',
      limitation: 'four-schools-coarse-inference', effectReported: false,
    },
  };
}

async function main() {
  const [expected, ...rest] = process.argv.slice(2);
  requireCheck(rest.length === 0 && typeof expected === 'string' && /^[a-f0-9]{64}$/.test(expected) &&
    expected.length === 64, 'Expected exactly one lowercase SHA-256 argument.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireCheck(size <= MAX_BYTES, 'Fixture exceeds 16 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const actual = createHash('sha256').update(bytes).digest('hex');
  requireCheck(actual === expected, 'Fixture digest does not match the reviewed pin.');
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r?\n/);
  const start = lines.indexOf(TAG);
  const end = lines.indexOf('```', start + 1);
  requireCheck(start >= 0 && start === lines.lastIndexOf(TAG) && end > start + 1,
    'Expected one complete clustered-assignment-and-assent-v1 block.');
  const receipt = evaluate(JSON.parse(lines.slice(start + 1, end).join('\n')), actual);
  process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
}

main().catch(error => {
  // Do not include raw parser errors, whose messages can quote the submitted input.
  process.stderr.write(`${error instanceof SyntaxError ? 'Invalid fixture JSON.' : error.message}\n`);
  process.exitCode = 1;
});
