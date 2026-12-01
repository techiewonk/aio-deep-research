import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isSyntheticId = value => typeof value === 'string' && /^syn-[a-z0-9-]{1,48}(?![\s\S])/.test(value);
const hasFields = (value, ...keys) => value !== null && typeof value === 'object' &&
  [null, Object.prototype].includes(Object.getPrototypeOf(value)) &&
  Reflect.ownKeys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(Object.getOwnPropertyDescriptor(value, key) ?? {}, 'value'));

const policyHeader = 'Synthetic policy\n';

// One fictional clause grammar, not a parser for real policy.
function reportingRequirement(version) {
  if (!hasFields(version, 'revision', 'text') || !isSyntheticId(version.revision) ||
      typeof version.text !== 'string' || version.text.length > 256) {
    throw new Error('Invalid synthetic policy revision');
  }
  const match = /^Synthetic policy\n(Submit the incident report within ([1-9][0-9]{0,2}) days\.)\n?(?![\s\S])/.exec(version.text);
  if (!match) throw new Error('Expected one synthetic reporting clause');
  const [, text, days] = match;
  const start = policyHeader.length;
  return { deadlineDays: Number(days), span: { revision: version.revision, start, end: start + text.length, text } };
}

// Spans are zero-based and end-exclusive, in UTF-16 code units.
export function reviewReportingDeadline(prior, revised, control) {
  const superseded = reportingRequirement(prior);
  const replacement = reportingRequirement(revised);
  if (prior.revision === revised.revision) throw new Error('Expected distinct policy revisions');
  if (superseded.deadlineDays === replacement.deadlineDays) throw new Error('No reporting deadline change');
  if (prior.text.endsWith('\n') !== revised.text.endsWith('\n')) {
    throw new Error('Expected only the reporting deadline to change');
  }
  const oldSpan = superseded.span;
  if (!hasFields(control, 'id', 'mappedTo') || !isSyntheticId(control.id) ||
      !hasFields(control.mappedTo, 'revision', 'start', 'end') ||
      !['revision', 'start', 'end'].every(key => control.mappedTo[key] === oldSpan[key])) {
    throw new Error('Control is not mapped to the exact superseded clause');
  }
  return {
    superseded, replacement,
    staleMappings: [{ controlId: control.id, status: 'stale', mappedTo: oldSpan }],
    actions: [{ controlId: control.id, status: 'open', type: 'review-control-mapping', requirement: replacement.span }],
    complianceCertified: false,
  };
}

// Version 1 carries grant rows only. The pin binds approved fixture bytes, not real authority or live state.
export function reviewAccessBoundary(bytes, fixtureApproval) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > 8192 ||
      !hasFields(fixtureApproval, 'exportId', 'sha256') || !isSyntheticId(fixtureApproval.exportId)) {
    throw new Error('Expected pinned synthetic export bytes');
  }
  // Review the same snapshot we hash, including when the caller uses shared backing memory.
  const snapshot = Buffer.from(bytes);
  const exportSha256 = sha256(snapshot);
  if (exportSha256 !== fixtureApproval.sha256) throw new Error('Expected pinned synthetic export bytes');
  let value;
  try { value = JSON.parse(snapshot.toString('utf8')); }
  catch { throw new Error('Invalid synthetic export JSON'); }
  // Bound the shape before re-encoding; the byte comparison rejects duplicate keys and malformed UTF-8.
  if (!hasFields(value, 'version', 'exportId', 'datasetId', 'classification', 'grants') ||
      value.version !== 1 || value.exportId !== fixtureApproval.exportId ||
      !isSyntheticId(value.datasetId) || value.classification !== 'restricted' ||
      !Array.isArray(value.grants) || value.grants.length < 1 || value.grants.length > 16) {
    throw new Error('Invalid synthetic restricted export');
  }
  const grantIds = new Set();
  const findings = value.grants.map(row => {
    const direct = hasFields(row, 'grantId', 'kind', 'principal') && row.kind === 'direct' && row.principal === 'public';
    const inherited = hasFields(row, 'grantId', 'kind', 'parentId') && row.kind === 'inherited' && isSyntheticId(row.parentId);
    if ((!direct && !inherited) || !isSyntheticId(row.grantId) || grantIds.has(row.grantId)) {
      throw new Error('Invalid synthetic grant row');
    }
    grantIds.add(row.grantId);
    return direct
      ? { grantId: row.grantId, status: 'exposed', reason: 'explicit-public-grant' }
      : { grantId: row.grantId, status: 'unknown', reason: 'parent-policy-not-exported', parentId: row.parentId };
  });
  if (!Buffer.from(`${JSON.stringify(value)}\n`).equals(snapshot)) throw new Error('Invalid synthetic restricted export encoding');
  return {
    evidenceScope: 'synthetic-export-only', exportId: value.exportId, exportSha256,
    datasetId: value.datasetId, classification: value.classification, findings,
    credentialsUsed: false, networkAccessed: false, policyChanged: false, liveStateVerified: false,
  };
}
