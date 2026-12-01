import { createHash } from 'node:crypto';

const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
const titleKey = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
const doiPattern = /^10\.\d{4,9}\/[A-Za-z0-9._;()/-]+$/u;
const yearPattern = /\b[12]\d{3}\b/gu;
const limit = 64 * 1024;

function heldText(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > limit) {
    throw new Error('Expected held UTF-8 text up to 64 KiB');
  }
  return text;
}

// A bounded grammar for held lines, not a general citation parser.
const citation = /^(?:\s*\[([A-Za-z0-9:_-]+)\])?\s*([\p{L}\p{M} .’'\-]+?)\s*,\s*([\p{L}\p{M} .’'\-]+?)\s*[.?!]\s*"([^"\r\n]+)"\s*(?:[—–-]\s*)?(?:In:\s*([^;]+);\s*)?(\(\s*[12]\d{3}(?:\s*[/|?]\s*[12]\d{3})?\s*\))\s*[.?!]*\s*$/du;

function parseRow(raw, source) {
  const match = raw.length <= 512 && citation.exec(raw);
  if (!match) return { raw, source, status: 'unreadable', reason: 'Outside supported citation grammar' };
  const field = (index, reason) => ({ value: match[index].trim(), span: match.indices[index], confidence: 'syntax-only', reason });
  const fields = {
    family: field(2, 'Literal text before the author comma'),
    given: field(3, 'Literal text after the author comma'),
    title: field(4, 'Delimiting double quotes'),
    ...(match[5] ? { container: field(5, 'In: prefix and semicolon delimit a chapter container') } : {}),
  };
  const years = [...match[6].matchAll(yearPattern)].map(token => {
    const start = match.indices[6][0] + token.index;
    return { value: Number(token[0]), span: [start, start + 4], confidence: 'syntax-only', reason: 'Four digits in the explicit year slot' };
  });
  const uniqueYears = [...new Set(years.map(({ value }) => value))];
  if (uniqueYears.length > 1) for (const year of years) {
    year.confidence = 'ambiguous';
    year.reason = 'Competing values in the explicit year slot';
  }
  return { raw, source, fields, years, status: 'held', ...(match[1] ? { suppliedKey: field(1, 'Literal key in square brackets') } : {}) };
}

export function previewReferences({ text, locator, catalog = [], reviews = {} }) {
  heldText(text);
  const nonempty = value => typeof value === 'string' && value.trim() !== '';
  if (!nonempty(locator) || !Array.isArray(catalog) || catalog.length > 256 ||
      catalog.some(row => !nonempty(row?.id) || !nonempty(row.title) || !nonempty(row.locator) ||
        !Number.isInteger(row.year) || row.year < 1000 || row.year > 2999) ||
      new Set(catalog.map(row => row.id)).size !== catalog.length) {
    throw new Error('Expected a source locator and a bounded catalog with distinct IDs, titles, years and locators');
  }
  const sourceSha256 = digest(text);
  let offset = 0;
  const rows = [];
  for (const [index, match] of [...text.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/gu)].entries()) {
    const raw = match[0].replace(/\r\n$|[\r\n]$/u, '');
    const span = [offset, offset + raw.length];
    offset += match[0].length;
    if (!raw.trim()) continue;
    const row = parseRow(raw, { locator, line: index + 1, span, sourceSha256 });
    rows.push(row);
    if (!row.fields) continue;
    const yearValues = [...new Set(row.years.map(year => year.value))];
    const review = Object.hasOwn(reviews, index + 1) ? reviews[index + 1] : undefined;
    const candidates = catalog.filter(candidate =>
      candidate.locator && titleKey(candidate.title) === titleKey(row.fields.title.value) && yearValues.includes(candidate.year));
    row.preview = candidates.map(({ id, title, year, locator: sourceLocator, doi, publisher }) => ({
      id, sourceLocator, fields: { title, year, ...(doiPattern.test(doi ?? '') ? { doi } : {}), ...(publisher ? { publisher } : {}) },
    }));
    const selected = candidates.find(candidate => candidate.id === review?.candidateId);
    const year = yearValues.length === 1 ? yearValues[0] : yearValues.includes(review?.resolvedYear) ? review.resolvedYear : undefined;
    const eligible = candidates.filter(candidate => candidate.year === year);
    if (year === undefined) {
      const enrichment = candidates.find(candidate => candidate.id === review?.enrichmentCandidateId);
      if (enrichment) row.reviewedEnrichment = {
        ...row.preview.find(candidate => candidate.id === enrichment.id), disposition: 'proposed-not-accepted',
      };
    }
    if (selected && selected.year === year) {
      row.reviewedEnrichment = row.preview.find(candidate => candidate.id === selected.id);
      row.status = 'reviewed';
      row.accepted = { ...row.reviewedEnrichment.fields, family: row.fields.family.value, source: row.source };
    } else {
      row.status = year === undefined || eligible.length > 1 ? 'ambiguous' : 'held';
      row.reason = year === undefined ? 'Competing years require an explicit resolution' :
        eligible.length > 1 ? 'Multiple title matches require an explicit candidate choice' : 'No matching reviewed candidate';
    }
  }
  return { sourceSha256, rows, reviewedExport: rows.flatMap(row => row.accepted ? [row.accepted] : []) };
}

