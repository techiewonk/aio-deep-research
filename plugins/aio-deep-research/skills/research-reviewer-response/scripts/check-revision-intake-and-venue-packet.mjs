import { createHash } from 'node:crypto';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const lines = text => text.split('\n');
const at = (text, locator) => lines(text)[locator - 1];
const wholeLine = text => typeof text === 'string' && text.trim().length > 0 && !/[\r\n]/u.test(text);
const validEdit = ({ locator, before, after }) => Number.isSafeInteger(locator) && locator > 0 &&
  wholeLine(before) && wholeLine(after) && before !== after;

function byId(rows) {
  const result = new Map();
  for (const row of rows) {
    if (typeof row.id !== 'string' || row.id.length > 96 || !/^[a-z0-9]/u.test(row.id) ||
        /[^a-z0-9._:-]/u.test(row.id) || result.has(row.id)) throw new Error('Invalid or duplicate ID');
    result.set(row.id, row);
  }
  return result;
}

// Bind the local decision to the exact prior bytes, issue ID and exact proposed edit.
export const approvalSubject = (prior, { id, locator, before, after }) =>
  sha(JSON.stringify([sha(prior), id, locator, before, after]));

export function triage(prior, requests) {
  const rows = [...byId(requests).values()].map(row => {
    const { id, request, owner, kind } = row;
    if (!wholeLine(request) || !wholeLine(owner)) throw new Error('Missing request or owner');
    let [state, reason] = {
      ambiguous: ['awaiting-clarification', 'Requested change is ambiguous'],
      'frozen-outcome': ['amendment-required', 'Decide the amendment before editing a frozen outcome'],
      analysis: ['blocked-data', 'Required data are missing'],
      scope: ['uncommitted-scope', 'No scope commitment'],
      dissent: ['disputed', 'Conflicting request remains unresolved'],
    }[kind] ?? [];
    if (kind === 'typo') {
      if (!validEdit(row) || at(prior, row.locator) !== row.before) {
        [state, reason] = ['blocked-locator', 'Exact prior line does not match'];
      } else if (row.approval?.decision !== 'approved' || row.approval?.subject !== approvalSubject(prior, row)) {
        [state, reason] = ['blocked-approval', 'Current author approval is missing or stale'];
      } else {
        [state, reason] = ['queued', 'Current author approval matches the exact edit'];
      }
    }
    if (typeof state !== 'string') throw new Error('Unknown request kind');
    return { id, request, owner, state, reason };
  });
  const queue = rows.filter(row => row.state === 'queued').map(row => {
    const { locator, before, after } = requests.find(request => request.id === row.id);
    return { ...row, locator, before, after };
  });
  if (new Set(queue.map(row => row.locator)).size !== queue.length) throw new Error('Queued edits overlap');
  return { rows, queue };
}

export const letterEntry = ({ id, locator, after }) => `${id} | line ${locator} | ${after}`;

// Recompute the authorized queue against the supplied prior; no files are edited.
export function previewRevision(prior, requests) {
  const { rows, queue } = triage(prior, requests);
  const candidate = lines(prior);
  const marked = lines(prior);
  for (const edit of queue) {
    candidate[edit.locator - 1] = edit.after;
    marked[edit.locator - 1] = `[${edit.id}] ${edit.after}`;
  }
  return { rows, queue, candidate: candidate.join('\n'), marked: marked.join('\n'), letter: queue.map(letterEntry).join('\n') };
}

function editObserved(prior, candidate, edit) {
  return validEdit(edit) && at(prior, edit.locator) === edit.before && at(candidate, edit.locator) === edit.after;
}

export function checkClosure(prior, requests, { candidate, marked, letter }) {
  const preview = previewRevision(prior, requests);
  const current = candidate === preview.candidate && marked === preview.marked && letter === preview.letter;
  const edits = new Map(preview.queue.map(edit => [edit.id, edit]));
  return preview.rows.map(row => {
    const edit = edits.get(row.id);
    if (!edit) return row;
    if (!current || !editObserved(prior, candidate, edit)) {
      return { ...row, state: 'open-verification', reason: 'Current candidate, marked draft or letter does not match the preview' };
    }
    return { ...edit, state: 'closed-verified', reason: 'Exact line, mark and letter match the current revision',
      evidence: { priorSha256: sha(prior), candidateSha256: sha(candidate), markedSha256: sha(marked), letterSha256: sha(letter) } };
  });
}

