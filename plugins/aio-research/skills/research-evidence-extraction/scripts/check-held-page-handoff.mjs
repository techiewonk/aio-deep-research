import { createHash } from 'node:crypto';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const pageIndex = n => Number.isInteger(n) && n > 0 && n <= 200;
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

function matches(bytes, pin, limit = 1024 * 1024) {
  return Buffer.isBuffer(bytes) && bytes.length <= limit && digest(pin) && hash(bytes) === pin;
}

function validSpan(start, end, length) {
  return Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= length;
}

function textSpan(text, { start, end }) {
  const points = Array.from(text);
  if (!validSpan(start, end, points.length)) throw new Error('Invalid text span');
  return points.slice(start, end).join('');
}

// Inputs are pinned, already-held bytes. This verifies a supplied physical-page handoff, not PDF decoding.
function heldPages({ bytes, sourceSha256, handoffBytes, handoffSha256 }) {
  if (!matches(bytes, sourceSha256, 8 * 1024 * 1024) || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('Expected the pinned local PDF bytes');
  }
  if (!matches(handoffBytes, handoffSha256)) throw new Error('Expected the pinned page handoff bytes');
  const report = JSON.parse(decoder.decode(handoffBytes));
  if (report.schemaVersion !== 1 || report.sourceSha256 !== sourceSha256 || !pageIndex(report.pageCount) ||
      !Array.isArray(report.pages) || report.pages.length !== report.pageCount) throw new Error('Invalid page handoff');
  const pages = [];
  const sections = [];
  const warnings = [];
  for (const [i, row] of report.pages.entries()) {
    const page = i + 1;
    if (row.page !== page) throw new Error('Page handoff must describe each physical page in order');
    if (row.status === 'no-text-extracted' && row.text === '' && row.textSha256 === hash('') &&
        Array.isArray(row.headingLines) && row.headingLines.length === 0) {
      pages.push(null);
      warnings.push({ sourceSha256, page, reason: 'unreadable-page' });
      continue;
    }
    if (row.status !== 'native-text' || !nonempty(row.text) || row.textSha256 !== hash(row.text) ||
        !Array.isArray(row.headingLines)) throw new Error('Invalid page text or heading record');
    const lines = row.text.split(/\r?\n/);
    pages.push({ text: row.text, lines, textSha256: row.textSha256 });
    let previous = 0;
    for (const line of row.headingLines) {
      if (!Number.isInteger(line) || line <= previous || !nonempty(lines[line - 1])) throw new Error('Invalid heading line');
      previous = line;
      sections.push({ heading: lines[line - 1], locator: { sourceSha256, page, line, textSha256: row.textSha256 } });
    }
  }
  return { pages, sections, warnings, sourceSha256 };
}

export function readingBrief(paper, { evidence, implementation = null }) {
  const { pages, sections, warnings, sourceSha256 } = heldPages(paper);
  function anchor({ page, line }) {
    const record = pages[page - 1];
    if (!pageIndex(page) || !Number.isInteger(line) || !nonempty(record?.lines[line - 1])) throw new Error('Invalid paper locator');
    return { locator: { sourceSha256, page, line, textSha256: record.textSha256 }, text: record.lines[line - 1] };
  }
  if (!Array.isArray(evidence) || evidence.length > 100) throw new Error('Expected bounded reviewed evidence');
  const entries = evidence.map(({ kind, locator, text, context }) => {
    if (context !== undefined && !nonempty(context)) throw new Error('Invalid deep-read context');
    if (kind === 'quote' || kind === 'experiment-limit') {
      const exact = anchor(locator);
      if (text !== undefined && text !== exact.text) throw new Error('Quote does not match the pinned line');
      return { kind, ...exact, ...(context === undefined ? {} : { context }) };
    }
    if (!['inference', 'question'].includes(kind) || !nonempty(text)) throw new Error('Invalid reader annotation');
    return { kind, text, locator: locator == null ? null : anchor(locator).locator,
      status: locator == null ? 'unresolved' : 'reader-authored', ...(context === undefined ? {} : { context }) };
  });
  let code = { status: 'not available' };
  if (implementation !== null) {
    const { path, revision, firstLine, bytes, sha256, count } = implementation;
    if (!nonempty(path) || !nonempty(revision) || !Number.isSafeInteger(firstLine) || firstLine < 1 || !matches(bytes, sha256)) {
      throw new Error('Expected exact held implementation excerpt');
    }
    const text = decoder.decode(bytes);
    const lines = text.replace(/\r?\n$/, '').split(/\r?\n/);
    const endLine = firstLine + lines.length - 1;
    if (!nonempty(text) || count !== lines.length || !Number.isSafeInteger(endLine)) throw new Error('Invalid implementation line range');
    code = { status: 'available', locator: { path, revision, sha256, firstLine, endLine }, text };
  }
  const shared = { sourceSha256, sections, warnings, implementation: code };
  return {
    skim: { ...shared, entries: entries.map(({ context, ...entry }) => entry) },
    deep: { ...shared, entries },
  };
}

