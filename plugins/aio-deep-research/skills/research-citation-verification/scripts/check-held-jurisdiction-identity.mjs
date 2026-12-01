import { createHash } from 'node:crypto';

const MAX_BYTES = 4_096;
const MAX_RECORDS = 16;
const identityFields = ['role', 'jurisdiction', 'court', 'locator', 'date'];
const text = value => typeof value === 'string' && value.trim().length > 0;
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const sameIdentity = (a, b) => identityFields.every(field => a[field] === b[field]);
const sameScope = (a, b) => a.jurisdiction === b.jurisdiction && a.court === b.court;

// The caller supplies the trusted pin and expected date separately from the held bytes.
// This checks a bounded synthetic snapshot, not provenance, access rights, or legal effect.
export function openHeldSnapshot(bytes, { sha256, asOf }) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > MAX_BYTES) {
    throw new Error('Expected 1–4096 original snapshot bytes');
  }
  if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) ||
      createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error('Snapshot SHA-256 mismatch');
  }
  const snapshot = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!date(asOf) || snapshot?.asOf !== asOf || !Array.isArray(snapshot.records) ||
      snapshot.records.length === 0 || snapshot.records.length > MAX_RECORDS) {
    throw new Error('Invalid snapshot date or record count');
  }
  const { records } = snapshot;
  const byId = new Map();
  for (const record of records) {
    if (!text(record?.id) || byId.has(record.id) || !identityFields.every(field => text(record[field])) ||
        !date(record.date) || record.date > asOf || !['text-held', 'metadata-only'].includes(record.access)) {
      throw new Error('Invalid or duplicate record');
    }
    if (records.some(other => other && other !== record && sameIdentity(other, record))) {
      throw new Error('Ambiguous scoped identity');
    }
    if (record.role === 'majority-opinion') {
      if (!text(record.reporterCitation) || record.linkedOpinionId !== undefined) {
        throw new Error('Invalid opinion citation or relation');
      }
    } else if (record.role !== 'docket-register' || record.reporterCitation !== null || !text(record.linkedOpinionId)) {
      throw new Error('Invalid docket locator or relation');
    }
    byId.set(record.id, Object.freeze(record));
  }
  for (const record of records.filter(row => row.role === 'docket-register')) {
    const opinion = byId.get(record.linkedOpinionId);
    if (opinion?.role !== 'majority-opinion' || !sameScope(opinion, record)) {
      throw new Error('Docket must link to an opinion in the same scope');
    }
  }
  return Object.freeze({
    asOf,
    sha256,
    resolve(identity) {
      return identity ? records.find(row => sameIdentity(row, identity)) ?? null : null;
    },
  });
}
