import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixtureDigest, baselineTable, baselineCallout, auditCallout, modelReview, auditModelReview }
  from '../../skills/research-statistical-tables/scripts/check-baseline-denominators-and-linked-model-tables.mjs';

const cohort = {
  schemaVersion: 1, kind: 'fictional-cohort', levels: ['round', 'square', 'oval'],
  rows: [
    { id: 'A1', arm: 'A', minutes: 1, points: 2, tray: 'round' },
    { id: 'A2', arm: 'A', minutes: 2, points: 4, tray: 'round' },
    { id: 'A3', arm: 'A', minutes: null, points: 6, tray: 'square' },
    { id: 'A4', arm: 'A', minutes: 4, points: null, tray: null },
    { id: 'B1', arm: 'B', minutes: 3, points: 6, tray: 'round' },
    { id: 'B2', arm: 'B', minutes: null, points: null, tray: null },
    { id: 'B3', arm: 'B', minutes: 5, points: 10, tray: null },
  ],
};
const cohortPin = fixtureDigest(cohort);
const ledger = {
  schemaVersion: 1, kind: 'fictional-model-review', cohortSha256: cohortPin,
  terms: ['marker', 'offset'], comparisonGroup: 'plain-trays',
  models: [
    { id: 'main', sampleIds: ['A1', 'A2', 'A3', 'B1', 'B3'], n: 5, estimator: 'OLS',
      fixedEffects: 'none', fitR2: 0.55, uncertainty: { basis: 'robust' },
      results: [{ term: 'marker', estimate: 0.8, se: 0.2, p: 0.02 }, { term: 'offset', estimate: 0.4, se: 0.3, p: 0.24 }] },
    { id: 'sensitivity', sampleIds: ['A1', 'A3', 'B2', 'B3'], n: 4, estimator: 'IV',
      fixedEffects: 'shelf', fitR2: 0.42, uncertainty: { basis: 'clustered', clusterBy: 'rack', clusterCount: 2 },
      results: [{ term: 'marker', estimate: 0.5, se: 0.35, p: 0.31 }, { term: 'offset', estimate: -0.3, se: 0.25, p: 0.27 }] },
  ],
};
const ledgerPin = fixtureDigest(ledger);
const review = () => modelReview(ledger, ledgerPin, cohort, cohortPin);
const audit = candidate => auditModelReview(ledger, ledgerPin, cohort, cohortPin, candidate);

test('baseline reconciles levels, usable and missing counts, and separately reports pairwise N', () => {
  const { groups, markdown, ledgerSha256 } = baselineTable(cohort, cohortPin);
  assert.equal(ledgerSha256, cohortPin);
  const expected = {
    pooled: { total: 7, usable: [5, 5, 4], missing: [2, 2, 3], counts: [3, 1, 0], pcts: [75, 25, 0], pairN: 4 },
    A: { total: 4, usable: [3, 3, 3], missing: [1, 1, 1], counts: [2, 1, 0], pcts: [200 / 3, 100 / 3, 0], pairN: 2 },
    B: { total: 3, usable: [2, 2, 1], missing: [1, 1, 2], counts: [1, 0, 0], pcts: [100, 0, 0], pairN: 2 },
  };
  for (const [scope, e] of Object.entries(expected)) {
    const group = groups[scope];
    assert.equal(group.total, e.total);
    for (const [i, field] of Object.values(group.fields).entries()) {
      assert.equal(field.total, e.total);
      assert.equal(field.usable, e.usable[i]);
      assert.equal(field.missing, e.missing[i]);
      assert.equal(field.missingPctOfTotal, 100 * e.missing[i] / e.total);
    }
    assert.deepEqual(group.fields.tray.levels.map(cell => cell.level), ['round', 'square', 'oval']);
    assert.deepEqual(group.fields.tray.levels.map(cell => cell.count), e.counts);
    assert.deepEqual(group.fields.tray.levels.map(cell => cell.denominator), [e.usable[2], e.usable[2], e.usable[2]]);
    assert.deepEqual(group.fields.tray.levels.map(cell => cell.pctOfUsable), e.pcts);
    assert.deepEqual(group.correlation, { pair: 'minutes:points', pairN: e.pairN, pearsonR: 1 });
  }
  assert.match(markdown, /B \| tray \| 3 \| 1 \| 2 \(66\.67%\) \| round: 1\/1 \(100\.00% of usable\)/);
  assert.match(markdown, /pooled: pairwise correlation N = 4/);
  const noTrayB = structuredClone(cohort);
  noTrayB.rows[4].tray = null;
  assert.deepEqual(baselineTable(noTrayB, fixtureDigest(noTrayB)).groups.B.fields.tray.levels[0],
    { level: 'round', count: 0, denominator: 0, pctOfUsable: null });
  assert.throws(() => baselineTable(noTrayB, cohortPin), /digest mismatch/);
});

