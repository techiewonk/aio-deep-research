// Pure receipt builders for prepared local records, not importers or adjudicators.
export function crosswalk({ vocabularyRevision, indexRevision, rows, index }) {
  return rows.map(row => {
    const receipt = { vocabularyRevision, indexRevision, row };
    if (!Array.isArray(row.ids) || row.ids.some(id => typeof id !== 'string' || !id)) {
      return { ...receipt, status: 'malformed', candidates: null };
    }
    const candidates = [...new Set(row.ids)].map(id => ({ id, studies: index.get(id) ?? null }));
    const [first] = candidates;
    const status = candidates.length === 0 ? 'no-match' : candidates.length > 1 ? 'ambiguous'
      : row.sourceId === first.id && row.sourceLocator && first.studies?.length ? 'confirmed' : 'tentative';
    return { ...receipt, status, candidates };
  });
}

export function terminology({ revision, vocabulary, record, mentions }) {
  const span = ([start, end]) => {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > record.text.length) {
      throw new RangeError('invalid held span');
    }
    return { locator: record.locator, start, end, text: record.text.slice(start, end) };
  };
  return mentions.map(({ mention, context, negation }) => {
    const located = span(mention);
    const clause = context ? span(context) : null;
    if (clause && (clause.start > located.start || clause.end < located.end)) throw new RangeError('context excludes mention');
    const alternatives = vocabulary.get(located.text) ?? [];
    // The fixture supplies literal cues and a scoped negation span; this does not parse prose.
    const matches = clause ? alternatives.filter(({ cue }) => cue && clause.text.includes(cue)) : [];
    const marker = negation ? span(negation) : null;
    if (marker && (!clause || marker.start < clause.start || marker.end > clause.end)) throw new RangeError('negation outside context');
    return { revision, mention: located, context: clause, alternatives, term: matches.length === 1 ? matches[0].id : null,
      polarity: marker ? 'negated' : matches.length === 1 ? 'present' : 'unknown', negation: marker };
  });
}

export function datedLedger(asOf, events) {
  return { asOf, jurisdictions: [...new Set(events.map(event => event.jurisdiction))].map(jurisdiction => {
    const records = events.filter(event => event.jurisdiction === jurisdiction);
    const conflict = records.some(a => a.date <= asOf && records.some(b =>
      a.event === b.event && (a.date !== b.date || a.state !== b.state)));
    const eligible = records.filter(event => event.date <= asOf);
    const latest = eligible.reduce((date, event) => event.date > date ? event.date : date, '');
    const states = new Set(eligible.filter(event => event.date === latest).map(event => event.state));
    return { jurisdiction, records, status: conflict || states.size > 1 ? 'unresolved' : [...states][0] ?? 'unknown' };
  }) };
}

export function filingLedger(filings) {
  const facts = new Map();
  for (const filing of filings) {
    for (const fact of filing.facts) {
      const context = [fact.entity, fact.concept, fact.unit, fact.period,
        Object.entries(fact.dimensions).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)];
      const key = JSON.stringify(context);
      if (!facts.has(key)) facts.set(key, { context, records: [] });
      facts.get(key).records.push({ filingId: filing.id, revision: filing.revision, value: fact.value, locator: fact.locator });
    }
  }
  return { filings, contexts: [...facts.values()] };
}

export function guidanceReceipt({ query, revision, expectedPages, pages }) {
  const saved = pages.map(page => page.number);
  const rows = pages.flatMap(page => page.rows.map(row => ({ ...row, page: page.number })));
  const titleKey = title => title.trim().toLowerCase();
  return { query, revision, saved, missing: expectedPages.filter(page => !saved.includes(page)),
    rows: rows.map(row => ({ ...row, possibleDuplicates: rows.filter(other => other !== row &&
      titleKey(other.title) === titleKey(row.title)).map(other => other.locator) })) };
}

export function annotationReceipt(exports) {
  const assertions = new Set(exports.map(row => row.assertion).filter(assertion => assertion != null));
  return { records: exports, status: assertions.size > 1 ? 'discordant' : 'unresolved', consensus: null };
}

