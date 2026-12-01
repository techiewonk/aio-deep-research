// Pure checks for local synthetic planning records. No I/O or schedule mutations.
const DAY = 86_400_000;
const states = new Set(['complete', 'queued', 'in-progress', 'blocked']);
const text = value => typeof value === 'string' && value.trim().length > 0;
const day = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time / DAY : NaN;
};
const date = value => Number.isFinite(day(value));
const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function requireField(valid, field) {
  if (!valid) throw new TypeError(`Invalid ${field}`);
}

function interval(record) {
  return date(record?.start) && date(record?.end) && record.start < record.end;
}

function overlap(a, b) {
  const start = a.start > b.start ? a.start : b.start;
  const end = a.end < b.end ? a.end : b.end;
  return start < end ? { start, end } : null;
}

// Iterative two-pass DFS: finishing order, then components over reversed edges.
function cyclicComponents(edges) {
  const reverse = new Map([...edges.keys()].map(id => [id, []]));
  for (const [id, adjacent] of edges) for (const to of adjacent) reverse.get(to).push(id);
  const seen = new Set();
  const finished = [];
  for (const id of edges.keys()) {
    if (seen.has(id)) continue;
    const stack = [[id, 0]];
    seen.add(id);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const adjacent = edges.get(frame[0]);
      if (frame[1] === adjacent.length) {
        finished.push(stack.pop()[0]);
      } else {
        const to = adjacent[frame[1]++];
        if (!seen.has(to)) {
          stack.push([to, 0]);
          seen.add(to);
        }
      }
    }
  }
  seen.clear();
  const components = [];
  for (const id of finished.reverse()) {
    if (seen.has(id)) continue;
    const stack = [id];
    const members = [];
    seen.add(id);
    while (stack.length) {
      const member = stack.pop();
      members.push(member);
      for (const to of reverse.get(member)) {
        if (seen.has(to)) continue;
        stack.push(to);
        seen.add(to);
      }
    }
    if (members.length > 1 || edges.get(id).includes(id)) components.push(members.sort(byText));
  }
  return components.sort((a, b) => byText(a[0], b[0]));
}

export function inspectSchedule(input) {
  requireField(Array.isArray(input) && input.length > 0, 'schedule rows');
  const byId = new Map();
  const rows = [];
  for (const row of input) {
    requireField(text(row?.id) && !byId.has(row.id) && text(row.owner) && interval(row) &&
      states.has(row.state) && Array.isArray(row.needs) && [...row.needs].every(text) &&
      new Set(row.needs).size === row.needs.length, 'schedule row');
    const { id, owner, start, end, state, needs } = row;
    const copy = { id, owner, start, end, state, needs: [...needs] };
    rows.push(copy);
    byId.set(id, copy);
  }
  const findings = [];
  const edges = new Map();
  for (const row of rows) {
    edges.set(row.id, []);
    for (const id of row.needs) {
      const prerequisite = byId.get(id);
      if (!prerequisite) {
        findings.push({ kind: 'missing-prerequisite', item: row.id, prerequisite: id });
        continue;
      }
      edges.get(row.id).push(id);
      if (row.start < prerequisite.end) {
        findings.push({ kind: 'inverted-prerequisite-date', item: row.id, prerequisite: id,
          start: row.start, prerequisiteEnd: prerequisite.end, overlap: overlap(row, prerequisite) });
      }
    }
  }
  for (const ids of cyclicComponents(edges)) findings.push({ kind: 'cycle', ids });
  return { status: findings.length ? 'held' : 'consistent', rows, findings,
    readyRows: findings.length ? [] : rows };
}

export function reviewPortfolio({ asOf, initiatives }) {
  requireField(date(asOf) && Array.isArray(initiatives), 'portfolio snapshot');
  const initiativeIds = new Set();
  const blockers = [];
  const bookings = new Map();
  const rollups = [];
  const asOfDay = day(asOf);
  for (const initiative of initiatives) {
    requireField(text(initiative?.id) && !initiativeIds.has(initiative.id) && text(initiative.revision) &&
      text(initiative.escalationOwner) && Number.isSafeInteger(initiative.wipLimit) && initiative.wipLimit >= 0 &&
      Array.isArray(initiative.items), 'initiative');
    const { id, revision, escalationOwner, wipLimit, items } = initiative;
    initiativeIds.add(id);
    const itemIds = new Set();
    const reviewed = [];
    const notReviewed = [];
    const undated = [];
    let complete = 0;
    let inFlight = 0;
    for (const item of items) {
      requireField(text(item?.id) && !itemIds.has(item.id) && text(item.owner) &&
        (item.due === null || date(item.due)) && (item.checkpoint === null || text(item.checkpoint)), 'item');
      itemIds.add(item.id);
      if (item.due === null) undated.push(item.id);
      if (item.checkpoint === null) {
        requireField(text(item.followUp?.owner) && date(item.followUp.date), 'pending follow-up');
        notReviewed.push({ id: item.id, owner: item.owner, due: item.due,
          followUp: { owner: item.followUp.owner, date: item.followUp.date } });
      } else {
        requireField(states.has(item.state), 'observed state');
        reviewed.push({ id: item.id, owner: item.owner, due: item.due, checkpoint: item.checkpoint, state: item.state });
        if (item.state === 'complete') complete++;
        if (item.state === 'in-progress' || item.state === 'blocked') inFlight++;
        if (item.state === 'blocked') {
          const b = item.blocker;
          requireField(text(b?.id) && text(b.owner) && (b.since === null || (date(b.since) && b.since <= asOf)), 'blocker');
          blockers.push({ initiative: id, item: item.id, blocker: b.id, riskOwner: b.owner,
            since: b.since, ageDays: b.since === null ? null : asOfDay - day(b.since) });
        }
      }
      if (item.booking != null) {
        const { reviewer, start, end } = item.booking;
        requireField(text(reviewer) && interval(item.booking), 'reviewer booking');
        if (!bookings.has(reviewer)) bookings.set(reviewer, []);
        bookings.get(reviewer).push({ initiative: id, item: item.id, escalationOwner, start, end });
      }
    }
    const total = items.length;
    rollups.push({ id, revision, reviewed, notReviewed, undated,
      progress: { complete, total, ratio: total ? complete / total : null },
      wip: { observed: inFlight, limit: wipLimit, unknown: notReviewed.length,
        status: inFlight > wipLimit ? 'breached' : notReviewed.length ? 'unknown' : 'within-limit' } });
  }
  blockers.sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1) ||
    byText(a.initiative, b.initiative) || byText(a.item, b.item));
  const conflicts = [];
  for (const [reviewer, group] of bookings) {
    group.sort((a, b) => byText(a.start, b.start));
    for (let i = 0; i < group.length; i++) {
      const a = group[i];
      for (let j = i + 1; j < group.length && group[j].start < a.end; j++) {
        const b = group[j];
        if (a.initiative !== b.initiative) {
          conflicts.push({ reviewer, overlap: overlap(a, b), commitments: [a, b] });
        }
      }
    }
  }
  return { asOf, initiatives: rollups, blockers, conflicts };
}
