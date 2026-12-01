// Offline metadata receipts. No file, query, provider, or action is invoked.
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 160 && value.trim() === value;
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const oneOf = (value, ...choices) => choices.includes(value);
function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
function bounded(list) {
  requireThat(Array.isArray(list) && list.length <= 32, 'Expected at most 32 fixture entries.');
  return Array.from(list);
}
function fileIdentity(file) {
  requireThat(text(file?.fileId) && text(file.filename) && oneOf(file.access, 'public', 'restricted', 'unknown'),
    'Invalid file metadata.');
  return { fileId: file.fileId, filename: file.filename, access: file.access };
}

export function repositoryReceipt(records, request) {
  requireThat(text(request?.repository) && text(request.recordId) && text(request.version) && text(request.fileId),
    'Exact repository, record, version and file identifiers are required.');
  const normalized = bounded(records).map(row => {
    requireThat(text(row?.repository) && text(row.datasetId) && text(row.recordId) && text(row.version) &&
      oneOf(row.kind, 'release', 'draft', 'concept') &&
      (row.confirmedId === undefined || text(row.confirmedId)), 'Invalid repository metadata.');
    const files = bounded(row.files).map(fileIdentity);
    requireThat(new Set(files.map(file => file.fileId)).size === files.length, 'Duplicate file ID in one record version.');
    const { repository, datasetId, recordId, version, kind, confirmedId = null } = row;
    return { repository, datasetId, recordId, version, kind, confirmedId, files };
  });
  const { repository, recordId, version, fileId } = request;
  const matches = normalized.filter(row => row.repository === repository && row.recordId === recordId && row.version === version);
  const base = { requested: { repository, recordId, version, fileId }, record: null, file: null,
    restrictedTwins: [], transferred: false };
  if (matches.length !== 1) return { ...base, status: matches.length ? 'ambiguous-record' : 'record-absent' };

  const [matched] = matches;
  const { files, confirmedId, ...record } = matched;
  const file = files.find(entry => entry.fileId === fileId) ?? null;
  const recordedRelease = record.kind === 'release' && confirmedId !== null;
  const restrictedTwins = file === null ? [] : normalized
    .filter(row => row.repository === repository && row.datasetId === record.datasetId)
    .flatMap(row => row.files.filter(entry => entry !== file && entry.filename === file.filename && entry.access === 'restricted')
      .map(entry => ({ recordId: row.recordId, version: row.version, ...entry })));
  return { ...base, record: { ...record, confirmedId: recordedRelease ? confirmedId : null }, file, restrictedTwins,
    status: !recordedRelease ? `${record.kind}-not-confirmed` : file === null ? 'file-absent' : 'release-file-as-recorded' };
}

function extractMetadata(row) {
  requireThat(text(row?.id) && (row.querySha256 === undefined || digest(row.querySha256)) &&
    (row.outputSha256 === undefined || digest(row.outputSha256)) &&
    oneOf(row.coverage, 'complete', 'capped', 'unknown', 'absent', 'failed') &&
    (row.rows === undefined || (Number.isSafeInteger(row.rows) && row.rows >= 0)) &&
    (row.coverage === 'complete' ? row.rows !== undefined && digest(row.outputSha256) :
      row.coverage === 'capped' || row.rows === undefined), 'Invalid cached extract metadata.');
  const { id, querySha256 = null, outputSha256 = null, rows = null, coverage } = row;
  return { id, querySha256, outputSha256, rows, completeness: coverage === 'capped' ? 'incomplete' : coverage,
    rowState: coverage === 'complete' ? (rows === 0 ? 'verified-zero-as-recorded' : 'count-as-recorded') :
      coverage === 'capped' ? (rows === null ? 'unknown' : 'partial-count') : coverage };
}

export function reconcileCachedExtracts(left, right) {
  const a = extractMetadata(left);
  const b = extractMetadata(right);
  const relation = (x, y) => x === null || y === null ? 'unknown' : x === y ? 'same' : 'distinct';
  return { left: a, right: b, queryProvenance: relation(a.querySha256, b.querySha256),
    outputIdentity: relation(a.outputSha256, b.outputSha256), replayEquivalence: 'not-established', replayPerformed: false };
}

function measure(row) {
  requireThat(text(row?.productCode) && text(row.variableCode) && text(row.label) && text(row.geographyVintage) &&
    text(row.geographyLevel) && oneOf(row.kind, 'estimate', 'enumeration'), 'Invalid measure metadata.');
  const { productCode, variableCode, label, geographyVintage, geographyLevel, kind } = row;
  return { productCode, variableCode, label, geographyVintage, geographyLevel, kind };
}

export function measureCompatibility(left, right) {
  const a = measure(left);
  const b = measure(right);
  const reasons = [];
  if (a.geographyVintage !== b.geographyVintage) reasons.push('geography-vintage-mismatch');
  if (a.geographyLevel !== b.geographyLevel) reasons.push('geography-level-mismatch');
  if (a.kind !== b.kind) reasons.push('measure-kind-mismatch');
  if (a.productCode !== b.productCode || a.variableCode !== b.variableCode) reasons.push('measure-code-mismatch');
  return { left: a, right: b, status: reasons.length ? 'join-rejected' : 'metadata-aligned', reasons, joinPerformed: false };
}

export function microdataReceipt(spec, readyExport) {
  requireThat(text(spec?.requestId) && text(spec.collection) && text(spec.sample) && text(spec.codebookRevision) &&
    oneOf(spec.status, 'saved', 'pending', 'ready') && oneOf(spec.approval, 'approved-as-recorded', 'unapproved', 'unknown'),
    'Invalid extract specification.');
  const variables = bounded(spec.variables);
  requireThat(variables.length > 0 && variables.every(text) && new Set(variables).size === variables.length,
    'Expected distinct variable codes.');
  const { requestId, collection, sample, codebookRevision, status, approval } = spec;
  const base = { spec: { requestId, collection, sample, codebookRevision, variables, status, approval },
    export: null, requestPerformed: false, transferred: false };
  if (status !== 'ready') return { ...base, status: `${status}-unperformed` };
  if (approval !== 'approved-as-recorded') return { ...base, status: 'ready-approval-not-recorded' };
  if (readyExport === undefined) return { ...base, status: 'export-absent' };

  const { exportId, requestId: linkedRequest, codebook } = readyExport ?? {};
  requireThat(text(exportId) && text(linkedRequest) && text(codebook?.collection) && text(codebook.sample) &&
    text(codebook.revision), 'Invalid ready export metadata.');
  const receipt = { ...base, export: { exportId, requestId: linkedRequest,
    codebook: { collection: codebook.collection, sample: codebook.sample, revision: codebook.revision } } };
  if (linkedRequest !== requestId) return { ...receipt, status: 'request-mismatch' };
  if (codebook.collection !== collection || codebook.sample !== sample || codebook.revision !== codebookRevision) {
    return { ...receipt, status: 'codebook-mismatch' };
  }
  return { ...receipt, status: 'matches-as-recorded' };
}
