import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';

const asset = new URL('../../../skills/research-preregistration/assets/blocked-allocation-rival-predictions-and-weekday-stop-fixtures.md', import.meta.url);
const markdown = readFileSync(asset, 'utf8');
function fixture(name) {
  const match = new RegExp('^```' + name + '\\r?\\n([\\s\\S]*?)^```$', 'm').exec(markdown);
  assert.ok(match, `missing ${name}`);
  return JSON.parse(match[1]);
}

// Fixture-only replay; no registry, operational allocation or access checks.
function allocate(plan) {
  let state = plan.seed;
  return plan.blocks.flatMap(({ id: block, units }) => {
    const shuffled = [...units];
    for (let i = shuffled.length - 1; i > 0; i--) {
      state = (16807 * state) % 2147483647;
      const j = state % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const firstArm = new Set(shuffled.slice(0, units.length / 2));
    return units.map(unit => ({ block, unit, arm: firstArm.has(unit) ? 'A' : 'B' }));
  });
}

function cardRows(plan, allocation) {
  return allocation.flatMap((row, i) => Array.from({ length: plan.cardsPerTable }, (_, j) => ({
    ...row, cardId: `C${String(j * allocation.length + i + 1).padStart(2, '0')}`, score: 10 + j,
  })));
}

function reviewerCopy({ handoff }, cards) {
  const records = cards.map(({ cardId, score }) => ({ cardId, score })).sort((a, b) => a.cardId.localeCompare(b.cardId, 'en'));
  return { recipientRole: handoff.recipientRole, records };
}

function auditAllocation(plan, cards, analysisUnit, copy) {
  const findings = [];
  const expected = allocate(plan);
  assert.deepEqual(expected.map(row => row.arm), plan.frozenArms);
  const baseline = cardRows(plan, expected);
  const observed = new Map(cards.map(row => [row.cardId, row]));
  assert.equal(observed.size, cards.length);
  assert.equal(cards.length, baseline.length);
  for (const row of baseline) {
    const candidate = observed.get(row.cardId);
    assert.ok(candidate && ['A', 'B'].includes(candidate.arm));
    assert.deepEqual([candidate.block, candidate.unit], [row.block, row.unit]);
  }
  if (baseline.some(row => observed.get(row.cardId).arm !== row.arm)) findings.push('post-freeze reassignment');
  const unitArms = new Map(expected.map(row => [row.unit, new Set()]));
  for (const row of cards) unitArms.get(row.unit).add(row.arm);
  const split = [...unitArms].filter(([, arms]) => arms.size !== 1).map(([unit]) => unit);
  if (split.length) findings.push(...split.map(unit => `split cluster ${unit}`));
  else {
    const counts = plan.blocks.map(({ id, units }) => {
      const a = units.filter(unit => unitArms.get(unit).has('A')).length;
      return { id, a, b: units.length - a };
    });
    for (const { id, a, b } of counts) if (a !== b) findings.push(`imbalanced block ${id}`);
    if (!counts.some(({ a, b }) => a && b)) findings.push('arm inseparable from block');
  }
  if (analysisUnit !== plan.analysisUnit || analysisUnit !== plan.assignmentUnit) findings.push('wrong analysis unit');
  // Exact expected projection detects added fields as well as labels substituted into fields.
  if (!isDeepStrictEqual(copy, reviewerCopy(plan, cards))) findings.push('reviewer copy differs from blinded projection');
  return findings;
}

function allocationFixture() {
  const plan = fixture('allocation-v1');
  const schedule = allocate(plan);
  const cards = cardRows(plan, schedule);
  const copy = reviewerCopy(plan, cards);
  return { plan, schedule, cards, copy };
}

function consolidatedAllocation() {
  const { plan, schedule, cards, copy } = allocationFixture();
  assert.deepEqual(allocate(structuredClone(plan)), schedule);
  assert.deepEqual(auditAllocation(plan, cards, 'table', copy), []);
  const split = cards.map((row, i) => i === 0 ? { ...row, arm: 'B' } : row);
  assert.ok(auditAllocation(plan, split, 'table', copy).includes('split cluster T01'));
  const swapped = cards.map(row => ({ ...row, arm: row.unit === 'T01' ? 'B' : row.unit === 'T02' ? 'A' : row.arm }));
  assert.deepEqual(auditAllocation(plan, swapped, 'table', copy), ['post-freeze reassignment']);
  assert.deepEqual(auditAllocation(plan, cards, 'card', copy), ['wrong analysis unit']);
  const leaked = structuredClone(copy);
  leaked.records[0].arm = cards[0].arm;
  assert.deepEqual(auditAllocation(plan, cards, 'table', leaked), ['reviewer copy differs from blinded projection']);
}

function classify([lo, hi], [min, max]) {
  assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi);
  if (lo >= min && hi <= max) return 'equal';
  if (lo > max) return 'positive';
  if (hi < min) return 'negative';
  return 'inconclusive';
}

