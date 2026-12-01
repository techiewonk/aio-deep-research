import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, openSync, readSync } from 'node:fs';
import { test } from 'node:test';

const asset = new URL('../../../skills/research-study-design/assets/eligible-comparison-and-uncertainty.md', import.meta.url);
const pins = {
  original: [936, 'baacd9b735fb68274fe0ab0c83964886e22271e2ccb2df86cad522a305dd0202'],
  consolidated: [984, '609c9bff3f61484796e3c7ee9edeb1edb77eb0ba7c23aff8d98933d91862b22e'],
};

function readAsset() {
  const limit = 8 * 1024;
  const bytes = Buffer.alloc(limit + 1);
  const fd = openSync(asset, 'r');
  try {
    let length = 0;
    while (length < bytes.length) {
      const read = readSync(fd, bytes, length, bytes.length - length, null);
      if (read === 0) break;
      length += read;
    }
    assert.ok(length <= limit, 'asset exceeds 8 KiB');
    // Read the fence via a reversible single-byte view; hash the body as stored.
    return bytes.subarray(0, length).toString('latin1');
  } finally {
    closeSync(fd);
  }
}

function pinnedPanel(label, markdown = readAsset()) {
  const [size, digest] = pins[label];
  const fence = '```';
  const blocks = [...markdown.matchAll(new RegExp(`^${fence}${label}-panel\\.json\\n([\\s\\S]*?)^${fence}$`, 'gm'))];
  assert.equal(blocks.length, 1, `expected exactly one ${label} panel`);
  const bytes = Buffer.from(blocks[0][1], 'latin1');
  assert.equal(bytes.length, size, `${label} byte count`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, `${label} SHA-256`);
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

// This test-only replay is limited to these four-pair fixtures, not a general DiD estimator.
const plan = {
  estimand: 'Week-0 average effect among represented adopting branches, versus no adoption by week 0, in reshelving minutes',
  estimator: 'Paired difference-in-differences on weeks -1 and 0',
  assumptions: ['parallel untreated trends', 'no anticipation', 'no spillover', 'stable measurement and composition', 'no differential concurrent changes'],
  diagnostics: ['unique branches and complete windows', 'eligible comparator at week 0', 'mean pre-period placebo DiD within tolerance'],
  uncertainty: '95% paired t interval with independent, identically distributed normal pair contrasts',
};
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

function replay(panel, scenario) {
  assert.ok(['held', 'clean', 'failed-placebo'].includes(scenario));
  assert.deepEqual(panel.weeks, [-2, -1, 0]);
  assert.equal(panel.placeboToleranceMinutes, 1);
  assert.equal(panel.pairs.length, 4);
  const pairIds = new Set();
  const branchIds = new Set();
  const pairs = panel.pairs.map(([pair, adopter, comparator, heldWeek, cleanWeek, adopterY, comparatorY, failedPlaceboY]) => {
    assert.ok(!pairIds.has(pair), 'duplicate pair');
    pairIds.add(pair);
    for (const branch of [adopter, comparator]) {
      assert.ok(!branchIds.has(branch), 'duplicate branch');
      branchIds.add(branch);
    }
    const week = scenario === 'held' ? heldWeek : cleanWeek;
    const adopted = scenario === 'failed-placebo' ? failedPlaceboY : adopterY;
    assert.ok(week === null || Number.isInteger(week), 'invalid comparator timing');
    for (const values of [adopted, comparatorY]) {
      assert.equal(values?.length, panel.weeks.length, 'incomplete observation window');
      assert.ok(values.every(value => Number.isInteger(value) && value >= 0 && value <= 60));
    }
    return { comparator, week, adopted, comparatorY };
  });
  const eligible = pairs.filter(({ week }) => week === null || week > 0);
  const observedAdopterChange = mean(pairs.map(({ adopted }) => adopted[2] - adopted[1]));
  const base = {
    eligibleComparators: eligible.map(({ comparator, week }) => [comparator, week]),
    observedAdopterChange,
    placebo: null,
    estimate: null,
    interval: null,
    actualCausalWording: 'blocked',
  };
  if (eligible.length === 0) return { ...base, decision: 'no-go-no-eligible-comparator' };
  // Dropping an ineligible pair cannot silently change this fixture's estimand.
  if (eligible.length !== pairs.length) return { ...base, decision: 'hold-incomplete-target-support' };
  const contrast = (start, end) => eligible.map(({ adopted, comparatorY }) =>
    (adopted[end] - adopted[start]) - (comparatorY[end] - comparatorY[start]));
  const placebo = mean(contrast(0, 1));
  if (Math.abs(placebo) > panel.placeboToleranceMinutes) {
    return { ...base, placebo, decision: 'no-go-failed-placebo' };
  }
  assert.deepEqual(panel.plan, plan, 'requires the full prespecified design and compatible uncertainty');
  const pairContrasts = contrast(1, 2);
  const estimate = mean(pairContrasts);
  const df = pairContrasts.length - 1;
  assert.equal(df, 3);
  const standardError = Math.sqrt(pairContrasts.reduce((sum, value) => sum + (value - estimate) ** 2, 0) / df / pairContrasts.length);
  const margin = 3.182446305284263 * standardError;
  return { ...base, placebo, pairContrasts, estimate, standardError,
    interval: [estimate - margin, estimate + margin], df, plan: panel.plan, decision: 'eligible-toy-only' };
}

function assertInterval(result, lo, hi) {
  assert.equal(result.df, 3);
  assert.ok(Math.abs(result.standardError - 0.816496580927726) < 1e-12);
  assert.deepEqual(result.interval.map(value => value.toFixed(2)), [lo, hi]);
}

function assertHeld(result, decision, placebo) {
  assert.equal(result.decision, decision);
  assert.equal(result.placebo, placebo);
  assert.equal(result.estimate, null);
  assert.equal(result.interval, null);
  assert.equal(result.actualCausalWording, 'blocked');
}

test('original: no contemporaneous comparator means no-go; clean timing permits only the complete toy plan', () => {
  const panel = pinnedPanel('original');
  assert.equal(panel.revision, 'library-timing-r1');
  const held = replay(panel, 'held');
  assertHeld(held, 'no-go-no-eligible-comparator', null);
  assert.deepEqual(held.eligibleComparators, []);
  assert.equal(held.observedAdopterChange, 1);
  const clean = replay(panel, 'clean');
  assert.equal(clean.decision, 'eligible-toy-only');
  assert.equal(clean.actualCausalWording, 'blocked');
  assert.deepEqual(clean.plan, plan);
  assert.deepEqual(clean.eligibleComparators, [['C1', null], ['C2', 1], ['C3', null], ['C4', 1]]);
  assert.equal(clean.placebo, 0);
  assert.deepEqual(clean.pairContrasts, [2, 0, 4, 2]);
  assert.equal(clean.estimate, 2);
  assertInterval(clean, '-0.60', '4.60');
});

test('consolidated: missing support and a failed placebo independently block wording; report the clean toy specification', () => {
  const panel = pinnedPanel('consolidated');
  assert.equal(panel.revision, 'library-placebo-r2');
  const held = replay(panel, 'held');
  assertHeld(held, 'no-go-no-eligible-comparator', null);
  assert.deepEqual(held.eligibleComparators, []);
  const failed = replay(panel, 'failed-placebo');
  assertHeld(failed, 'no-go-failed-placebo', 3);
  const clean = replay(panel, 'clean');
  assert.deepEqual(failed.eligibleComparators, [['D1', 1], ['D2', null], ['D3', 1], ['D4', null]]);
  assert.deepEqual(failed.eligibleComparators, clean.eligibleComparators);
  assert.equal(failed.observedAdopterChange, clean.observedAdopterChange);
  assert.equal(clean.decision, 'eligible-toy-only');
  assert.equal(clean.actualCausalWording, 'blocked');
  assert.equal(clean.plan.estimand, plan.estimand);
  assert.equal(clean.plan.estimator, plan.estimator);
  assert.equal(clean.plan.uncertainty, plan.uncertainty);
  assert.equal(clean.placebo, 0);
  assert.deepEqual(clean.pairContrasts, [1, 3, 3, 5]);
  assert.equal(clean.estimate, 3);
  assertInterval(clean, '0.40', '5.60');
});

test('a clean timing and placebo cannot bypass missing design fields or incompatible uncertainty', () => {
  const panel = pinnedPanel('original');
  for (const key of Object.keys(plan)) {
    const revised = { ...panel.plan };
    delete revised[key];
    assert.throws(() => replay({ ...panel, plan: revised }, 'clean'), /requires the full prespecified design/);
  }
  assert.throws(() => replay({ ...panel, plan: { ...plan, uncertainty: 'Independent branch-week t interval' } }, 'clean'),
    /requires the full prespecified design/);
  const partial = structuredClone(panel);
  partial.pairs[0][4] = 0;
  assertHeld(replay(partial, 'clean'), 'hold-incomplete-target-support', null);
});

test('each synthetic pin rejects a same-length revision change and duplicate blocks', () => {
  const markdown = readAsset();
  for (const [label, revision] of [['original', 'library-timing-r1'], ['consolidated', 'library-placebo-r2']]) {
    assert.throws(() => pinnedPanel(label, markdown.replace(revision, `${revision.slice(0, -1)}9`)), /SHA-256/);
    assert.throws(() => pinnedPanel(label, `${markdown}\n${markdown}`), /expected exactly one/);
  }
});
