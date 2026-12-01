// Offline, in-memory rules for the worked synthetic R16 examples only.
const text = value => typeof value === 'string' && value.trim().length > 0;

function episodeEvidence(observations) {
  const supported = new Set(observations.map(row => row.locator));
  return locators => Array.isArray(locators) && locators.length > 0 && locators.every(locator => supported.has(locator));
}

export function reviewInterview({ participants, notes, nextTest }) {
  const recruited = participants.filter(p => p.eligible === true && p.recruited === true);
  const excluded = participants.filter(p => p.eligible !== true).map(p => p.id);
  const observations = [];
  const interpretations = [];
  const open = [];
  for (const row of notes) {
    const person = recruited.find(p => p.id === row.participant);
    if (!person) continue;
    const allowed = row.medium === 'note' ? person.notes === true
      : row.medium === 'recording' && person.recording === true;
    if (!allowed || !text(row.locator)) {
      // Never copy refused content or its locator into the handoff.
      open.push({ participant: person.id, reason: allowed ? 'missing locator' : 'medium not permitted' });
      continue;
    }
    if (row.kind === 'episode') {
      if (!text(row.trigger) || !text(row.action)) {
        open.push({ participant: person.id, reason: 'missing trigger or action' });
        continue;
      }
      observations.push(row); // A participant account, not independent verification.
    } else if (row.kind === 'commitment' || row.kind === 'speculation') {
      interpretations.push(row);
    } else {
      open.push({ participant: person.id, reason: 'unknown account type' });
    }
  }
  const hasEvidence = episodeEvidence(observations);
  const followUp = hasEvidence(nextTest?.evidence) ? { ...nextTest, status: 'proposed' } : null;
  return { recruited: recruited.map(({ id, notes, recording }) => ({ id, notes: notes === true, recording: recording === true })),
    excluded, observations, interpretations, open, followUp };
}

export function reviewCoding({ excerpts, sheets }) {
  if (sheets.length !== 2 || !sheets.every(sheet => text(sheet.coder)) || sheets[0].coder === sheets[1].coder) {
    return { status: 'open', reason: 'two distinct synthetic coding sheets required', rows: [] };
  }
  const rows = excerpts.map(({ id }) => {
    const labels = sheets.map(sheet => Object.hasOwn(sheet.labels, id) ? sheet.labels[id] : null);
    const agreed = labels[0] === labels[1] && ['reported knowledge', 'speculation'].includes(labels[0]);
    return { id, labels, outcome: agreed ? labels[0] : 'open' };
  });
  return { status: rows.every(row => row.outcome !== 'open') ? 'synthetic agreement' : 'open', rows };
}

export function reviewGroup({ members, segments, feedback }) {
  if (!members.length || !members.every(member => member.recording === true)) {
    return { status: 'open', reason: 'group recording permission missing', original: [], working: [], decisions: [] };
  }
  const original = segments.map(({ id, speaker, state, text: words }) => state === 'heard' && text(words)
    ? { id, speaker, text: words } : { id, text: '[inaudible]', gap: true });
  const working = original.map(row => ({ ...row }));
  const decisions = feedback.map(entry => {
    const { segment, participant, replacement, decision, reason } = entry;
    const index = original.findIndex(row => row.id === segment);
    const source = original[index];
    const candidate = { segment, participant };
    if (!source || source.gap || source.speaker !== participant || !members.some(member => member.id === participant)) {
      return { ...candidate, outcome: 'open', reason: 'cannot attribute feedback to an audible passage by this speaker' };
    }
    if (!text(replacement) || !text(reason) || !['use', 'do not use'].includes(decision)
      || feedback.filter(row => row.segment === segment).length !== 1) {
      return { ...candidate, outcome: 'open', reason: 'correction or decision unresolved' };
    }
    if (decision === 'use') working[index] = { ...working[index], text: replacement };
    return { ...candidate, replacement, outcome: decision === 'use' ? 'used' : 'not used', reason };
  });
  return { status: original.some(row => row.gap) || decisions.some(row => row.outcome === 'open') ? 'open' : 'reviewed', original, working, decisions };
}

export function reviewSwitch({ timeline, possibleMotivations, questions }, { observations }) {
  const hasEvidence = episodeEvidence(observations);
  const reportedSequence = [];
  const openTimeline = [];
  for (const entry of timeline) {
    if (hasEvidence([entry.locator]) && Number.isSafeInteger(entry.order) && text(entry.event)) reportedSequence.push(entry);
    else openTimeline.push({ order: entry.order, reason: 'incomplete or unsupported chronology' });
  }
  const prioritized = [];
  const held = [];
  for (const entry of questions) {
    if (text(entry.question) && hasEvidence(entry.evidence)) prioritized.push(entry);
    else held.push({ question: entry.question, reason: 'no permitted episode support' });
  }
  return { reportedSequence: reportedSequence.sort((a, b) => a.order - b.order), openTimeline,
    hypotheses: possibleMotivations.map(({ role, hypothesis }) => ({ role, hypothesis, status: 'unverified' })), prioritized, held };
}

export function estimateSlots(value, unit) {
  const reject = reason => ({ status: 'not applicable', reason });
  if (!Number.isFinite(value) || !['m', 'cm'].includes(unit)) return reject('finite length with m or cm required');
  if (value < 0) return reject('length cannot be negative');
  const metres = unit === 'm' ? value : value / 100;
  if (metres > 10) return reject('length exceeds 10 m');
  return { status: 'estimate', metres, slots: Math.floor(metres * 4), assumptions: '25 cm equal-width slots; gaps and tolerances ignored' };
}
