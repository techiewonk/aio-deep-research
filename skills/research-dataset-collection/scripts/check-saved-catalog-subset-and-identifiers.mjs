// Receipts over fictional local metadata. No acquisition, lookup, or authorization.
function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
const text = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const count = value => Number.isSafeInteger(value) && value >= 0;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function ids(values) {
  requireThat(Array.isArray(values) && values.every(text), 'Expected an ID array.');
  return new Set(values);
}
function uniqueIds(values) {
  const result = ids(values);
  requireThat(result.size === values.length, 'Expected distinct IDs.');
  return result;
}
const difference = (left, right) => [...left].filter(id => !right.has(id));

export function boundedSubsetReceipt(request, manifest) {
  const { release, facet, memoryCapBytes, expected, expectedChunks, expectedSubgroups } = request;
  requireThat(text(release) && text(facet) && count(memoryCapBytes) && memoryCapBytes > 0 &&
    count(expected.rows) && count(expected.columns), 'Invalid subset request.');
  requireThat(manifest.release === release && manifest.facet === facet, 'Subset identity mismatch.');
  const planned = uniqueIds(expectedChunks);
  const buckets = uniqueIds(expectedSubgroups);
  const seenChunks = uniqueIds(manifest.chunks.map(chunk => chunk.id));
  requireThat(difference(seenChunks, planned).length === 0, 'Unexpected chunk.');
  const rowIds = [];
  for (const chunk of manifest.chunks) {
    ids(chunk.rows); // Duplicates across or within chunks remain diagnostic evidence.
    for (const id of chunk.rows) rowIds.push(id);
  }
  const rows = ids(rowIds);
  const columns = uniqueIds(manifest.columnIds);
  const blocked = uniqueIds(manifest.boundBlocked);
  const missingChunks = difference(planned, seenChunks);
  requireThat([...blocked].every(id => missingChunks.includes(id)), 'Bound can explain only missing chunks.');

  const tallies = new Map();
  for (const tally of manifest.subgroups) {
    requireThat(buckets.has(tally.id) && !tallies.has(tally.id) && count(tally.included) && count(tally.excluded), 'Invalid subgroup tally.');
    tallies.set(tally.id, { included: tally.included, excluded: tally.excluded });
  }
  const candidates = manifest.candidates.filter(row => row.release === release && row.facet === facet);
  uniqueIds(candidates.map(row => row.id));
  const selected = candidates.filter(row => row.permission === 'approved-as-recorded').map(row => row.id);
  const withheld = candidates.length - selected.length;
  const unknownPermission = candidates.filter(row => row.permission == null || row.permission === 'unknown').length;
  const exportRows = uniqueIds(manifest.exportRowIds);
  const missingFromExport = difference(rows, exportRows).length;
  const exportOnly = difference(exportRows, rows).length;
  const duplicateRows = rowIds.length - rows.size;
  const coverage = missingChunks.length || duplicateRows || columns.size !== expected.columns || rows.size !== expected.rows ||
    tallies.size !== buckets.size ? 'partial' : 'complete-as-recorded';
  return { release, facet, memoryCapBytes, expected: { rows: expected.rows, columns: expected.columns },
    actual: { rows: rowIds.length, uniqueRows: rows.size, columns: columns.size }, duplicateRows, missingChunks,
    boundBlocked: [...blocked], coverage, selected, withheld, unknownPermission,
    subgroups: [...buckets].map(id => ({ id, ...(tallies.has(id) ? { status: 'recorded', ...tallies.get(id) } : { status: 'missing', included: null, excluded: null }) })),
    exportMatch: { missingFromExport, exportOnly,
      status: missingFromExport || exportOnly || withheld || coverage === 'partial' ? 'match-withheld' : 'matched-as-recorded' } };
}

