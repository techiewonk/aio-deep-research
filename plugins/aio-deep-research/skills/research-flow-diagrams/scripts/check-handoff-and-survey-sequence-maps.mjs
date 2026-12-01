const bounded = (value, max) => Array.isArray(value) && value.length > 0 && value.length <= max;
const label = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9 -]{0,59}$/.test(value);
const owner = value => value === null || label(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// All ticks are synthetic integer minutes on one clock, not wall-clock timestamps.
export function mapHandoffs(log) {
  if (log?.schemaVersion !== 1 || !bounded(log.cases, 24)) throw new Error('Expected a version 1 handoff log');
  const ids = new Set();
  const lanes = [];
  const flags = [];
  const waits = [];
  for (const item of log.cases) {
    if (!record(item) || !label(item.id) || ids.has(item.id) || !bounded(item.events, 120)) {
      throw new Error('Invalid or duplicate handoff case');
    }
    ids.add(item.id);
    const totals = { active: 0, wait: 0, rework: 0 };
    const spans = [];
    let state = 'new';
    let laneOwner;
    let stage;
    let last;
    for (const [index, event] of item.events.entries()) {
      const fail = () => { throw new Error(`Impossible or invalid event at ${item.id} #${index + 1}`); };
      if (!record(event) || !Number.isSafeInteger(event.minute) || event.minute < 0 || event.minute < last) fail();
      const { type, minute } = event;
      let next;
      if (state === 'new' && type === 'start' && label(event.stage) && owner(event.owner)) next = 'active';
      if ((state === 'active' || state === 'rework') && type === 'handoff' && label(event.stage) && owner(event.owner)) next = 'wait';
      if (state === 'wait' && type === 'receive') next = 'active';
      if (state === 'active' && type === 'rework') next = 'rework';
      if (state === 'rework' && type === 'resume') next = 'active';
      if ((state === 'active' || state === 'rework') && type === 'finish') next = 'done';
      if (!next) fail();
      if (state !== 'new') {
        const duration = minute - last;
        totals[state] += duration;
        const span = { kind: state, stage, owner: laneOwner, from: last, to: minute, duration };
        spans.push(span);
        if (state === 'wait') waits.push({ caseId: item.id, ...span });
      }
      if (type === 'start' || type === 'handoff') {
        ({ owner: laneOwner, stage } = event);
        if (laneOwner === null) flags.push({ kind: 'unknown-owner', caseId: item.id, stage, minute });
      }
      state = next;
      last = minute;
    }
    if (state !== 'done') throw new Error(`Unfinished handoff case ${item.id}`);
    lanes.push({ caseId: item.id, totals, spans });
  }
  // Stable sort preserves frozen case and event order for tied waits.
  return { lanes, flags, rankedWaits: waits.sort((a, b) => b.duration - a.duration) };
}

const messageTypes = new Map([
  ['ask-consent', ['coordinator', 'participant', 'consent session', 'participant-facing']],
  ['give-consent', ['participant', 'coordinator', 'consent session', 'participant-facing']],
  ['clarify', ['coordinator', 'participant', 'consent session', 'participant-facing']],
  ['prompt', ['coordinator', 'participant', 'survey session', 'participant-facing']],
  ['response', ['participant', 'coordinator', 'survey session', 'participant-facing']],
  ['transfer', ['coordinator', 'recorder', 'data entry', 'internal']],
  ['record', ['recorder', 'record store', 'data entry', 'internal']],
]);

export function mapSurvey(trace) {
  if (trace?.schemaVersion !== 1 || !bounded(trace.messages, 7)) throw new Error('Expected a version 1 mock survey trace');
  const order = ['ask-consent', 'give-consent', 'prompt', 'response', 'transfer', 'record'];
  const flags = [];
  const participantImpacts = [];
  let position = 0;
  let clarified = false;
  const rows = trace.messages.map((message, index) => {
    if (!record(message)) throw new Error(`Invalid mock message #${index + 1}`);
    const { type, certainty } = message;
    if (type === 'record' || type === 'response') {
      if (position < 2) throw new Error('Response before consent');
    }
    const spec = messageTypes.get(type);
    if (!spec || !['known', 'uncertain'].includes(certainty)) throw new Error(`Invalid mock message #${index + 1}`);
    if (type === 'clarify' && position === 2 && !clarified) clarified = true;
    else if (type === order[position]) position++;
    else throw new Error(`Out-of-order mock message #${index + 1}`);
    if (type !== 'clarify' && type !== 'transfer' && certainty !== 'known') {
      throw new Error(`Required mock message is uncertain at #${index + 1}`);
    }
    const [from, to, lane, visibility] = spec;
    const step = index + 1;
    let transferOwner = from;
    if (type === 'transfer') {
      const { impact } = message;
      transferOwner = message.owner;
      if (!owner(transferOwner) || !['none noted', 'possible follow-up delay', 'unknown'].includes(impact)) {
        throw new Error('Transfer needs explicit owner (or null) and mock participant impact');
      }
      if (transferOwner === null) flags.push({ kind: 'unknown-owner', step });
      participantImpacts.push({ step, impact });
    }
    return { step, type, from, to, lane, visibility, owner: transferOwner, certainty };
  });
  if (position !== order.length) throw new Error('Incomplete mock survey trace');
  return { rows, flags, participantImpacts };
}

// Check an edited sequence map against the frozen trace instead of accepting a
// plausible subset. In particular, an optional step in the schema is mandatory
// in the map if the source actually contains it.
export function checkSurveyRows(trace, submitted) {
  const { rows } = mapSurvey(trace);
  if (!Array.isArray(submitted) || submitted.length !== rows.length || rows.some((row, index) => {
    const candidate = submitted[index];
    return !record(candidate) || Object.keys(candidate).length !== Object.keys(row).length ||
      Object.entries(row).some(([key, value]) => !Object.hasOwn(candidate, key) || candidate[key] !== value);
  })) throw new Error('Sequence map differs from the frozen mock trace');
  return true;
}
