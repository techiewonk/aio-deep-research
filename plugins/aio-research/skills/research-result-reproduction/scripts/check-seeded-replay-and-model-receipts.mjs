import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const seedNames = ['split', 'initializer', 'sampler'];
const uint32 = value => Number.isInteger(value) && value >= 0 && value <= 0xffffffff;

// Versioned in-process toy only. All draws are local and there is no fallback RNG.
function runToy(seeds) {
  const streams = seedNames.map(name => {
    if (!Object.hasOwn(seeds ?? {}, name) || !uint32(seeds[name])) throw new Error(`Unpinned ${name} seed`);
    let state = seeds[name];
    return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32;
  });
  const [split, initializer, sampler] = streams;
  const draws = [split(), initializer(), sampler(), sampler()];
  const records = [1, 3, 5, 7, 9];
  const heldOutIndex = Math.floor(draws[0] * records.length);
  const training = records.filter((_, i) => i !== heldOutIndex);
  const sampled = draws.slice(2).map(draw => training[Math.floor(draw * training.length)]);
  const initialValue = draws[1];
  const estimate = (initialValue + sampled[0] + sampled[1]) / 3;
  return { draws, heldOutIndex, sampled, initialValue, estimate };
}

export function replayToy(referenceSeeds, rerunSeeds) {
  const receipt = seeds => {
    const output = runToy(seeds);
    return { seeds: Object.fromEntries(seedNames.map(name => [name, seeds[name]])), outputSha256: digest(output) };
  };
  const reference = receipt(referenceSeeds);
  let rerun;
  try { rerun = receipt(rerunSeeds); }
  catch (error) { return { status: 'blocked', reason: error.message, reference }; }
  const sameSeeds = seedNames.every(name => reference.seeds[name] === rerun.seeds[name]);
  return { status: sameSeeds && reference.outputSha256 === rerun.outputSha256 ? 'exact-local-toy' : 'different', reference, rerun };
}

export function repeatToy(schedule) {
  if (!Array.isArray(schedule) || schedule.length !== 5) throw new Error('Require five pinned runs');
  const runs = Array.from(schedule, seeds => {
    const { estimate } = runToy(seeds);
    return { seeds: Object.fromEntries(seedNames.map(name => [name, seeds[name]])), estimate };
  });
  if (new Set(runs.map(({ seeds }) => digest(seeds))).size !== 5) throw new Error('Require five distinct seed tuples');
  const mean = runs.reduce((sum, run) => sum + run.estimate, 0) / 5;
  const sd = Math.sqrt(runs.reduce((sum, run) => sum + (run.estimate - mean) ** 2, 0) / 4);
  const margin = 2.7764451051977987 * sd / Math.sqrt(5);
  return { kind: 'nominal-student-t-interval', level: 0.95, estimand: 'mean toy estimate across seed draws',
    degreesOfFreedom: 4, runs, mean, interval: [mean - margin, mean + margin] };
}

export function compareModelReceipts(reference, rerun) {
  for (const record of [reference, rerun]) {
    if (!['inputSha256', 'promptSha256'].every(key => typeof record?.[key] === 'string' && /^[a-f0-9]{64}$/.test(record[key])) ||
        typeof record.modelRevision !== 'string' || !record.modelRevision.trim() || record.modelRevision.trim() !== record.modelRevision ||
        (Object.hasOwn(record, 'usage') && record.usage !== null && (!Number.isSafeInteger(record.usage) || record.usage < 0))) {
      throw new Error('Expected explicit input and prompt digests, a revision, and optional nonnegative token count');
    }
  }
  const sameRequest = reference.inputSha256 === rerun.inputSha256 && reference.promptSha256 === rerun.promptSha256;
  return {
    status: !sameRequest ? 'request-differs' : reference.modelRevision !== rerun.modelRevision ? 'model-substitution' : 'same-declared-request-and-revision',
    referenceModelRevision: reference.modelRevision, rerunModelRevision: rerun.modelRevision,
    referenceUsage: reference.usage ?? 'unknown', rerunUsage: rerun.usage ?? 'unknown',
    exactReproductionVerified: false,
  };
}

