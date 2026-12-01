import { enrichNote, notePreview } from './check-study-flow-bias-and-note-preview-appraisal.mjs';
import { locate, teachingBrief } from './check-paper-profiles-coverage-and-teaching-brief.mjs';

// Local training rubrics, not validated instruments. Judgments are supplied, not inferred.
const profiles = {
  'prognosis-training-v1': ['selection', 'predictors', 'outcome', 'flow-and-timing', 'analysis'],
  'prediction-training-v1': ['participants', 'predictors', 'outcome', 'analysis'],
};

export function appraisalProfile({ source, revision, profile, judgments }) {
  if (!Object.hasOwn(profiles, profile) || !Object.hasOwn(source, revision)) throw new Error('Unknown profile or revision');
  const domains = profiles[profile];
  if (Object.keys(judgments).some(domain => !domains.includes(domain))) throw new Error('Unknown domain');
  const rows = domains.map(domain => {
    if (!Object.hasOwn(judgments, domain)) return { domain, judgment: 'unclear', reason: 'No coded judgment supplied.' };
    const { judgment, reason, passage } = judgments[domain];
    if (!['clear', 'unclear', 'critical'].includes(judgment) || typeof reason !== 'string' || !reason.trim() ||
        passage?.revision !== revision) throw new Error('Invalid domain judgment or revision');
    return { domain, judgment, reason, locator: locate(source, revision, passage) };
  });
  const limitations = rows.filter(row => row.judgment !== 'clear');
  const overall = limitations.some(row => row.judgment === 'critical') ? 'blocked'
    : limitations.length ? 'uncertain' : 'no-coded-concern';
  return { profile, revision, rows, overall, rationale: limitations.length
    ? limitations.map(({ domain, reason }) => `${domain}: ${reason}`).join(' ')
    : 'All domains are clear in the supplied coding; no independent conclusion.' };
}

// Preview one explicitly selected note using metadata from a caller-held mock store.
// No path traversal, filesystem lookup, Markdown parser or automatic selection.
const notePath = /^notes\/[a-z0-9-]+\.md$/u;
export function previewPriorityNotes({ notes, priority, saved, source, proposal }) {
  const targets = priority.filter(row => row.priority === 'high' && row.incomplete === true);
  if (targets.length !== 1) throw new Error('Expected one high-priority incomplete note');
  const target = targets[0];
  const matches = notes.filter(note => note.id === target.id);
  if (matches.length !== 1) throw new Error('Ambiguous priority note');
  const original = matches[0];
  const atPath = saved.filter(entry => entry.path === original.path);
  if (!notePath.test(original.path) || atPath.length !== 1 || atPath[0].id !== original.id ||
      atPath[0].revision !== original.revision || atPath[0].body !== original.body) throw new Error('Unverified saved note');
  const review = enrichNote(original.body, source, original.revision, ['abstract'], proposal);
  return { scope: 'abstract-only', fullText: 'unavailable',
    notes: notes.map(note => note === original ? { ...note, body: review.preview } : note),
    priority: priority.map(row => row === target ? { ...row, link: original.path } : row),
    changes: review.changes, skips: review.skips };
}

export function versionedNotePreview({ requestedRevision, suppliedRevision, ...input }) {
  if (!requestedRevision || !suppliedRevision) throw new Error('Both source revisions must be explicit');
  const preview = notePreview({ ...input, noSave: true });
  const holds = [...preview.holds];
  if (requestedRevision !== suppliedRevision) holds.push('Alternate source revision supplied');
  if (input.receipt?.revision !== suppliedRevision) holds.push('Unmatched receipt revision');
  return { ...preview, holds, ready: holds.length === 0, requestedRevision, suppliedRevision };
}

export function englishTeachingBrief({ source, revision, rebuttalRevision, statements, derivation, experimentMap, proposedChecks }) {
  if (!rebuttalRevision || rebuttalRevision === revision ||
      !statements.some(row => row.kind === 'external' && row.passage?.revision === rebuttalRevision) ||
      statements.some(row => row.kind === 'external' && row.passage?.revision !== rebuttalRevision)) {
    throw new Error('Expected a located rebuttal at its explicit revision');
  }
  const brief = teachingBrief(source, revision, statements, derivation, experimentMap, proposedChecks);
  return { ...brief, language: 'en', rebuttalRevision,
    claims: brief.claims.map(row => ({ ...row, tag: row.kind })),
    workedExample: { ...brief.workedExample, tag: 'inference' },
    proposedChecks: brief.proposedChecks.map(({ text }) => ({ text, tag: 'conjecture', status: 'not-performed' })) };
}
