import assert from 'node:assert/strict';
import test from 'node:test';

// Invented series, calendar, releases, and prices; no provider or system clock.
const cutoff = '2024-07-15';
const months = ['2024-01', '2024-02', '2024-03', '2024-04', '2024-05', '2024-06'];
const outcomes = new Map([['2024-Q1', 7], ['2024-Q2', 8]]);
const releases = [
  { month: '2024-03', released: '2024-07-16', value: 99 },
  { month: '2024-06', released: '2024-07-16', value: 60 },
  { month: '2024-01', released: '2024-02-01', value: 10 },
  { month: '2024-03', released: '2024-04-01', value: 30 },
  { month: '2024-04', released: '2024-07-15', value: 40 },
  { month: '2024-02', released: '2024-03-01', value: 20 },
  { month: '2024-03', released: '2024-04-02', value: 31 },
];

function joinAtCutoff(periods, quarterly, vintages, asOf) {
  const selected = new Map();
  for (const row of vintages) {
    if (row.released > asOf) continue;
    const prior = selected.get(row.month);
    if (!prior || row.released > prior.released) selected.set(row.month, row);
  }
  return periods.map(month => {
    const quarter = `${month.slice(0, 4)}-Q${Math.ceil(Number(month.slice(5)) / 3)}`;
    const vintage = selected.get(month);
    return { month, quarter, outcome: quarterly.get(quarter) ?? null,
      value: vintage?.value ?? null, released: vintage?.released ?? null };
  });
}

const basisDefinitions = {
  raw: 'Recorded close in the share units of that session',
  'split-adjusted': 'Close expressed in post-split share units for SPLIT-01',
};
const quote = (session, basis, observation, actionRef = null) => ({
  series: 'SYNTH-01', interval: 'daily', unit: 'fixture credits per share',
  timeBasis: 'fixture session close (UTC)', session, basis,
  definition: basisDefinitions[basis], actionRef, ...observation,
});
const sessions = ['2024-06-07', '2024-06-10', '2024-06-11'];
const action = { id: 'SPLIT-01', session: '2024-06-10', newSharesPerOldShare: 2 };
const daily = [
  quote(sessions[0], 'raw', { status: 'observed', close: 100 }),
  quote(sessions[0], 'split-adjusted', { status: 'observed', close: 50 }, action.id),
  quote(sessions[1], 'raw', { status: 'observed', close: 55 }, action.id),
  quote(sessions[1], 'split-adjusted', { status: 'observed', close: 55 }, action.id),
  quote(sessions[2], 'split-adjusted', { status: 'unobserved', reason: 'throttled', close: null }, action.id),
];

function alignEvent(date, calendar, rule) {
  if (calendar.includes(date)) return date;
  if (rule !== 'next-session') throw new Error('Non-session event requires an explicit alignment rule');
  const session = calendar.find(candidate => candidate > date);
  if (!session) throw new Error('No next session in fixture calendar');
  return session;
}

function compareCloses(before, after) {
  for (const key of ['series', 'interval', 'unit', 'timeBasis', 'basis', 'definition']) {
    if (before[key] !== after[key]) return { status: 'blocked', reason: `unlike-${key}`, value: null };
  }
  if (before.status !== 'observed' || after.status !== 'observed') {
    return { status: 'unobserved', reason: before.reason ?? after.reason, value: null };
  }
  return { status: 'observed', value: (after.close - before.close) / before.close };
}

function comparabilityReceipt() {
  const eventDate = '2024-06-08';
  const rule = 'next-session';
  const session = alignEvent(eventDate, sessions, rule);
  const [beforeRaw, beforeAdjusted] = daily;
  const afterAdjusted = daily.find(row => row.session === session && row.basis === 'split-adjusted');
  return {
    schemaVersion: 1, cutoff, monthly: joinAtCutoff(months, outcomes, releases, cutoff),
    event: { date: eventDate, rule, session }, action, daily,
    returns: {
      mixed: compareCloses(beforeRaw, afterAdjusted),
      adjusted: compareCloses(beforeAdjusted, afterAdjusted),
      subsequent: compareCloses(afterAdjusted, daily.at(-1)),
    },
  };
}

