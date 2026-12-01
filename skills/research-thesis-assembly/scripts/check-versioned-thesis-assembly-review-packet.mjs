import { createHash } from 'node:crypto';

const need = (condition, message) => { if (!condition) throw new TypeError(message); };
const list = rows => { need(Array.isArray(rows) && rows.length <= 256, 'Expected a bounded record list'); return rows; };
const text = value => typeof value === 'string' && value.length <= 32768 && value.trim().length > 0 && value.isWellFormed();
const fields = (...values) => need(values.every(text), 'Expected nonempty bounded text');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const key = (...parts) => JSON.stringify(parts);
export const revisionOf = text => createHash('sha256').update(text, 'utf8').digest('hex');
const at = ({ artifact, locator }) => ({ artifact, locator });
const insert = (index, id, row) => { need(!index.has(id), `Duplicate record: ${id}`); index.set(id, row); };
const citationTokens = value => [...value.matchAll(/\\cite[A-Za-z]*\{[^{}\r\n]+\}|@[A-Za-z0-9_:-]+/gu)].map(([token]) => token);

// Review exact paragraph snapshots, not rendered pages. Keep the old pin when reopening.
export function reviewVisualSequence(passages, placements) {
  const byPassage = new Map(), figures = new Set(), roles = new Map();
  for (const row of list(passages)) {
    fields(row.chapter, row.locator, row.text);
    insert(byPassage, key(row.chapter, row.locator), row);
  }
  const mappings = list(placements).map(row => {
    fields(row.visual, row.chapter, row.locator, row.role);
    need(!figures.has(row.visual) && digest(row.passageRevision), 'Expected a unique visual and an exact passage revision');
    figures.add(row.visual);
    if (!roles.has(row.role)) roles.set(row.role, []);
    roles.get(row.role).push(row.visual);
    const passage = byPassage.get(key(row.chapter, row.locator));
    const currentRevision = passage ? revisionOf(passage.text) : null;
    return { visual: row.visual, chapter: row.chapter, locator: row.locator, role: row.role,
      mappedRevision: row.passageRevision, currentRevision,
      status: !passage ? 'open-missing-passage' : currentRevision !== row.passageRevision ? 'reopened' : 'current-placement-record' };
  });
  return { mappings, duplicatedRoles: [...roles].filter(([, ids]) => ids.length > 1).map(([role, visuals]) => ({ role, visuals })),
    renderReview: 'not-performed' };
}

// A versioned glossary plus exact term cells and ordered sentence records. No bulk replacement.
export function reviewTerminology({ glossaryRevision, glossary, cells, exceptions, before, after }) {
  fields(glossaryRevision);
  const concepts = new Map(), names = new Map(), exceptionByCell = new Map(), seenCells = new Map();
  for (const row of list(glossary)) {
    fields(row.construct, row.canonical);
    insert(concepts, row.construct, row);
    for (const term of new Set([row.canonical, ...list(row.aliases), ...list(row.obsolete)])) {
      fields(term);
      if (!names.has(term)) names.set(term, []);
      names.get(term).push(row.construct);
    }
  }
  for (const row of list(exceptions)) {
    fields(row.artifact, row.locator, row.term, row.reason);
    need(digest(row.revision), 'Expected an exception pinned to an artifact revision');
    insert(exceptionByCell, key(row.artifact, row.locator), row);
  }
  const cellFindings = list(cells).flatMap(row => {
    fields(row.artifact, row.locator, row.construct, row.term);
    const id = key(row.artifact, row.locator), concept = concepts.get(row.construct);
    need(concept && digest(row.revision), 'Expected a known construct and exact artifact revision');
    insert(seenCells, id, row);
    const exception = exceptionByCell.get(id);
    const location = { ...at(row), revision: row.revision, term: row.term };
    if (exception?.term === row.term && exception.revision === row.revision) {
      return [{ ...location, status: 'named-entity-exception', reason: exception.reason }];
    }
    if (row.term === concept.canonical) return [];
    return [{ ...location, status: concept.obsolete.includes(row.term) ? 'obsolete-term' :
      concept.aliases.includes(row.term) ? 'noncanonical-alias' : 'unlisted-term', canonical: concept.canonical }];
  });
  const sentences = rows => {
    const index = new Map();
    for (const row of list(rows)) {
      fields(row.artifact, row.locator, row.text);
      insert(index, key(row.artifact, row.locator), row);
    }
    return index;
  };
  const oldSentences = sentences(before), newSentences = sentences(after);
  // Ordered sentence identity is part of this comparison; absent, added or rearranged rows require review.
  const sameSequence = key(...oldSentences.keys()) === key(...newSentences.keys());
  const citationChanges = [...new Set([...oldSentences.keys(), ...newSentences.keys()])].flatMap(id => {
    const old = oldSentences.get(id), next = newSentences.get(id);
    const a = citationTokens(old?.text ?? ''), b = citationTokens(next?.text ?? '');
    return key(...a) === key(...b) ? [] : [{ ...at(old ?? next), before: a, after: b }];
  });
  return { glossaryRevision, collisions: [...names].filter(([, owners]) => owners.length > 1).map(([term, constructs]) => ({ term, constructs })),
    cellFindings, citationChanges, citationGate: sameSequence && !citationChanges.length ? 'sentence-citations-preserved' : 'reject-citation-placement',
    writeback: 'not-performed' };
}

