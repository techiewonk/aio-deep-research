// Offline replay of the bounded worksheet schema; never executes a query.
export function resolveAlias(alias, rows, knownIds) {
  const candidates = [...new Set(rows.filter(row => row.alias === alias).map(row => row.id))].sort();
  if (candidates.length === 1 && knownIds.has(candidates[0])) {
    return { alias, status: 'resolved', id: candidates[0], candidates };
  }
  return { alias, status: 'unresolved', id: null, candidates,
    reason: candidates.length > 1 ? 'conflicting-alias' : candidates.length ? 'target-not-held' : 'alias-not-held' };
}

// A failed resume stays in the attempt ledger but cannot replace accepted pages.
export function replayPages(search, attempts = []) {
  const pages = [...search.pages];
  const seenIds = () => new Set(pages.flatMap(page => page.rows.map(row => row.id)));
  const resumeAttempts = [];
  let nextPage = 1;
  for (const page of pages) {
    if (page.number !== nextPage++ || typeof page.hasMore !== 'boolean' ||
        (page !== pages.at(-1) && !page.hasMore)) throw new Error('Invalid held page chain');
  }
  for (const page of attempts) {
    let outcome = 'accepted';
    if (page.number !== nextPage || pages.at(-1)?.hasMore === false || typeof page.hasMore !== 'boolean') {
      outcome = 'invalid-continuation';
    } else if (!page.hasMore) {
      const prospective = new Set([...seenIds(), ...page.rows.map(row => row.id)]);
      if (search.expectedIds.some(id => !prospective.has(id))) outcome = 'missing-sentinel';
    }
    resumeAttempts.push({ page, outcome });
    if (outcome === 'accepted') { pages.push(page); nextPage++; }
  }
  const ids = seenIds();
  const missing = search.expectedIds.filter(id => !ids.has(id));
  const terminal = pages.at(-1)?.hasMore === false;
  return { submitted: search.submitted, translation: search.translation, pages, resumeAttempts,
    ids: [...ids], missing, nextPage: terminal ? null : nextPage,
    coverage: terminal && !missing.length ? 'complete-held-window' : 'incomplete' };
}

export function reconcileBatches(batches, aliases) {
  const known = new Set(batches.flatMap(batch => batch.summaries.map(row => row.id)));
  const attempts = new Map();
  for (const batch of batches) {
    const supplied = new Set(batch.summaries.map(row => row.id));
    for (const id of batch.requested) {
      if (!attempts.has(id)) attempts.set(id, []);
      attempts.get(id).push({ batch: batch.id, summary: supplied.has(id) ? 'held' : 'absent' });
    }
  }
  return [...attempts].map(([id, history]) => ({ id, history,
    identity: known.has(id) ? { status: 'resolved', id } : resolveAlias(id, aliases, known),
    summary: history.some(entry => entry.summary === 'held') ? 'held' : 'absent' }));
}

export function bilingualWorksheet(exports, blocked, excerpts, pdfPages) {
  const works = new Map();
  for (const entry of exports) {
    for (const row of entry.rows) {
      // Only the declared exact fixture identifier + version permits a merge.
      const key = row.exactId && row.version ? JSON.stringify(['exact', row.exactId, row.version]) :
        JSON.stringify(['unlinked', entry.index, row.id]);
      if (!works.has(key)) works.set(key, []);
      works.get(key).push({ index: entry.index, id: row.id });
    }
  }
  const themes = excerpts.map(({ theme, index, id, pdf, page, text }) => {
    const source = pdfPages.filter(row => row.index === index && row.id === id && row.pdf === pdf && row.page === page);
    if (!exports.some(entry => entry.index === index && entry.rows.some(row => row.id === id)) ||
        !pdf || !Number.isSafeInteger(page) || page < 1 || !text.trim() ||
        source.length !== 1 || !source[0].text.includes(text)) throw new Error('Invalid held PDF excerpt');
    return { theme, index, id, pdf, page, text };
  });
  return { queries: exports.map(({ index, language, native, translated }) => ({ index, language, native, translated })),
    sightings: [...works.values()], unique: works.size, unsearched: { ...blocked, status: 'unsearched' }, themes };
}

