import { verifyFirstUse } from './check-scoped-reference-intake-and-numeric-citation-proof.mjs';
export { replayHeldMetadata } from './check-recorded-doi-format-replay.mjs';

// The existing rule checks repeated in-text numbers but treats reference keys as a set.
export function verifyNumericProof(proof) {
  const { style, findings } = verifyFirstUse(proof);
  const seen = new Set();
  const duplicates = new Set();
  for (const key of proof.referenceKeys) {
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  return { style, findings: [...findings, ...Array.from(duplicates, key => ({ code: 'duplicate-reference', key }))] };
}
