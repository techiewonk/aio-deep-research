import { createHash } from 'node:crypto';

// Offline replay only: the caller supplies captured headers and exact body bytes.
const media = new Map([
  ['bibtex', 'application/x-bibtex'],
  ['csl-json', 'application/vnd.citationstyles.csl+json'],
  ['datacite-json', 'application/vnd.api+json'],
]);
const plain = (value, max = 512) => typeof value === 'string' && value.length > 0 &&
  value.length <= max && value === value.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const doi = value => {
  if (typeof value !== 'string' || value.length > 512) return null;
  const bare = value.trim().replace(/^(?:https:\/\/doi\.org\/|doi:\s*)/i, '').toLowerCase();
  return /^10\.\d{4,9}\/[a-z0-9._/-]+$/.test(bare) ? bare : null;
};
const validYear = value => Number.isInteger(value) && value >= 1000 && value <= 9999;
const requireMetadata = condition => { if (!condition) throw new Error('Invalid recorded metadata.'); };

function requireHeldBatch(rows) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 32) throw new Error('Expected 1–32 held responses.');
}
const invalidHeldBody = body => !Buffer.isBuffer(body) || body.length > 64 * 1024;
const invalidHeldContentType = contentType => typeof contentType !== 'string' || contentType.length > 256;
const mediaBase = value => value.split(';', 1)[0].trim().toLowerCase();
const decodeHeldBody = body => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(body);
const hashHeldBody = body => createHash('sha256').update(body).digest('hex');

function parseBibtex(text) {
  // One literal record, braced scalar values only. This is not a general BibTeX parser.
  const lines = text.trim().split(/\r?\n/);
  requireMetadata(/^@article\{[A-Za-z0-9:_-]+,$/i.test(lines.shift()) && lines.pop() === '}');
  const fields = new Map();
  for (const line of lines) {
    const match = /^\s*([a-z]+)\s*=\s*\{([^{}\\]*)\}\s*,?\s*$/i.exec(line);
    const key = match?.[1].toLowerCase();
    requireMetadata(match && !fields.has(key) && plain(match[2]));
    fields.set(key, match[2]);
  }
  const authors = fields.get('author')?.split(' and ').map(name => name.split(', '));
  const year = fields.get('year');
  requireMetadata(authors && authors.length <= 32 && authors.every(pair => pair.length === 2 && pair.every(name => plain(name, 128))) &&
    /^[1-9]\d{3}$/.test(year) && plain(fields.get('title')));
  return { doi: doi(fields.get('doi')), title: fields.get('title'), year: Number(year),
    authors: authors.map(([family, given]) => ({ family, given })) };
}

function parseCsl(data) {
  const date = data.issued?.['date-parts'];
  const year = date?.[0]?.[0];
  requireMetadata(Array.isArray(date) && Array.isArray(date[0]) && validYear(year) && plain(data.title) &&
    Array.isArray(data.author) && data.author.length >= 1 && data.author.length <= 32 &&
    data.author.every(name => plain(name?.family, 128) && plain(name?.given, 128)));
  return { doi: doi(data.DOI), title: data.title, year, authors: data.author.map(({ family, given }) => ({ family, given })) };
}

function parseDataCite({ data }) {
  const a = data?.attributes;
  const identifier = doi(a?.doi);
  const title = a?.titles?.[0]?.title;
  requireMetadata(data?.type === 'dois' && identifier && doi(data.id) === identifier && Array.isArray(a.titles) &&
    plain(title) && a.types?.resourceTypeGeneral === 'Dataset' && plain(a.publisher) && plain(a.version, 128) &&
    validYear(a.publicationYear) && Array.isArray(a.relatedIdentifiers) && a.relatedIdentifiers.length <= 32);
  return { doi: identifier, title, year: a.publicationYear, resourceType: 'Dataset', repository: a.publisher, version: a.version,
    relations: a.relatedIdentifiers.map(link => {
      const related = doi(link?.relatedIdentifier);
      requireMetadata(related && link.relatedIdentifierType === 'DOI' && link.relationType === 'IsSupplementTo');
      return { fromDoi: identifier, type: link.relationType, toDoi: related };
    }) };
}

export function replayRecordedDoi(rows) {
  requireHeldBatch(rows);
  const ids = new Set();
  const responses = rows.map(row => {
    const { id, requestedDoi, requestedFormat, status, contentType, body } = row;
    const expectedDoi = doi(requestedDoi);
    if (!plain(id, 96) || ids.has(id) || !expectedDoi || !media.has(requestedFormat) ||
        !Number.isInteger(status) || status < 100 || status > 599 ||
        invalidHeldContentType(contentType) || invalidHeldBody(body)) {
      throw new Error('Invalid held response envelope.');
    }
    ids.add(id);
    const receipt = { id, requestedDoi, requestedFormat, status, contentType,
      bodySha256: hashHeldBody(body) };
    const rejected = reason => ({ ...receipt, outcome: 'rejected', reason });
    if (status !== 200) return rejected('http-status');
    if (mediaBase(contentType) !== media.get(requestedFormat)) return rejected('media-type');
    let metadata;
    try {
      const text = decodeHeldBody(body);
      metadata = requestedFormat === 'bibtex' ? parseBibtex(text) :
        (requestedFormat === 'csl-json' ? parseCsl : parseDataCite)(JSON.parse(text));
    } catch { return rejected('invalid-metadata'); }
    if (!metadata.doi) return rejected('invalid-metadata');
    if (metadata.doi !== expectedDoi) return rejected('doi-mismatch');
    return { ...receipt, outcome: 'accepted', metadata };
  });

  const byDoi = new Map();
  for (const receipt of responses) {
    if (receipt.outcome !== 'accepted') continue;
    const key = receipt.metadata.doi;
    if (!byDoi.has(key)) byDoi.set(key, []);
    byDoi.get(key).push(receipt);
  }
  const conflicts = [];
  for (const [identifier, records] of byDoi) {
    for (const field of ['title', 'year', 'authors', 'version']) {
      const observed = records.filter(({ metadata }) => Object.hasOwn(metadata, field));
      if (new Set(observed.map(({ metadata }) => JSON.stringify(metadata[field]))).size > 1) {
        conflicts.push({ doi: identifier, field, responseIds: observed.map(({ id }) => id) });
      }
    }
  }
  return { schemaVersion: 1, identityConfirmed: false, responses, conflicts };
}

const extraMedia = new Map([
  ['crossref-json', 'application/json'],
  ['ris', 'application/x-research-info-systems'],
]);
const cslMedia = 'application/vnd.citationstyles.csl+json';

function readRis(text) {
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.shift() !== 'TY  - JOUR' || lines.pop() !== 'ER  - ' || lines.length > 35) throw new Error('RIS profile');
  const fields = new Map();
  const author = [];
  for (const line of lines) {
    const match = /^(DO|TI|PY|AU)  - (.+)$/.exec(line);
    if (!match) throw new Error('RIS field');
    const [, tag, value] = match;
    if (tag === 'AU') {
      const pair = value.split(', ');
      if (pair.length !== 2) throw new Error('RIS author');
      author.push({ family: pair[0], given: pair[1] });
    } else {
      if (fields.has(tag)) throw new Error('Duplicate RIS field');
      fields.set(tag, value);
    }
  }
  const year = fields.get('PY');
  if (!/^[1-9]\d{3}$/.test(year)) throw new Error('RIS year');
  return { DOI: fields.get('DO'), title: fields.get('TI'), author, issued: { 'date-parts': [[Number(year)]] } };
}

