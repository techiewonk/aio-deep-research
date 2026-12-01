import { unique } from './toy-round-trip-comparison-helpers.mjs';

export function eventReceipt(before, after, clock) {
  const rowValid = row => typeof row?.id === 'string' && row.id.length > 0 && Number.isFinite(row.time);
  const eventsValid = rows => Array.isArray(rows) && rows.every(rowValid) && unique(rows.map(r => r.id)).length === rows.length;
  const schema = eventsValid(before) && eventsValid(after) ? 'pass' : 'fail';
  const clockValid = Boolean(clock?.revision) && Number.isFinite(clock?.offset) && Number.isFinite(clock?.tolerance) && clock.tolerance >= 0 &&
    Number.isFinite(clock?.control?.before) && Number.isFinite(clock?.control?.after);
  const clockError = clockValid ? Math.abs(clock.control.after - (clock.control.before + clock.offset)) : undefined;
  const clockStatus = !clockValid ? 'unassessed' : clockError <= clock.tolerance ? 'pass' : 'fail';
  const receipt = { schema, clock: clockStatus, clockRecord: clock, clockError, roundTrip: 'unassessed' };
  if (schema !== 'pass' || clockStatus !== 'pass') return receipt;
  const actual = new Map(after.map(r => [r.id, r.time]));
  const original = new Set(before.map(r => r.id));
  const lost = before.filter(r => !actual.has(r.id)).map(r => r.id);
  const moved = before.filter(r => actual.has(r.id) && !(Math.abs(actual.get(r.id) - (r.time + clock.offset)) <= clock.tolerance)).map(r => r.id);
  const unexpected = after.filter(r => !original.has(r.id)).map(r => r.id);
  return { ...receipt, roundTrip: lost.length || moved.length || unexpected.length ? 'fail' : 'pass', lost, moved, unexpected };
}