// Require a local deadline with a numeric offset to disambiguate a repeated DST hour.
export function scheduleRevision({ deadline, zone, extensionRequested = false }, tasks) {
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)([+-]\d\d:\d\d)$/u.exec(deadline);
  if (!match || !Number.isFinite(Date.parse(deadline))) throw new Error('Deadline needs local time and offset');
  if (typeof zone !== 'string' || !/^[A-Za-z]/u.test(zone)) throw new Error('Deadline needs an explicit named zone');
  const instant = new Date(deadline);
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, calendar: 'gregory', numberingSystem: 'latn',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset' });
  const p = Object.fromEntries(fmt.formatToParts(instant).map(({ type, value }) => [type, value]));
  if (`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` !== match[1] ||
      (p.timeZoneName === 'GMT' ? '+00:00' : p.timeZoneName.slice(3)) !== match[2]) throw new Error('Deadline does not match zone');
  const feasible = [...byId(tasks).values()].filter(task => task.state === 'feasible');
  if (feasible.some(task => !Number.isSafeInteger(task.priority))) throw new Error('Feasible tasks need integer priorities');
  return { deadline, zone, utc: instant.toISOString(), extension: extensionRequested ? 'acceptance-unconfirmed' : 'not-requested',
    feasible: feasible.sort((a, b) => a.priority - b.priority).map(task => task.id),
    deferred: tasks.filter(task => task.state !== 'feasible').map(({ id, state, reason }) => ({ id, state, reason })) };
}

// One response row renders as one plain-text line; IDs, spaces and LF count against the cap.
export const renderReplies = rows => rows.map(({ id, reply }) => `${id} ${reply}`).join('\n');

export function checkPacket({ comments, author, short, venue, prior, candidate, promises, responseEdits }) {
  const expected = byId(comments);
  const checklist = byId(promises);
  const usedPromises = new Set();
  const issues = [];
  for (const [label, rows] of [['author', author], ['short', short]]) {
    const index = byId(rows);
    for (const id of expected.keys()) if (!wholeLine(index.get(id)?.reply)) issues.push(`${label}:missing-reply:${id}`);
    for (const [id, row] of index) {
      if (!expected.has(id)) issues.push(`${label}:unknown-reply:${id}`);
      for (const promiseId of row.promiseIds ?? []) {
        if (checklist.get(promiseId)?.issueId !== id) issues.push(`${label}:untracked-promise:${id}:${promiseId}`);
        else usedPromises.add(promiseId);
      }
    }
  }
  if (!Number.isSafeInteger(venue.cap) || venue.cap < 1 || !['words', 'characters'].includes(venue.unit)) throw new Error('Invalid venue cap');
  const text = renderReplies(short);
  const count = venue.unit === 'words' ? (text.match(/\S+/gu) ?? []).length : [...text].length;
  if (count > venue.cap) issues.push('short:over-limit');

  const edits = byId(responseEdits);
  const linked = new Set();
  for (const { id, issueId, editId, approval } of checklist.values()) {
    const edit = edits.get(editId);
    if (!usedPromises.has(id)) issues.push(`promise:unreferenced:${id}`);
    if (!expected.has(issueId)) issues.push(`promise:unknown-issue:${id}`);
    if (!edit || !editObserved(prior, candidate, edit)) issues.push(`promise:unfulfilled:${id}`);
    if (!edit || approval?.decision !== 'approved' || approval.subject !== approvalSubject(prior, { ...edit, id: issueId })) {
      issues.push(`promise:unapproved:${id}`);
    }
    if (expected.has(issueId) && edit) linked.add(editId);
  }
  for (const id of edits.keys()) if (!linked.has(id)) issues.push(`edit:unlinked:${id}`);
  return { accepted: issues.length === 0, count, issues, text, authorText: renderReplies(author) };
}

// A dispute may persist while its issue-state note changes; unchanged disputes stay in the ledger only.
export function followUp(previous, current) {
  const before = byId(previous);
  const now = byId(current);
  if (before.size !== now.size || [...before.keys()].some(id => !now.has(id))) throw new Error('Follow-up must retain the same issue IDs');
  if ([...previous, ...current].some(row => !wholeLine(row.state) || !wholeLine(row.note))) {
    throw new Error('Follow-up needs a single-line state and note for each ID');
  }
  const delta = current.filter(row => row.state !== before.get(row.id).state || row.note !== before.get(row.id).note);
  return {
    delta,
    text: delta.map(({ id, state, note }) => `${id} | ${state} | ${note}`).join('\n'),
    disputed: current.filter(row => row.state === 'disputed').map(row => row.id),
  };
}
