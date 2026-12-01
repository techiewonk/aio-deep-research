import { createHash } from 'node:crypto';
import { readNote, refreshNote, renderNote } from './check-reading-note-and-transcript-attribution.mjs';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const id = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
const list = (value, max = 128) => Array.isArray(value) && value.length <= max;
const text = (value, max = 256) => typeof value === 'string' && value.length <= max && value.trim().length > 0;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Backlinks are an explicit inventory, not parsed or rewritten researcher prose.
export function refreshBibliography(entries, heldNotes = []) {
  check(list(entries) && list(heldNotes), 'invalid bibliography or held notes');
  const held = new Map();
  for (const markdown of heldNotes) {
    const { citationKey, noteId } = readNote(markdown);
    check(!held.has(citationKey), 'duplicate held citation key');
    held.set(citationKey, { noteId, markdown });
  }
  const byKey = new Map();
  for (const entry of entries) {
    check(id(entry?.citationKey) && !byKey.has(entry.citationKey) && list(entry.backlinks, 32) &&
      entry.backlinks.every(id) && new Set(entry.backlinks).size === entry.backlinks.length &&
      (entry.status === 'current' || entry.status === 'superseded'), 'invalid bibliography entry');
    byKey.set(entry.citationKey, entry);
  }
  const notes = [];
  const destinations = new Map();
  const noteIds = new Set();
  for (const [citationKey, entry] of byKey) {
    const prior = held.get(citationKey);
    if (entry.status === 'superseded' && !prior) continue;
    const markdown = prior?.markdown ?? renderNote({
      citationKey, noteId: entry.noteId, itemKey: entry.itemKey, pdfSha256: entry.pdfSha256, annotations: [], manual: ''
    });
    const noteId = prior?.noteId ?? entry.noteId;
    check(!noteIds.has(noteId), 'duplicate note destination');
    noteIds.add(noteId);
    destinations.set(citationKey, noteId);
    notes.push({ noteId, status: entry.status, markdown });
  }
  const backlinks = entries.flatMap(entry => entry.backlinks.map(citationKey => ({
    from: destinations.get(entry.citationKey) ?? null, citationKey, to: destinations.get(citationKey) ?? null,
    status: byKey.get(citationKey)?.status === 'superseded' ? 'superseded-destination' :
      destinations.has(citationKey) ? 'resolved' : 'dangling'
  })));
  return { notes, backlinks };
}

export function reconcileReadingExports(exports) {
  check(list(exports, 16) && exports.length > 0, 'invalid export set');
  const snapshots = new Set();
  const notes = new Map();
  for (const snapshot of exports) {
    check(id(snapshot?.id) && !snapshots.has(snapshot.id) && id(snapshot.revision) && list(snapshot.rows), 'invalid or duplicate export');
    snapshots.add(snapshot.id);
    const rowIds = new Set();
    for (const row of snapshot.rows) {
      check(id(row?.rowId) && !rowIds.has(row.rowId) && id(row.noteId) && text(row.locator) &&
        (row.sourceId == null || id(row.sourceId)), 'invalid or duplicate export row');
      rowIds.add(row.rowId);
      if (!notes.has(row.noteId)) notes.set(row.noteId, []);
      notes.get(row.noteId).push({ exportId: snapshot.id, revision: snapshot.revision, rowId: row.rowId,
        locator: row.locator, sourceId: row.sourceId ?? null, status: row.sourceId == null ? 'unresolved-source' : 'source-recorded' });
    }
  }
  return [...notes].map(([noteId, observations]) => ({ noteId, observations }));
}

// The caller has already normalized export rows and supplied screening decisions.
// A coverage match is only about IDs, not completeness of each extraction's fields.
export function checkStudyCoverage(reports, rows) {
  check(list(reports) && list(rows), 'invalid screening or extraction rows');
  const reportIds = new Set();
  const expected = new Set();
  for (const report of reports) {
    check(id(report?.reportId) && !reportIds.has(report.reportId) &&
      ((report.decision === 'include' && id(report.studyId)) || report.decision === 'exclude'), 'invalid screening decision');
    reportIds.add(report.reportId);
    if (report.decision === 'include') expected.add(report.studyId);
  }
  const extracted = new Set();
  const duplicates = new Set();
  for (const row of rows) {
    check(id(row?.studyId), 'extraction row requires a study ID');
    if (extracted.has(row.studyId)) duplicates.add(row.studyId);
    extracted.add(row.studyId);
  }
  const missing = [...expected].filter(studyId => !extracted.has(studyId));
  const unexpected = [...extracted].filter(studyId => !expected.has(studyId));
  return { expected: [...expected], missing, unexpected, duplicates: [...duplicates],
    coverage: missing.length || unexpected.length || duplicates.size ? 'blocked' : 'ids-matched' };
}