function entity(raw, kind) {
  const match = /^https:\/\/openalex\.org\/([WIA][1-9]\d*)$/.exec(raw);
  const prefix = { work: 'W', institution: 'I', author: 'A' }[kind];
  if (!match || !match[1].startsWith(prefix)) throw new Error(`Invalid ${kind} ID`);
  return { kind, id: match[1] };
}

export function openAlexReceipt(window) {
  const coverage = replayPages({ pages: window.pages, expectedIds: [] });
  const held = window.pages.flatMap(page => page.rows);
  const publications = held.map(row => ({ work: entity(row.id, 'work'), title: row.title.trim(), year: row.publication_year }));
  const knownAuthors = new Set(window.authorIds.map(raw => entity(raw, 'author').id));
  const aliases = window.aliases.map(row => ({ alias: row.alias, id: entity(row.id, 'author').id }));
  const affiliations = held.flatMap(row => row.affiliations.map(affiliation => {
    const { date, authorAlias } = affiliation;
    const parsed = new Date(`${date}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== date) throw new Error('Invalid affiliation date');
    return { work: entity(row.id, 'work'), institution: entity(affiliation.institution_id, 'institution'),
      date, author: resolveAlias(authorAlias, aliases, knownAuthors) };
  }));
  const observed = new Set(publications.map(row => row.work.id)).size;
  const complete = coverage.coverage === 'complete-held-window';
  return { publications, affiliations, nextPage: coverage.nextPage,
    aggregate: { metric: 'unique-works', observed, status: complete ? 'exact-held-window' : 'incomplete',
      exact: complete ? observed : null } };
}

export function mapConcepts(concepts, sourceExport, targetExport, expectedIds) {
  const quote = term => {
    if (typeof term !== 'string' || !/^[A-Za-z ]+$/.test(term)) throw new Error('Invalid toy term');
    return `"${term}"`;
  };
  const losses = [];
  const blocks = concepts.map(({ id, mesh, freeText, proximity }) => {
    const left = freeText.map(term => `${quote(term)}[Title/Abstract]`);
    const right = freeText.map(term => `TIAB(${quote(term)})`);
    if (proximity) {
      const { terms: [a, b], distance } = proximity;
      if (!Number.isInteger(distance) || distance < 1) throw new Error('Invalid toy proximity distance');
      left.push(`${quote(`${a} ${b}`)}[Title/Abstract:~${distance}]`);
      right.push(`(TIAB(${quote(a)}) AND TIAB(${quote(b)}))`);
      losses.push({ concept: id, operator: `proximity:${distance}`, replacement: 'AND (distance not enforced)' });
    }
    return { id, source: `(${quote(mesh)}[MeSH Terms] OR ${left.join(' OR ')})`,
      target: `(CONTROLLED(${quote(mesh)}) OR ${right.join(' OR ')})` };
  });
  const source = blocks.map(row => row.source).join(' AND ');
  const target = blocks.map(row => row.target).join(' AND ');
  if (sourceExport.submitted !== source || targetExport.submitted !== target) throw new Error('Concept export query mismatch');
  return { blocks, source, target, losses,
    sentinels: expectedIds.map(id => ({ id, source: sourceExport.ids.includes(id), target: targetExport.ids.includes(id) })) };
}

export function controlledMetadata(search) {
  const replay = replayPages(search);
  const exact = new Map();
  const unlinked = [];
  for (const { number, rows } of replay.pages) {
    for (const { pmid, ...row } of rows) {
      const evidence = { page: number, ...row };
      if (typeof pmid !== 'string' || !/^[1-9]\d*$/.test(pmid)) { unlinked.push(evidence); continue; }
      if (!exact.has(pmid)) exact.set(pmid, []);
      exact.get(pmid).push(evidence);
    }
  }
  return { coverage: replay.coverage, nextPage: replay.nextPage,
    exact: [...exact].map(([pmid, sightings]) => ({ pmid, sightings })), unlinked };
}