export function fieldObservationReceipt(attempts, declarations, selection) {
  const attemptIds = uniqueIds(attempts.map(attempt => attempt.id));
  const fields = [];
  const queries = attempts.map(attempt => {
    const { id, source, mode, grain, filters, denominator, asOf, retrievedOn, access, pages } = attempt;
    requireThat([source, mode, grain, filters].every(text) && date(asOf) && date(retrievedOn) && asOf <= retrievedOn &&
      ['recorded', 'denied', 'failed'].includes(access) && Array.isArray(pages), 'Invalid query metadata.');
    if (access !== 'recorded') {
      requireThat(!pages.length && denominator === null, 'Denied or failed query cannot carry results.');
      return { id, source, mode, grain, filters, denominator, asOf, retrievedOn, status: access, coverage: 'unavailable', nextPage: null };
    }
    requireThat(pages.length > 0 && (denominator === null || count(denominator)), 'Invalid recorded query.');
    const rowIds = [];
    for (const [index, page] of pages.entries()) {
      requireThat(page.number === index + 1 && typeof page.hasMore === 'boolean' &&
        (index === pages.length - 1 || page.hasMore), 'Invalid page chain.');
      for (const row of page.rows) {
        rowIds.push(row.id);
        uniqueIds(row.fields.map(field => field.sourceField));
        for (const { sourceField, evidence, value, unit, method } of row.fields) {
          requireThat(text(unit) && ((evidence === 'unknown' && value === null) ||
            (evidence === 'observed' && Number.isFinite(value)) ||
            (evidence === 'estimated' && Number.isFinite(value) && text(method))), 'Invalid field evidence.');
          fields.push({ queryId: id, rowId: row.id, page: page.number, source, sourceField, grain, evidence, value, unit,
            method: evidence === 'estimated' ? method : null });
        }
      }
    }
    uniqueIds(rowIds);
    const nextPage = pages.at(-1).hasMore ? pages.length + 1 : null;
    return { id, source, mode, grain, filters, denominator, asOf, retrievedOn, capturedRows: rowIds.length, nextPage,
      status: nextPage !== null ? 'truncated' : rowIds.length ? 'returned' : 'empty',
      coverage: nextPage !== null ? 'incomplete' : 'terminal-as-recorded' };
  });
  uniqueIds(declarations.map(item => item.source));
  const capabilities = declarations.map(({ source, capability }) => {
    requireThat(text(capability), 'Invalid capability label.');
    return { source, capability, status: queries.some(query => query.source === source) ? 'attempt-listed' : 'declared-unexercised' };
  });
  const selected = selection.map(({ queryId, rowId, sourceField }) => {
    requireThat(attemptIds.has(queryId) && text(rowId) && text(sourceField), 'Invalid selection locator.');
    return fields.find(field => field.queryId === queryId && field.rowId === rowId && field.sourceField === sourceField);
  });
  const reasons = new Set();
  if (selected.length < 2 || selected.some(field => !field)) reasons.add('insufficient-located-fields');
  const located = selected.filter(Boolean);
  if (located.some(field => queries.find(query => query.id === field.queryId).coverage !== 'terminal-as-recorded')) reasons.add('incomplete-coverage');
  if (located.some(field => field.evidence === 'unknown')) reasons.add('unknown-field');
  if (located.some(field => field.evidence !== located[0].evidence)) reasons.add('different-evidence-classes');
  const comparability = field => {
    const query = queries.find(query => query.id === field.queryId);
    return JSON.stringify([field.source, field.sourceField, field.unit, field.method, field.grain, query.mode, query.filters, query.asOf]);
  };
  if (new Set(located.map(comparability)).size > 1) reasons.add('incompatible-source-context');
  return { queries, fields, capabilities,
    pooling: { status: reasons.size ? 'withheld' : 'not-performed', reasons: [...reasons], rank: null } };
}

export function entityFacetReceipt(entities, observations) {
  const entityIds = uniqueIds(entities.map(entity => entity.id));
  const labels = new Map();
  for (const { id, label, jurisdiction } of entities) {
    requireThat(text(label) && text(jurisdiction), 'Invalid place identity.');
    const key = JSON.stringify([label, jurisdiction]);
    requireThat(!labels.has(key), 'Ambiguous place identity.');
    labels.set(key, id);
  }
  const seen = new Set();
  return observations.map(({ label, jurisdiction, variableId, period, facetId, revision, estimate }) => {
    const entityId = labels.get(JSON.stringify([label, jurisdiction]));
    requireThat(entityIds.has(entityId) && [variableId, period, facetId, revision].every(text) &&
      Number.isFinite(estimate), 'Unresolved or invalid facet observation.');
    const key = JSON.stringify([entityId, variableId, period, facetId, revision]);
    requireThat(!seen.has(key), 'Duplicate facet observation.');
    seen.add(key);
    return { entityId, label, jurisdiction, variableId, period, facetId, revision, estimate };
  });
}

export function teachingCrosswalkReceipt(release, targetRevision, hits) {
  requireThat(text(release) && text(targetRevision), 'Pin both catalog revisions.');
  const matching = hits.filter(hit => hit.release === release);
  uniqueIds(matching.map(hit => hit.id));
  return matching.map(({ id, review, reference }) => {
    requireThat(['reviewed', 'unreviewed'].includes(review) && (reference === null ||
      (text(reference?.id) && text(reference.revision))), 'Invalid teaching record.');
    return { id, review, release, targetRevision, referenceId: reference?.id ?? null,
      referenceRevision: reference?.revision ?? null,
      status: reference === null ? 'missing' : reference.revision !== targetRevision ? 'stale' : 'revision-aligned-as-recorded' };
  });
}
