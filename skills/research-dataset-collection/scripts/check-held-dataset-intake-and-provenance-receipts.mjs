// Receipts over bounded, already-held fictional fixture data. No I/O or action execution.
import { fiscalExtract } from './check-reference-revision-and-snapshot-receipts.mjs';
import { reconcileCachedExtracts } from './check-offline-dataset-metadata-receipts.mjs';

const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(value);
const requireThat = (ok, message) => { if (!ok) throw new TypeError(message); };
function bounded(rows, valid, limit = 64) {
  requireThat(Array.isArray(rows) && rows.length <= limit, 'Invalid or oversized fixture list.');
  const dense = Array.from(rows);
  requireThat(dense.every(valid), 'Invalid fixture entry.');
  return dense;
}
const unique = values => new Set(values).size === values.length;

export function identifierCrosswalk(requests) {
  return bounded(requests, row => token(row?.id) && token(row.scope)).map(({ id, scope, attempts }) => {
    const coverage = [];
    const candidates = [];
    const seen = new Set();
    for (const { provider, release, status, hits } of bounded(attempts, row => token(row?.provider) && token(row.release) &&
      ['returned', 'out-of-scope', 'unavailable'].includes(row.status), 8)) {
      requireThat(!seen.has(provider), 'Duplicate provider attempt.');
      seen.add(provider);
      const rows = bounded(hits, row => token(row?.recordId) && token(row.scope) && token(row.alias) &&
        (row.status === 'active' && row.replacementId === undefined || row.status === 'retired' && token(row.replacementId)));
      requireThat((status === 'returned' || rows.length === 0) && unique(rows.map(row => row.recordId)), 'Inconsistent attempt results.');
      const matching = rows.filter(row => row.scope === scope);
      coverage.push({ provider, release, status: status !== 'returned' ? status : matching.length ? 'matched' :
        rows.length ? 'out-of-scope' : 'no-match' });
      for (const { recordId, alias, status: mapping, replacementId = null } of matching) {
        candidates.push({ recordId, alias, mapping, replacementId, provenance: { provider, release, recordId, field: 'alias' } });
      }
    }
    const mappings = new Set(candidates.map(row => JSON.stringify([row.recordId, row.alias, row.mapping, row.replacementId])));
    const unavailable = coverage.length === 0 || coverage.some(row => row.status === 'unavailable');
    const status = mappings.size > 1 ? 'ambiguous' : unavailable ? 'unavailable' : mappings.size === 1 ?
      candidates[0].mapping === 'retired' ? 'retired-with-replacement' : 'matched' :
      coverage.some(row => row.status === 'no-match') ? 'no-match' : 'out-of-scope';
    return { id, scope, status, candidates, coverage, needsAdjudication: status === 'ambiguous',
      resolvedAlias: status === 'matched' ? candidates[0].alias : null };
  });
}

export function annotationReceipt(rows, accession, build = null) {
  requireThat(token(accession) && (build === null || token(build)), 'Invalid annotation request.');
  const annotations = bounded(rows, row => token(row?.accession) && token(row.release) && token(row.build) &&
    Number.isSafeInteger(row.position) && row.position >= 0)
    .filter(row => row.accession === accession)
    .map(({ release, build, position }) => ({ release, build, position }));
  const hits = annotations.filter(row => row.build === build);
  return { accession, build, annotations, status: build === null ? 'build-required' : hits.length > 1 ? 'ambiguous-build' :
    hits.length === 0 ? 'no-match' : 'matched-as-recorded', selected: hits.length === 1 ? hits[0] : null };
}

export function strictFiscalReceipt(pages) {
  const held = bounded(pages, page => page !== null && typeof page === 'object', 2);
  const receipt = fiscalExtract(held);
  const metadata = { fiscalYear: held[0]?.fiscalYear ?? null, amountUnit: held[0]?.amountUnit ?? null };
  if (receipt.status === 'failed') return { ...receipt, ...metadata };
  const periods = held.flatMap(page => page.rows.map(row => row.period));
  if (!unique(periods)) return { status: 'failed', reason: 'duplicate-period', rows: null, ...metadata };
  return { ...receipt, ...metadata };
}

// Path tokens are compared as manifest strings only; they are never opened.
const member = path => typeof path === 'string' && path.length <= 256 && path.split('/').every(token);
export function stagedInventoryReceipt(expected, staged) {
  const plan = bounded(expected, member);
  const rows = bounded(staged, row => member(row?.path) && ['available', 'placeholder'].includes(row.state));
  requireThat(plan.length > 0 && unique(plan) && unique(rows.map(row => row.path)), 'Invalid inventory identities.');
  const byPath = new Map(rows.map(row => [row.path, row.state]));
  const members = plan.map(path => ({ path, status: !byPath.has(path) ? 'missing' :
    byPath.get(path) === 'placeholder' ? 'placeholder-unavailable' : 'available-as-recorded' }));
  const unexpected = rows.filter(row => !plan.includes(row.path)).map(({ path, state }) => ({ path, state }));
  return { members, unexpected, status: unexpected.length || members.some(row => row.status !== 'available-as-recorded') ?
    'incomplete' : 'complete-as-recorded', replayPerformed: false };
}