function compareRivals(plan, reports) {
  return plan.regimes.map(({ id, condition, predictions }) => {
    assert.deepEqual(Object.keys(predictions).sort(), [...plan.rivals].sort());
    const cohorts = new Map();
    for (const { id: reportId, cohort, interval } of reports.filter(report => report.regime === id)) {
      if (!cohorts.has(cohort)) cohorts.set(cohort, { interval, reportIds: [] });
      const evidence = cohorts.get(cohort);
      assert.deepEqual(evidence.interval, interval, `conflicting duplicate ${cohort}`);
      evidence.reportIds.push(reportId);
    }
    const evidence = [...cohorts].map(([cohort, { interval, reportIds }]) => {
      const outcome = classify(interval, plan.equivalenceBand);
      const matches = outcome === 'inconclusive' ? [] : plan.rivals.filter(rival => predictions[rival] === outcome);
      return { cohort, reportIds, outcome, matches, winner: matches.length === 1 ? matches[0] : null };
    });
    return { id, condition, contrast: plan.contrast, predictions, cohortCount: cohorts.size, evidence };
  });
}

function consolidatedRivals() {
  const plan = fixture('rivals-v1');
  const [shared, divergent] = compareRivals(plan, plan.reports);
  assert.deepEqual([shared.id, divergent.id], ['shared', 'divergent']);
  assert.deepEqual(Object.values(shared.predictions), ['equal', 'equal']);
  assert.deepEqual(Object.values(divergent.predictions), ['positive', 'negative']);
  assert.equal(shared.cohortCount, 1);
  assert.deepEqual(shared.evidence, [{ cohort: 'toy-cohort-1', reportIds: ['summary', 'appendix'],
    outcome: 'equal', matches: plan.rivals, winner: null }]);
  assert.deepEqual(divergent.evidence, [{ cohort: 'toy-cohort-2', reportIds: ['wide-result'],
    outcome: 'inconclusive', matches: [], winner: null }]);
}

test('first af557379 original: seeded clusters, split and confounded design', () => {
  const { plan, schedule, cards, copy } = allocationFixture();
  assert.deepEqual(allocate(plan), schedule);
  const split = cards.map((row, i) => i === 0 ? { ...row, arm: 'B' } : row);
  assert.ok(auditAllocation(plan, split, 'table', copy).includes('split cluster T01'));
  const confounded = cards.map(row => ({ ...row, arm: row.block === 'north' ? 'A' : 'B' }));
  assert.ok(auditAllocation(plan, confounded, 'table', copy).includes('arm inseparable from block'));
});
test('first af557379 consolidated: frozen cluster audit', consolidatedAllocation);

