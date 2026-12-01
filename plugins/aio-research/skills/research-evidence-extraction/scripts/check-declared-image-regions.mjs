import { sha256 } from './structured-evidence-primitives.mjs';

// Replay annotations for held synthetic image bytes; never acts as OCR or visual review.
export function inspectRegions(image, manifest) {
  const imageSha256 = sha256(image);
  if (imageSha256 !== manifest.imageSha256) throw new Error('image digest mismatch');
  return manifest.regions.map(({ id, box, reference, transcription, blurred }) => {
    const locator = { imageSha256, region: id, box: [...box] };
    const discrepancies = [
      ['minus-sign', /[−]/gu], ['subscript', /[₀-₉]/gu]
    ].filter(([, symbol]) => (reference.match(symbol)?.length ?? 0) > (transcription.match(symbol)?.length ?? 0))
      .map(([name]) => `dropped-${name}`);
    return { locator, transcription, discrepancies,
      state: blurred || transcription !== reference ? 'pending-visual-review' : 'unchanged',
      uncertainty: blurred ? 'blurred-word' : null };
  });
}
