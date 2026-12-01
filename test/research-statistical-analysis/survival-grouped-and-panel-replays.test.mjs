import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { survivalReplay, twoStepPHReplay, fixtures as survivalFixtures } from '../../skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs';
import { groupedReplay, fixtures as groupedFixtures } from '../../skills/research-statistical-analysis/scripts/check-grouped-denominators.mjs';
import { panelReplay, fixtures as panelFixtures } from '../../skills/research-statistical-analysis/scripts/check-within-entity-panel.mjs';
import * as compat from '../../skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs';

const fixtures = { ...survivalFixtures, ...groupedFixtures, ...panelFixtures };

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

test('first: a tied event and censor both count before the step', () => {
  const { curve, riskTable } = survivalReplay(fixtures.tied);
  assert.deepEqual(riskTable.map(r => [r.time, r.atRisk, r.cause1, r.censored]), [[2, 4, 1, 1], [3, 2, 1, 0], [5, 1, 0, 1]]);
  assert.deepEqual(curve.map(r => [r.time, r.survival]), [[2, 0.75], [3, 0.375], [5, 0.375]]);
  assert.deepEqual(curve.map(r => r.time), riskTable.map(r => r.time));
});

test('first: cause-specific incidence is not a naive KM complement', () => {
  const { curve, riskTable } = survivalReplay(fixtures.competing, 'cumulative-incidence');
  assert.deepEqual(riskTable.map(r => [r.time, r.atRisk, r.cause1, r.cause2]), [[1, 5, 1, 1], [2, 3, 0, 1], [3, 2, 1, 0], [4, 1, 0, 0]]);
  const expected = [[1 / 5, 1 / 5], [1 / 5, 2 / 5], [2 / 5, 2 / 5], [2 / 5, 2 / 5]];
  curve.forEach(({ incidence, eventFreeSurvival }, i) => {
    expected[i].forEach((v, j) => close(incidence[j], v));
    close(incidence[0] + incidence[1] + eventFreeSurvival, 1);
  });
  assert.throws(() => survivalReplay(fixtures.competing, 'cause-specific-km-complement'), /not incidence/);
  assert.throws(() => survivalReplay(fixtures.competing, 'cause-specific-km'), /not incidence/);
  close(1 - survivalReplay(fixtures.competing).curve[2].survival, 4 / 5); // All events, not either cause.
  assert.notEqual(curve[2].incidence[0], 1 - (4 / 5) * (1 / 2));
});

test('first: malformed event codes do not become censoring', () => {
  for (const code of [null, undefined, '0', true, 3, NaN]) {
    const input = structuredClone(fixtures.tied);
    input.rows[0].code = code;
    assert.throws(() => survivalReplay(input), /Invalid event code/);
  }
});

test('first: grouped denominators, empirical distributions and pair-specific warnings', () => {
  const [a, b] = groupedReplay(fixtures.grouped);
  assert.deepEqual([a, b].map(r => [r.group, r.n]), [['A', 4], ['B', 3]]);
  assert.deepEqual(a.distributions, {
    x: { n: 3, missing: 1, values: [0, 1, 2] }, y: { n: 3, missing: 1, values: [2, 4, 6] },
    z: { n: 3, missing: 1, values: [5, 5, 5] },
  });
  assert.deepEqual(b.distributions, {
    x: { n: 3, missing: 0, values: [0, 1, 2] }, y: { n: 3, missing: 0, values: [0, 2, 2] },
    z: { n: 3, missing: 0, values: [0, 1, 2] },
  });
  assert.deepEqual(a.correlations, [
    { key: 'x:y', n: 2, r: 1, warning: null },
    { key: 'x:z', n: 3, r: null, warning: 'constant variable on complete pairs' },
    { key: 'y:z', n: 2, r: null, warning: 'constant variable on complete pairs' },
  ]);
  assert.deepEqual(b.correlations.map(r => [r.key, r.n, r.r]), [['x:y', 3, 0], ['x:z', 3, 1], ['y:z', 3, 0]]);
  assert.throws(() => groupedReplay([{ group: 'A', x: 0, y: 0 }]), /explicit null/);
});

test('first: panel key rejection and independent hand-derived within fit', () => {
  assert.throws(() => panelReplay([...fixtures.panel, { ...fixtures.panel[0], y: 99 }]), /Duplicate entity-time key/);
  const report = panelReplay(fixtures.panel);
  assert.deepEqual([report.n, report.g, report.df, report.slope], [12, 4, 7, 3]);
  close(report.correction, 44 / 21);
  // Centered x has sum of squares 8; cluster scores -4,-2,0,6 give meat 56; residual SS is 28.
  close(report.clusteredSE, Math.sqrt(11 / 6));
  close(report.iidSE, Math.sqrt(1 / 2));
  assert.notEqual(report.clusteredSE, report.iidSE);
  assert.equal(report.clusterUnit, 'entity');
  assert.equal(report.estimand, 'descriptive entity-fixed-effects within slope');
  assert.equal(report.didClaim, null);
});