test('first eedc2829 original: seeded schedule, blinded role, imbalance and premature report', () => {
  const { plan, schedule, cards, copy } = allocationFixture();
  assert.deepEqual(schedule.map(row => row.arm), plan.frozenArms);
  assert.equal(copy.recipientRole, 'blinded outcome reviewer');
  assert.notEqual(copy.recipientRole, plan.handoff.keeperRole);
  assert.equal(plan.handoff.unmaskAfter, 'scores locked');
  const imbalanced = cards.map(row => row.unit === 'T02' ? { ...row, arm: 'A' } : row);
  assert.deepEqual(auditAllocation(plan, imbalanced, 'table', copy), ['post-freeze reassignment', 'imbalanced block north']);
  const prematureReport = { ...copy, memo: 'Arm A received the layout cue' };
  assert.deepEqual(auditAllocation(plan, cards, 'table', prematureReport), ['reviewer copy differs from blinded projection']);
});
test('first eedc2829 consolidated: frozen cluster audit', consolidatedAllocation);

test('first 06470279 original: common and opposite predictions; equal is not inconclusive', () => {
  const plan = fixture('rivals-v1');
  const [shared, divergent] = compareRivals(plan, []);
  assert.deepEqual(Object.values(shared.predictions), ['equal', 'equal']);
  assert.deepEqual(Object.values(divergent.predictions), ['positive', 'negative']);
  for (const [interval, outcome, winner] of [
    [[-1, 1], 'equal', null], [[-2, 2], 'inconclusive', null],
    [[2, 3], 'positive', 'layout-cue'], [[-3, -2], 'negative', 'ordering-cue'],
  ]) {
    const [, result] = compareRivals(plan, [{ id: 'sim', cohort: 'toy', regime: 'divergent', interval }]);
    assert.deepEqual([result.evidence[0].outcome, result.evidence[0].winner], [outcome, winner]);
  }
});
test('first 06470279 consolidated: symmetric interpretation and cohort deduplication', consolidatedRivals);

test('first 7fe164fb original: matched conditions, shared null and one cohort from two reports', () => {
  const plan = fixture('rivals-v1');
  const [shared] = compareRivals(plan, plan.reports);
  assert.equal(shared.condition, 'cards already sorted');
  assert.equal(shared.contrast, 'variant-minus-control puzzle score');
  assert.equal(shared.cohortCount, 1);
  assert.deepEqual(shared.evidence[0].reportIds, ['summary', 'appendix']);
  assert.equal(shared.evidence[0].outcome, 'equal');
  assert.equal(shared.evidence[0].winner, null);
  const conflicting = plan.reports.map(report => report.id === 'appendix' ? { ...report, interval: [2, 3] } : report);
  assert.throws(() => compareRivals(plan, conflicting), /conflicting duplicate toy-cohort-1/);
});
test('first 7fe164fb consolidated: symmetric interpretation and cohort deduplication', consolidatedRivals);

function weekdaySchedule(plan) {
  const monday = new Date(`${plan.firstMonday}T00:00:00Z`);
  assert.equal(monday.getUTCDay(), 1);
  const blocks = Array.from({ length: plan.weeks * 5 }, (_, i) => {
    const date = new Date(monday);
    date.setUTCDate(date.getUTCDate() + i + 2 * Math.floor(i / 5));
    const id = date.toISOString().slice(0, 10);
    return { id, units: [`${id}-1`, `${id}-2`] };
  });
  return allocate({ seed: plan.seed, blocks }).map(row => ({ ...row, windowUtc: plan.windowUtc }));
}

function comparisonAudit(frozen, candidate, completedDates, stop) {
  const findings = [];
  const { A, B } = candidate.arms;
  const changed = [...new Set([...Object.keys(A), ...Object.keys(B)])].filter(key => A[key] !== B[key]);
  if (changed.length !== 1 || changed[0] !== frozen.factor) findings.push('only the declared factor may differ');
  if (!isDeepStrictEqual(candidate.arms, frozen.arms) || candidate.factor !== frozen.factor) findings.push('changed frozen arms');
  if (!isDeepStrictEqual(candidate.outcomes, frozen.outcomes)) findings.push('changed frozen outcomes');
  if (!isDeepStrictEqual(candidate.earlyStop, frozen.earlyStop)) findings.push('changed frozen stop rule');
  const schedule = weekdaySchedule(frozen);
  if (!isDeepStrictEqual(weekdaySchedule(candidate), schedule)) findings.push('changed frozen timing or allocation');
  const dates = [...new Set(schedule.map(row => row.block))];
  if (!isDeepStrictEqual(completedDates, dates.slice(0, completedDates.length))) findings.push('invalid completed date blocks');
  const rule = frozen.earlyStop;
  const early = completedDates.length < dates.length;
  if (stop && early && !(rule.look === 'completed-date-block' && completedDates.length > 0 &&
      stop.reason === rule.reason && stop.outcomeId === rule.outcomeId &&
      Number.isInteger(stop.count) && stop.count >= rule.atOrAbove && stop.count <= completedDates.length * 2)) {
    findings.push('early stop outside frozen rule');
  }
  return { findings, outcomes: structuredClone(frozen.outcomes),
    decision: findings.length ? 'reject' : early ? stop ? 'guardrail-hold' : 'continue' : 'planned-final' };
}