// No editorial fields: canonical intake stores only content, lineage and coverage.
export function canonicalIntake(input) {
  if (input.format === 'markdown') {
    const { bytes, sourceSha256 } = input;
    if (!matches(bytes, sourceSha256)) throw new Error('Expected the pinned Markdown bytes');
    const text = decoder.decode(bytes).replace(/\r\n?/g, '\n');
    return { schemaVersion: 1, format: 'markdown', sourceSha256, complete: true,
      chunks: [{ locator: { sourceSha256, page: null }, text }], warnings: [] };
  }
  if (input.format !== 'pdf') throw new Error('Expected Markdown or a PDF with a pinned handoff');
  const { pages, sections, warnings, sourceSha256 } = heldPages(input);
  const expected = input.expectedAppendixPages ?? [];
  if (!Array.isArray(expected) || expected.length > 200 || new Set(expected).size !== expected.length ||
      !expected.every(pageIndex)) throw new Error('Expected unique appendix physical pages');
  const missing = expected.filter(page => page > pages.length).sort((a, b) => a - b)
    .map(page => ({ sourceSha256, page, reason: 'missing-appendix-page' }));
  const chunks = pages.map((record, i) => {
    const page = i + 1;
    return record === null ? { locator: { sourceSha256, page }, status: 'unavailable' } : {
      locator: { sourceSha256, page, textSha256: record.textSha256 }, status: 'available', text: record.text,
    };
  });
  return { schemaVersion: 1, format: 'pdf', sourceSha256, complete: !warnings.length && !missing.length,
    chunks, sections, warnings: [...warnings, ...missing] };
}

export function alignTranslation({ source, derivative, terms = [], reviewFindings = [] }) {
  const { page, start, end, sha256, spanSha256, bytes, equation } = source;
  if (!pageIndex(page) || !digest(sha256) || !digest(spanSha256)) throw new Error('Expected a pinned original physical-page span');
  const locator = { page, start, end, sha256, spanSha256 };
  if (!matches(bytes, sha256)) return { kind: 'derivative', status: 'invalidated', locator, reason: 'original-page-changed' };
  const points = Array.from(decoder.decode(bytes));
  const originalText = validSpan(start, end, points.length) ? points.slice(start, end).join('') : null;
  if (originalText === null || hash(originalText) !== spanSha256) {
    return { kind: 'derivative', status: 'invalidated', locator, reason: 'original-span-changed' };
  }
  if (derivative.page !== page || !matches(derivative.bytes, derivative.sha256)) throw new Error('Expected held derivative bytes for the same physical page');
  const translatedText = textSpan(decoder.decode(derivative.bytes), derivative);
  const findings = [];
  if (equation != null || derivative.equation != null) {
    if (equation == null || derivative.equation == null) throw new Error('Supply both equation spans');
    const tokens = text => {
      // Compare only supplied simple equation tokens; typographic and ASCII minus have the same meaning here.
      const normalized = text.trim().replaceAll('−', '-');
      if (!normalized || /[^A-Za-z0-9.+*/=()^\s-]/u.test(normalized)) throw new Error('Unsupported equation token');
      return normalized.match(/[A-Za-z]+|[0-9]+(?:\.[0-9]+)?|[^\s]/gu);
    };
    const original = tokens(textSpan(originalText, equation));
    const translated = tokens(textSpan(translatedText, derivative.equation));
    if (original.join('\0') !== translated.join('\0')) {
      const minusChanged = original.some((token, index) => token === '-' && translated[index] === '+') &&
        original.length === translated.length && original.every((token, index) => token === translated[index] ||
          (token === '-' && translated[index] === '+'));
      findings.push({ type: minusChanged ? 'changed-minus-sign' : 'equation-token-mismatch', original, translated });
    }
  }
  for (const { term, reason } of terms) {
    if (!nonempty(term) || !nonempty(reason) || !translatedText.includes(term)) throw new Error('Uncertain term must occur in the derivative');
    findings.push({ type: 'uncertain-term', term, reason });
  }
  for (const note of reviewFindings) {
    if (!nonempty(note)) throw new Error('Invalid reviewer finding');
    findings.push({ type: 'possible-mistranslation', note });
  }
  return { kind: 'derivative', status: findings.length ? 'unresolved' : 'paired', eligibleAsOriginal: false,
    locator, originalText, translatedText, derivativeLocator: {
      page, start: derivative.start, end: derivative.end, sha256: derivative.sha256,
    }, findings };
}
