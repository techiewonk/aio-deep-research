import { createHash } from 'node:crypto';

// This checker only opens the bundled fictional fixture, not arbitrary sequence records.
const fixtureSha256 = 'ef4a24648e7cad4cb3c0c5c2addbb7316402838e50fcf61688892293883481c0';

export function openHeldNumberSequences(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > 1024) {
    throw new TypeError('Expected 1–1024 fixture bytes as a Buffer');
  }
  const held = Buffer.from(bytes);
  const sha256 = createHash('sha256').update(held).digest('hex');
  if (sha256 !== fixtureSha256) throw new Error('Fixture SHA-256 mismatch');

  const { entries } = JSON.parse(held.toString('utf8'));
  for (const entry of entries) {
    Object.freeze(entry.terms);
    entry.related.forEach(Object.freeze);
    Object.freeze(entry.related);
    Object.freeze(entry);
  }
  const maxTerms = Math.max(...entries.map(entry => entry.terms.length));

  return Object.freeze({
    sha256,
    identify(prefix, identity) {
      if (!Array.isArray(prefix) || !prefix.length || prefix.length > maxTerms) {
        throw new TypeError(`Expected a prefix of 1–${maxTerms} integers`);
      }
      const terms = Array.from(prefix);
      if (!terms.every(Number.isSafeInteger)) throw new TypeError('Prefix terms must be integers');

      const candidates = entries.filter(entry => terms.length <= entry.terms.length &&
        terms.every((term, index) => term === entry.terms[index]));
      const selected = candidates.find(entry => entry.accession === identity?.accession &&
        entry.offset === identity?.offset) ?? null;
      return { status: selected ? 'verified' : candidates.length ? 'unresolved' : 'no-match', candidates, selected };
    },
  });
}
