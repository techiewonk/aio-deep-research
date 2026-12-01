import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ordination, verifyPoints, siteCounts, siteMetadata, studyCounts, forestTable, forestCSV, forestProjection, verifyForest, forestSVG,
  orientEffect, spatialAudit, tutoring, tutoringAudit, panel, panelAudit, survey, surveyDesign, surveyAudit, topologyReplay,
} from '../../skills/research-statistical-analysis/scripts/check-ordination-and-design-based-estimate-replays.mjs';
import { fixtures, survivalReplay, twoStepPHReplay } from '../../skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs';

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
}

test('composition, distance and ordination preserve identity and paired design', () => {
  const r = ordination(siteCounts, siteMetadata, 'within-pair');
  const ids = siteCounts.map(row => row.id);
  assert.deepEqual(r.ids, ids);
  assert.deepEqual(r.points.map(p => p.id), ids);
  assert.deepEqual(r.points.map(p => p.group), ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B']);
  assert.deepEqual(r.points.map(p => p.block), ['b0', 'b0', 'b1', 'b1', 'b2', 'b2', 'b3', 'b3']);
  assert.equal(r.diversity[0].id, 's1');
  near(r.diversity[0].shannon, Math.log(2));
  near(r.diversity[1].shannon, 0);
  assert.equal(r.distances[0][2], 0);
  near(r.distances[1][7], Math.SQRT2);
  for (const [i, row] of r.distances.entries()) {
    for (const [j, d] of row.entries()) near(Math.abs(r.points[i].axis1-r.points[j].axis1), d);
  }
  near(r.groups[0].centroid, 0);
  near(r.groups[1].centroid, 0);
  near(r.groups[0].meanDistance, 0);
  near(r.groups[1].meanDistance, 3*Math.SQRT2/8);
  assert.equal(r.dispersionFlag, true);
  assert.match(r.metrics.diversity, /Shannon/);
  assert.match(r.permutation, /within-pair candidate only.*not run/);
  verifyPoints(r, [...r.points].reverse());
  assert.throws(() => verifyPoints(r, r.points.map((p, i) => i === 0 ? { ...p, id: 's3' } : i === 2 ? { ...p, id: 's1' } : p)), /Mislabeled/);
  assert.throws(() => ordination(siteCounts, siteMetadata.map((m, i) => i ? m : { ...m, id: 'not-in-counts' })), /Unmatched/);
  assert.throws(() => ordination(siteCounts, siteMetadata, 'unrestricted'), /Unrestricted/);
});

test('retain existing tied and competing-event evidence, without treating the descriptive warning as a Cox diagnostic', () => {
  const tied = survivalReplay(fixtures.tied);
  assert.deepEqual(tied.riskTable.map(r => r.atRisk), [4, 2, 1]);
  assert.deepEqual(tied.curve.map(r => r.survival), [3/4, 3/8, 3/8]);
  assert.throws(() => survivalReplay({ ...fixtures.tied, rows: fixtures.tied.rows.map((r, i) => i ? r : { ...r, code: '0' }) }), /code/i);
  const competing = survivalReplay(fixtures.competing, 'cumulative-incidence');
  competing.curve.find(r => r.time === 3).incidence.forEach(v => near(v, 2/5));
  assert.throws(() => survivalReplay(fixtures.competing, 'cause-specific-km-complement'), /not incidence/);
  assert.match(twoStepPHReplay(fixtures.ph, [1, 2]).diagnostic.flag, /nonproportionality warning/);
});

test('one declared zero-cell rule feeds study, subtotal, and pooled CSV and plot marks', () => {
  const rows = forestTable(studyCounts);
  const [a, sa, b, sb, pooled] = rows;
  assert.deepEqual(rows.map(r => r.kind), ['study', 'subtotal', 'study', 'subtotal', 'pooled']);
  assert.deepEqual([a.correction, b.correction], [.5, 0]);
  near(a.estimate, 1/81);
  near(a.variance, 40/9);
  near(b.estimate, 4);
  near(b.variance, 9/8);
  near(sa.estimate, 1/81);
  near(sb.estimate, 4);
  const logPooled = (81*Math.log(1/81) + 320*Math.log(4))/401;
  const half = 1.96 * Math.sqrt(360/401);
  near(pooled.estimate, Math.exp(logPooled));
  near(pooled.low, Math.exp(logPooled - half));
  near(pooled.high, Math.exp(logPooled + half));
  const csv = forestCSV(rows);
  const plot = forestProjection(rows);
  verifyForest(csv, plot);
  assert.equal(plot.nullRatio, 1);
  assert.equal(plot.nullX, 340);
  const svg = forestSVG(csv, plot);
  assert.match(svg, /<line x1="340" x2="340"/);
  for (const row of plot.rows) {
    assert.ok(svg.includes(`data-row="${row.id}"`));
    assert.ok(svg.includes(`<line x1="${row.x1}" x2="${row.x2}" y1="${row.y}" y2="${row.y}"`));
  }
  assert.throws(() => verifyForest(csv, { ...plot, rows: plot.rows.map(row => row.id === 'pooled' ? { ...row, label: 'morning', kind: 'subtotal' } : row) }), /mismatch/);
  assert.throws(() => verifyForest(csv, { ...plot, rows: plot.rows.map(row => row.id === 'pooled' ? { ...row, x2: row.x2 + 1 } : row) }), /mismatch/);
  assert.throws(() => verifyForest(csv, { ...plot, nullRatio: 0 }), /scale/);
});

test('estimate orientation preserves interval order and rejects incompatible references', () => {
  const contract = { baseline: 'standard-class', outcome: 'activity completion' };
  const forward = { ...contract, scale: 'ratio', direction: 'forward', low: 1, estimate: 2, high: 4 };
  const reverse = { ...forward, direction: 'reverse', low: .25, estimate: .5, high: 1 };
  for (const input of [forward, reverse]) {
    const result = orientEffect(input, contract);
    assert.deepEqual([result.low, result.estimate, result.high], [1, 2, 4]);
    assert.equal(result.direction, 'forward');
    assert.equal(result.original.estimate, input.estimate);
  }
  assert.throws(() => orientEffect({ ...reverse, baseline: 'other-class' }, contract), /Incompatible/);
});

test('complete fictional spatial ensemble respects contiguity and has a reproducible reference rank', () => {
  assert.throws(() => spatialAudit([0, 2, 4]), /Disconnected/);
  const r = spatialAudit([0, 1, 5]);
  assert.match(r.constraints, /three unit-weight cells/);
  assert.deepEqual(r.ensemble.map(x => x.score), [5, 7, 9]);
  assert.deepEqual(r.reference, { key: '0,1,5', score: 7 });
  assert.equal(r.rank, 2);
  assert.deepEqual(spatialAudit([2, 3, 4]), r);
});

test('shared participant stays out of training; unsupported subgroup and exploratory status remain visible', () => {
  const [both, single] = tutoringAudit(tutoring);
  assert.equal(both.status, 'exploratory; no independent confirmation');
  assert.deepEqual(single, { group: 'single', status: 'no overlap', predictions: [] });
  assert.equal(both.predictions.length, 5);
  assert.equal(new Set(both.predictions.map(p => p.id)).size, 5);
  for (const p of both.predictions) {
    assert.ok(!p.trainingIds.includes(p.person));
    assert.ok(p.trainingIds.every(id => tutoring.filter(r => r.person === id).every(r => r.fold !== p.fold)));
    assert.equal(p.propensity, .5);
    assert.deepEqual(p.armMeans, p.fold === 0 ? [4, 8] : [3, 7]);
  }
  assert.throws(() => tutoringAudit(tutoring.map(r => r.id === 'r2' ? { ...r, fold: 1 } : r)), /leakage/);
});

test('within and between slopes disagree; the within question does not accept pooled or IID substitution', () => {
  const r = panelAudit(panel);
  assert.match(r.within.estimand, /within slope/);
  assert.equal(r.within.clusterUnit, 'entity');
  near(r.within.slope, 3);
  near(r.between, -2);
  near(r.pooled, (-3000 + 24)/(1500 + 8));
  assert.match(r.decision, /RE exogeneity fails/);
  assert.throws(() => panelAudit(panel, 'within', 'iid'), /IID/);
});

test('survey contrast and Taylor WR variance follow exact probability weights, strata and clusters', () => {
  const r = surveyAudit(survey, surveyDesign);
  near(r.mean, 49/4);
  near(r.interaction, 5);
  near(r.interactionSE, Math.sqrt(50)/6);
  near(r.meanSE, Math.sqrt(50)/24);
  assert.equal(r.design.revision, 'classroom-audit-interaction-v1');
  assert.deepEqual(r.weights, survey.map(({ stratum, psu, a, b, w }) => ({ stratum, psu, a, b, w })));
  assert.throws(() => surveyAudit(survey, { ...surveyDesign, semantics: 'frequency weight' }), /export blocked/);
  assert.throws(() => surveyAudit(survey, { ...surveyDesign, variance: 'iid' }), /export blocked/);
  assert.throws(() => surveyAudit(survey, { ...surveyDesign, revision: 'other' }), /export blocked/);
  assert.throws(() => surveyAudit(survey.map((row, i) => i ? row : { ...row, psu: undefined }), surveyDesign), /survey field/);
});

test('a seeded ring clears the stated H1 threshold, a small noise loop does not, and the Mapper cover matters', () => {
  const r = topologyReplay();
  assert.deepEqual(topologyReplay(), r);
  assert.deepEqual([r.parameters.baseSeed, r.parameters.perturbSeed], [31, 93]);
  assert.notDeepEqual(r.ring[0].points, r.ring[1].points);
  for (const [i, ring] of r.ring.entries()) {
    assert.equal(ring.intervals[0].status, 'passes');
    near(ring.intervals[0].birth, 2*Math.sin(Math.PI/8), .05);
    near(ring.intervals[0].death, 2*Math.sin(3*Math.PI/8), .05);
    assert.deepEqual(ring.covers.map(c => [c.nodes.length, c.edges.length]), [[2, 1], [4, 0]]);
    const noise = r.scatter[i].intervals;
    assert.ok(noise.length > 0);
    assert.ok(noise.every(loop => loop.status === 'below threshold'));
    assert.ok(noise.some(loop => Math.abs(loop.persistence - .2*(Math.SQRT2-1)) < .05));
  }
});
