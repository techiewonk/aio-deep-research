import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  associationAudit, attAudit, correlationAudit, countAudit, examples, panelAudit, reusedAudits, signalAudit,
} from '../../../skills/research-statistical-analysis/scripts/check-incident-panel-and-count-audit-replays.mjs';

const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const near = (actual, expected) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12,
  `${actual} should be near ${expected}`);

test('the follow-up contributes lineage but not a second incident or causal claim', () => {
  const { reports } = examples();
  const receipt = signalAudit(reports);
  assert.deepEqual(receipt.ledger[0], { id: 'i1', device: 'desk-a', event: 'feed', locators: ['log:1', 'log:11'] });
  assert.deepEqual([receipt.reports, receipt.cases, receipt.cells, receipt.ratio], [11, 10, [[4, 1], [1, 4]], 4]);
  assert.deepEqual([receipt.status, receipt.interpretation], ['flag', 'noncausal']);
  assert.deepEqual(signalAudit(reports.slice(0, -1)).cells, receipt.cells);
  assert.equal(signalAudit(reports.filter(r => !['i2', 'i3'].includes(r.id))).status, 'not-flagged');
  const conflict = { ...reports.at(-1), code: 'display' };
  assert.throws(() => signalAudit([...reports.slice(0, -1), conflict]), /Conflicting follow-up/);
});

test('pretrend, prespecified omission and contaminated staggered comparison are held; clean table reconciles', () => {
  const { run, clean, contaminated, pretrend, sensitivity } = panelAudit();
  assert.deepEqual(clean.sample.ids, ['p1', 'p2', 'p3', 'p4']);
  assert.equal(clean.diagnostic.statistic, 0);
  assert.deepEqual(clean.diagnostic.findings, []);
  for (const branch of [clean, contaminated, pretrend, sensitivity]) {
    assert.match(branch.sample.fixtureSha256, /^[a-f0-9]{64}$/);
    assert.equal(branch.sampleSha256, sha(branch.sample));
    assert.deepEqual([branch.diagnostic.run, branch.diagnostic.sampleSha256], [run, branch.sampleSha256]);
  }
  assert.equal(new Set([clean, contaminated, pretrend, sensitivity].map(r => r.sampleSha256)).size, 4);
  for (const record of [clean.estimate, clean.interval, clean.table]) {
    assert.deepEqual([record.run, record.sampleSha256], [run, clean.sampleSha256]);
  }
  assert.equal(clean.estimate.point, 2.5);
  const halfWidth = 3.182446305284263 * Math.sqrt(5 / 12);
  near(clean.interval.bounds[0], 2.5 - halfWidth);
  near(clean.interval.bounds[1], 2.5 + halfWidth);
  assert.equal(clean.table.text.split('\n').at(-1), '| 1 | 4 | 2.500 | [0.446, 4.554] |');
  assert.equal(contaminated.sample.period, 2);
  assert.deepEqual(contaminated.sample.ids, []);
  assert.deepEqual(contaminated.diagnostic.timing.map(row => row.status), [
    'already-treated', 'anticipation-window', 'anticipation-window', 'anticipation-window',
  ]);
  assert.deepEqual(contaminated.diagnostic.findings, ['no-eligible-comparison-cohort']);
  assert.deepEqual(sensitivity.sample.ids, ['p1', 'p2', 'p3']);
  assert.equal(sensitivity.sample.dropped, 'p4');
  for (const row of [pretrend, sensitivity]) {
    assert.equal(row.diagnostic.statistic, 2);
    assert.deepEqual(row.diagnostic.findings, ['failed-pre-period-placebo']);
  }
  for (const row of [pretrend, sensitivity, contaminated]) {
    assert.deepEqual([row.estimate, row.interval, row.table, row.causalWording], [null, null, null, 'blocked']);
  }
});

test('commit overlap and ATT before the evaluator reveals the planted effect', () => {
  const { att } = examples();
  const good = Object.freeze(attAudit(att));
  const poor = Object.freeze(attAudit(att.slice(0, -1)));
  const committed = sha([good, poor]);
  assert.equal(good.sampleSha256, sha(att));
  assert.deepEqual(good.overlap, [{ stratum: 'low', treated: 2, comparison: 1 }, { stratum: 'high', treated: 1, comparison: 1 }]);
  assert.deepEqual([good.coverage, good.poorOverlap, good.estimate], [1, false, 8 / 3]);
  assert.deepEqual([poor.coverage, poor.poorOverlap, poor.estimate, poor.supportedEstimate], [2 / 3, true, null, 2]);
  const evaluator = (commitment, receipts) => {
    assert.equal(sha(receipts), commitment);
    const hiddenEffects = [3, 3, 3]; // Not supplied to attAudit or present in its input rows.
    const truth = hiddenEffects.reduce((total, x) => total + x, 0) / hiddenEffects.length;
    return receipts.map(({ estimate, poorOverlap }) => ({ error: estimate === null ? null : Math.abs(truth - estimate), poorOverlap }));
  };
  const [score, held] = evaluator(committed, [good, poor]);
  near(score.error, 1 / 3);
  assert.equal(score.poorOverlap, false);
  assert.deepEqual(held, { error: null, poorOverlap: true });
  assert.throws(() => evaluator(committed, [{ ...good, estimate: 3 }, poor]), { code: 'ERR_ASSERTION' });
});

