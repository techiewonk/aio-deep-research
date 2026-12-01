import { digest, surveyReceipt } from './check-offline-data-comparability-receipts.mjs';
export { verifySampleTable as verifySurveyExport } from './check-survey-handoff-and-keyed-materialization.mjs';

const text = value => typeof value === 'string' && value.trim() !== '';
const unique = values => new Set(values).size === values.length;

// Teaching export: all questionnaire columns are explicitly mapped rather than inferred.
export function reconstructChoices(cards, tasks) {
  const columns = tasks.flatMap(t => [t.finishedColumn, ...t.profiles.map(p => p.column)]);
  if (!tasks.length || !unique(tasks.map(t => t.id)) || !columns.every(text) || !unique(columns) ||
      tasks.some(t => !text(t.id) || t.profiles.length !== 2 || !t.profiles.every(p => text(p.id)) ||
        !unique(t.profiles.map(p => p.id))) || !unique(cards.map(r => r.respondent)) ||
      cards.some(r => !text(r.respondent) || columns.some(c => !Object.hasOwn(r.answers, c)))) {
    throw new Error('Expected unique respondent/task/profile keys and explicitly mapped columns');
  }
  return cards.flatMap(({ respondent, answers }) => tasks.map(({ id: task, finishedColumn, profiles }) => {
    const finished = answers[finishedColumn];
    const rows = profiles.map(({ id: profile, column }) => ({ respondent, task, profile, column, selected: answers[column] }));
    let reason = null;
    if (![true, false].includes(finished) || rows.some(r => ![true, false, null].includes(r.selected))) {
      reason = 'invalid-response-code';
    } else if (finished && (rows.some(r => r.selected === null) || rows.filter(r => r.selected).length !== 1)) {
      reason = 'complete-task-requires-one-selection';
    }
    const disposition = reason ? 'invalid' : finished ? 'valid' : 'incomplete';
    return { respondent, task, disposition, reason, rows, choice: disposition === 'valid' ?
      rows.find(r => r.selected).profile : null };
  }));
}

// Evaluate only the declared missing-sentinel versus retained-category distinction.
export function operationalization({ field, value, sections }) {
  const matching = sections.filter(s => s.field === field && s.value === value);
  if (!text(field) || !Number.isSafeInteger(value) || !matching.length ||
      !matching.every(s => text(s.revision) && text(s.locator) && ['missing', 'category'].includes(s.meaning)) ||
      !unique(matching.map(s => JSON.stringify([s.revision, s.locator])))) {
    throw new Error('Expected pinned field and codebook sections');
  }
  const pins = matching.map(({ revision, locator, meaning }) => ({ revision, locator, meaning }));
  const meanings = new Set(pins.map(p => p.meaning));
  const status = meanings.size > 1 ? 'blocked-conflicting-meaning' : pins[0].meaning;
  return { field, value, pins, status, derived: status === 'category' ? { value } : null };
}

export function surveyExport(rawBytes, decisions, definition, ratings) {
  if (!text(definition?.revision) || !Array.isArray(definition.prompts) ||
      definition.prompts.length !== 3 || !definition.prompts.every(text)) throw new Error('Expected pinned instrument prompts');
  const base = surveyReceipt(rawBytes, decisions, definition);
  const retained = JSON.parse(base.cleanedBytes);
  const raw = JSON.parse(rawBytes);
  const participants = new Set(retained.map(row => row.id));
  if (!unique(ratings.map(row => row.id)) || ratings.some(row => !participants.has(row.id) ||
      ![row.first, row.second].every(rating => rating === null || (Number.isInteger(rating) && rating >= 1 && rating <= 5)))) {
    throw new Error('Expected unique retained rating pairs on the 1–5 scale');
  }
  const flags = raw.flatMap(({ id, A, B, C, attention }) => {
    const reasons = [...(attention === 'flag' ? ['attention'] : []),
      ...(Number.isInteger(A) && A === B && B === C ? ['straight-line'] : [])];
    return reasons.length ? [{ id, reasons }] : [];
  });
  const scored = retained.filter(row => row.score !== null);
  const complete = ratings.filter(row => row.first !== null && row.second !== null);
  const instrumentDigest = digest(JSON.stringify(definition));
  const inputDigest = digest(JSON.stringify({ instrumentDigest, cleanedSha256: base.cleanedSha256, ratings, flags, decisions }));
  const table = { instrumentDigest, inputDigest, presented: raw.length, scored: scored.length,
    excluded: raw.length - scored.length, reliabilityN: base.reliability.ids.length,
    scoreSum: scored.reduce((sum, row) => sum + row.score, 0) };
  return { ...base, flags, eligibility: { scored: scored.map(row => row.id),
    belowMinimum: retained.filter(row => row.score === null).map(row => row.id), excluded: decisions.map(d => d.id) },
    agreement: { eligible: ratings.length, complete: complete.map(row => row.id),
      exact: complete.filter(row => row.first === row.second).length }, table };
}

// This teaching check supports same-context reconciliation only, not currency conversion or rebasing.
export function compareFilingFacts(left, right) {
  const fields = ['issuer', 'period', 'currency', 'unit', 'tag', 'scope'];
  if ([left, right].some(f => ![...fields, 'accession', 'locator'].every(k => text(f[k])) ||
      !Number.isFinite(f.value) || !['consolidated', 'segment'].includes(f.scope) ||
      (f.scope === 'segment' && !text(f.segment)))) throw new Error('Expected two pinned filing facts');
  const mismatches = [...fields, 'segment'].filter(k => left[k] !== right[k]);
  return { sources: [{ ...left }, { ...right }], mismatches,
    difference: mismatches.length ? null : right.value - left.value };
}

export function orientationReceipt(orderings) {
  if (!Array.isArray(orderings) || orderings.length !== 2 ||
      orderings.some(o => !Array.isArray(o) || o.length < 2 || !o.every(text) || !unique(o)) ||
      orderings[0].length !== orderings[1].length ||
      !orderings[1].every((label, i) => label === orderings[0][orderings[0].length - 1 - i])) {
    throw new Error('Expected a teaching order and its complete reversal');
  }
  return { orderings: orderings.map(o => [...o]), directionSensitive: true,
    independentTimingAnchor: null, measuredChronology: null };
}
