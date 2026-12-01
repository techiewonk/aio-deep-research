import { createHash } from 'node:crypto';
import { previewLibrary } from './check-note-creation-and-attachment-relocation-preview.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const bounded = (value, lo, hi) => Array.isArray(value) && value.length >= lo && value.length <= hi;
const literal = value => typeof value === 'string' && value.length > 0 && value.length <= 160 &&
  value === value.trim() && !/[\p{Cc}\p{Cs}]/u.test(value);
const id = value => literal(value) && /^synthetic:[a-z0-9-]{1,40}$/u.test(value);
const exact = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function readPinned(bytes, pin) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > 32768) {
    throw new Error('Expected 1–32768 held bytes.');
  }
  const held = Buffer.from(bytes);
  if (sha256(held) !== pin) throw new Error('Held SHA-256 mismatch.');
  const text = decoder.decode(held);
  const value = JSON.parse(text);
  if (`${JSON.stringify(value)}\n` !== text) throw new Error('Expected compact JSON plus one LF.');
  return value;
}

// Only this exact wikilink subset is inventoried. No file operations are performed.
export function previewVault(items, snapshot) {
  const preview = previewLibrary(items, snapshot);
  const moves = new Map(preview.operations.filter(op => op.kind === 'move-attachment').map(op => [op.from, op.to]));
  const findings = [...preview.findings];
  for (const [note, bytes] of snapshot) {
    if (!note.startsWith('notes/')) continue;
    const lines = decoder.decode(bytes).split(/\r?\n/u);
    let noteSha256;
    for (const [line, text] of lines.entries()) {
      for (const match of text.matchAll(/(?<!\[)\[\[((?:incoming|archive)\/[a-z][a-z0-9-]{0,31}\.txt)\]\](?!\])/gu)) {
        const path = match[1];
        const destination = moves.get(path);
        if (destination || !snapshot.has(path)) findings.push({
          code: 'stale-wikilink', note, line: line + 1, column: match.index + 1, path,
          ...(destination ? { destination } : {}), noteSha256: (noteSha256 ??= sha256(bytes)),
        });
      }
    }
  }
  return { ...preview, findings };
}

// Exact crosswalk on held fictional records; a stored anchor is not real-world identity verification.
export function reviewAuthority(bytes, pin) {
  const data = readPinned(bytes, pin);
  if (!exact(data, 'entities', 'assertions', 'queries') || !bounded(data.entities, 1, 64) ||
      !bounded(data.assertions, 1, 128) || !bounded(data.queries, 1, 64)) throw new Error('Invalid authority snapshot.');
  const entities = new Map();
  for (const row of data.entities) {
    if (!exact(row, 'id', 'kind', 'name') || !id(row.id) || !literal(row.name) || entities.has(row.id) ||
        !['person', 'university', 'hospital'].includes(row.kind)) throw new Error('Invalid or duplicate entity.');
    entities.set(row.id, row);
  }
  const locators = new Map();
  for (const row of data.assertions) {
    if (!exact(row, 'source', 'locator', 'label', 'entityId', 'reason') ||
        ![row.source, row.locator, row.label, row.reason].every(literal) || !entities.has(row.entityId)) {
      throw new Error('Invalid source assertion.');
    }
    const key = JSON.stringify([row.source, row.locator]);
    if (locators.has(key)) throw new Error('Duplicate source locator.');
    locators.set(key, row);
  }
  const seen = new Set();
  const decisions = data.queries.map(query => {
    if (!exact(query, 'id', 'label', 'anchor') || !id(query.id) || seen.has(query.id) || !literal(query.label)) {
      throw new Error('Invalid or duplicate query.');
    }
    seen.add(query.id);
    let anchor = null;
    if (query.anchor !== null) {
      if (!exact(query.anchor, 'source', 'locator', 'entityId') ||
          ![query.anchor.source, query.anchor.locator].every(literal) || !entities.has(query.anchor.entityId)) {
        throw new Error('Invalid authority anchor.');
      }
      anchor = locators.get(JSON.stringify([query.anchor.source, query.anchor.locator]));
      if (anchor?.entityId !== query.anchor.entityId || anchor.label !== query.label) {
        throw new Error('Anchor does not bind the exact assertion.');
      }
    }
    const assertions = data.assertions.filter(row => row.label === query.label);
    const candidates = [...new Set(assertions.map(row => row.entityId))];
    const corroborated = anchor && assertions.some(row => row.source !== anchor.source && row.entityId === anchor.entityId);
    const status = candidates.length > 1 ? 'ambiguous' : candidates.length === 0 ? 'no-match-in-snapshot' :
      corroborated ? 'anchored-in-snapshot' : 'unverified';
    return { ...query, status, candidates, assertions, acceptedId: status === 'anchored-in-snapshot' ? anchor.entityId : null };
  });
  return { snapshotSha256: pin, entities: data.entities, decisions };
}