// Fixed toy only: two fit cases, no general rank test or external execution.
export function regressionFixture() {
  const rows = [-2, -1, 0, 1, 2].map((x, i) => ({
    id: `toy-${i + 1}`, x, y: 3 + 2 * x + [1, -1, 0, -1, 1][i],
  }));
  function fit(aliased) {
    const sampleIds = rows.map(row => row.id);
    const predictors = aliased ? ['x', 'x-copy'] : ['x'];
    const design = rows.map(({ x }) => aliased ? [1, x, x] : [1, x]);
    if (predictors.length === 2 && design.every(row => row[1] === row[2])) {
      return { status: 'fit-failed', reason: 'duplicate-predictor-column', predictors, sampleIds };
    }
    const n = rows.length;
    const xMean = rows.reduce((acc, row) => acc + row.x, 0) / n;
    const yMean = rows.reduce((acc, row) => acc + row.y, 0) / n;
    const xx = rows.reduce((acc, row) => acc + (row.x - xMean) ** 2, 0);
    const xy = rows.reduce((acc, row) => acc + (row.x - xMean) * (row.y - yMean), 0);
    const slope = xy / xx;
    const intercept = yMean - slope * xMean;
    const sse = rows.reduce((acc, row) => acc + (row.y - intercept - slope * row.x) ** 2, 0);
    const degreesOfFreedom = n - 2;
    const margin = 3.182446305284263 * Math.sqrt(sse / (degreesOfFreedom * xx)); // 95% t, df=3
    return { status: 'fit-ok', predictors, sampleIds, slope, interval: [slope - margin, slope + margin],
      level: 0.95, degreesOfFreedom };
  }
  const successful = fit(false);
  const failed = fit(true);
  const { sampleIds, slope, interval: [lower, upper] } = successful;
  const table = `sample_ids,slope,ci_lower,ci_upper\n${sampleIds.join('|')},${slope},${lower},${upper}\n`;
  const slots = Array(41).fill(' ');
  const pos = value => Math.round(value * 10); // 0 to 4, one character per tenth
  slots.fill('-', pos(lower), pos(upper) + 1);
  slots[pos(lower)] = '|';
  slots[pos(upper)] = '|';
  slots[pos(slope)] = '*';
  const plot = [
    'Toy slope with nominal 95% OLS t interval (* = slope)',
    slots.join(''),
    '0         1         2         3         4',
    `sample_ids=${sampleIds.join('|')}`, `slope=${slope}`, `ci_lower=${lower}`, `ci_upper=${upper}`,
  ].join('\n');
  return { ledger: JSON.stringify({ successful, failed }), table, plot };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 3 || process.argv[2] !== '--demo') {
    console.error('Usage: check-seeded-replay-and-model-receipts.mjs --demo');
    process.exitCode = 1;
  } else {
    const pinned = { split: 0, initializer: 17, sampler: 29 };
    const schedule = [pinned, { split: 412675, initializer: 61487, sampler: 711561 },
      { split: 67, initializer: 98135, sampler: 671 }, { split: 82947, initializer: 613, sampler: 7 },
      { split: 84169, initializer: 977434, sampler: 6149 }];
    const request = { inputSha256: digest('fictional inputs'), promptSha256: digest('fictional prompt') };
    console.log(JSON.stringify({
      exact: replayToy(pinned, pinned), blocked: replayToy(pinned, { split: 0, initializer: 17 }),
      repeated: repeatToy(schedule),
      model: compareModelReceipts({ ...request, modelRevision: 'fictional-r1' },
        { ...request, modelRevision: 'fictional-r2', usage: 0 }),
      regression: regressionFixture(),
    }, null, 2));
  }
}
