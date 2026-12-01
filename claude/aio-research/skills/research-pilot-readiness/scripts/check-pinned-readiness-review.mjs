import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes, 'utf8').digest('hex');
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}(?![\s\S])/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 500;
const fields = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
function requireRecord(ok, message) {
  if (!ok) throw new TypeError(message);
}

// Compact JSON, exact UTF-8 pin. Round-trip equality also rejects duplicate keys.
function pinned({ json, sha256: pin }, keys) {
  requireRecord(typeof json === 'string' && Buffer.byteLength(json) <= 32 * 1024 &&
    Buffer.from(json, 'utf8').toString('utf8') === json && sha256(json) === pin, 'invalid evidence pin or bytes');
  const row = JSON.parse(json);
  requireRecord(JSON.stringify(row) === json && fields(row, ['revision', ...keys]) && token(row.revision), 'invalid compact evidence record');
  return row;
}

function index(rows, key, validate) {
  requireRecord(Array.isArray(rows) && rows.length <= 64, 'expected up to 64 evidence rows');
  const byId = new Map();
  for (const [position, row] of rows.entries()) {
    requireRecord(validate(row) && token(row[key]) && !byId.has(row[key]), 'invalid or repeated evidence row');
    byId.set(row[key], { row, position });
  }
  return byId;
}

// Only source-backed row selections; returned previews are detached from the canonical bytes.
export function reviewExclusion(tablePin, notesPin, { baseSha256, proposed, correction }) {
  const table = pinned(tablePin, ['rows']);
  const notes = pinned(notesPin, ['tableRevision', 'rows']);
  requireRecord(baseSha256 === tablePin.sha256 && notes.tableRevision === table.revision, 'stale table or linked notes');
  const rows = index(table.rows, 'id', row => fields(row, ['id', 'included']) && typeof row.included === 'boolean');
  const links = index(notes.rows, 'id', row => fields(row, ['id', 'recordId', 'exclude', 'reason']) &&
    token(row.recordId) && rows.has(row.recordId) && typeof row.exclude === 'boolean' && text(row.reason));
  const diff = choice => {
    requireRecord(fields(choice, ['recordId', 'noteId']) && rows.has(choice.recordId) && links.has(choice.noteId), 'missing row or note');
    const base = rows.get(choice.recordId);
    const note = links.get(choice.noteId);
    requireRecord(note.row.recordId === choice.recordId && base.row.included, 'note is for a different or already excluded row');
    return { recordId: choice.recordId, before: true, after: false,
      tableLocator: `${table.revision}#/rows/${base.position}/included`,
      source: { locator: `${notes.revision}#/rows/${note.position}`, sha256: notesPin.sha256,
        supportsExclusion: note.row.exclude, reason: note.row.reason } };
  };
  const suggestion = diff(proposed);
  const amendment = correction === null ? null : diff(correction);
  requireRecord(!amendment || amendment.source.supportsExclusion, 'correction lacks supporting source evidence');
  const previewJson = amendment === null ? null : JSON.stringify({ ...table, rows: table.rows.map(row =>
    row.id === amendment.recordId ? { ...row, included: false } : row) });
  // Reject discards the preview, never serializes or writes a new canonical table.
  const rejectedJson = tablePin.json;
  return { suggestion, preview: amendment && { diff: amendment, json: previewJson, sha256: sha256(previewJson) },
    rejection: { json: rejectedJson, sha256: sha256(rejectedJson), retainedPreview: null } };
}