// Holdings and pagination metadata cannot establish page evidence, even for the requested ISBN.
export function reviewEditionHoldings(bytes, pin, request) {
  const data = readPinned(bytes, pin);
  const isbn = value => literal(value) && /^synthetic-isbn:[0-9]{13}$/u.test(value);
  const page = value => Number.isInteger(value) && value >= 1 && value <= 10_000;
  if (!exact(data, 'workId', 'catalog', 'editions', 'holdings') || !id(data.workId) || !literal(data.catalog) ||
      !bounded(data.editions, 2, 16) || !bounded(data.holdings, 0, 16)) throw new Error('Invalid edition snapshot.');
  const editions = new Map();
  for (const row of data.editions) {
    if (!exact(row, 'isbn', 'pages', 'locator') || !isbn(row.isbn) || !page(row.pages) ||
        !literal(row.locator) || editions.has(row.isbn)) throw new Error('Invalid or duplicate edition.');
    editions.set(row.isbn, row);
  }
  const holdings = new Map();
  for (const row of data.holdings) {
    if (!exact(row, 'isbn', 'locator') || !literal(row.locator) || !editions.has(row.isbn) || holdings.has(row.isbn)) {
      throw new Error('Invalid or duplicate holding.');
    }
    holdings.set(row.isbn, row);
  }
  if (!exact(request, 'requestedIsbn', 'candidateIsbn', 'page') || !editions.has(request.requestedIsbn) ||
      !editions.has(request.candidateIsbn) || !page(request.page)) throw new Error('Invalid edition request.');
  return {
    snapshotSha256: pin, workId: data.workId, catalog: data.catalog, request: { ...request },
    editions: data.editions.map(row => ({ ...row, holding: holdings.get(row.isbn) ?? null })),
    availability: holdings.has(request.requestedIsbn) ? 'holding-recorded' : 'unavailable-in-snapshot',
    passageStatus: request.requestedIsbn !== request.candidateIsbn ? 'edition-mismatch' : 'page-not-verified',
    pageEvidence: null,
  };
}

// Preserve attribution assertions verbatim; a failed lookup is not an empty result set.
export function reviewVariants(bytes, pin) {
  const data = readPinned(bytes, pin);
  if (!exact(data, 'variants', 'queries') || !bounded(data.variants, 2, 32) ||
      !bounded(data.queries, 1, 64)) throw new Error('Invalid variant snapshot.');
  const variants = new Set();
  for (const row of data.variants) {
    if (!exact(row, 'id', 'title', 'attributions') || !id(row.id) || variants.has(row.id) ||
        !literal(row.title) || !bounded(row.attributions, 1, 16)) throw new Error('Invalid or duplicate variant.');
    const loci = new Set();
    for (const claim of row.attributions) {
      if (!exact(claim, 'name', 'source', 'locator') || ![claim.name, claim.source, claim.locator].every(literal)) {
        throw new Error('Invalid attribution assertion.');
      }
      const key = JSON.stringify([claim.source, claim.locator]);
      if (loci.has(key)) throw new Error('Duplicate attribution locator.');
      loci.add(key);
    }
    variants.add(row.id);
  }
  const queryIds = new Set();
  const queries = data.queries.map(row => {
    if (!exact(row, 'id', 'scope', 'source', 'locator', 'outcome', 'variantIds', 'diagnostic') || !id(row.id) ||
        queryIds.has(row.id) || ![row.scope, row.source, row.locator].every(literal)) throw new Error('Invalid variant query.');
    queryIds.add(row.id);
    if (row.outcome === 'failed' && row.variantIds === null && literal(row.diagnostic)) {
      return { ...row, status: 'query-failed' };
    }
    if (row.outcome !== 'completed' || row.diagnostic !== null || !bounded(row.variantIds, 0, 32) ||
        new Set(row.variantIds).size !== row.variantIds.length || !row.variantIds.every(entry => variants.has(entry))) {
      throw new Error('Invalid query outcome.');
    }
    return { ...row, status: row.variantIds.length ? 'matches-in-snapshot' : 'no-match-in-scope' };
  });
  return {
    snapshotSha256: pin,
    variants: data.variants.map(row => ({ ...row, attributionStatus: new Set(row.attributions.map(a => a.name)).size > 1 ?
      'competing-assertions' : 'recorded-assertions' })),
    queries,
  };
}
