import { createHash } from 'node:crypto';
import { approvalSubject, checkPacket, followUp } from './check-revision-intake-and-venue-packet.mjs';

export const commitmentSubject = (prior, edit, { id, issueId }, text) => createHash('sha256')
  .update(JSON.stringify([approvalSubject(prior, { ...edit, id: issueId }), id, text])).digest('hex');

const singleLine = text => typeof text === 'string' && text.trim() !== '' &&
  !/[\r\n\u0085\u2028\u2029]/u.test(text);
const idPattern = /^[a-z0-9][a-z0-9._:-]{0,95}$/u;

// Check the declared anchors against the exact drafted sentence. Do not infer
// either support or whether unclassified prose contains a promise.
export function checkVenueResponse({ author, short, evidence, previous, current, ...base }) {
  const anchors = new Map();
  for (const anchor of evidence) {
    if (typeof anchor.id !== 'string' || !idPattern.test(anchor.id) || anchors.has(anchor.id) ||
        !singleLine(anchor.locator) || !singleLine(anchor.sentence)) throw new Error('Invalid sentence evidence record');
    anchors.set(anchor.id, anchor);
  }

  const commitments = new Map(base.promises.map(row => [row.id, row]));
  const edits = new Map(base.responseEdits.map(row => [row.id, row]));
  const sentenceIssues = [];
  function compile(label, rows) {
    return rows.map(({ id, sentences }) => {
      const promiseIds = new Set();
      const reply = sentences.map(({ kind, text, evidenceIds = [], commitmentId }, index) => {
        const key = `${label}:${id}:${index + 1}`;
        if (!['reply', 'claim', 'commitment'].includes(kind) || !singleLine(text) || !Array.isArray(evidenceIds)) {
          throw new Error(`Invalid sentence record: ${key}`);
        }
        if ((kind !== 'reply' && evidenceIds.length === 0) || evidenceIds.some(ref => {
          const anchor = anchors.get(ref);
          return !anchor || anchor.issueId !== id || anchor.sentence !== text;
        })) sentenceIssues.push(`sentence:evidence:${key}`);

        if (kind === 'commitment') {
          if (typeof commitmentId !== 'string' || !idPattern.test(commitmentId)) {
            sentenceIssues.push(`sentence:missing-commitment:${key}`);
          } else {
            promiseIds.add(commitmentId);
            const record = commitments.get(commitmentId);
            const edit = edits.get(record?.editId);
            if (!edit || record.issueId !== id || record.approval?.decision !== 'approved' ||
                record.approval.sentenceSubject !== commitmentSubject(base.prior, edit, record, text)) {
              sentenceIssues.push(`sentence:unapproved-commitment:${key}`);
            }
          }
        } else if (commitmentId !== undefined) {
          sentenceIssues.push(`sentence:unexpected-commitment:${key}`);
        }
        return text;
      }).join(' ');
      return { id, reply, promiseIds: [...promiseIds] };
    });
  }

  const packet = checkPacket({ ...base, author: compile('author', author), short: compile('short', short) });
  const delta = followUp(previous, current);
  const originalIds = new Set(base.comments.map(row => row.id));
  if (previous.length !== originalIds.size || previous.some(row => !originalIds.has(row.id))) {
    throw new Error('Follow-up ledgers must match the packet issue IDs');
  }
  const deltaCount = base.venue.unit === 'words' ? (delta.text.match(/\S+/gu) ?? []).length : [...delta.text].length;
  const issues = [...sentenceIssues, ...packet.issues];
  if (deltaCount > base.venue.cap) issues.push('follow-up:over-limit');
  return {
    accepted: issues.length === 0,
    issues,
    authorDraft: packet.authorText,
    shortCount: packet.count,
    followUpCount: deltaCount,
    pasteDraft: issues.length === 0 ? packet.text : null,
    followUpDraft: issues.length === 0 ? delta.text : null,
    ledger: current.map(({ id, state, note }) => ({ id, state, note })),
    disputed: delta.disputed,
  };
}