// Update a single already-held annotation against the same document pin.
export function applyAnnotationSuccessor(markdown, { itemKey, pdfSha256, annotation, revision, previousRevision, tags } = {}) {
  const note = readNote(markdown);
  const old = note.annotations.find(row => row.id === annotation?.key);
  check(old && id(previousRevision) && old.revision === previousRevision && id(revision) && revision !== previousRevision,
    'successor does not name the current held annotation revision');
  const prior = old.priorRevisions ?? [];
  check(list(prior, 127) && prior.every(id) && new Set(prior).size === prior.length &&
    !prior.includes(previousRevision) && !prior.includes(revision), 'invalid or repeated revision history');
  check(list(tags, 16) && tags.every(id) && new Set(tags).size === tags.length, 'invalid successor tags');
  const updated = refreshNote(markdown, { key: itemKey, pdfSha256, annotations: [annotation] });
  check(updated.missing.length === 0, 'successor has no page anchor');
  const next = readNote(updated.markdown);
  next.annotations = next.annotations.map(row => row.id === old.id
    ? { ...old, ...row, tags: [...tags], revision, priorRevisions: [...prior, previousRevision] } : row);
  return renderNote(next);
}

const words = value => value.trim().split(/\s+/u);
function wordDistance(actual, expected) {
  let prior = Array.from({ length: expected.length + 1 }, (_, index) => index);
  actual.forEach((word, index) => {
    const next = [index + 1];
    expected.forEach((reference, j) => next.push(Math.min(prior[j + 1] + 1, next[j] + 1, prior[j] + Number(word !== reference))));
    prior = next;
  });
  return prior[expected.length];
}

// Compare declared line regions. This checks bytes and supplied text, not image contents.
export function checkTranscription(image, proposal, reference) {
  check(Buffer.isBuffer(image) && image.length > 0 && image.length <= 65536, 'invalid held image bytes');
  const imageSha256 = digest(image);
  check(proposal?.imageSha256 === imageSha256 && reference?.imageSha256 === imageSha256, 'image digest mismatch');
  check(list(proposal.lines, 32) && list(reference.lines, 32) && proposal.lines.length === reference.lines.length &&
    proposal.lines.length > 0, 'invalid line sets');
  const expected = new Map();
  for (const line of reference.lines) {
    check(id(line?.id) && !expected.has(line.id) && (line.text === null || text(line.text)), 'invalid reference line');
    expected.set(line.id, line.text);
  }
  const correctionLog = [];
  let unreadableLines = 0;
  let referenceWords = 0;
  let wordErrors = 0;
  const lines = proposal.lines.map(line => {
    check(expected.has(line?.id) && Array.isArray(line.box) && line.box.length === 4 &&
      [...line.box].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 4096) &&
      line.box[2] > 0 && line.box[3] > 0, 'invalid line locator');
    const ref = expected.get(line.id);
    expected.delete(line.id);
    const locator = { imageSha256, lineId: line.id, box: [...line.box] };
    if (ref === null) {
      check(line.text === null, 'unreadable line must not contain a guess');
      unreadableLines++;
      return { locator, text: null, status: 'unreadable' };
    }
    check(line.text === '' || text(line.text), 'invalid transcription');
    const refWords = words(ref);
    const errors = wordDistance(line.text === '' ? [] : words(line.text), refWords);
    referenceWords += refWords.length;
    wordErrors += errors;
    if (ref !== line.text) correctionLog.push({ locator, before: line.text, after: ref, wordErrors: errors });
    return { locator, text: ref, status: ref === line.text ? 'reference-match' : 'corrected-to-reference' };
  });
  return { lines, correctionLog, unreadableLines, referenceWords, wordErrors,
    wordErrorRate: referenceWords ? wordErrors / referenceWords : null };
}
