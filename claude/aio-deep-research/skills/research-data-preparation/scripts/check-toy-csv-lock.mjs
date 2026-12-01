import { jsonDigest as hash, sha256 } from './fixture-digests.mjs';
import { token } from './fixture-tokens.mjs';

const csvRules = 'toy-csv-v1:ascii,comma,unquoted,ordered,lf-or-crlf';

// Intentionally narrow. No quoting, trimming, type coercion, or sorting.
export function parseToyCsv(text) {
  if (typeof text !== 'string' || text.length > 64 * 1024) throw new Error('Unsupported CSV input');
  const normalized = text.replaceAll('\r\n', '\n');
  const lines = normalized.replace(/\n$/, '').split('\n');
  const [columns, ...rows] = lines.map(line => line.split(','));
  if (!columns.every(value => token.test(value)) || new Set(columns).size !== columns.length || !rows.length ||
      rows.some(row => row.length !== columns.length || row.some(value => value !== '' && !token.test(value)))) {
    throw new Error('CSV violates toy-csv-v1');
  }
  return { columns, rows };
}

export function lockToyCsv(text) {
  return { rules: csvRules, rawSha256: sha256(text), logicalSha256: hash([csvRules, parseToyCsv(text)]) };
}

export function verifyToyCsvLock(lock, text) {
  const observed = lockToyCsv(text);
  const reusable = lock?.rules === observed.rules && lock.logicalSha256 === observed.logicalSha256;
  return { reusable, status: reusable ? 'reusable' : 're-lock-required', observed };
}
