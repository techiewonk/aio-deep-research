const freezeRows = rows => Object.freeze(rows.map(Object.freeze));

export const sessions = freezeRows([
  ['03', '20', 100], ['04', '20', 110], ['05', '20', 99], ['06', '20', 99],
  ['07', '17', 120], ['10', '20', 100], ['11', '20', 125], ['12', '20', 100],
].map(([day, hour, close]) => ({
  session: `2024-06-${day}`, closeAt: `2024-06-${day}T${hour}:00:00Z`,
  basis: 'fixture credits per share, adjusted', close,
})));

export const events = freezeRows([
  ['A', '04T14', 12, 10, 0.07], ['B', '05T19', 7, 10, 0.05],
  ['C', '06T14', 8, null, 0.04], ['D', '07T18', 15, 11, 0.09],
  ['E', '11T14', 10, 10, null], ['F', '12T14', 4, 0, 0],
].map(([id, time, actual, consensus, suppliedOptionsImpliedMove]) => ({
  id, announcedAt: `2024-06-${time}:00:00Z`, actual, consensus, suppliedOptionsImpliedMove,
})));

function utcSecond(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) {
    throw new Error('Expected a UTC timestamp with second precision');
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== `${value.slice(0, -1)}.000Z`) {
    throw new Error('Invalid UTC timestamp');
  }
  return ms;
}

// For a single series, use the first strictly later close and its preceding close.
export function eventWindows(eventRows, calendar) {
  if (!Array.isArray(eventRows) || !Array.isArray(calendar) || calendar.length < 2) {
    throw new Error('Expected event rows and at least two session rows');
  }
  const sessionIds = new Set();
  const closeTimes = [];
  for (const row of calendar) {
    if (!row || typeof row.session !== 'string' || !row.session.trim() || sessionIds.has(row.session) ||
        typeof row.basis !== 'string' || !row.basis.trim() ||
        (row.close !== null && (!Number.isFinite(row.close) || row.close <= 0))) {
      throw new Error('Invalid or duplicate session row');
    }
    const time = utcSecond(row.closeAt);
    if (closeTimes.length && time <= closeTimes.at(-1)) throw new Error('Calendar must be strictly ordered');
    sessionIds.add(row.session);
    closeTimes.push(time);
  }

  const eventIds = new Set();
  return Array.from(eventRows, row => {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || eventIds.has(row.id)) {
      throw new Error('Invalid or duplicate event identifier');
    }
    const { id, announcedAt, actual, consensus, suppliedOptionsImpliedMove } = row;
    eventIds.add(id);
    if (!Number.isFinite(actual) || (consensus !== null && !Number.isFinite(consensus)) ||
        (suppliedOptionsImpliedMove !== null &&
          (!Number.isFinite(suppliedOptionsImpliedMove) || suppliedOptionsImpliedMove < 0))) {
      throw new Error('Invalid event measurement');
    }
    const time = utcSecond(announcedAt);
    const end = closeTimes.findIndex(close => close > time);
    if (end < 1) throw new Error('Calendar does not bound the event window');
    const [before, after] = [calendar[end - 1], calendar[end]];
    const returnIssue = before.basis !== after.basis ? 'unlike-basis' :
      before.close === null || after.close === null ? 'missing-close' : null;
    const surprise = consensus === null ? null : actual - consensus;
    const realizedReturn = returnIssue === null ? (after.close - before.close) / before.close : null;
    if ((surprise !== null && !Number.isFinite(surprise)) ||
        (realizedReturn !== null && !Number.isFinite(realizedReturn))) {
      throw new Error('Event calculation exceeds the finite numeric range');
    }
    return {
      id, baselineSession: before.session, eventSession: after.session,
      surprise, realizedReturn, suppliedOptionsImpliedMove, returnIssue,
    };
  });
}