export function reviewFormat({ format, draftRevision, rules, sections }) {
  need(['compilation', 'monograph'].includes(format) && digest(draftRevision), 'Expected a format and exact draft revision');
  const locations = new Set(), ruleIds = new Map();
  for (const location of list(sections)) { fields(location); locations.add(location); }
  return { format, draftRevision, rows: list(rules).map(rule => {
    fields(rule.id, rule.revision, rule.location);
    need(['all', 'compilation', 'monograph'].includes(rule.appliesTo), 'Unknown rule scope');
    insert(ruleIds, rule.id, rule);
    return { id: rule.id, revision: rule.revision, location: rule.location,
      status: rule.decision !== 'selected' ? 'open-rule-record' : rule.appliesTo !== 'all' && rule.appliesTo !== format ? 'not-applicable' :
        locations.has(rule.location) ? 'present-in-inventory' : 'missing' };
  }), institutionalConformance: 'not-assessed' };
}

// Plan a bounded copyedit for the existing verify-copyedit command. Exact before/after
// strings and scope decisions are inputs, not judgments inferred from wording.
export function planLanguageEdit(source, edits) {
  fields(source);
  const bytes = Buffer.from(source), rows = [], pieces = [], ids = new Map();
  let cursor = 0;
  for (const row of list(edits)) {
    fields(row.id, row.before, row.after);
    insert(ids, row.id, row);
    need(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/u.test(row.id) && Number.isSafeInteger(row.start) && row.start >= cursor, 'Invalid edit locator');
    const end = row.start + Buffer.byteLength(row.before);
    need(bytes.subarray(row.start, end).equals(Buffer.from(row.before)), 'Edit does not bind the exact source bytes');
    const decision = row.scope === 'wording-only' ? 'approved' : 'declined';
    pieces.push(bytes.subarray(cursor, row.start), Buffer.from(decision === 'approved' ? row.after : row.before));
    cursor = end;
    rows.push({ id: row.id, start: row.start, end, before: row.before, after: row.after, decision });
  }
  pieces.push(bytes.subarray(cursor));
  const candidate = Buffer.concat(pieces).toString('utf8');
  return { candidate, worklist: { kind: 'scoped-copyedit-worklist', schemaVersion: 1,
    sourceSha256: revisionOf(source), candidateSha256: revisionOf(candidate), edits: rows },
    semanticReview: 'not-assessed', writeback: 'not-performed' };
}

export function reviewFrontMatter({ body, abstracts, ancillary, fieldsRequired }) {
  const locate = row => { fields(row.artifact, row.locator); need(digest(row.revision), 'Expected an exact artifact revision'); return { ...at(row), revision: row.revision }; };
  const reference = locate(body);
  need(Number.isSafeInteger(body.sampleCount) && body.sampleCount >= 0, 'Expected a nonnegative body count');
  const byLocale = new Map();
  for (const row of list(abstracts)) {
    fields(row.locale);
    const location = locate(row);
    const observed = Number.isSafeInteger(row.sampleCount) && row.sampleCount >= 0 ? row.sampleCount : null;
    insert(byLocale, row.locale, { ...location, locale: row.locale, observed, expected: body.sampleCount,
      status: observed === null ? 'open-count-not-recorded' : observed === body.sampleCount ? 'match' : 'sample-count-mismatch' });
  }
  const missingFields = list(fieldsRequired).flatMap(row => {
    fields(row.field, row.locator, row.ruleRevision);
    return Object.hasOwn(ancillary.values, row.field) && text(ancillary.values[row.field]) ? [] :
      [{ artifact: ancillary.artifact, revision: ancillary.revision, field: row.field, locator: row.locator, ruleRevision: row.ruleRevision }];
  });
  locate(ancillary);
  return { reference, abstracts: ['zh', 'en'].map(locale => byLocale.get(locale) ?? { locale, status: 'open-abstract-not-recorded' }),
    missingFields, writeback: 'not-performed' };
}