test('count handoff rejects reorder, reference conflict and alias; adjusted tests are not shrinkage', () => {
  const { counts } = examples();
  const forward = ['variant', 'baseline'];
  assert.throws(() => countAudit({ ...counts, metadata: [...counts.metadata].reverse() }, forward), /Sample order mismatch/);
  const conflicting = counts.metadata.map((r, i) => i === 1 ? { ...r, reference: 'counter-spec-v2' } : r);
  assert.throws(() => countAudit({ ...counts, metadata: conflicting }, forward), /reference mismatch/);
  const aliased = counts.metadata.map((r, i) => ({ ...r, group: i < 4 ? 'variant' : 'baseline' }));
  assert.throws(() => countAudit({ ...counts, metadata: aliased }, forward), /Aliased/);
  const result = countAudit(counts, forward);
  const reversed = countAudit(counts, [...forward].reverse());
  assert.deepEqual([result.measure, result.reference, result.sampleIds], [counts.measure, counts.reference, counts.sampleIds]);
  assert.equal(result.dataSha256, sha([counts.sampleIds, counts.metadata, counts.measure, counts.reference, counts.rows]));
  assert.equal(reversed.dataSha256, result.dataSha256);
  assert.notEqual(reversed.contrast.id, result.contrast.id);
  for (const [i, r] of [result, reversed].entries()) {
    const [numerator, denominator] = i ? [...forward].reverse() : forward;
    assert.deepEqual(r.contrast, { id: sha([r.dataSha256, numerator, denominator]), numerator, denominator });
    assert.deepEqual(r.testing.contrast, r.contrast);
    assert.deepEqual(r.estimation.contrast, r.contrast);
    assert.deepEqual(r.testing.rows, [{ id: 'forms', p: 0.125, adjustedP: 0.25 }, { id: 'folders', p: 1, adjustedP: 1 }]);
    const sign = i ? -1 : 1;
    assert.deepEqual(r.estimation.rows.map(row => [row.id, row.point, row.shrunk]), [
      ['forms', sign * 2, sign], ['folders', sign * 0.25, sign * 0.125],
    ]);
  }
});

test('validation overlap and missing adjustment metadata are independent gates', () => {
  const { association } = examples();
  const multiplicity = { method: 'Holm', family: 'workshop metrics' };
  const structure = { method: 'blocked by session', basis: 'schedule' };
  const held = associationAudit(association);
  assert.deepEqual(held.overlap, ['team-b']);
  assert.deepEqual(held.findings, ['validation-overlap', 'missing-multiplicity', 'missing-structure-adjustment']);
  assert.equal(held.interpretation, 'held');
  assert.deepEqual(associationAudit({ ...association, multiplicity, structure }).findings, ['validation-overlap']);
  const disjoint = { ...association, validation: ['team-d', 'team-c'] };
  assert.deepEqual(associationAudit({ ...disjoint, multiplicity }).findings, ['missing-structure-adjustment']);
  assert.deepEqual(associationAudit({ ...disjoint, structure }).findings, ['missing-multiplicity']);
  const clean = associationAudit({ ...disjoint, multiplicity, structure });
  assert.deepEqual(clean.findings, []);
  assert.deepEqual(clean.summaries, association.summaries);
  assert.equal(clean.interpretation, 'descriptive association only');
});

test('nonlinear monotone pairwise result uses exactly five pairs and true midranks', () => {
  const { pairs } = examples();
  const receipt = correlationAudit(pairs);
  assert.deepEqual([receipt.pairCount, receipt.ids, receipt.excluded], [5, ['a', 'b', 'c', 'd', 'e'], ['f', 'g']]);
  assert.equal(receipt.tiePolicy, 'average one-based ranks within ties, after pairwise deletion');
  assert.deepEqual(receipt.ranks, [[1, 2.5, 2.5, 4, 5], [1, 2.5, 2.5, 4, 5]]);
  near(receipt.pearson, 330 / Math.sqrt(54 * 2070));
  assert.ok(receipt.pearson < 0.99);
  assert.equal(receipt.spearman, 1);
  assert.equal(correlationAudit([['a', 1, 1], ['b', 1, 2]]).spearman, null);
});

test('reuse exact frozen pooling and four distinct design blockers', () => {
  const { missing, diagnostics: { weak, pretrend, cutoff, covariance } } = reusedAudits();
  assert.deepEqual(missing.completeCase.n, [3, 3]);
  assert.deepEqual(missing.baseline.fits.map(f => f.n), [[4, 4], [4, 4], [4, 4]]);
  assert.equal(missing.completeCase.estimate, 2);
  near(missing.completeCase.variance, 8 / 3);
  assert.equal(missing.baseline.estimate, 2);
  near(missing.baseline.totalVariance, 7 / 3);
  assert.notEqual(missing.completeCase.scope, missing.baseline.scope);
  assert.deepEqual([missing.varianceAudit, missing.firstDirectionReversal, missing.missingnessMechanism],
    ['omitted-between-imputation-variance', -12, null]);
  assert.deepEqual(missing.sensitivity.map(({ shift, estimate }) => [shift, estimate]), [[0, 2], [-4, 1], [-12, -1]]);
  assert.ok(weak.blockers.includes('weak-first-stage'));
  assert.equal(weak.routine2SLS, null);
  assert.ok(pretrend.blockers.includes('failed-pre-period-placebo'));
  assert.ok(cutoff.blockers.includes('near-cutoff-count-imbalance'));
  assert.deepEqual(cutoff.main.counts, [2, 3]);
  assert.deepEqual(covariance.findings, ['unsupported-covariance']);
  assert.deepEqual([covariance.inferentialPoint, covariance.uncertainty], [null, null]);
  assert.ok([weak, pretrend, cutoff, covariance].every(r => r.causalWording === 'blocked'));
});
