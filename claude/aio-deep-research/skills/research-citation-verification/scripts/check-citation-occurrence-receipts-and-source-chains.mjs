import { createHash } from 'node:crypto';

const limit = 64 * 1024;
const decode = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const key = '[A-Za-z][A-Za-z0-9:_-]{0,95}';
const outcomes = ['supported', 'no-supporting-passage', 'inaccessible', 'not-applicable', 'quote-match'];
function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}
function text(bytes) {
  requireThat(Buffer.isBuffer(bytes) && bytes.length <= limit, 'Expected bounded local UTF-8 bytes.');
  return decode.decode(bytes);
}

export function citationWorklist(draft, bibliography) {
  const references = new Set();
  for (const row of text(bibliography).split(/\r?\n/)) {
    if (!row.trim()) continue;
    const match = row.match(new RegExp(`^@[A-Za-z]+\\{(${key}),[^{}]*(?:\\{[^{}]*\\}[^{}]*)*\\}$`));
    requireThat(match && !references.has(match[1]), 'Expected distinct single-line BibTeX entries.');
    references.add(match[1]);
  }
  const occurrences = [];
  const structural = [];
  for (const [i, lineText] of text(draft).split(/\r?\n/).entries()) {
    const marks = new RegExp(`\\[@(${key})\\]|\\[[^\\[\\]\\r\\n]+\\]\\((https?://[^\\s()<>]+)\\)`, 'g');
    const context = lineText.startsWith('Caption: ') ? 'caption' : 'prose';
    for (const match of lineText.matchAll(marks)) {
      const [, keyMarker, link] = match;
      const line = i + 1;
      const column = match.index + 1;
      const id = `${line}:${column}`;
      occurrences.push({ id, line, column, context, kind: keyMarker ? 'key' : 'link', reference: keyMarker ?? link, lineText });
      if (keyMarker && !references.has(keyMarker)) structural.push({ id, code: 'unheld-reference', reference: keyMarker });
    }
    if (/\[@|\]\(https?:/i.test(lineText.replace(marks, ''))) structural.push({ line: i + 1, code: 'unsupported-marker' });
  }
  return { schemaVersion: 1, draftSha256: sha(draft), bibliographySha256: sha(bibliography), occurrences, structural };
}

function evidencePin(source, verdict, occurrence) {
  if (verdict.outcome === 'inaccessible') {
    requireThat(source === undefined && typeof verdict.reason === 'string' && verdict.reason.trim(),
      'Inaccessible declaration requires a reason and no held bytes.');
    return null;
  }
  const held = text(source);
  if (['supported', 'quote-match'].includes(verdict.outcome)) {
    const { passage, offset } = verdict;
    requireThat(typeof passage === 'string' && passage.trim() && Number.isSafeInteger(offset) && offset >= 0 &&
      held.slice(offset, offset + passage.length) === passage, 'Passage does not match the held bytes at the declared offset.');
    if (verdict.outcome === 'quote-match') {
      requireThat(occurrence.lineText.slice(0, occurrence.column - 1).trimEnd().endsWith(`"${passage}"`),
        'Exact passage is not quoted immediately before this citation marker.');
    }
  } else {
    requireThat(typeof verdict.reason === 'string' && verdict.reason.trim(), 'Outcome requires a reason.');
  }
  return sha(source);
}

export function createCitationReceipt(draft, bibliography, sources, verdicts) {
  const { draftSha256, bibliographySha256, occurrences } = citationWorklist(draft, bibliography);
  const byId = new Map(occurrences.map(row => [row.id, row]));
  const seen = new Set();
  const entries = verdicts.map(verdict => {
    const { id, outcome } = verdict;
    const occurrence = byId.get(id);
    requireThat(occurrence && !seen.has(id) && outcomes.includes(outcome), 'Invalid, duplicate or unknown occurrence verdict.');
    seen.add(id);
    const sourceSha256 = evidencePin(sources.get(occurrence.reference), verdict, occurrence);
    const detail = ['supported', 'quote-match'].includes(outcome)
      ? { passage: verdict.passage, offset: verdict.offset } : { reason: verdict.reason };
    return { id, outcome, ...detail, sourceSha256 };
  });
  return { schemaVersion: 1, draftSha256, bibliographySha256, entries };
}

export function checkCitationReceipt(draft, bibliography, sources, receipt) {
  const worklist = citationWorklist(draft, bibliography);
  const { occurrences, structural, draftSha256, bibliographySha256 } = worklist;
  const staleInputs = [];
  if (receipt?.schemaVersion !== 1 || !Array.isArray(receipt.entries)) staleInputs.push('receipt');
  if (receipt?.draftSha256 !== draftSha256) staleInputs.push('draft');
  if (receipt?.bibliographySha256 !== bibliographySha256) staleInputs.push('bibliography');
  const semantic = [];
  const missing = [];
  if (!staleInputs.length) {
    const byId = new Map(occurrences.map(row => [row.id, row]));
    const entries = new Map();
    for (const entry of receipt.entries) {
      const occurrence = byId.get(entry?.id);
      if (!occurrence || entries.has(entry.id) || !outcomes.includes(entry.outcome)) {
        staleInputs.push('receipt');
        break;
      }
      const source = sources.get(occurrence.reference);
      if ((source === undefined ? null : sha(source)) !== entry.sourceSha256) {
        staleInputs.push(`source:${occurrence.reference}`);
      } else {
        try { evidencePin(source, entry, occurrence); }
        catch { staleInputs.push(`verdict:${entry.id}`); }
      }
      entries.set(entry.id, entry);
    }
    if (!staleInputs.length) {
      for (const occurrence of occurrences) {
        const entry = entries.get(occurrence.id);
        if (!entry) {
          missing.push(occurrence.id);
          continue;
        }
        const { outcome, sourceSha256 } = entry;
        const detail = ['supported', 'quote-match'].includes(outcome)
          ? { passage: entry.passage, offset: entry.offset } : { reason: entry.reason };
        semantic.push({ ...occurrence, outcome, sourceSha256, ...detail });
      }
    }
  }
  const current = staleInputs.length === 0;
  const coverageComplete = current && !structural.length && !missing.length;
  const submissionReviewBlocked = !coverageComplete || semantic.some(row =>
    ['no-supporting-passage', 'inaccessible'].includes(row.outcome));
  return { ...worklist, staleInputs: [...new Set(staleInputs)], semantic, missing, coverageComplete, submissionReviewBlocked };
}

// Compare the exact local passages and a recorded literal scope phrase, not inferred entailment.
export function reviewSourceChain({ primary, secondary, draft }) {
  function pin(stage, id) {
    const held = stage?.bytes;
    if (id === 'primary' && held === undefined) return { id, status: 'unavailable', sha256: null };
    const content = text(held);
    const { passage, offset, populationLimit } = stage;
    requireThat(typeof passage === 'string' && passage.trim() && Number.isSafeInteger(offset) && offset >= 0 &&
      content.slice(offset, offset + passage.length) === passage, `${id}: passage does not match the held bytes at the declared offset.`);
    requireThat(populationLimit === null || (typeof populationLimit === 'string' && populationLimit.trim() &&
      passage.includes(populationLimit)), `${id}: declared population limit is not present in the pinned passage.`);
    return { id, status: 'held', sha256: sha(held), passage, offset, populationLimit };
  }
  const stages = [pin(primary, 'primary'), pin(secondary, 'secondary'), pin(draft, 'draft')];
  const hops = stages.slice(1).map((to, index) => {
    const from = stages[index];
    const result = from.status === 'unavailable' ? 'not-assessable' : !from.populationLimit ? 'no-upstream-limit-annotated'
      : to.passage.includes(from.populationLimit) ? 'literal-limit-retained' : 'literal-limit-missing';
    return { from: from.id, to: to.id, result, populationLimit: from.populationLimit ?? null };
  });
  return { schemaVersion: 1, primaryBasis: stages[0].status, stages, hops };
}

function attachments(draft, bibliography) {
  const worklist = citationWorklist(draft, bibliography);
  requireThat(!worklist.structural.length, 'Attachment comparison requires reconciled citation markers.');
  const paths = new Set();
  const headings = [null, null, null];
  const headingAt = new Map();
  let section = null;
  for (const [index, line] of text(draft).split(/\r?\n/).entries()) {
    const heading = line.match(/^(#{1,3}) +(.+?) *$/);
    if (heading) {
      const [, marks, label] = heading;
      headings.fill(null, marks.length - 1);
      headings[marks.length - 1] = label;
      section = null;
      if (marks.length === 3) {
        const path = [...headings];
        const identity = JSON.stringify(path);
        requireThat(!paths.has(identity), 'Ambiguous duplicate H3 heading path.');
        paths.add(identity);
        section = { path, headingLine: index + 1 };
      }
    }
    headingAt.set(index + 1, section);
  }
  const byKey = new Map();
  for (const occurrence of worklist.occurrences.filter(row => row.kind === 'key')) {
    const section = headingAt.get(occurrence.line);
    requireThat(section, 'Every compared citation key must be under an H3.');
    if (!byKey.has(occurrence.reference)) byKey.set(occurrence.reference, new Map());
    const locations = byKey.get(occurrence.reference);
    const identity = JSON.stringify(section.path);
    if (!locations.has(identity)) locations.set(identity, { ...section, occurrences: [] });
    locations.get(identity).occurrences.push(occurrence.id);
  }
  return { sha256: worklist.draftSha256, byKey };
}

export function diffCitationAttachments(before, after, bibliography) {
  const old = attachments(before, bibliography);
  const next = attachments(after, bibliography);
  const changes = [];
  for (const reference of new Set([...old.byKey.keys(), ...next.byKey.keys()])) {
    const left = old.byKey.get(reference) ?? new Map();
    const right = next.byKey.get(reference) ?? new Map();
    const removed = [];
    const added = [];
    for (const identity of new Set([...left.keys(), ...right.keys()])) {
      const from = left.get(identity);
      const to = right.get(identity);
      const delta = (to?.occurrences.length ?? 0) - (from?.occurrences.length ?? 0);
      if (delta < 0) removed.push({ ...from, count: -delta });
      if (delta > 0) added.push({ ...to, count: delta });
    }
    if (removed.length || added.length) {
      const sum = locations => [...locations.values()].reduce((count, row) => count + row.occurrences.length, 0);
      changes.push({ reference, beforeCount: sum(left), afterCount: sum(right), removed, added });
    }
  }
  return { schemaVersion: 1, beforeSha256: old.sha256, afterSha256: next.sha256,
    bibliographySha256: sha(bibliography), changes };
}