function readCrossref(text) {
  const data = JSON.parse(text);
  const message = data?.message;
  if (data?.status !== 'ok' || data['message-type'] !== 'work' ||
      !Array.isArray(message?.title) || message.title.length !== 1) throw new Error('Crossref profile');
  return { DOI: message.DOI, title: message.title[0], author: message.author, issued: message.issued };
}

// Adapt only the two missing formats; the base checker owns DOI matching, outcomes,
// normalized metadata validation, and conflict comparison. Receipts attest original bytes.
export function replayHeldMetadata(rows) {
  requireHeldBatch(rows);
  const projected = rows.map(row => {
    const expected = extraMedia.get(row.requestedFormat);
    if (!expected) return row;
    const { body, contentType, status } = row;
    if (invalidHeldBody(body) || invalidHeldContentType(contentType)) {
      throw new Error('Invalid held response envelope.');
    }
    const matched = mediaBase(contentType) === expected;
    let projection = Buffer.alloc(0);
    if (status === 200 && matched) {
      try {
        const text = decodeHeldBody(body);
        const data = (row.requestedFormat === 'ris' ? readRis : readCrossref)(text);
        const bytes = Buffer.from(JSON.stringify(data));
        if (bytes.length <= 64 * 1024) projection = bytes;
      } catch { /* Empty projection is rejected as invalid metadata. */ }
    }
    return { ...row, requestedFormat: 'csl-json', contentType: matched ? cslMedia : '', body: projection };
  });
  const result = replayRecordedDoi(projected);
  return { ...result, responses: result.responses.map((receipt, index) => {
    const { requestedFormat, contentType, body } = rows[index];
    if (!extraMedia.has(requestedFormat)) return receipt;
    return { ...receipt, requestedFormat, contentType, bodySha256: hashHeldBody(body) };
  }) };
}
