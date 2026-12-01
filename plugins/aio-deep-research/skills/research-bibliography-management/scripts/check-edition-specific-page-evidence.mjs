import { createHash } from 'node:crypto';

const MAX_SNAPSHOT_BYTES = 4096;
const isDigest = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value) && value.length === 64;
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);
const isEditionId = value => matches(value, /^synthetic-isbn:[0-9]{13}(?![\s\S])/u);
const isPage = value => Number.isInteger(value) && value >= 1 && value <= 10_000;

function hasFields(value, ...fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function validAccess(access) {
  if (access?.kind === 'analog-holding') {
    return hasFields(access, 'kind', 'holdingId') &&
      matches(access.holdingId, /^synthetic-holding:[a-z0-9-]{1,40}(?![\s\S])/u);
  }
  return hasFields(access, 'kind', 'sourceSha256') && access.kind === 'local-full-text' &&
    isDigest(access.sourceSha256);
}

// Replay one bounded, synthetic metadata snapshot. No filesystem or provider access.
export function checkEditionSpecificPageEvidence(bytes, snapshotSha256, request) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > MAX_SNAPSHOT_BYTES) {
    throw new Error('Expected 1–4096 snapshot bytes.');
  }
  // Use one byte copy for both hashing and parsing.
  const snapshotBytes = Buffer.from(bytes);
  if (!isDigest(snapshotSha256) || createHash('sha256').update(snapshotBytes).digest('hex') !== snapshotSha256) {
    throw new Error('Snapshot SHA-256 mismatch.');
  }
  const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(snapshotBytes));
  if (!hasFields(snapshot, 'schemaVersion', 'workId', 'editions', 'pageReport') || snapshot.schemaVersion !== 1 ||
      !matches(snapshot.workId, /^synthetic-work:[a-z0-9-]{1,40}(?![\s\S])/u) ||
      !Array.isArray(snapshot.editions) || snapshot.editions.length !== 2) {
    throw new Error('Expected one synthetic work and two editions.');
  }
  const { workId, editions, pageReport } = snapshot;
  if (!editions.every(edition => hasFields(edition, 'editionId', 'access') &&
      isEditionId(edition.editionId) && validAccess(edition.access)) ||
      new Set(editions.map(edition => edition.editionId)).size !== 2) {
    throw new Error('Expected distinct synthetic editions with valid access records.');
  }
  if (!hasFields(pageReport, 'editionId', 'sourceSha256', 'physicalPage', 'printedPageLabel', 'textSha256') ||
      !editions.some(edition => edition.editionId === pageReport.editionId) ||
      !isDigest(pageReport.sourceSha256) || !isPage(pageReport.physicalPage) ||
      !(pageReport.printedPageLabel === null || matches(pageReport.printedPageLabel, /^[a-z0-9-]{1,16}(?![\s\S])/iu)) ||
      !isDigest(pageReport.textSha256)) {
    throw new Error('Invalid synthetic page report.');
  }
  if (!hasFields(request, 'editionId', 'physicalPage') || !isEditionId(request.editionId) || !isPage(request.physicalPage)) {
    throw new Error('Expected an exact edition ID and one-based physical page.');
  }

  const selected = editions.find(edition => edition.editionId === request.editionId);
  const result = {
    snapshotSha256, workId, request: { ...request },
    editions: editions.map(({ editionId, access }) => ({
      editionId, access,
      fullTextStatus: access.kind === 'analog-holding' ? 'not-retrieved' : 'retrieved',
    })),
    pageEvidence: null,
  };
  if (!selected) return { ...result, status: 'edition-not-listed' };
  if (selected.access.kind === 'analog-holding') return { ...result, status: 'edition-not-retrieved' };
  if (pageReport.editionId !== selected.editionId) return { ...result, status: 'page-edition-mismatch' };
  if (pageReport.sourceSha256 !== selected.access.sourceSha256) return { ...result, status: 'page-source-mismatch' };
  if (pageReport.physicalPage !== request.physicalPage) return { ...result, status: 'page-not-checked' };
  return { ...result, status: 'recorded', pageEvidence: pageReport };
}