test('a bilingual Table 1 callout rejects the arm total substituted for the usable denominator', () => {
  const request = { scope: 'B', level: 'round', language: 'en' };
  const en = baselineCallout(cohort, cohortPin, request);
  assert.deepEqual(en, { ...request, ledgerSha256: cohortPin, count: 1, denominator: 1, pctOfUsable: 100,
    text: 'Table 1: B, round accounts for 1/1 (100.00%) of usable tray records.' });
  const zh = baselineCallout(cohort, cohortPin, { ...request, language: 'zh' });
  assert.equal(zh.text, '表 1：B 中，round 占托盘非缺失记录的 1/1 (100.00%)。');
  for (const callout of [en, zh]) auditCallout(cohort, cohortPin, callout);
  assert.throws(() => auditCallout(cohort, cohortPin, { ...en, denominator: 3, pctOfUsable: 100 / 3,
    text: en.text.replace('1/1 (100.00%)', '1/3 (33.33%)') }), /disagrees/);
  assert.throws(() => auditCallout(cohort, cohortPin, { ...zh, text: zh.text.replace('100.00%', '33.33%') }), /disagrees/);
});

test('four linked model results retain distinct samples, display notes, and match companion panel data', () => {
  const view = review();
  assert.equal(view.table.ledgerSha256, ledgerPin);
  assert.equal(view.table.overlapN, 3);
  assert.deepEqual(view.table.columns.map(c => [c.panel, c.id, c.n, c.estimator, c.fixedEffects, c.basis]), [
    ['A', 'main', 5, 'OLS', 'none', 'robust SE'],
    ['B', 'sensitivity', 4, 'IV', 'shelf', 'clustered SE by rack (2 clusters)'],
  ]);
  assert.deepEqual(view.table.columns.map(c => c.balance), [
    { A: { total: 3, usableMinutes: 2, meanMinutes: 1.5 }, B: { total: 2, usableMinutes: 2, meanMinutes: 4 } },
    { A: { total: 2, usableMinutes: 1, meanMinutes: 1 }, B: { total: 2, usableMinutes: 1, meanMinutes: 5 } },
  ]);
  assert.deepEqual(view.panels.map(p => [p.id, p.n, p.points]), [
    ['main', 5, [{ term: 'marker', estimate: 0.8, se: 0.2 }, { term: 'offset', estimate: 0.4, se: 0.3 }]],
    ['sensitivity', 4, [{ term: 'marker', estimate: 0.5, se: 0.35 }, { term: 'offset', estimate: -0.3, se: 0.25 }]],
  ]);
  for (const line of [String.raw`A: main`, String.raw`B: sensitivity`, String.raw`marker & 0.80* & 0.50 \\`,
    String.raw`SE & (0.20) & (0.35) \\`, String.raw`N & 5 & 4 \\`, 'Fit R-squared & 0.55 & 0.42',
    'Different samples (A N=5, B N=4; overlap N=3).', 'Comparison group: plain-trays.']) assert.ok(view.tex.includes(line), line);
  audit(view);
  const reject = (tweak, message) => {
    const candidate = review();
    tweak(candidate);
    assert.throws(() => audit(candidate), message);
  };
  reject(v => { v.table.columns[1].coefficients[0] = v.table.columns[0].coefficients[0]; }, /Model table/);
  reject(v => { v.table.columns[1].n = 5; }, /Model table/);
  reject(v => { v.table.columns[1].coefficients[0].mark = '*'; }, /Model table/);
  reject(v => { v.table.notes[1] = 'Identical samples (N=5).'; }, /Model table/);
  reject(v => { v.table.notes.pop(); v.table.notes.pop(); }, /Model table/);
  reject(v => { v.panels[1].n = 5; }, /Companion panel/);
  reject(v => { v.panels[1].basis = 'robust SE'; }, /Companion panel/);
  reject(v => { v.panels[1].points[0].estimate = 0.8; }, /Companion panel/);
  reject(v => { v.tex = v.tex.replace('Comparison group: plain-trays.', ''); }, /LaTeX text/);
  reject(v => { v.tex = v.tex.replace('0.50', '0.80'); }, /LaTeX text/);

  const incomplete = structuredClone(ledger);
  delete incomplete.models[1].uncertainty.clusterBy;
  assert.throws(() => modelReview(incomplete, fixtureDigest(incomplete), cohort, cohortPin), /cluster metadata/);
  const equalN = structuredClone(ledger);
  equalN.models[0].sampleIds.pop();
  equalN.models[0].n = 4;
  assert.match(modelReview(equalN, fixtureDigest(equalN), cohort, cohortPin).table.notes[1], /Different samples \(A N=4, B N=4; overlap N=2\)/);
  assert.throws(() => modelReview(equalN, ledgerPin, cohort, cohortPin), /digest mismatch/);
});