test('second a51eb3cd original: two balanced weekday cycles, one factor and frozen stop', () => {
  const plan = fixture('weekday-v1');
  const schedule = weekdaySchedule(plan);
  assert.deepEqual(weekdaySchedule(structuredClone(plan)), schedule);
  const dates = [...new Set(schedule.map(row => row.block))];
  assert.deepEqual(dates, [1, 2, 3, 4, 5, 8, 9, 10, 11, 12].map(day => `2030-04-${String(day).padStart(2, '0')}`));
  for (const date of dates) {
    const slots = schedule.filter(row => row.block === date);
    assert.equal(new Set(slots.map(row => row.unit)).size, 2);
    assert.deepEqual(slots.map(row => row.arm).sort(), ['A', 'B']);
    assert.deepEqual(slots.map(row => row.windowUtc), ['09:00–11:00', '09:00–11:00']);
  }
  assert.deepEqual(plan.arms, { A: { layout: 'list', instructions: 'fixed' }, B: { layout: 'grid', instructions: 'fixed' } });
  assert.deepEqual([plan.outcomes.primary.id, plan.outcomes.guardrail.id], ['solve-10m', 'repeat-help']);
  const atLook = dates.slice(0, 2);
  const stop = { reason: 'guardrail', outcomeId: 'repeat-help', count: 3 };
  assert.equal(comparisonAudit(plan, plan, atLook).decision, 'continue');
  assert.equal(comparisonAudit(plan, plan, atLook, { ...stop, count: 2 }).decision, 'reject');
  assert.equal(comparisonAudit(plan, plan, atLook, stop).decision, 'guardrail-hold');
  assert.equal(comparisonAudit(plan, plan, dates).decision, 'planned-final');
});

test('second a51eb3cd consolidated: reject second change and unauthorized early stop; retain outcomes', () => {
  const plan = fixture('weekday-v1');
  const completed = ['2030-04-01', '2030-04-02'];
  const extra = structuredClone(plan);
  extra.arms.B.instructions = 'rewrite';
  assert.deepEqual(comparisonAudit(plan, extra, completed).findings,
    ['only the declared factor may differ', 'changed frozen arms']);
  const result = comparisonAudit(plan, plan, completed, { reason: 'primary benefit', outcomeId: 'solve-10m', count: 3 });
  assert.deepEqual(result, { findings: ['early stop outside frozen rule'], outcomes: plan.outcomes, decision: 'reject' });
  extra.outcomes.primary.measure = 'Only sessions that finished';
  extra.earlyStop.atOrAbove = 1;
  const tampered = comparisonAudit(plan, extra, completed, { reason: 'guardrail', outcomeId: 'repeat-help', count: 1 });
  assert.ok(tampered.findings.includes('changed frozen outcomes'));
  assert.ok(tampered.findings.includes('changed frozen stop rule'));
  assert.ok(tampered.findings.includes('early stop outside frozen rule'));
  assert.deepEqual(tampered.outcomes, plan.outcomes);
  assert.deepEqual(comparisonAudit(plan, { ...plan, windowUtc: '11:00–13:00' }, completed).findings,
    ['changed frozen timing or allocation']);
  assert.deepEqual(comparisonAudit(plan, plan, completed.slice(1)).findings, ['invalid completed date blocks']);
});

