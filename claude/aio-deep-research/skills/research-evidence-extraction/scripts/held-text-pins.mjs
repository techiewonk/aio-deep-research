import { createHash } from 'node:crypto';

export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const LIMIT = 1024 * 1024;
export const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
export const lines = text => text.split(/\r?\n/);
export const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
export function need(condition, message) { if (!condition) throw new Error(message); }
export function unique(map, key, value) { need(!map.has(key), `Duplicate identity: ${key}`); map.set(key, value); }
export function pinned(bytes, sha256) {
  need(Buffer.isBuffer(bytes) && bytes.length <= LIMIT && digest(bytes) === sha256, 'Invalid or mismatched snapshot');
}