function parseBibtex(text, locator, sourceSha256) {
  // Literal, flat braced fields only. Do not interpret macros or repair malformed input.
  const entry = /\s*@(article|misc|incollection)\{([A-Za-z][A-Za-z0-9:_-]{0,95}),/gyu;
  const field = /\s*([A-Za-z]+)\s*=\s*\{([^{}\\\r\n]+)\}\s*(,|(?=\}))/gyu;
  const close = /\s*\}/gyu;
  const at = (pattern, offset) => { pattern.lastIndex = offset; return pattern.exec(text); };
  const records = [];
  let offset = 0;
  while (text.slice(offset).trim()) {
    const header = at(entry, offset);
    if (!header) throw new Error(`Unsupported BibTeX entry at offset ${offset}`);
    const start = offset + header[0].search(/\S/u);
    offset = entry.lastIndex;
    const fields = Object.create(null);
    let next;
    while (!(next = at(close, offset))) {
      const token = at(field, offset);
      if (!token) throw new Error(`Unsupported BibTeX field at offset ${offset}`);
      const name = token[1].toLowerCase();
      if (Object.hasOwn(fields, name)) throw new Error(`Duplicate BibTeX field: ${name}`);
      fields[name] = token[2];
      offset = field.lastIndex;
    }
    offset = close.lastIndex;
    if (!fields.title?.trim() || !/^[12]\d{3}$/u.test(fields.year ?? '') ||
        (fields.doi !== undefined && !doiPattern.test(fields.doi))) throw new Error('Invalid BibTeX title, year or DOI');
    records.push({ key: header[2], fields, source: { locator, sourceSha256, span: [start, offset] } });
    if (records.length > 128) throw new Error('Too many BibTeX records');
  }
  return records;
}

export function previewBibtexMerge(exports) {
  if (exports.length !== 2 || exports.some(input => !input.locator) || exports[0].locator === exports[1].locator) {
    throw new Error('Expected two held BibTeX exports with distinct locators');
  }
  const originals = exports.map(({ locator, text }) => ({ locator, text: heldText(text), sha256: digest(text) }));
  const mergedPreview = originals.flatMap(({ text, locator, sha256 }) => parseBibtex(text, locator, sha256));
  const review = [];
  function flag(reason, a, b) { review.push({ status: 'requires-adjudication', reason, sources: [a.source, b.source] }); }
  for (const [index, a] of mergedPreview.entries()) {
    for (const b of mergedPreview.slice(index + 1)) {
      const sameTitleYear = titleKey(a.fields.title) === titleKey(b.fields.title) && a.fields.year === b.fields.year;
      const sameDoi = a.fields.doi && b.fields.doi && a.fields.doi.toLowerCase() === b.fields.doi.toLowerCase();
      if (sameTitleYear && !a.fields.doi && !b.fields.doi) flag('title-year-only', a, b);
      if (a.key.toLowerCase() === b.key.toLowerCase() && (!sameDoi || !sameTitleYear)) flag('key-collision', a, b);
    }
  }
  return { originals, mergedPreview, review, acceptedExport: [] };
}

