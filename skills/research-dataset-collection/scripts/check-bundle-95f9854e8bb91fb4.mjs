// Pure checks for bounded, already-decoded fictional records. No I/O.
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(value);
const list = (value, max = 64) => Array.isArray(value) && value.length <= max;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

function reference(row) {
  requireThat(object(row) && [row.label, row.accession, row.version, row.method].every(token), 'invalid reference identity');
  const { label, accession, version, method, kind } = row;
  requireThat(kind === 'prediction' || kind === 'experiment', 'invalid reference kind');
  const confidence = Object.hasOwn(row, 'confidence') ? row.confidence : null;
  requireThat(confidence === null || (kind === 'prediction' && Number.isFinite(confidence) && confidence >= 0 && confidence <= 100),
    'invalid prediction confidence');
  requireThat(!Object.hasOwn(row, 'experimentalEvidenceId') || (kind === 'experiment' && token(row.experimentalEvidenceId)),
    'experimental evidence requires an experiment record');
  return { label, accession, version, method, kind, predictionConfidence: confidence,
    experimentalVerification: { status: kind === 'prediction' ? 'not-applicable' :
      Object.hasOwn(row, 'experimentalEvidenceId') ? 'recorded' : 'unknown',
    evidenceId: kind === 'experiment' && Object.hasOwn(row, 'experimentalEvidenceId') ? row.experimentalEvidenceId : null } };
}

export function compareReferences(left, right) {
  const records = [reference(left), reference(right)];
  const differences = ['accession', 'version', 'method', 'kind'].filter(key => records[0][key] !== records[1][key]);
  return { records, differences, identityStatus: differences.length ? 'mismatch' : 'same-declared-identity' };
}

export function selectTeachingRevision(rows, request) {
  const fields = ['accession', 'version', 'format'];
  requireThat(list(rows) && object(request) && fields.every(key => token(request[key])), 'invalid revision request');
  const matches = rows.filter(row => {
    requireThat(object(row) && fields.every(key => token(row[key])), 'invalid revision identity');
    return fields.every(key => row[key] === request[key]);
  });
  requireThat(matches.length <= 1, 'ambiguous revision/format pair');
  if (!matches.length) return { status: 'absent', record: null };
  const row = matches[0];
  requireThat(token(row.method), 'invalid cited method');
  const reported = Object.hasOwn(row, 'resolution');
  requireThat(!reported || row.resolution === null || (Number.isFinite(row.resolution) && row.resolution > 0 && token(row.resolutionUnit)),
    'invalid reported resolution');
  return { status: 'selected', record: { accession: row.accession, version: row.version, format: row.format, method: row.method,
    resolution: reported ? row.resolution : null,
    resolutionStatus: !reported ? 'unknown' : row.resolution === null ? 'not-applicable' : 'reported',
    resolutionUnit: reported && row.resolution !== null ? row.resolutionUnit : null } };
}

export function fiscalExtract(pages) {
  requireThat(list(pages, 2), 'invalid fiscal pages');
  const rows = new Map();
  const fiscalYear = pages[0]?.fiscalYear ?? null;
  const amountUnit = pages[0]?.amountUnit ?? null;
  for (const [index, page] of pages.entries()) {
    requireThat(object(page) && page.number === index + 1 && token(fiscalYear) && token(amountUnit) &&
      page.fiscalYear === fiscalYear && page.amountUnit === amountUnit && list(page.rows) &&
      (index === 0 ? page.terminal === false : page.terminal === true || page.terminal === false || !Object.hasOwn(page, 'terminal')),
    'invalid or inconsistent fiscal metadata');
    for (const row of page.rows) {
      requireThat(object(row) && token(row.period) && Number.isSafeInteger(row.amount), 'invalid fiscal row');
      if (rows.has(row.period) && rows.get(row.period) !== row.amount) {
        return { status: 'failed', reason: 'conflicting-period', period: row.period, rows: null };
      }
      rows.set(row.period, row.amount);
    }
  }
  if (pages.length !== 2 || pages[1].terminal !== true) {
    return { status: 'incomplete', reason: 'terminal-evidence-absent', rows: null };
  }
  return { status: 'complete', fiscalYear, amountUnit,
    rows: Array.from(rows, ([period, amount]) => ({ period, amount })) };
}

const exact = (row, ...keys) => object(row) && Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const snapshotRow = row => exact(row, 'id', 'value') && token(row.id) && Number.isSafeInteger(row.value);
const eventValid = event => object(event) && token(event.id) && (
  event.op === 'delete' ? exact(event, 'op', 'id') :
    ['insert', 'update'].includes(event.op) && exact(event, 'op', 'id', 'value') && Number.isSafeInteger(event.value));

export function refreshSnapshot(snapshot, events) {
  requireThat(list(snapshot, 128) && Array.from(snapshot).every(snapshotRow), 'invalid known-good snapshot');
  const rows = new Map(snapshot.map(({ id, value }) => [id, value]));
  requireThat(rows.size === snapshot.length, 'duplicate snapshot id');
  // Validate the entire batch before staging, so early valid events cannot escape a failed batch.
  if (!list(events) || !Array.from(events).every(eventValid)) {
    return { status: 'failed', reason: 'invalid-event-schema', snapshot };
  }
  for (const event of events) {
    if (event.op === 'delete') rows.delete(event.id);
    else rows.set(event.id, event.value);
  }
  if (rows.size > 128) return { status: 'failed', reason: 'snapshot-too-large', snapshot };
  return { status: 'refreshed', snapshot: [...rows.keys()].sort().map(id => ({ id, value: rows.get(id) })) };
}

const sha256 = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
function indexRecords(rows, key, validate) {
  requireThat(list(rows), `invalid ${key} list`);
  const index = new Map();
  for (const row of rows) {
    requireThat(object(row) && token(row[key]) && validate(row) && !index.has(row[key]), `invalid or duplicate ${key}`);
    index.set(row[key], row);
  }
  return index;
}

export function archiveIssues(manifest) {
  requireThat(object(manifest), 'invalid manifest');
  const projects = indexRecords(manifest.projects, 'accession', () => true);
  const samples = indexRecords(manifest.samples, 'accession', row => token(row.project));
  const runs = indexRecords(manifest.runs, 'accession', row => token(row.sample));
  const files = indexRecords(manifest.files, 'fileId', row => token(row.run) && sha256(row.expectedSha256) &&
    (!Object.hasOwn(row, 'stagedSha256') || sha256(row.stagedSha256)));
  const issues = [];
  for (const row of samples.values()) if (!projects.has(row.project)) {
    issues.push({ code: 'orphan-sample', accession: row.accession, parent: row.project });
  }
  for (const row of runs.values()) if (!samples.has(row.sample)) {
    issues.push({ code: 'orphan-run', accession: row.accession, parent: row.sample });
  }
  for (const row of files.values()) {
    if (!runs.has(row.run)) issues.push({ code: 'orphan-file', fileId: row.fileId, parent: row.run });
    if (!Object.hasOwn(row, 'stagedSha256')) issues.push({ code: 'staged-digest-absent', fileId: row.fileId });
    else if (row.expectedSha256 !== row.stagedSha256) issues.push({ code: 'digest-mismatch', fileId: row.fileId });
  }
  return issues;
}