test('monthly vintages left-join to quarterly outcomes at the frozen cutoff', () => {
  assert.deepEqual(comparabilityReceipt().monthly, [
    { month: '2024-01', quarter: '2024-Q1', outcome: 7, value: 10, released: '2024-02-01' },
    { month: '2024-02', quarter: '2024-Q1', outcome: 7, value: 20, released: '2024-03-01' },
    { month: '2024-03', quarter: '2024-Q1', outcome: 7, value: 31, released: '2024-04-02' },
    { month: '2024-04', quarter: '2024-Q2', outcome: 8, value: 40, released: '2024-07-15' },
    { month: '2024-05', quarter: '2024-Q2', outcome: 8, value: null, released: null },
    { month: '2024-06', quarter: '2024-Q2', outcome: 8, value: null, released: null },
  ]);
  const later = joinAtCutoff(months, outcomes, releases, '2024-07-16');
  assert.equal(later[2].value, 99);
  assert.equal(later[5].value, 60);
});

test('daily close definitions and throttle status survive in the receipt', () => {
  const receipt = comparabilityReceipt();
  const [raw, adjusted] = receipt.daily;
  assert.equal(raw.session, adjusted.session);
  assert.deepEqual([raw.series, raw.interval, raw.unit, raw.timeBasis],
    ['SYNTH-01', 'daily', 'fixture credits per share', 'fixture session close (UTC)']);
  assert.deepEqual([raw.basis, raw.definition, raw.close],
    ['raw', 'Recorded close in the share units of that session', 100]);
  assert.deepEqual([adjusted.basis, adjusted.definition, adjusted.close],
    ['split-adjusted', 'Close expressed in post-split share units for SPLIT-01', 50]);
  assert.deepEqual(receipt.daily.filter(row => row.session === '2024-06-11')
    .map(({ status, reason, close }) => ({ status, reason, close })),
  [{ status: 'unobserved', reason: 'throttled', close: null }]);
  assert.deepEqual(receipt.returns.subsequent, { status: 'unobserved', reason: 'throttled', value: null });
});

test('weekend event requires explicit alignment and the aligned mixed return is blocked', () => {
  assert.throws(() => alignEvent('2024-06-08', sessions), /explicit alignment rule/);
  const { event, returns } = comparabilityReceipt();
  assert.deepEqual(event, { date: '2024-06-08', rule: 'next-session', session: '2024-06-10' });
  assert.deepEqual(returns.mixed, { status: 'blocked', reason: 'unlike-basis', value: null });
});

test('split-day prices retain basis and action reference; only the comparable pair yields a return', () => {
  const receipt = comparabilityReceipt();
  assert.deepEqual(receipt.action, { id: 'SPLIT-01', session: '2024-06-10', newSharesPerOldShare: 2 });
  assert.deepEqual(receipt.daily.filter(row => row.session === receipt.action.session)
    .map(({ basis, actionRef, close }) => [basis, actionRef, close]),
  [['raw', 'SPLIT-01', 55], ['split-adjusted', 'SPLIT-01', 55]]);
  assert.equal(receipt.daily[1].actionRef, receipt.action.id);
  assert.deepEqual(receipt.returns.mixed, { status: 'blocked', reason: 'unlike-basis', value: null });
  assert.deepEqual(receipt.returns.adjusted, { status: 'observed', value: 0.1 });
});

test('one receipt combines the split-day return guard and the frozen vintage with missing periods', () => {
  const receipt = comparabilityReceipt();
  assert.equal(receipt.cutoff, '2024-07-15');
  assert.equal(receipt.event.session, receipt.action.session);
  assert.deepEqual(receipt.returns.mixed, { status: 'blocked', reason: 'unlike-basis', value: null });
  assert.deepEqual(receipt.monthly.map(({ month, value }) => [month, value]), [
    ['2024-01', 10], ['2024-02', 20], ['2024-03', 31], ['2024-04', 40], ['2024-05', null], ['2024-06', null],
  ]);
  assert.ok(receipt.monthly.every(row => row.released === null || row.released <= receipt.cutoff));
  assert.equal(receipt.returns.subsequent.status, 'unobserved');
});
