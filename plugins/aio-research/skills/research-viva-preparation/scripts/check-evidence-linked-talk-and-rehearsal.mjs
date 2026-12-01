// Offline record checks. No file reads, render, inference from prose, or delivery actions.
const requireRecord = (condition, message) => { if (!condition) throw new TypeError(message); };
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 500 && value === value.trim();
const rows = (value, max) => Array.isArray(value) && value.length > 0 && value.length <= max;
const seconds = value => Number.isSafeInteger(value) && value > 0 && value <= 3600;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const ref = value => text(value?.id) && text(value.revision) && text(value.locator);
const identity = value => [value.id, value.revision, value.locator];
const matches = (a, b) => ref(a) && ref(b) && identity(a).every((part, i) => part === identity(b)[i]);
function index(list, max) {
  requireRecord(rows(list, max), 'Expected bounded source rows.');
  const byId = new Map();
  for (const row of list) {
    requireRecord(ref(row) && !byId.has(row.id), 'Missing or duplicate source identity.');
    byId.set(row.id, row);
  }
  return byId;
}

// The speaking ledger supplies prewritten audience-specific lines, not evidence inferred from prose.
export function checkScript({ ledger, audience, beats, limitSeconds, wordsPerMinute, safeArea }) {
  const sources = index(ledger, 64);
  requireRecord(text(audience) && rows(beats, 64) && seconds(limitSeconds) && Number.isSafeInteger(wordsPerMinute) &&
    wordsPerMinute >= 60 && wordsPerMinute <= 300 && Number.isSafeInteger(safeArea) && safeArea > 0 && safeArea <= 120,
  'Expected audience, bounded beats, speaking rate, time and title character budget.');
  const findings = [], voice = [], screen = [];
  let elapsed = 0;
  for (const [i, beat] of beats.entries()) {
    requireRecord(seconds(beat?.seconds) && ref(beat.source) && text(beat.voice) && text(beat.screen), 'Invalid storyboard beat.');
    const start = elapsed;
    elapsed += beat.seconds;
    const source = sources.get(beat.source.id);
    const approved = matches(beat.source, source) && source.measured === true && source.audience === audience &&
      text(source.interval) && text(source.caveat) && text(source.line) &&
      source.line.includes(source.interval) && source.line.includes(source.caveat) && beat.voice === source.line;
    if (!approved) findings.push({ beat: i, code: 'spoken-claim-not-in-current-ledger' });
    else voice.push({ start, end: elapsed, text: beat.voice, source: identity(source), caveat: source.caveat });
    screen.push({ start, end: elapsed, text: beat.screen });
    if ([...beat.screen].length > safeArea) findings.push({ beat: i, code: 'declared-title-budget-exceeded' });
    if (beat.voice.split(/\s+/u).length * 60 > beat.seconds * wordsPerMinute) findings.push({ beat: i, code: 'estimated-voice-overrun' });
  }
  if (elapsed > limitSeconds) findings.push({ code: 'time-budget-exceeded', actualSeconds: elapsed, limitSeconds });
  return { status: findings.length ? 'hold' : 'declared-script-reconciled', elapsed, voice, screen, findings,
    scope: 'Ledger agreement and estimated timing only; no scientific or visual verification.' };
}

export function reviewDeck({ source, exported, expectedFigures, budgetSeconds, pdfSha256, render }) {
  index(source, 64);
  const figures = index(expectedFigures, 64);
  requireRecord(rows(exported, 64) && seconds(budgetSeconds) && digest(pdfSha256), 'Invalid deck manifest.');
  const byId = index(exported, 64);
  const findings = [];
  if (source.length !== exported.length || source.some((row, i) => row.id !== exported[i]?.id)) {
    findings.push({ code: 'declared-slide-order-mismatch' });
  }
  let mainSeconds = 0;
  for (const row of source) {
    requireRecord(['main', 'appendix'].includes(row.section) && seconds(row.budgetSeconds), 'Invalid slide budget.');
    const actual = byId.get(row.id);
    const add = code => findings.push({ id: row.id, code });
    if (!actual) { add('slide-missing'); continue; }
    if (!matches(actual, row)) add('stale-slide-source');
    if (!matches(actual.notes, row)) add('stale-notes');
    requireRecord(seconds(actual.notes?.seconds), 'Expected declared note timing.');
    if (row.section === 'main') {
      mainSeconds += actual.notes.seconds;
      if (actual.notes.seconds > row.budgetSeconds) add('notes-over-budget');
    }
    if (row.figureId != null) {
      const current = figures.get(row.figureId);
      if (!current || !matches(actual.figure, current)) add('figure-revision-or-locator-mismatch');
    }
  }
  if (mainSeconds > budgetSeconds) findings.push({ code: 'main-talk-over-budget' });
  // A declared observation can add a hold, but can never clear or verify the render.
  if (render?.pdfSha256 === pdfSha256 && rows(render.findings, 64)) {
    for (const row of render.findings) {
      requireRecord(byId.has(row?.id) && ['caption-clipped', 'title-clipped', 'figure-missing', 'collision'].includes(row.code),
        'Invalid reported rendering issue.');
      findings.push({ id: row.id, code: `reported-${row.code}` });
    }
  }
  findings.push({ code: 'independent-render-review-required' });
  return { status: 'held', mainSeconds, findings };
}

// Preserve recorded times and feedback; neither is generated by this function.
export function recordRehearsal({ opening, answers, inferredInterests }) {
  requireRecord(ref(opening?.passage) && seconds(opening.observedSeconds) && seconds(opening.limitSeconds) && text(opening.observationRef) &&
    rows(answers, 32) && rows(inferredInterests, 32) && inferredInterests.every(text), 'Invalid rehearsal record.');
  index(answers.map(answer => answer?.passage), 32);
  const retest = [], log = [];
  for (const answer of answers) {
    requireRecord(text(answer.quote) && seconds(answer.observedSeconds) && text(answer.observationRef) && text(answer.feedback) &&
      ['overclaim', 'no-issue-recorded'].includes(answer.finding), 'Invalid answer observation.');
    const passage = identity(answer.passage);
    log.push({ passage, observedSeconds: answer.observedSeconds, observationRef: answer.observationRef, feedback: answer.feedback });
    if (answer.finding === 'overclaim') retest.push({ passage, quote: answer.quote, feedback: answer.feedback, status: 'pending' });
  }
  return {
    opening: { passage: identity(opening.passage), observedSeconds: opening.observedSeconds, limitSeconds: opening.limitSeconds,
      observationRef: opening.observationRef, overBudget: opening.observedSeconds > opening.limitSeconds },
    log, retest, interests: inferredInterests.map(prompt => ({ prompt, status: 'speculative' })),
    scope: 'Supplied observations and feedback only; no independent rehearsal or examiner assessment.'
  };
}
