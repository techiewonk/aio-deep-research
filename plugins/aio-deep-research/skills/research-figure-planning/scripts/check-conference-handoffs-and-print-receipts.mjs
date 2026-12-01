import { digest } from './check-offline-figure-handoffs.mjs';

const nonblank = value => typeof value === 'string' && value.trim().length > 0;
const sha256 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const pinned = file => sha256(file?.sha256) && (typeof file.bytes === 'string' || Buffer.isBuffer(file.bytes)) &&
  digest(file.bytes) === file.sha256;

export function draftConferenceHandoff(study) {
  if (!pinned(study)) throw new Error('Study revision does not match');
  const { question, findings, nullFinding, limitation } = JSON.parse(study.bytes);
  if (!nonblank(question) || !nonblank(limitation) || !nonblank(nullFinding?.text) || !nonblank(nullFinding.locator) ||
      !Array.isArray(findings) || findings.length !== 2 || findings.some(f =>
        !nonblank(f?.label) || !Number.isFinite(f.value) || !nonblank(f.unit) || !nonblank(f.locator)) ||
      new Set(findings.map(f => f.locator)).size !== findings.length) {
    throw new Error('Two located results, a located null and a limitation are required');
  }
  const result = () => findings.map(({ label, value, unit, locator }) => ({
    text: `${label}: ${value} ${unit}.`, locator,
  }));
  const caveat = () => ({ nullFinding: { text: nullFinding.text, locator: nullFinding.locator }, limitation });
  const draft = () => ({ studySha256: study.sha256, scope: 'local-draft', release: 'unapproved-for-release' });
  return {
    outline: { ...draft(), segments: [
      { seconds: 45, question }, { seconds: 165, results: result() }, { seconds: 90, ...caveat() },
    ] },
    poster: { ...draft(), panels: { question, results: result(), ...caveat() } },
    plainLanguage: { ...draft(), question, results: result(), ...caveat() },
  };
}

const positive = n => Number.isFinite(n) && n > 0;
const box = b => Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1];
const inside = (b, outer) => b[0] >= outer[0] && b[1] >= outer[1] && b[2] <= outer[2] && b[3] <= outer[3];

// The observations must come from the pinned export. This function does not parse or render PDFs.
export function posterPrintReceipt({ asset, printable, spec, observation }) {
  const issues = [];
  if (!pinned(asset)) issues.push('source-asset-pin');
  if (!pinned(printable)) issues.push('printable-pin');
  if (!positive(spec?.widthMm) || !positive(spec.heightMm) || !positive(spec.minLabelPt) ||
      !sha256(spec.expectedAssetSha256)) throw new Error('Physical size, minimum label size and held asset pin are required');
  if (spec.expectedAssetSha256 !== asset?.sha256) issues.push('unexpected-source-asset');
  if (issues.length || !observation || observation.printableSha256 !== printable.sha256 || observation.scale !== 1) {
    return { status: 'untested', issues: [...issues, 'missing-or-stale-print-observation'] };
  }
  if (observation.placedAssetSha256 !== asset.sha256) issues.push('placed-asset-not-bound');
  const { mediaBoxPt: media, trimBoxPt: trim } = observation;
  const dimensionsPt = [spec.widthMm * 72 / 25.4, spec.heightMm * 72 / 25.4];
  if (!box(media) || dimensionsPt.some((expected, i) => Math.abs(media[i + 2] - media[i] - expected) > 0.05)) {
    issues.push('wrong-media-box');
  }
  if (!box(trim) || !box(media) || !inside(trim, media)) issues.push('invalid-trim-box');
  for (const [name, observed] of [['caption', observation.caption], ['footer', observation.footer]]) {
    if (!box(trim) || !box(observed?.boundsPt) || !inside(observed.boundsPt, trim) || observed.clipped !== false) {
      issues.push(`${name}-clipped-or-unobserved`);
    }
  }
  if (!positive(observation.minObservedLabelPt) || observation.minObservedLabelPt < spec.minLabelPt) {
    issues.push('undersized-or-unobserved-label');
  }
  return issues.length ? { status: 'blocked', issues } : {
    status: 'supplied-record-only', issues: [], assetSha256: asset.sha256, printableSha256: printable.sha256,
  };
}

export const hypotheticalPrompt = 'Predict the direction: if the hypothetical bundle size rises above 2, will the card count rise, fall, or stay the same?';
export function hypotheticalReadout(bundleSize) {
  if (!Number.isInteger(bundleSize) || bundleSize < 1 || bundleSize > 3) throw new Error('Choose a whole number from 1 to 3');
  const bundles = 4;
  const count = bundles * bundleSize;
  const delta = count - bundles * 2;
  const [direction, mark] = delta < 0 ? ['down', '↓'] : delta > 0 ? ['up', '↑'] : ['unchanged', '→'];
  return { count, delta, direction, mark, text: `Hypothetical: ${count} cards; ${direction} relative to 8.` };
}

function mountHypotheticalExplainer(root) {
  root.innerHTML = `<p>${hypotheticalPrompt}</p>
<label>Hypothetical bundle size (1–3); change to reveal
<input type="range" min="1" max="3" step="1" value="2"></label>
<p><span data-direction aria-hidden="true"></span> <output aria-live="polite"></output></p>`;
  const control = root.querySelector('input');
  const direction = root.querySelector('[data-direction]');
  const readout = root.querySelector('output');
  control.addEventListener('input', () => {
    const result = hypotheticalReadout(control.valueAsNumber);
    direction.textContent = result.mark;
    readout.textContent = result.text;
  });
}

// Only fixed, local code is serialized; the page does not accept caller-supplied markup.
export function hypotheticalExplainerPage() {
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Hypothetical Card Count</title>
<main><h1>Hypothetical card count</h1><div id="explainer"></div></main>
<script>
const hypotheticalPrompt = ${JSON.stringify(hypotheticalPrompt)};
${hypotheticalReadout}
${mountHypotheticalExplainer}
mountHypotheticalExplainer(document.getElementById('explainer'));
</script></html>`;
}