test('second 554f97bc original: replay IDs, detect changed sequence and inspect clean copy', () => {
  const { plan, schedule, cards, copy } = allocationFixture();
  assert.deepEqual(allocate(structuredClone(plan)), schedule);
  assert.deepEqual(schedule.map(row => row.unit), ['T01', 'T02', 'T03', 'T04', 'T05', 'T06', 'T07', 'T08']);
  assert.equal(copy.records.length, 16);
  assert.ok(copy.records.every(row => isDeepStrictEqual(Object.keys(row), plan.handoff.columns)));
  const changed = cards.map(row => row.unit === 'T05' ? { ...row, arm: 'B' } : row);
  assert.ok(auditAllocation(plan, changed, 'table', copy).includes('post-freeze reassignment'));
  assert.deepEqual(auditAllocation(plan, cards, 'table', copy), []);
});
test('second 554f97bc consolidated: frozen cluster audit', consolidatedAllocation);

test('second 8e85ee87 original: two blocks of independent sessions and reassignment', () => {
  const plan = fixture('allocation-v1');
  plan.blocks = plan.blocks.map(block => ({ ...block, units: block.units.map(id => id.replace('T', 'S')) }));
  Object.assign(plan, { assignmentUnit: 'session', analysisUnit: 'session', cardsPerTable: 1 });
  const schedule = allocate(plan);
  assert.deepEqual(allocate(structuredClone(plan)), schedule);
  assert.equal(new Set(schedule.map(row => row.unit)).size, 8);
  for (const { id } of plan.blocks) assert.deepEqual(schedule.filter(row => row.block === id).map(row => row.arm).sort(), ['A', 'A', 'B', 'B']);
  const rows = cardRows(plan, schedule);
  const copy = reviewerCopy(plan, rows);
  assert.deepEqual(auditAllocation(plan, rows, 'session', copy), []);
  const changed = rows.map(row => row.unit === 'S08' ? { ...row, arm: 'B' } : row);
  assert.deepEqual(auditAllocation(plan, changed, 'session', copy), ['post-freeze reassignment', 'imbalanced block south']);
});
test('second 8e85ee87 consolidated: frozen cluster audit', consolidatedAllocation);

function assumedSizeRationale(rows, key, assumedSD) {
  const units = new Map();
  for (const row of rows) {
    if (!units.has(row[key])) units.set(row[key], { arm: row.arm, scores: [] });
    const unit = units.get(row[key]);
    assert.equal(unit.arm, row.arm);
    unit.scores.push(row.score);
  }
  const means = [...units.values()].map(({ arm, scores }) => ({ arm, mean: scores.reduce((a, b) => a + b, 0) / scores.length }));
  const perArm = ['A', 'B'].map(arm => means.filter(row => row.arm === arm).length);
  return { means, perArm, se: assumedSD * Math.sqrt(1 / perArm[0] + 1 / perArm[1]) };
}

test('second 9859e08d original: flag wrong unit and label; recompute table-level precision', () => {
  const { plan, cards, copy } = allocationFixture();
  const leaked = structuredClone(copy);
  leaked.records[0].groupLabel = cards[0].arm;
  assert.deepEqual(auditAllocation(plan, cards, 'card', leaked),
    ['wrong analysis unit', 'reviewer copy differs from blinded projection']);
  const nominalCards = assumedSizeRationale(cards, 'cardId', 4);
  const correctTables = assumedSizeRationale(cards, 'unit', 4);
  assert.deepEqual(nominalCards.perArm, [8, 8]);
  assert.equal(nominalCards.se, 2);
  assert.deepEqual(correctTables.perArm, [4, 4]);
  assert.deepEqual(correctTables.means.map(row => row.mean), Array(8).fill(10.5));
  assert.equal(correctTables.se.toFixed(3), '2.828');
});
test('second 9859e08d consolidated: frozen cluster audit', consolidatedAllocation);