// The stage gate owns cumulative budget and advancement. This companion joins the
// policy result to its criteria pin and retains statistical evidence for a decision.
export function reviewPolicy(criteriaPin, policyPin) {
  const criteria = pinned(criteriaPin, ['effectMin', 'errorMax', 'maxIntervalWidth']);
  const policy = pinned(policyPin, ['criteriaRevision', 'criteriaSha256', 'metrics']);
  requireRecord(policy.criteriaRevision === criteria.revision && policy.criteriaSha256 === criteriaPin.sha256, 'stale policy criteria link');
  const percent = n => Number.isFinite(n) && n >= 0 && n <= 100;
  requireRecord(percent(criteria.effectMin) && percent(criteria.errorMax) && percent(criteria.maxIntervalWidth), 'invalid policy thresholds');
  const metrics = index(policy.metrics, 'id', row => {
    if (fields(row, ['id', 'unit', 'value']) && row.id === 'error') return row.unit === 'percent' && percent(row.value);
    return fields(row, ['id', 'unit', 'value', 'interval']) && row.id === 'gain' && row.unit === 'percentage-point' &&
      Array.isArray(row.interval) && row.interval.length === 2 && [row.value, ...row.interval].every(n => Number.isFinite(n) && Math.abs(n) <= 100) &&
      row.interval[0] <= row.value && row.value <= row.interval[1];
  });
  const measure = (id, compare) => {
    const match = metrics.get(id);
    return match ? { ...match.row, locator: `${policy.revision}#/metrics/${match.position}`, status: compare(match.row.value) ? 'pass' : 'fail' }
      : { id, status: 'missing', locator: null };
  };
  const gain = measure('gain', n => n >= criteria.effectMin);
  const quality = measure('error', n => n <= criteria.errorMax);
  const intervalWidth = gain.interval ? gain.interval[1] - gain.interval[0] : null;
  const wide = intervalWidth !== null && intervalWidth > criteria.maxIntervalWidth;
  const reasons = [];
  if (quality.status === 'fail') reasons.push('hard-quality-constraint-failed');
  if (quality.status === 'missing' || gain.status === 'missing') reasons.push('required-metric-missing');
  if (gain.status === 'fail') reasons.push('effect-target-not-met');
  if (wide) reasons.push('wide-uncertainty');
  const status = quality.status === 'fail' ? 'not-ready'
    : reasons.includes('required-metric-missing') ? 'indeterminate'
    : gain.status === 'fail' ? 'not-ready' : wide ? 'indeterminate' : 'fixture-ready';
  return { status, decision: status === 'not-ready' ? 'no-adopt' : status === 'indeterminate' ? 'extend-or-collect-evidence' : 'queue-fixture-review',
    gain, quality, intervalWidth, reasons, criteriaSha256: criteriaPin.sha256, policySha256: policyPin.sha256 };
}

export function rateDimensions(rubricPin, recordPin) {
  const rubric = pinned(rubricPin, ['dimensions']);
  const record = pinned(recordPin, ['rubricSha256', 'dimensions']);
  requireRecord(record.rubricSha256 === rubricPin.sha256, 'stale anchor record');
  const dimensions = index(rubric.dimensions, 'id', row => fields(row, ['id', 'anchors']) && Array.isArray(row.anchors) &&
    row.anchors.length >= 2 && row.anchors.length <= 8 && row.anchors.every(text) && new Set(row.anchors).size === row.anchors.length);
  const evidence = index(record.dimensions, 'id', row => fields(row, ['id', 'met']) && dimensions.has(row.id) &&
    Array.isArray(row.met) && row.met.length <= dimensions.get(row.id).row.anchors.length && row.met.every(result => typeof result === 'boolean'));
  return [...dimensions.values()].map(({ row: { id, anchors } }) => {
    const match = evidence.get(id);
    const met = match?.row.met ?? [];
    const firstUnmet = anchors.findIndex((_, i) => met[i] !== true);
    return { id, rating: !met.length ? 'unknown' : firstUnmet === -1 ? anchors.length : firstUnmet,
      locator: met.length ? `${record.revision}#/dimensions/${match.position}` : null,
      unmet: firstUnmet < 0 ? [] : anchors.slice(firstUnmet),
      reassessWhen: firstUnmet < 0 ? null : `Supply evidence for: ${anchors[firstUnmet]}` };
  });
}

// Extend the existing denominator fixture with step-level issue IDs and one retest.
export function prioritizeIssues(issuePin) {
  const record = pinned(issuePin, ['task', 'observations', 'retest']);
  requireRecord(text(record.task), 'missing task');
  const observations = index(record.observations, 'id', row => fields(row, ['id', 'step', 'detail', 'recoverable']) &&
    token(row.step) && text(row.detail) && typeof row.recoverable === 'boolean');
  const issues = [...observations.values()].map(({ row, position }) => ({ ...row,
    locator: `${record.revision}#/observations/${position}` })).sort((a, b) => Number(a.recoverable) - Number(b.recoverable));
  const first = issues.find(row => !row.recoverable);
  const { retest } = record;
  requireRecord(first && fields(retest, ['observationId', 'change', 'expected']) && retest.observationId === first.id &&
    text(retest.change) && text(retest.expected), 'retest must address the first blocking observation');
  return { task: record.task, issues, priority: first.id,
    retest: { ...retest, task: record.task, state: 'not-run' } };
}
