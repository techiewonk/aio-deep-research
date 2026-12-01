import { nonempty, points, sha256 } from './structured-evidence-primitives.mjs';

// The local BioC JSON fixture declares absolute UTF-8 byte offsets for its passages.
export function mapBioCSpan(document, request) {
  if (!nonempty(request.pmid) || document.id !== request.pmid) throw new Error('record ID mismatch');
  const passages = document.passages.filter(item => item.infons?.section_type === request.section);
  const unresolved = reason => ({ state: 'unresolved', reason, locator: null });
  if (passages.length !== 1) return unresolved(passages.length ? 'ambiguous-section' : 'missing-section-mapping');
  const { text, offset } = passages[0];
  const { startByte, endByte } = request;
  if (typeof text !== 'string' || !Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isSafeInteger(startByte) || !Number.isSafeInteger(endByte) || endByte <= startByte) {
    return unresolved('invalid-offset-mapping');
  }
  const chars = points(text);
  const boundaries = new Map([[offset, 0]]);
  let byte = offset;
  for (const [index, char] of chars.entries()) {
    byte += Buffer.byteLength(char);
    boundaries.set(byte, index + 1);
  }
  const start = boundaries.get(startByte);
  const end = boundaries.get(endByte);
  if (start === undefined || end === undefined) return unresolved('invalid-offset-mapping');
  return { state: 'located', excerpt: chars.slice(start, end).join(''), locator: {
    sourceId: document.id, sourceSha256: sha256(JSON.stringify(document)), section: request.section,
    startByte, endByte, start, end, offsetUnit: 'section-relative Unicode code points'
  } };
}