export function ocrReceipt(pages, thresholds) {
  const records = pages.map(page => {
    if (page.raw == null) return { ...page, state: 'unavailable' };
    const tokens = [...page.raw.matchAll(/\S+/gu)];
    const threshold = thresholds[page.declared];
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new RangeError('invalid language threshold');
    const corrections = page.edits.map(({ start, end, replacement }) => {
      const token = tokens.find(token => token.index === start && start + token[0].length === end);
      if (!token || typeof replacement !== 'string' || !/^\S+$/u.test(replacement) || replacement === token[0]) {
        throw new RangeError('invalid token correction');
      }
      return { start, end, replacement, raw: token[0], locator: page.locator };
    }).sort((a, b) => a.start - b.start);
    if (corrections.some((edit, i) => i && edit.start < corrections[i - 1].end)) throw new RangeError('overlapping corrections');
    let corrected = page.raw;
    for (const { start, end, replacement } of corrections.slice().reverse()) {
      corrected = corrected.slice(0, start) + replacement + corrected.slice(end);
    }
    const rate = tokens.length ? corrections.length / tokens.length : 0;
    return { ...page, corrections, corrected, rate, threshold, state: 'held', flags: [
      ...(page.observed && page.declared !== page.observed ? ['language-disagreement'] : []),
      ...(rate > threshold ? ['high-change'] : []),
    ] };
  });
  return { records, read: records.filter(page => page.state === 'held').map(page => page.number),
    resume: records.filter(page => page.state === 'unavailable').map(page => page.number).sort((a, b) => a - b)[0] ?? null };
}

export function paperAnswer({ paperId, version, passages, questions }) {
  const scope = passages.filter(passage => passage.version === version && passage.paperId === paperId);
  return { paperId, version, reviewed: scope.map(passage => passage.locator), answers: questions.map(({ id, selection }) => {
    const passage = scope.find(passage => passage.locator === selection?.locator && passage.text === selection?.quote);
    return passage && typeof selection.answer === 'string' && selection.answer && passage.text.includes(selection.answer)
      ? { id, state: 'quoted-answer', value: selection.answer, locator: passage.locator, quote: passage.text }
      : { id, state: 'unknown' };
  }) };
}

export function codeField(record, field, rule) {
  if (!rule.applicable.includes(record.design)) return { state: 'not-applicable', scope: record.designLocator };
  const matches = record.observations.filter(row => row.field === field && rule.kinds.includes(row.kind));
  if (matches.length) return { state: new Set(matches.map(row => row.value)).size > 1 ? 'unresolved' : 'reported', evidence: matches };
  return { state: record.unavailable.includes(field) ? 'unavailable' : 'unreported', scope: record.scope };
}

export function pilotRevision(records, before, after, change) {
  const fields = Object.keys(before.rules);
  if (fields.length !== Object.keys(after.rules).length || fields.some(field => !Object.hasOwn(after.rules, field))) {
    throw new RangeError('this replay requires the same fields in both codebook revisions');
  }
  const affected = fields.filter(field => ['applicable', 'kinds'].some(key => {
    const a = new Set(before.rules[field][key]);
    const b = new Set(after.rules[field][key]);
    return a.size !== b.size || [...a].some(value => !b.has(value));
  }));
  return { before: before.revision, after: after.revision, change, affected, rows: records.map(record => ({
    id: record.id, initial: Object.fromEntries(fields.map(field => [field, codeField(record, field, before.rules[field])])),
    recoded: Object.fromEntries(affected.map(field => [field, codeField(record, field, after.rules[field])])),
  })) };
}

export function aggregateReceipt(rows) {
  const measureKey = row => JSON.stringify([row.population, row.period, row.unit]);
  const denominatorKnown = row => Number.isFinite(row.denominator) && row.denominator > 0;
  const indicators = rows.filter(row => row.kind === 'indicator');
  const comparable = indicators.length > 1 && indicators.every(row => row.population && row.period && row.unit && denominatorKnown(row)) &&
    new Set(indicators.map(measureKey)).size === 1;
  return { rows: rows.map(row => ({ ...row, incidence: row.kind === 'report-count'
    ? denominatorKnown(row) ? 'not-assessed' : 'blocked-no-denominator' : 'not-applicable' })),
    pooledRate: comparable ? 'not-assessed' : 'blocked-incompatible-or-incomplete' };
}