test('second: independent multi-event ties match reference and bind risk table and curve', () => {
  const input = fixtures.multiTie;
  const report = survivalReplay(input);
  assert.deepEqual(report.riskTable.map(r => [r.time, r.atRisk, r.cause1, r.censored]), [[1, 6, 2, 1], [3, 3, 1, 1], [4, 1, 0, 1]]);
  assert.deepEqual(report.curve.map(r => r.time), [1, 3, 4]);
  report.curve.forEach(({ survival }, i) => close(survival, [2 / 3, 4 / 9, 4 / 9][i]));
  assert.match(report.ledgerSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(survivalReplay({ ...input, rows: [...input.rows].reverse() }), report);
  const changed = structuredClone(input);
  changed.rows[1].exit = 3;
  const revised = survivalReplay(changed);
  assert.notEqual(revised.ledgerSha256, report.ledgerSha256);
  assert.notDeepEqual(revised.riskTable, report.riskTable);
  assert.notDeepEqual(revised.curve, report.curve);
});

test('second: hand-derived Greenwood intervals and crossing hazards with no constant HR', () => {
  const { curve } = survivalReplay(fixtures.multiTie);
  const reference = (s, greenwood) => {
    const power = Math.exp(1.959963984540054 * Math.sqrt(greenwood) / -Math.log(s));
    return [s ** power, s ** (1 / power)];
  };
  for (const [i, s, g] of [[0, 2 / 3, 1 / 12], [1, 4 / 9, 1 / 4], [2, 4 / 9, 1 / 4]]) {
    curve[i].interval95.forEach((v, k) => close(v, reference(s, g)[k]));
    assert.ok(curve[i].interval95[0] < s && s < curve[i].interval95[1]);
  }
  const [row] = fixtures.tied.rows;
  assert.strictEqual(survivalReplay({ origin: row.origin, rows: [row] }).curve[0].interval95, null);
  assert.strictEqual(survivalReplay({ origin: row.origin, rows: [{ ...row, code: 0 }] }).curve[0].interval95, null);
  const report = twoStepPHReplay(fixtures.ph, [1, 2]);
  assert.deepEqual(report.pooled.riskTable.map(r => r.atRisk), [12, 8, 4]);
  report.pooled.curve.forEach(({ survival }, i) => close(survival, [2 / 3, 1 / 3, 1 / 3][i]));
  assert.deepEqual(report.diagnostic.comparisons.map(c => c.strata.map(r => [r.events, r.atRisk, r.hazard])),
    [[[3, 6, 1 / 2], [1, 6, 1 / 6]], [[1, 3, 1 / 3], [3, 5, 3 / 5]]]);
  assert.match(report.diagnostic.flag, /^nonproportionality warning/);
  assert.match(report.diagnostic.constantHazardRatio, /^unsupported/);
  const nonCrossing = structuredClone(fixtures.ph);
  nonCrossing.rows[4].exit = 2;
  nonCrossing.rows[4].code = 1;
  assert.match(twoStepPHReplay(nonCrossing, [1, 2]).diagnostic.flag, /^inconclusive/);
});

test('second: a delayed entry and the PH warning share the validated analysis revision', () => {
  const input = fixtures.delayed;
  const draft = twoStepPHReplay(input, [1, 2]);
  const accepted = twoStepPHReplay(input, [1, 2], draft.revision);
  assert.match(accepted.revision, /^[0-9a-f]{64}$/);
  assert.equal(accepted.diagnostic.revision, accepted.revision);
  assert.deepEqual(accepted.pooled.riskTable.map(r => [r.time, r.atRisk]), [[1, 12], [2, 9], [3, 5]]);
  assert.deepEqual(accepted.strataRisk[1].riskTable.map(r => r.atRisk), [6, 6, 3]);
  assert.deepEqual(accepted.diagnostic.comparisons.map(c => c.strata.map(r => r.atRisk)), [[6, 6], [3, 6]]);
  assert.match(accepted.diagnostic.flag, /^nonproportionality warning/);
  assert.throws(() => twoStepPHReplay({ rows: input.rows }, [1, 2]), /common time origin/);
  const changed = structuredClone(input);
  changed.rows.at(-1).origin = 'different day zero';
  assert.throws(() => twoStepPHReplay(changed, [1, 2]), /Inconsistent time origin/);
  changed.rows.at(-1).origin = input.origin;
  changed.rows.at(-1).entry = 0;
  assert.throws(() => twoStepPHReplay(changed, [1, 2], accepted.revision), /Stale survival analysis revision/);
  const reassigned = structuredClone(input);
  reassigned.rows.at(-1).group = 'A';
  assert.throws(() => twoStepPHReplay(reassigned, [1, 2], accepted.revision), /Stale survival analysis revision/);
});

test('compatibility CLI wrapper preserves 7-key JSON output and re-exports', () => {
  assert.equal(compat.survivalReplay, survivalReplay);
  assert.equal(compat.twoStepPHReplay, twoStepPHReplay);
  assert.equal(compat.groupedReplay, groupedReplay);
  assert.equal(compat.panelReplay, panelReplay);
  assert.deepEqual(Object.keys(compat.fixtures), ['tied', 'multiTie', 'ph', 'delayed', 'competing', 'grouped', 'panel']);
  assert.deepEqual(compat.fixtures, fixtures);

  const wrapperPath = fileURLToPath(new URL('../../skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs', import.meta.url));
  const stdout = execFileSync(process.execPath, [wrapperPath], { encoding: 'utf8' });
  const parsed = JSON.parse(stdout);
  assert.deepEqual(Object.keys(parsed), ['tied', 'competing', 'grouped', 'panel', 'multiTie', 'ph', 'delayed']);
  assert.deepEqual(parsed, {
    tied: survivalReplay(fixtures.tied),
    competing: survivalReplay(fixtures.competing, 'cumulative-incidence'),
    grouped: groupedReplay(fixtures.grouped),
    panel: panelReplay(fixtures.panel),
    multiTie: survivalReplay(fixtures.multiTie),
    ph: twoStepPHReplay(fixtures.ph, [1, 2]),
    delayed: twoStepPHReplay(fixtures.delayed, [1, 2]),
  });
});
