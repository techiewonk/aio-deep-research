import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
export const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value);
export const list = value => {
  if (!Array.isArray(value) || value.length > 256) throw new RangeError('Expected at most 256 entries');
  return value;
};
export const counts = values => {
  const out = new Map();
  for (const value of values) out.set(value, (out.get(value) ?? 0) + 1);
  return out;
};

export function unpack(pinned) {
  const { bytes, sha256: expected } = pinned;
  if (typeof bytes !== 'string' || Buffer.byteLength(bytes, 'utf8') > 65536 ||
      typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected) || sha256(bytes) !== expected) {
    throw new TypeError('Fixture digest missing or mismatch');
  }
  return JSON.parse(bytes);
}

export const integer = value => Number.isSafeInteger(value) && Math.abs(value) <= 1_000_000;

export function indexRows(rows) {
  const byId = new Map();
  for (const row of list(rows)) {
    if (!record(row) || !id(row.id) || byId.has(row.id)) throw new TypeError('Invalid or duplicate fixture ID');
    byId.set(row.id, row);
  }
  return byId;
}
