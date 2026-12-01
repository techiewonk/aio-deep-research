import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const candidate = 'synthetic-candidate-r2';
const criterion = (id, revision, rule) => ({ id, revision, rule });
const v1 = (id, rule) => criterion(id, 'v1', rule);
const receipt = (check, definition, state, fields = {}) => ({ check, definition, candidate, state, ...fields });
const gate = (required, receipts, wrapper = null) => ({ candidate, required, receipts, wrapper });
const job = (id, period, jobName, cache, queued, started, ready, ended, failure = null) => ({
  id, period, jobName, cache, queued, started, ready, ended, failure,
});

function retiredScanner(suffix) {
  const regression = v1('regression', `Retain a runnable regression fixture (${suffix}).`);
  const scanner = v1('scanner', `Require a completed scanner receipt (${suffix}).`);
  return gate([regression, scanner], [
    receipt(`fixture-${suffix}`, regression, 'retired', { replacement: null }),
    receipt(`scanner-${suffix}`, scanner, 'setup-failed', { run: 'not-run', findings: null }),
  ]);
}

const selected = v1('selected-check', 'Validate the required data contract for this path.');
const leakage = v1('leakage', 'Training and holdout identifiers must be disjoint.');
const partial = [
  v1('schema', 'Check the table shape.'), v1('total', 'Recompute the reported total.'),
  v1('bounds', 'Check the declared range.'), v1('split', 'Verify split isolation.'),
  v1('cardinality', 'Verify identifier uniqueness.'),
];
const missingnessOld = v1('missingness', 'At most 10 missing values per 100 rows.');
const missingnessNew = criterion('missingness', 'v2', 'At most 2 missing values per 100 rows.');
const unitsOld = v1('duration', 'Duration is expressed in seconds.');
const unitsNew = criterion('duration', 'v2', 'Duration is expressed in milliseconds.');
const unit = v1('unit', 'Check the toy arithmetic helper.');

// Independent synthetic inputs for the originals and the two distinct consolidated claims.
const inputs = {
  'job-history': {
    pairs: [{ before: 'before-warm', after: 'after-warm' }, { before: 'before-cold', after: 'after-warm-other' }],
    jobs: [
      job('before-warm', 'before', 'verify', 'warm', 0, 7, 12, 42),
      job('after-warm', 'after', 'verify', 'warm', 0, 3, 7, 27),
      job('before-cold', 'before', 'verify-large', 'cold', 0, 5, 25, 65),
      job('after-warm-other', 'after', 'verify-large', 'warm', 0, 2, 6, 26),
      job('schedule-1', 'before', 'scheduled', 'warm', 0, 6, 11, 22, 'synthetic-timeout'),
      job('schedule-2', 'after', 'scheduled', 'warm', 0, 4, 9, 21, 'synthetic-timeout'),
    ],
  },
  'retired-and-scanner': retiredScanner('original'),
  'path-omission': gate([selected], [receipt('contract-check', selected, 'omitted', { reason: 'path-selection' })],
    { check: 'orchestration-wrapper', state: 'passed' }),
  'runtime-filter': gate([leakage], [
    receipt('split-check', leakage, 'filtered', { reason: 'runtime-filter' }),
    receipt('split-check', leakage, 'passed', { candidate: 'synthetic-candidate-r1' }),
  ]),
  'partial-checklist': gate(partial, partial.slice(0, 4).map((definition, i) =>
    receipt(`check-${definition.id}`, definition, i === 3 ? 'planned' : 'passed'))),
  'changed-missingness': gate([missingnessNew], [receipt('missing-count', missingnessOld, 'passed', { missingPer100: 8 })]),
  'changed-units': gate([unitsNew], [
    receipt('assert-seconds', unitsOld, 'passed', { observedUnit: 'seconds' }),
    receipt('assert-milliseconds', unitsNew, 'planned'),
  ]),
  'consolidated-unit-only': gate([unit, v1('schema-rejection', 'Reject malformed input.'),
    v1('independent-rerun', 'Recompute the result independently.')], [receipt('arithmetic', unit, 'passed')]),
  'consolidated-retired-and-scanner': retiredScanner('consolidated'),
};

