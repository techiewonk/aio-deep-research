import { createHash } from 'node:crypto';

const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// A receipt for already extracted text, not a PDF parser or an authorization check.
export function indexCorpus(id, version, sources) {
  const rows = sources.map(({ id, notebookId, section, version, kind, passages }) => Object.freeze({
    id, notebookId, section, version, kind,
    passages: passages === null ? null : Object.freeze(passages.map(({ id, locator, text }) =>
      Object.freeze({ id, locator, text }))),
  }));
  const passageIds = rows.flatMap((s) => s.passages?.map((p) => p.id) ?? []);
  if (new Set(passageIds).size !== passageIds.length) throw new Error('Duplicate passage ID');
  return Object.freeze({ id, version, sha256: digest([id, version, rows]), sources: Object.freeze(rows) });
}

export function retrieve(index, { notebookId, section, version, query, expectedIds = [] }) {
  if (!notebookId || typeof query !== 'string' || !query.trim()) {
    throw new Error('Explicit notebook ID and nonblank query required');
  }
  const scope = { notebookId, section, version };
  const request = { scope, query };
  if (!index) return { status: 'index-unavailable', request, corpus: null, hits: null, coverage: null };
  const scoped = index.sources.filter((s) => s.notebookId === notebookId &&
    (section === undefined || section === s.section) && (version === undefined || version === s.version));
  const pdfs = scoped.filter((s) => s.kind === 'pdf');
  const indexedPdfIds = pdfs.filter((s) => s.passages !== null).map((s) => s.id);
  const missingPdfIds = pdfs.filter((s) => s.passages === null).map((s) => s.id);
  const hits = [];
  for (const { id, kind, version, passages } of scoped) {
    for (const { id: passageId, locator, text } of passages ?? []) {
      const count = text.split(query).length - 1;
      if (count) hits.push({ sourceId: id, passageId, kind, version, locator, text, count });
    }
  }
  hits.sort((a, b) => b.count - a.count || a.passageId.localeCompare(b.passageId, 'en'));
  const expected = [...new Set(expectedIds)];
  const found = expected.filter((id) => hits.some((hit) => hit.passageId === id));
  return {
    status: hits.length ? 'hits' : missingPdfIds.length ? 'partial-zero' : 'checked-zero',
    request, corpus: { id: index.id, version: index.version, sha256: index.sha256 }, hits,
    coverage: { indexedPdfIds, missingPdfIds, expected, found, recall: expected.length ? found.length / expected.length : null },
  };
}

// Fixture claims are verbatim clauses. Require every clause in the selected hits;
// a rank is never a support judgment, and this does not infer paraphrase/entailment.
export function checkVerbatimClaims(receipt, claims) {
  const checks = claims.map((claim) => {
    const hit = receipt.hits?.find(({ text }) => text.split(/(?<=\.)\s+/u).includes(claim));
    return { claim, status: hit ? 'supported-verbatim' : receipt.hits ? 'unsupported' : 'not-checked',
      evidence: hit ? { sourceId: hit.sourceId, passageId: hit.passageId, locator: hit.locator } : null };
  });
  return { status: checks.length && checks.every((c) => c.evidence) ? 'supported-verbatim' : 'no-supported-answer', checks };
}

export function reconcileCsPage(page) {
  const authors = new Map();
  const venues = new Map();
  const works = new Map();
  const unresolvedVenues = [];
  const seen = new Set();
  const add = (map, key, identity, recordId) => {
    if (!map.has(key)) map.set(key, { ...identity, recordIds: [] });
    map.get(key).recordIds.push(recordId);
  };
  for (const { id, author, venue, doi } of page.records) {
    if (seen.has(id)) throw new Error('Duplicate index record ID');
    seen.add(id);
    if (!author.scope || !author.id) throw new Error('Expected a scoped author ID');
    add(authors, JSON.stringify([author.scope, author.id]), author, id);
    if (venue.authorityUrl) add(venues, venue.authorityUrl, venue, id);
    else unresolvedVenues.push({ recordId: id, label: venue.label });
    const key = doi ? doi.trim().toLowerCase() : null;
    add(works, JSON.stringify(key ? ['doi', key] : ['record', id]), { doi: key }, id);
  }
  return { pageStatus: page.hasMore === false ? 'terminal' : 'not-terminal', pageSha256: digest(page),
    authors: [...authors.values()], venues: [...venues.values()], unresolvedVenues, works: [...works.values()] };
}

export function vocabularyBranches(vocabulary, heading, phrase, records) {
  const descendants = new Set([heading]);
  let size;
  do {
    size = descendants.size;
    for (const { term, parent } of vocabulary.edges) if (descendants.has(parent)) descendants.add(term);
  } while (size !== descendants.size);
  const byHeading = (terms) => records.filter((r) => r.headings.some((term) => terms.has(term))).map((r) => r.id);
  return { release: vocabulary.release, heading, phrase,
    exactHeading: byHeading(new Set([heading])), explodedHeading: byHeading(descendants),
    freeText: records.filter((r) => r.abstract.includes(phrase)).map((r) => r.id) };
}

// These two deliberately small dialects describe the same title-only concepts.
// Reject other grammar, rather than interpreting or approving a different query.
export function translateTitleBlocks(blocks, dialect) {
  if (!['square', 'brace'].includes(dialect) || !blocks.length || blocks.some((block) => !block.length ||
      block.some((term) => !/^[a-z]+(?: [a-z]+)*$/u.test(term)))) throw new Error('Unsupported fixture dialect or term');
  return blocks.map((block) => {
    const terms = block.map((term) => dialect === 'square'
      ? `${term.includes(' ') ? `"${term}"` : term}[ti]`
      : term.includes(' ') ? `{${term}}` : term).join(' OR ');
    return dialect === 'square' ? `(${terms})` : `TITLE(${terms})`;
  }).join(' AND ');
}

export function assessTranslation(blocks, attempts, sentinels) {
  const checks = attempts.map(({ id, dialect, submitted, hasMore, recordIds }) => {
    const expectedQuery = translateTitleBlocks(blocks, dialect);
    if (!Object.hasOwn(sentinels, dialect)) throw new Error('Missing reviewed sentinel list');
    return { id, dialect, submitted, expectedQuery,
      constraintStatus: submitted === expectedQuery ? 'preserved' : 'changed',
      missingSentinels: sentinels[dialect].filter((id) => !recordIds.includes(id)), terminal: hasMore === false };
  });
  return { status: checks.length === 2 && new Set(checks.map((c) => c.dialect)).size === 2 &&
      checks.every((c) => c.terminal && c.constraintStatus === 'preserved' && !c.missingSentinels.length)
      ? 'fixture-translation-passed' : 'blocked', checks };
}

export function screeningExports(blocks, attempts, sentinels) {
  if (assessTranslation(blocks, attempts, sentinels).status !== 'fixture-translation-passed') {
    throw new Error('Translation checks must pass before screening handoff');
  }
  return attempts.map((attempt) => ({ id: attempt.id, exportSha256: digest(attempt), status: 'complete', recordIds: [...attempt.recordIds] }));
}
