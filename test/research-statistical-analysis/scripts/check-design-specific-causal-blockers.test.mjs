import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-statistical-analysis/', import.meta.url);
const asset = readFileSync(new URL('assets/design-specific-causal-blockers.md', skill));
const script = fileURLToPath(new URL('scripts/check-design-specific-causal-blockers.mjs', skill));
const text = asset.toString('utf8').replaceAll('\r\n', '\n');
const run = input => {
  const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8', timeout: 10000 });
  if (result.error) throw result.error;
  return result;
};
const replay = (input = asset) => {
  const { status, stderr, stdout } = run(input);
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  return JSON.parse(stdout);
};
const post = (result, field) => result.post.map(row => row[field]);
function blocked(result, diagnostic) {
  assert.equal(result.causalWording, 'blocked');
  assert.equal(result.claimCeiling, 'descriptive-only');
  assert.deepEqual(result.blockers, [diagnostic]);
}

test('pinned replay is deterministic and selects different diagnostics for the two designs', () => {
  const result = replay();
  assert.deepEqual(replay(), result);
  assert.equal(result.kind, 'synthetic-design-specific-causal-blockers');
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.fixtureSha256, 'a42f53f36f750fc83d7d1772a4303de7bc58296ac6f1dcb61fb0a6704c8a5202');
  assert.equal(result.inputSha256, createHash('sha256').update(asset).digest('hex'));
  const crlf = replay(text.replaceAll('\n', '\r\n'));
  assert.equal(crlf.fixtureSha256, result.fixtureSha256);
  assert.deepEqual(crlf.staggered, result.staggered);
  assert.deepEqual(crlf.cutoff, result.cutoff);
  assert.deepEqual([...new Set(Object.values(result.staggered).map(row => row.diagnostic))],
    ['comparison-timing-and-pre-period-change-gap']);
  assert.deepEqual([...new Set(Object.values(result.cutoff).map(row => row.diagnostic))],
    ['symmetric-window-score-counts']);
  for (const clean of [result.staggered.clean, result.cutoff.clean]) {
    assert.equal(clean.causalWording, 'not-assessed');
    assert.equal(clean.claimCeiling, 'descriptive-only');
    assert.deepEqual(clean.blockers, []);
  }
});

test('timing-aware and naive post contrasts differ after the late cohort adopts', () => {
  const { staggered: { clean } } = replay();
  assert.deepEqual(clean.target, {
    cohort: 'early', baselinePeriod: 1, targetPeriod: 4, estimand: 'early cohort mean effect at period 4',
  });
  assert.deepEqual(post(clean, 'period'), [2, 3, 4, 5]);
  assert.deepEqual(post(clean, 'eligible'), [['late', 'never'], ['late', 'never'], ['never'], ['never']]);
  // At period 4 the early cohort changes by 12, the never-treated by 6, and the late cohort by 18.
  assert.deepEqual(post(clean, 'timingAwareContrast'), [6, 6, 6, 6]);
  assert.deepEqual(post(clean, 'naiveLateComparison'), [6, 6, -6, -6]);
  assert.equal(clean.preChangeGap, 0);
});

test('pre-period divergence blocks causal wording even with unchanged stable post contrasts', () => {
  const { staggered: { clean, divergence } } = replay();
  assert.equal(divergence.preChangeGap, 4);
  assert.deepEqual(divergence.post, clean.post);
  blocked(divergence, 'pre-period-divergence');
});

test('already-treated and absent comparisons suppress unsupported target contrasts and retain observed change', () => {
  const { staggered: { invalidComparison, absentComparison } } = replay();
  assert.deepEqual(invalidComparison.comparisonCandidates, [{ id: 'late', adoption: 4 }]);
  assert.deepEqual(post(invalidComparison, 'eligible'), [['late'], ['late'], [], []]);
  assert.deepEqual(post(invalidComparison, 'timingAwareContrast'), [6, 6, null, null]);
  assert.deepEqual(post(invalidComparison, 'naiveLateComparison'), [6, 6, -6, -6]);
  blocked(invalidComparison, 'comparison-already-treated');
  assert.deepEqual(absentComparison.comparisonCandidates, []);
  for (const field of ['timingAwareContrast', 'naiveLateComparison']) {
    assert.deepEqual(post(absentComparison, field), [null, null, null, null]);
  }
  blocked(absentComparison, 'comparison-absent');
  for (const row of [invalidComparison, absentComparison]) {
    assert.equal(row.preChangeGap, null);
    assert.equal(row.descriptiveObservedEarlyChange, 12);
  }
});

test('planted cutoff manipulation blocks both calculations independently of their contrast values', () => {
  const { cutoff: { clean, manipulation } } = replay();
  assert.deepEqual([clean.threshold, clean.halfWindow], [0, 4]);
  assert.deepEqual([manipulation.threshold, manipulation.halfWindow], [0, 4]);
  assert.deepEqual(clean.counts, { below: 4, above: 4 });
  assert.deepEqual(manipulation.counts, { below: 2, above: 6 });
  const contrasts = row => row.contrasts.map(({ method, points }) => [method, points]);
  assert.deepEqual(contrasts(clean), [['window-mean-gap', 11], ['side-specific-linear-intercept-gap', 6]]);
  assert.deepEqual(contrasts(manipulation), [['window-mean-gap', 11.5], ['side-specific-linear-intercept-gap', 6]]);
  blocked(manipulation, 'planted-near-cutoff-count-imbalance');
  for (const contrast of manipulation.contrasts) blocked(contrast, 'planted-near-cutoff-count-imbalance');
});

test('unpinned, missing, duplicate, oversized and invalid UTF-8 inputs emit no result', () => {
  for (const [input, error] of [
    [text.replace('[10,12,20', '[10,12,21'), /Pinned fixture digest mismatch/],
    [text.replace('"late","adoption":4', '"late","adoption":5'), /Pinned fixture digest mismatch/],
    [text.replace('[-4,-3,1,1,1', '[-4,-3,-1,1,1'), /Pinned fixture digest mismatch/],
    ['no fixture block', /one canonical fixture block/],
    [text + '\n```design-specific-causal-blockers-v1\n', /one canonical fixture block/],
    [Buffer.alloc(16 * 1024 + 1, 'x'), /exceeds 16 KiB/],
    [Buffer.concat([asset, Buffer.from([0xff])]), /UTF-8/i],
  ]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, error);
  }
});