const pins = {
  'job-history': '1301bd82cfac8ff4b7f42a5cebe5a3482eaf6612c0084dedbf2863052f17b644',
  'retired-and-scanner': 'a14fd67c9f4243c64bb5435ddccd28d74f0f1f443f7f4dc02664e64a132cbea3',
  'path-omission': 'afadcae01480a34a1a5f9c71f51307fd0baa5ebfaf1df1ebea49f42f9e754b9b',
  'runtime-filter': 'a21b38be3bfb2989277939146435d0e8768e24eb8372c0ef9e1341e92abe87ba',
  'partial-checklist': '10148ed1706feac45ff5bea90315cb8674f897f2baab2059cf547253c0917b92',
  'changed-missingness': 'ae44c1e6b0b1330a939f379c99b2c89d8b364cb931674950fc6ab8a88b487d6d',
  'changed-units': 'feec75fbb56652ac03322fc81094ef91c64f5a99f8e63d26f71fa40c2e9d37da',
  'consolidated-unit-only': '28c00eeea899d4c442202fc227691409d3cc5daf9d3499712fb17900452a76b8',
  'consolidated-retired-and-scanner': '80c50fb464fc0c2769449e17f127c77983074d1a103ab44a930331fb91ad78a5',
};

function inspectHistory({ jobs, pairs }) {
  const runs = jobs.map(({ queued, started, ready, ended, ...row }) => ({
    ...row, queue: started - queued, setup: ready - started, run: ended - ready,
  }));
  const failures = new Map();
  for (const { id, jobName, failure } of runs) {
    if (jobName !== 'scheduled' || failure === null) continue;
    if (!failures.has(failure)) failures.set(failure, []);
    failures.get(failure).push(id);
  }
  const recurrentScheduledFailures = [...failures].filter(([, jobIds]) => jobIds.length > 1)
    .map(([failure, jobIds]) => ({ failure, jobIds }));
  const byId = new Map(runs.map(row => [row.id, row]));
  const comparisons = pairs.map(pair => {
    const before = byId.get(pair.before);
    const after = byId.get(pair.after);
    const reason = before.period !== 'before' || after.period !== 'after' || before.jobName !== after.jobName ? 'job-mismatch' :
      before.failure || after.failure ? 'failed-run' : before.cache !== after.cache ? 'cache-mismatch' : null;
    return reason ? { ...pair, state: 'excluded', reason } : {
      ...pair, state: 'matched', queue: before.queue - after.queue, setup: before.setup - after.setup,
      run: before.run - after.run,
    };
  });
  const matched = comparisons.filter(row => row.state === 'matched');
  const matchedSavings = matched.length ? Object.fromEntries(['queue', 'setup', 'run'].map(stage =>
    [stage, matched.reduce((total, row) => total + row[stage], 0)])) : null;
  return { timeUnit: 'seconds', runs, recurrentScheduledFailures, comparisons, matchedSavings };
}

function inspectGate({ candidate, required, receipts, wrapper }) {
  const rows = required.map(definition => {
    const definitionSha256 = sha(definition);
    const related = receipts.filter(row => row.definition.id === definition.id);
    const bound = related.filter(row => row.candidate === candidate && sha(row.definition) === definitionSha256);
    const stale = related.filter(row => !bound.includes(row));
    const notVerified = { state: 'open', verified: false };
    const common = { definition, definitionSha256, candidate, bound, stale };
    if (bound.some(row => row.state === 'passed')) return { ...common, state: 'passed', verified: true };
    const reason = bound.find(row => row.state === 'retired' && row.replacement === null) ? 'retired-without-replacement' :
      bound.some(row => row.state === 'setup-failed') ? 'setup-failed' :
      bound.some(row => row.state === 'omitted') ? 'coverage-missing' :
      bound.some(row => row.state === 'filtered') ? 'not-run' :
      bound.some(row => row.state === 'planned') ? 'planned-only' : stale.length ? 'stale-binding' : 'unmapped';
    return { ...common, ...notVerified, reason };
  });
  return { gate: rows.every(row => row.verified) ? 'verified' : 'open', wrapper, rows };
}

function inspect(name) {
  if (!Object.hasOwn(inputs, name)) throw new Error('Expected a known held synthetic case name');
  const input = inputs[name];
  const inputSha256 = sha(input);
  if (inputSha256 !== pins[name]) throw new Error(`Synthetic input pin mismatch for ${name}: ${inputSha256}`);
  return { case: name, inputSha256, ...(name === 'job-history' ? inspectHistory(input) : inspectGate(input)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected a known held synthetic case name');
    console.log(JSON.stringify(inspect(process.argv[2]), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
