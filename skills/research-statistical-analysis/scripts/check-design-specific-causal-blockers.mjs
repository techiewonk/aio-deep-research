import { createHash } from 'node:crypto';

const fixtureSha256 = 'a42f53f36f750fc83d7d1772a4303de7bc58296ac6f1dcb61fb0a6704c8a5202';
const sha = data => createHash('sha256').update(data).digest('hex');
const mean = xs => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const periods = [2, 3, 4, 5];
const baselinePeriod = 1;
const targetPeriod = 4;
const change = (row, from, to) => row.points[to] - row.points[from];
const interpretation = blockers => ({
  causalWording: blockers.length ? 'blocked' : 'not-assessed',
  claimCeiling: 'descriptive-only',
  blockers,
});

function staggered(early, comparisons) {
  const eligibleAt = period => comparisons.filter(row => row.adoption === null || row.adoption > period);
  const eligibleAtTarget = eligibleAt(targetPeriod);
  const preChangeGap = eligibleAtTarget.length
    ? change(early, 0, baselinePeriod) - mean(eligibleAtTarget.map(row => change(row, 0, baselinePeriod)))
    : null;
  const blockers = [];
  if (!eligibleAtTarget.length) blockers.push(comparisons.length ? 'comparison-already-treated' : 'comparison-absent');
  if (preChangeGap !== null && preChangeGap !== 0) blockers.push('pre-period-divergence');
  const late = comparisons.find(row => row.id === 'late');
  return {
    diagnostic: 'comparison-timing-and-pre-period-change-gap',
    target: { cohort: early.id, baselinePeriod, targetPeriod, estimand: 'early cohort mean effect at period 4' },
    comparisonCandidates: comparisons.map(({ id, adoption }) => ({ id, adoption })),
    preChangeGap,
    post: periods.map(period => {
      const eligible = eligibleAt(period);
      const observedChange = change(early, baselinePeriod, period);
      return {
        period,
        eligible: eligible.map(row => row.id),
        timingAwareContrast: eligible.length
          ? observedChange - mean(eligible.map(row => change(row, baselinePeriod, period)))
          : null,
        naiveLateComparison: late ? observedChange - change(late, baselinePeriod, period) : null,
      };
    }),
    descriptiveObservedEarlyChange: change(early, baselinePeriod, targetPeriod),
    ...interpretation(blockers),
  };
}

function intercept(rows) {
  const xBar = mean(rows.map(({ x }) => x));
  const yBar = mean(rows.map(({ y }) => y));
  const slope = rows.reduce((sum, { x, y }) => sum + (x - xBar) * (y - yBar), 0)
    / rows.reduce((sum, { x }) => sum + (x - xBar) ** 2, 0);
  return yBar - slope * xBar;
}

function cutoff(scores) {
  const threshold = 0;
  const halfWindow = 4;
  const rows = scores.filter(x => Math.abs(x - threshold) <= halfWindow)
    .map(x => ({ x, y: (x < threshold ? 10 : 16) + x }));
  const below = rows.filter(({ x }) => x < threshold);
  const above = rows.filter(({ x }) => x >= threshold);
  // For this engineered fixture only; there is no calibrated density test.
  const blockers = below.length === above.length ? [] : ['planted-near-cutoff-count-imbalance'];
  const decision = interpretation(blockers);
  return {
    diagnostic: 'symmetric-window-score-counts',
    threshold,
    halfWindow,
    counts: { below: below.length, above: above.length },
    contrasts: [
      { method: 'window-mean-gap', points: mean(above.map(row => row.y)) - mean(below.map(row => row.y)), ...decision },
      { method: 'side-specific-linear-intercept-gap', points: intercept(above) - intercept(below), ...decision },
    ],
    ...decision,
  };
}

async function replay() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 16 * 1024) throw new Error('Input exceeds 16 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
  const marker = /^```design-specific-causal-blockers-v1[ \t]*$/gm;
  const blocks = [...text.matchAll(/^```design-specific-causal-blockers-v1\n([\s\S]*?)\n```$/gm)];
  if ([...text.matchAll(marker)].length !== 1 || blocks.length !== 1) throw new Error('Expected one canonical fixture block.');
  const payload = blocks[0][1];
  if (sha(payload) !== fixtureSha256) throw new Error('Pinned fixture digest mismatch.');
  const { panel: [early, late, never], divergentEarlyPeriod0, cutoffScores, sortedCutoffScores } = JSON.parse(payload);
  const divergent = { ...early, points: [divergentEarlyPeriod0, ...early.points.slice(1)] };
  return {
    kind: 'synthetic-design-specific-causal-blockers', schemaVersion: 1, fixtureSha256, inputSha256: sha(bytes),
    staggered: {
      clean: staggered(early, [late, never]),
      divergence: staggered(divergent, [late, never]),
      invalidComparison: staggered(early, [late]),
      absentComparison: staggered(early, []),
    },
    cutoff: { clean: cutoff(cutoffScores), manipulation: cutoff(sortedCutoffScores) },
  };
}

try {
  console.log(JSON.stringify(await replay(), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
