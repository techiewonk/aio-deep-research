import { createHash } from 'node:crypto';
import { citationWorklist } from './check-citation-occurrence-receipts-and-source-chains.mjs';

const key = '[A-Za-z][A-Za-z0-9:_-]{0,95}';
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
function requireInput(condition, reason) {
  if (!condition) throw new Error(reason);
}
function lines(bytes) {
  requireInput(Buffer.isBuffer(bytes) && bytes.length <= 65536, 'Expected bounded UTF-8 bytes.');
  const content = decoder.decode(bytes);
  requireInput(!/[\x00-\x08\x0B\x0C\x0E-\x1F]|\r(?!\n)|^﻿/.test(content), 'Unsupported control characters.');
  return content.split(/\r?\n/);
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function heldBibliography(bibliography) {
  // Use the owner's existing bibliography validation before taking its row keys.
  const { bibliographySha256 } = citationWorklist(Buffer.alloc(0), bibliography);
  const keys = new Set(lines(bibliography).filter(row => row.trim()).map(row => row.slice(row.indexOf('{') + 1, row.indexOf(','))));
  return { bibliographySha256, keys };
}

function inventory(tex, bibliography) {
  const { bibliographySha256, keys } = heldBibliography(bibliography);
  const occurrences = [];
  const structural = [];
  const mark = new RegExp(`\\\\cite\\{(${key}(?:[ \\t]*,[ \\t]*${key})*)\\}`, 'g');
  const texLines = lines(tex);
  for (const [index, row] of texLines.entries()) {
    const caption = row.match(/^\s*\\caption\{(.*)\}\s*$/);
    const content = caption ? caption[1] : row;
    const base = caption ? row.indexOf('{') + 1 : 0;
    requireInput(!/[\\{}%]/.test(content.replace(mark, '')), 'Unsupported TeX excerpt syntax.');
    const line = index + 1;
    for (const match of content.matchAll(mark)) {
      for (const part of match[1].matchAll(new RegExp(key, 'g'))) {
        const reference = part[0];
        const column = base + match.index + '\\cite{'.length + part.index + 1;
        const id = `${line}:${column}`;
        occurrences.push({ id, line, column, reference, context: caption ? 'caption' : 'prose' });
        if (!keys.has(reference)) structural.push({ code: 'missing-key', id, reference });
      }
    }
  }
  const used = new Set(occurrences.map(row => row.reference));
  for (const reference of keys) {
    if (!used.has(reference)) structural.push({ code: 'orphan-entry', id: `bib:${reference}`, reference });
  }
  return { draftSha256: sha(tex), bibliographySha256, occurrences, structural };
}

export function auditStaticCitations({ tex, bibliography, markdown, pairs = [], claimReview }) {
  const result = { schemaVersion: 1, ...inventory(tex, bibliography) };
  if (markdown === undefined) {
    requireInput(Array.isArray(pairs) && !pairs.length && claimReview === undefined, 'Markdown review requires held Markdown bytes.');
    return result;
  }
  const mdLines = lines(markdown);
  const texLineCount = lines(tex).length;
  const md = citationWorklist(markdown, bibliography);
  requireInput(md.structural.every(row => row.code === 'unheld-reference') && md.occurrences.every(row => row.kind === 'key') &&
    mdLines.every(row => !/[`\\<>]|^\s*~~~|^(?: {4}|\t)/.test(row)), 'Expected normalized plain Markdown with single-key markers.');
  const indexByLine = (occurrences) => {
    const index = new Map();
    for (const { line, reference } of occurrences) {
      if (!index.has(line)) index.set(line, []);
      index.get(line).push(reference);
    }
    return index;
  };
  const mdKeys = indexByLine(md.occurrences);
  const texKeys = indexByLine(result.occurrences);
  const seenMd = new Set();
  const seenTex = new Set();
  const markdownStructural = md.structural.map(row => ({ ...row, code: 'missing-key' }));
  requireInput(Array.isArray(pairs) && pairs.length <= Math.min(mdLines.length, texLineCount), 'Invalid line pair list.');
  for (const { markdownLine, texLine } of pairs) {
    requireInput(Number.isInteger(markdownLine) && markdownLine >= 1 && markdownLine <= mdLines.length && !seenMd.has(markdownLine) &&
      Number.isInteger(texLine) && texLine >= 1 && texLine <= texLineCount && !seenTex.has(texLine), 'Invalid or duplicate line pairing.');
    seenMd.add(markdownLine);
    seenTex.add(texLine);
    const from = [...(mdKeys.get(markdownLine) ?? [])].sort();
    const to = [...(texKeys.get(texLine) ?? [])].sort();
    if (from.length !== to.length || from.some((value, i) => value !== to[i])) {
      markdownStructural.push({ code: 'markdown-tex-mismatch', markdownLine, texLine, markdownKeys: from, texKeys: to });
    }
  }
  const semantic = [];
  if (claimReview !== undefined) {
    requireInput(claimReview?.draftSha256 === md.draftSha256 && Array.isArray(claimReview.rows) &&
      claimReview.rows.length <= mdLines.length, 'Stale or invalid claim annotations.');
    const visited = new Set();
    for (const { line, sentence } of claimReview.rows) {
      requireInput(Number.isInteger(line) && line >= 1 && line <= mdLines.length && !visited.has(line) &&
        typeof sentence === 'string' && sentence.trim() && sentence === mdLines[line - 1], 'Claim annotation must match a unique exact sentence line.');
      visited.add(line);
      if (!mdKeys.has(line)) semantic.push({ code: 'recorded-uncited-factual-sentence', line, sentence });
    }
  }
  return { ...result, markdownSha256: md.draftSha256, markdownStructural, semantic,
    comparedLinePairs: pairs.length, annotatedSentenceCount: claimReview?.rows.length ?? 0 };
}

// Recompute current findings; a recorded approval is not proof of authority or a completed edit.
export function reviewRecordedRepair({ tex, bibliography, approval }) {
  const audit = inventory(tex, bibliography);
  if (!approval || approval.draftSha256 !== audit.draftSha256 || approval.bibliographySha256 !== audit.bibliographySha256) {
    return { status: 'recheck-required', structural: audit.structural };
  }
  const { finding, recordId } = approval;
  const matched = audit.structural.some(row => row.id === finding?.id && row.code === finding?.code && row.reference === finding?.reference);
  requireInput(matched && typeof recordId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(recordId), 'Invalid recorded repair approval.');
  return { status: 'recorded-for-current-revision', recordId, structural: audit.structural };
}

export function importIdentityDecision({ bibliography, sidecar, decision }) {
  const { bibliographySha256, keys } = heldBibliography(bibliography);
  requireInput(sidecar?.bibliographySha256 === bibliographySha256 && decision?.bibliographySha256 === bibliographySha256 &&
    Array.isArray(sidecar.rows) && sidecar.rows.length === keys.size, 'Stale or incomplete identity sidecar.');
  const seen = new Set();
  for (const row of sidecar.rows) {
    requireInput(keys.has(row?.key) && !seen.has(row.key) && ['checked', 'ambiguous', 'offline'].includes(row.status), 'Invalid identity row.');
    seen.add(row.key);
  }
  requireInput(seen.has(decision.key) && ['offline', 'ambiguous'].includes(decision.from) && decision.to === 'checked' &&
    typeof decision.recordId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(decision.recordId), 'Invalid recorded identity decision.');
  const rows = sidecar.rows.map(row => {
    if (row.key !== decision.key) return { ...row };
    requireInput(row.status === decision.from, 'Recorded prior state does not match.');
    return { ...row, status: decision.to, decisionRecordId: decision.recordId };
  });
  return { schemaVersion: 1, bibliographySha256, rows };
}