export function replayDoiLookups(snapshots) {
  if (snapshots.length > 256) throw new Error('Too many held DOI lookups');
  return snapshots.map(({ doi, locator, text }) => {
    if (!locator || !doiPattern.test(doi)) throw new Error('Expected DOI and saved response locator');
    const saved = JSON.parse(heldText(text));
    const source = pointer => ({ locator, sourceSha256: digest(text), pointer });
    if (Number.isInteger(saved.httpStatus) && saved.httpStatus >= 400 && saved.httpStatus <= 599) {
      return { doi, status: 'lookup-failed', httpStatus: saved.httpStatus, source: source('/httpStatus'),
        references: { status: 'unknown-lookup-failed' } };
    }
    if (saved.httpStatus !== 200 || saved.body?.status !== 'ok' ||
        typeof saved.body.message?.DOI !== 'string' || saved.body.message.DOI.toLowerCase() !== doi.toLowerCase()) {
      throw new Error('Invalid held DOI response or identifier mismatch');
    }
    const message = saved.body.message;
    const fieldSource = field => source(`/body/message/${field}`);
    for (const field of ['funder', 'reference']) {
      if (Object.hasOwn(message, field) && !Array.isArray(message[field])) throw new Error(`Invalid held ${field} field`);
    }
    const references = Object.hasOwn(message, 'reference') ? {
      status: message.reference.length ? 'supplied' : 'supplied-empty', value: message.reference, source: fieldSource('reference'),
    } : { status: 'not-supplied', source: source('/body/message') };
    return { doi, status: 'replayed', source: fieldSource('DOI'), references,
      ...(Object.hasOwn(message, 'funder') ? { funders: { value: message.funder, source: fieldSource('funder') } } : {}) };
  });
}

// Deliberately not a general PDF parser. Accept only the pinned, LF-only ASCII
// two-page text dialect below; refuse everything else before previewing rows.
function readHeldPdf(bytes) {
  const text = bytes.toString('latin1');
  const fail = () => { throw new Error('Unsupported held PDF layout'); };
  if (!text.startsWith('%PDF-1.4\n') || /[^\x20-\x7e\n]/u.test(text)) fail();
  const offsets = [];
  let offset = '%PDF-1.4\n'.length;
  const object = (id, pattern) => {
    pattern.lastIndex = offset;
    const match = pattern.exec(text);
    if (!match || match[1] !== String(id)) fail();
    offsets.push(offset);
    offset = pattern.lastIndex;
    return match;
  };
  object(1, /(\d+) 0 obj\n<< \/Type \/Catalog \/Pages 2 0 R >>\nendobj\n/yu);
  object(2, /(\d+) 0 obj\n<< \/Type \/Pages \/Kids \[3 0 R 4 0 R\] \/Count 2 >>\nendobj\n/yu);
  const page = /(\d+) 0 obj\n<< \/Type \/Page \/Parent 2 0 R \/MediaBox \[0 0 612 792\] \/Resources << \/Font << \/F1 5 0 R >> >> \/Contents ([67]) 0 R >>\nendobj\n/yu;
  if (object(3, page)[2] !== '6' || object(4, page)[2] !== '7') fail();
  object(5, /(\d+) 0 obj\n<< \/Type \/Font \/Subtype \/Type1 \/BaseFont \/Helvetica >>\nendobj\n/yu);
  const stream = /(\d+) 0 obj\n<< \/Length (\d{1,5}) >>\nstream\n(BT\n\/F1 12 Tf\n50 740 Td\n[\s\S]*?)endstream\nendobj\n/yu;
  const pages = [6, 7].map(id => {
    const [, , declared, content] = object(id, stream);
    if (Number(declared) !== content.length || !content.endsWith('ET\n')) fail();
    const lines = content.slice('BT\n/F1 12 Tf\n50 740 Td\n'.length, -'ET\n'.length).split('0 -16 Td\n');
    if (lines.length > 40) fail();
    return lines.map(line => {
      const match = /^\(((?:[^()\\\n]|\\[()\\]){1,512})\) Tj\n$/u.exec(line);
      if (!match) fail();
      return match[1].replace(/\\([()\\])/gu, '$1');
    });
  });
  const xref = `xref\n0 8\n0000000000 65535 f \n${offsets.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  if (text.slice(offset) !== `${xref}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`) fail();
  return pages;
}

export function previewHeldPdf({ bytes, manifest, catalog, pageReviews = {} }) {
  if (!Buffer.isBuffer(bytes) || bytes.length > limit || !manifest?.locator || !manifest.permissionRecord ||
      createHash('sha256').update(bytes).digest('hex') !== manifest.sha256) {
    throw new Error('Held PDF bytes and permission record must match the supplied pin');
  }
  const worklist = readHeldPdf(bytes).flatMap((lines, index) => {
    const page = index + 1;
    const { rows } = previewReferences({ text: lines.join('\n'), locator: manifest.locator, catalog, reviews: pageReviews[page] });
    return rows.map(({ source, ...row }) => {
      const pdfSource = { locator: manifest.locator, sourceSha256: manifest.sha256, page, line: source.line };
      return { ...row, source: pdfSource, ...(row.accepted ? { accepted: { ...row.accepted, source: pdfSource } } : {}) };
    });
  });
  return { mode: 'preview-only', permissionRecord: manifest.permissionRecord, worklist };
}
