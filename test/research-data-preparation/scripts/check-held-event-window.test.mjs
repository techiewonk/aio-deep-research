import assert from 'node:assert/strict';
import test from 'node:test';
import { events, sessions, eventWindows } from '../../../skills/research-data-preparation/scripts/check-held-event-window.mjs';

const day = n => `2024-06-${n}`;
const afterClose = events[3];

test('six announcements have hand-calculated windows, surprises and returns', () => {
  assert.equal(events.length, 6);
  const sameDayCloses = new Map(sessions.map(row => [row.session, row.closeAt]));
  assert.deepEqual(events.map(({ announcedAt }) => {
    const closeAt = sameDayCloses.get(announcedAt.slice(0, 10));
    assert.ok(closeAt);
    return announcedAt > closeAt;
  }), [false, false, false, true, false, false]);
  assert.ok(afterClose.announcedAt < sessions[5].closeAt);
  assert.deepEqual(events.filter(event => event.consensus === null).map(event => event.id), ['C']);
  assert.deepEqual(eventWindows(events, sessions), [
    ['A', '03', '04', 2, 0.10, 0.07],
    ['B', '04', '05', -3, -0.10, 0.05],
    ['C', '05', '06', null, 0, 0.04],
    ['D', '07', '10', 4, -1 / 6, 0.09],
    ['E', '10', '11', 0, 0.25, null],
    ['F', '11', '12', 4, -0.20, 0],
  ].map(([id, before, after, surprise, realizedReturn, suppliedOptionsImpliedMove]) => ({
    id, baselineSession: day(before), eventSession: day(after), surprise,
    realizedReturn, suppliedOptionsImpliedMove, returnIssue: null,
  })));
});

test('reject unbounded windows, unordered closes and duplicate keys', () => {
  for (const announcedAt of ['2024-06-03T19:00:00Z', '2024-06-12T20:00:00Z', '2024-06-12T20:00:01Z']) {
    assert.throws(() => eventWindows([{ ...afterClose, announcedAt }], sessions), /does not bound/);
  }
  assert.throws(() => eventWindows(events, [...sessions].reverse()), /strictly ordered/);
  assert.throws(() => eventWindows(events, [...sessions, sessions[0]]), /duplicate session/);
  assert.throws(() => eventWindows([afterClose, afterClose], sessions), /duplicate event/);
});

test('frozen inputs preserve undefined surprise and separate move columns', () => {
  assert.ok([events, sessions, ...events, ...sessions].every(Object.isFrozen));
  const rows = eventWindows(events, sessions);
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.map(row => row.eventSession), ['04', '05', '06', '10', '11', '12'].map(day));
  assert.equal(rows[2].surprise, null);
  assert.deepEqual(rows.map(({ realizedReturn, suppliedOptionsImpliedMove }) =>
    [realizedReturn, suppliedOptionsImpliedMove]), [
    [0.10, 0.07], [-0.10, 0.05], [0, 0.04], [-1 / 6, 0.09], [0.25, null], [-0.20, 0],
  ]);

  const [beforeClose, atClose] = eventWindows([
    { ...afterClose, announcedAt: '2024-06-07T16:59:59Z' },
    { ...afterClose, id: 'at-close', announcedAt: sessions[4].closeAt },
  ], sessions);
  assert.deepEqual([beforeClose.baselineSession, beforeClose.eventSession], ['06', '07'].map(day));
  assert.deepEqual([atClose.baselineSession, atClose.eventSession], ['07', '10'].map(day));
});

test('withhold returns for missing or incomparable closes without filling from implied moves', () => {
  for (const [rowIndex, patch, issue] of [
    [4, { basis: 'fixture raw' }, 'unlike-basis'],
    [4, { close: null }, 'missing-close'],
    [5, { close: null }, 'missing-close'],
  ]) {
    const calendar = sessions.map((row, i) => i === rowIndex ? { ...row, ...patch } : row);
    const [blocked] = eventWindows([afterClose], calendar);
    assert.deepEqual(blocked, {
      id: 'D', baselineSession: day('07'), eventSession: day('10'), surprise: 4,
      realizedReturn: null, suppliedOptionsImpliedMove: 0.09, returnIssue: issue,
    });
  }
});

test('reject malformed measurements, timestamps and nonfinite arithmetic', () => {
  for (const patch of [
    { consensus: '11' }, { consensus: undefined }, { suppliedOptionsImpliedMove: NaN },
    { suppliedOptionsImpliedMove: undefined }, { suppliedOptionsImpliedMove: -0.09 },
  ]) {
    assert.throws(() => eventWindows([{ ...afterClose, ...patch }], sessions), /Invalid event measurement/);
  }
  assert.throws(() => eventWindows([{ ...afterClose, announcedAt: '2024-06-31T18:00:00Z' }], sessions), /Invalid UTC timestamp/);
  assert.throws(() => eventWindows([{ ...afterClose, announcedAt: '2024-06-07T18:00:00+00:00' }], sessions), /Expected a UTC timestamp/);
  const nonpositive = [{ ...sessions[0], close: 0 }, ...sessions.slice(1)];
  assert.throws(() => eventWindows(events, nonpositive), /Invalid or duplicate session/);
  assert.throws(() => eventWindows([{ ...afterClose, actual: Number.MAX_VALUE, consensus: -Number.MAX_VALUE }], sessions), /finite numeric range/);
  const tiny = [{ ...sessions[0], close: Number.MIN_VALUE }, ...sessions.slice(1)];
  assert.throws(() => eventWindows(events, tiny), /finite numeric range/);
});
