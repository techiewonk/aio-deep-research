import { createHash } from 'node:crypto';

const sha256 = value => createHash('sha256').update(value).digest('hex');

function parse(bytes) {
  // Fatal decoding and retaining the BOM let JSON.parse reject non-UTF-8 and BOM-prefixed input.
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const record = JSON.parse(text);
  const objects = [];
  // Syntax is already checked. Consume whole strings (including values) so punctuation inside them never affects the scan.
  for (const [, string, colon, boundary] of text.matchAll(/("(?:[^"\\]|\\.)*")([ \t\r\n]*:)?|([{}])/g)) {
    if (boundary === '{') objects.push(new Set());
    else if (boundary === '}') objects.pop();
    else if (colon) {
      const key = JSON.parse(string);
      const keys = objects.at(-1);
      if (keys.has(key)) throw new Error('Duplicate JSON object key.');
      keys.add(key);
    }
  }
  return record;
}

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, names, where) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
  `${where} has missing or unexpected fields.`);
}

const nonblank = value => typeof value === 'string' && !!value.trim() && value.isWellFormed();
const identifier = value => typeof value === 'string' && value.length <= 64 && /^[a-z0-9][a-z0-9-]*$/u.test(value);

function list(value, min, max, where) {
  requireThat(Array.isArray(value) && value.length >= min && value.length <= max,
    `${where} must contain ${min}–${max} entries.`);
  return value;
}

function checkShortlist(record, shortlistRevision) {
  fields(record, ['kind', 'schemaVersion', 'context', 'sources', 'options'], 'Shortlist');
  requireThat(record.kind === 'r02-shortlist-draft' && record.schemaVersion === 1, 'Expected r02-shortlist-draft version 1.');
  requireThat(nonblank(record.context), 'Expected discipline, problem and exploration limits in context.');

  const sources = new Map();
  for (const snapshot of list(record.sources, 1, 16, 'Sources')) {
    fields(snapshot, ['sourceId', 'revisionSha256', 'text'], 'Source snapshot');
    const { sourceId, revisionSha256, text } = snapshot;
    requireThat(identifier(sourceId) && !sources.has(sourceId), 'Source identifiers must be valid and unique.');
    requireThat(nonblank(text) && sha256(text) === revisionSha256, `Source snapshot does not match its pinned revision: ${sourceId}.`);
    sources.set(sourceId, { revisionSha256, lines: text.split(/\r\n|\r|\n/u) });
  }

  const ids = new Set();
  const questions = new Set();
  const options = list(record.options, 2, 5, 'Options').map(option => {
    fields(option, ['id', 'revision', 'question', 'contribution', 'accessNote', 'sourceLinks', 'gap'], 'Option');
    const { id, revision, question, contribution, accessNote, sourceLinks, gap } = option;
    requireThat(identifier(id) && !ids.has(id), 'Option identifiers must be valid and unique.');
    ids.add(id);
    requireThat([revision, question, contribution, accessNote].every(nonblank), `Option ${id} needs a revision, question, proposed contribution and access note.`);
    const questionKey = question.trim().replace(/\s+/gu, ' ').toLowerCase();
    requireThat(!questions.has(questionKey), 'Options must not repeat the same question.');
    questions.add(questionKey);

    for (const link of list(sourceLinks, 1, 8, `Source links for ${id}`)) {
      fields(link, ['sourceId', 'revisionSha256', 'locator'], 'Source link');
      const snapshot = sources.get(link.sourceId);
      requireThat(snapshot && snapshot.revisionSha256 === link.revisionSha256, `Unresolved source revision for ${id}.`);
      const line = typeof link.locator === 'string' && /^line:[1-9]\d*$/u.test(link.locator) ? Number(link.locator.slice(5)) : 0;
      requireThat(nonblank(snapshot.lines[line - 1]), `Unresolved source locator for ${id}.`);
    }

    if (gap === null) return option;
    fields(gap, ['assertion', 'missingCheck'], 'Provisional gap');
    requireThat(nonblank(gap.assertion) && nonblank(gap.missingCheck), `Gap for ${id} needs an assertion and explicit missing check.`);
    return { ...option, gap: { ...gap, status: 'provisional' } };
  });

  return {
    kind: 'r02-topic-shortlist', schemaVersion: 1, shortlistRevision, nextPhase: 'R03',
    context: record.context, options, novelty: 'not-evaluated',
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe a local R02 draft to check-shortlist.mjs on stdin.');
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 32 * 1024) throw new Error('R02 draft exceeds 32 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  console.log(JSON.stringify(checkShortlist(parse(bytes), sha256(bytes)), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