// Mechanical preview only: replace one exact ordinary TeX citation in one pinned passage.
// A conceptual row is never a source for a mechanical replacement.
export function previewSourceAlignment({ markdown, tex, citation, conceptual, symbols }) {
  const pin = row => { fields(row.artifact, row.locator, row.text); return { ...at(row), revision: revisionOf(row.text) }; };
  const md = pin(markdown), target = pin(tex), meanings = new Map();
  for (const row of list(symbols)) {
    fields(row.chapter, row.locator, row.symbol, row.meaning);
    need(digest(row.revision), 'Expected exact symbol source revision');
    if (!meanings.has(row.symbol)) meanings.set(row.symbol, []);
    meanings.get(row.symbol).push({ ...row });
  }
  const conflicts = [...meanings].filter(([, rows]) => new Set(rows.map(row => row.meaning)).size > 1)
    .map(([symbol, occurrences]) => ({ symbol, occurrences }));
  const held = list(conceptual).map(row => {
    fields(row.locator, row.description);
    return { ...row, artifact: target.artifact, revision: target.revision, status: 'return-to-markdown-review' };
  });
  const cite = /^\\cite\{[A-Za-z0-9_:-]+\}$/u;
  const count = (passage, token) => citationTokens(passage).filter(value => value === token).length;
  const valid = citation?.decision === 'recorded-mechanical-preview' && citation.markdownRevision === md.revision &&
    citation.texRevision === target.revision && citation.markdownArtifact === md.artifact && citation.texArtifact === target.artifact &&
    citation.markdownLocator === md.locator && citation.texLocator === target.locator &&
    typeof citation.before === 'string' && typeof citation.after === 'string' && cite.test(citation.before) && cite.test(citation.after) &&
    citation.before !== citation.after && count(tex.text, citation.before) === 1 && count(markdown.text, citation.after) === 1 &&
    !count(tex.text, citation.after) && !count(markdown.text, citation.before) && tex.text.split(citation.before).length === 2;
  // Do not edit inside an equation. This narrow path refuses multiline or unsupported $ math.
  let preview = null;
  if (valid && !/%|\\(?:\[|\(|begin\b|end\b)|\$\$/u.test(tex.text)) {
    const math = /\$(?:\\.|[^$\\\r\n])+\$/gu;
    const stripped = tex.text.replace(math, '');
    if (!stripped.includes('$') && stripped.includes(citation.before)) {
      preview = { ...target, before: citation.before, after: citation.after, text: tex.text.replace(citation.before, () => citation.after) };
    }
  }
  return { markdown: md, tex: target, preview, held, conflicts, writeback: conflicts.length || held.length || !preview ? 'blocked' : 'not-performed',
    authorization: 'not-assessed' };
}

export function planReconstruction({ sources, backgroundDestinations, bridges, method, notation }) {
  fields(notation.revision);
  const byId = new Map(), byRole = new Map(), destinations = new Map();
  for (const row of list(backgroundDestinations)) {
    fields(row.content, row.destination);
    insert(destinations, row.content, row);
  }
  for (const row of list(sources)) {
    fields(row.id, row.source, row.locator, row.revision, row.question, row.content);
    need(['background', 'figure', 'method', 'paper'].includes(row.role) && ['reuse', 'rewrite'].includes(row.intent), 'Invalid reconstruction source role or reuse intent');
    insert(byId, row.id, row);
    const scope = key(row.question, row.role, row.content);
    if (!byRole.has(scope)) byRole.set(scope, []);
    byRole.get(scope).push({ ...row });
  }
  const plans = [...byRole.values()].map(rows => {
    const [{ question, role, content }] = rows;
    const versionConflict = ['figure', 'paper'].includes(role) && (new Set(rows.map(row => row.revision)).size > 1 || rows.some(row => row.superseded === true));
    return { question, role, content, sources: rows,
      ...(role === 'background' ? { destination: destinations.get(content)?.destination ?? null,
        rationale: rows.length > 1 ? 'Consolidate duplicate background; retain all source locators.' : 'Place background at its designated destination.' } : {}),
      status: versionConflict ? 'hold-version-conflict-and-rewrite' : role === 'background' && !destinations.has(content) ? 'open-destination' : 'planned' };
  });
  const dependencies = list(bridges).map(row => {
    fields(row.from, row.to, row.locator, row.question);
    return { ...row, status: text(row.text) ? 'bridge-recorded' : 'missing-bridge' };
  });
  const source = byId.get(method.sourceId);
  need(source?.role === 'method', 'Expected a pinned method source');
  fields(method.destination, method.locator, method.draft, source.detail);
  const checkedReferences = list(method.references).map(id => {
    fields(id);
    return { id, status: list(notation.references).includes(id) && method.notationRevision === notation.revision ? 'listed-at-notation-revision' : 'open-notation-reference' };
  });
  return { plans, dependencies, method: { source: { ...source }, destination: method.destination, locator: method.locator,
    reuseLabel: source.intent, proposedDetail: method.draft.includes(source.detail) ? null : source.detail,
    notationRevision: notation.revision, checkedReferences }, writeback: 'not-performed' };
}