export function referenceConditionReceipt(rows) {
  const records = bounded(rows, row => token(row?.id) && token(row.citation) && token(row.condition) && token(row.unit) &&
    (row.calculationRevision == null || token(row.calculationRevision)) && Number.isFinite(row.value), 2)
    .map(({ id, citation, condition, unit, calculationRevision = null, value }) => ({ id, citation, condition, unit,
      calculationRevision, value, joules: unit === 'J' ? value : unit === 'mJ' ? value / 1000 : null }));
  requireThat(records.length === 2 && unique(records.map(row => row.id)), 'Expected two distinct reference records.');
  const reasons = [];
  if (records[0].condition !== records[1].condition) reasons.push('reference-condition-mismatch');
  if (records.some(row => row.calculationRevision === null)) reasons.push('calculation-revision-missing');
  if (records.some(row => row.joules === null)) reasons.push('unsupported-unit');
  return { records, reasons, status: reasons.length ? 'ranking-withheld' : 'comparable-as-recorded' };
}

// Deliberately limited dialect: comma-separated, unquoted cells, LF or CRLF.
export function intakeReceipt({ format, content, checks }) {
  if (format !== 'csv') return { status: 'unsupported' };
  requireThat(typeof content === 'string' && content.length <= 8192, 'Invalid or oversized CSV text.');
  if (/["\u0000]/u.test(content) || /\r(?!\n)/u.test(content)) return { status: 'unsupported' };
  const [head, ...body] = content.replace(/\r?\n$/u, '').split(/\r?\n/u);
  const headers = bounded(head.split(','), token, 32);
  requireThat(unique(headers), 'Duplicate CSV header.');
  const validated = bounded(checks, check => headers.includes(check?.column) && token(check.unit) &&
    typeof check.required === 'boolean', 32);
  requireThat(validated.length > 0 && unique(validated.map(check => check.column)), 'Expected distinct declared checks.');
  const unitByColumn = new Map(validated.map(check => [check.column, { column: check.column, expectedUnit: check.unit,
    missing: 0, unitMismatch: 0 }]));
  const rows = bounded(body, () => true, 128);
  for (const line of rows) {
    const cells = line.split(',');
    requireThat(cells.length === headers.length, 'Inconsistent CSV shape.');
    for (const { column, unit, required } of validated) {
      const value = cells[headers.indexOf(column)].trim();
      if (!value) {
        if (required) unitByColumn.get(column).missing++;
      } else if (value !== unit) unitByColumn.get(column).unitMismatch++;
    }
  }
  return { status: 'profiled', shape: { rows: rows.length, columns: headers.length }, checks: [...unitByColumn.values()] };
}

export function recordedExtractReceipt(left, right, expectedSchemaRevision, grainRows) {
  requireThat([left?.schemaRevision, right?.schemaRevision, expectedSchemaRevision, left?.snapshotId, right?.snapshotId].every(token),
    'Pin the expected schema, recorded schemas and snapshot IDs.');
  const cached = reconcileCachedExtracts(left, right);
  const schemaMismatches = [left, right].filter(row => row.schemaRevision !== expectedSchemaRevision).map(row => row.schemaRevision);
  const differentSnapshots = left.snapshotId !== right.snapshotId;
  const rows = bounded(grainRows, row => token(row?.personId) && /^\d{4}-(0[1-9]|1[0-2])$/u.test(row.month) &&
    ['public', 'suppressed'].includes(row.subgroup), 128);
  const duplicates = rows.length - new Set(rows.map(row => JSON.stringify([row.personId, row.month]))).size;
  const suppressed = rows.filter(row => row.subgroup === 'suppressed').length;
  const reasons = [];
  if (schemaMismatches.length) reasons.push('schema-revision-mismatch');
  if (differentSnapshots) reasons.push('different-snapshots-require-explanation');
  if (cached.queryProvenance !== 'same') reasons.push('query-provenance-not-matched');
  if (cached.outputIdentity !== 'same') reasons.push('output-identity-not-matched');
  if ([cached.left, cached.right].some(row => row.completeness !== 'complete')) reasons.push('incomplete-coverage');
  if (cached.right.rows === null || cached.right.rows !== rows.length) reasons.push('grain-count-not-reconciled');
  if (duplicates) reasons.push('duplicate-person-month');
  if (suppressed) reasons.push('suppressed-subgroup');
  return { ...cached, expectedSchemaRevision, schemaRevisions: [left.schemaRevision, right.schemaRevision],
    snapshotIds: [left.snapshotId, right.snapshotId], duplicates, suppressed, reasons,
    status: schemaMismatches.length ? 'failed' : reasons.length ? 'release-blocked' : 'local-structural-pass',
    releaseAuthorization: 'not-established' };
}

export function linkedMediaReceipt(rows) {
  return bounded(rows, row => token(row?.sourceRecordId) && token(row.mediaId) &&
    ['image', 'attachment', 'video'].includes(row.kind) && ['available', 'denied', 'truncated', 'empty'].includes(row.state))
    .map(({ sourceRecordId, mediaId, kind, state }) => ({ sourceRecordId, mediaId, kind, status: state }));
}
