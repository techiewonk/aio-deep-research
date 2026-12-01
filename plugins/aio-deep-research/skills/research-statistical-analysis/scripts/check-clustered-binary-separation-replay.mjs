import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FENCE = '```clustered-binary-separation-v1';
const FIXTURE_SHA256 = 'bbc9c6446c7526bf9cad0984378d69ab20f2087f182e01e6e08bcbc0a8486626';
const SCALES = [0, 1, 2, 4];
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };

function frozenRecords(bytes) {
  const opening = `\n${FENCE}\n`;
  const index = bytes.indexOf(opening);
  requireThat(index >= 0 && bytes.indexOf(opening, index + opening.length) < 0,
    'Expected one canonical LF replay fence.');
  const start = index + opening.length;
  const close = bytes.indexOf('\n```\n', start);
  requireThat(close >= 0, 'Expected a closing LF replay fence.');
  const payload = bytes.subarray(start, close + 1);
  const hash = createHash('sha256').update(payload).digest('hex');
  requireThat(hash === FIXTURE_SHA256, 'Frozen fixture byte digest mismatch.');
  return { hash, records: payload.toString('ascii').trimEnd().split('\n').map(line => line.split('|')) };
}

function separatedTileFit({ fitId, tiles, omitted, clusterColumn, covariance }) {
  const eligible = tiles.filter(({ id }) => id !== omitted);
  const clusterSizes = {};
  const cells = [[0, 0], [0, 0]]; // pattern x passed
  for (const { tray, pattern, passed } of eligible) {
    clusterSizes[tray] = (clusterSizes[tray] ?? 0) + 1;
    cells[pattern][passed]++;
  }
  requireThat(cells[0][0] > 0 && cells[0][1] === 0 && cells[1][0] === 0 && cells[1][1] > 0,
    'The fixed signed-margin separation witness does not hold.');
  // For the checked cells, every observation has signed margin +1 along this ray.
  const negativeLogLikelihood = SCALES.map(t => eligible.reduce((sum, { pattern, passed }) =>
    sum + Math.log1p(Math.exp(-(2 * passed - 1) * t * (2 * pattern - 1))), 0));
  return {
    fitId, family: 'binomial', link: 'logit', formula: 'passed ~ 1 + pattern',
    eligibleRowIds: eligible.map(({ id }) => id), excludedRowIds: omitted ? [omitted] : [],
    cluster: { column: clusterColumn, plannedCovariance: covariance, count: Object.keys(clusterSizes).length,
      sizes: clusterSizes, covarianceComputed: false },
    status: 'no-finite-mle', separation: 'complete', cells, ray: { scales: SCALES.slice(), negativeLogLikelihood },
    coefficient: null, standardError: null, dispersion: { status: 'not-evaluated-on-failed-fit' },
  };
}

function groupedControl(fitId, bins) {
  const successes = bins.reduce((sum, bin) => sum + bin.successes, 0);
  const trials = bins.reduce((sum, bin) => sum + bin.trials, 0);
  requireThat(2 * successes === trials && bins.some(bin => bin.successes > 0 && bin.successes < bin.trials),
    'Expected the finite half-probability control.');
  // With p = 1/2, the Pearson contribution is (2*y - n)^2/n for each group.
  const pearson = bins.reduce((sum, bin) => sum + (2 * bin.successes - bin.trials) ** 2 / bin.trials, 0);
  const residualDf = bins.length - 1;
  return {
    fitId, family: 'binomial', link: 'logit', formula: 'successes / trials ~ 1 (grouped counts)',
    eligibleRowIds: bins.map(({ id }) => id), status: 'finite-mle', separation: 'absent-in-intercept-only-control',
    fittedProbability: { numerator: 1, denominator: 2 },
    dispersion: { status: pearson > residualDf ? 'excess-variation' : 'no-excess-variation', pearson, residualDf,
      ratio: { numerator: pearson, denominator: residualDf } },
  };
}

function compareTileFits(left, right) {
  const leftIds = new Set(left.eligibleRowIds);
  const rightIds = new Set(right.eligibleRowIds);
  const leftOnly = [...leftIds].filter(id => !rightIds.has(id));
  const rightOnly = [...rightIds].filter(id => !leftIds.has(id));
  return { fitIds: [left.fitId, right.fitId], rowCounts: [leftIds.size, rightIds.size], leftOnly, rightOnly,
    status: 'blocked', reason: leftOnly.length || rightOnly.length ? 'unequal-eligible-rows' : 'no-finite-mle' };
}

export function replayClusteredBinarySeparation(bytes) {
  const { hash, records } = frozenRecords(bytes);
  const [[, seedText], [, clusterColumn, covariance], ...body] = records;
  const seed = Number(seedText);
  let state = seed;
  const tiles = body.filter(([tag]) => tag === 'row').map(([, id, tray, x, y]) => {
    state = (11 * state + 7) % 37;
    const pattern = Number(x);
    requireThat(pattern === Number(state >= 18), 'Tile pattern does not match the frozen seed.');
    return { id, tray, pattern, passed: Number(y) };
  });
  const bins = body.filter(([tag]) => tag === 'bin').map(([, id, y, n]) =>
    ({ id, successes: Number(y), trials: Number(n) }));
  const plans = body.filter(([tag]) => tag === 'fit');
  const [all, trimA, trimB] = plans.slice(0, 3).map(([, fitId, exclude]) =>
    separatedTileFit({ fitId, tiles, omitted: exclude === 'none' ? null : exclude, clusterColumn, covariance }));
  return {
    fixtureSha256: hash, seed, tileFits: [all, trimA, trimB], control: groupedControl(plans[3][1], bins),
    comparisons: [compareTileFits(all, trimA), compareTileFits(trimA, trimB)],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const bytes = readFileSync(new URL('../assets/clustered-binary-separation-replay.md', import.meta.url));
    console.log(JSON.stringify(replayClusteredBinarySeparation(bytes), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
