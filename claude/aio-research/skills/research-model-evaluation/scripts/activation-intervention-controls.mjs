// Offline checks over invented fixtures. No providers, external data or side effects.
import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const requireThat = (ok, reason) => { if (!ok) throw new Error(reason); };

const frozenLayer = [[1, 2], [3, 4]];
export const activationDigest = digest(frozenLayer);
export function replayIntervention(expectedDigest = activationDigest) {
  if (expectedDigest !== digest(frozenLayer)) throw new Error('activation digest mismatch');
  const layer = 0;
  const token = 1;
  const readout = matrix => ({ proxy: matrix[token][0], downstream: matrix[token][0] - 2 * matrix[token][1] + matrix[0][1] });
  const baseline = readout(frozenLayer);
  const arms = [['patch', [5, 5]], ['sham', [...frozenLayer[token]]]].map(([arm, vector]) => {
    const updated = frozenLayer.map((row, i) => i === token ? vector : row);
    const outputs = readout(updated);
    return { arm, layer, token, vector, outputs, deltas: { proxy: outputs.proxy - baseline.proxy, downstream: outputs.downstream - baseline.downstream } };
  });
  return { activationDigest, layer, token, baseline, arms, generalMechanism: 'unsupported' };
}

// Handwritten arithmetic graph; no model runtime or learned parameters.
export function interventionReceipt(clean, corrupted) {
  const trace = ([a, b]) => ({ encode: [a + b, b], read: [2 * a + 2 * b, b] });
  const c = trace(clean), x = trace(corrupted);
  const score = row => row[0] - row[1];
  const corruptedScore = score(x.read);
  const sites = [{ layer: 'encode', site: 0 }, { layer: 'read', site: 1 }];
  const tolerance = 1e-12;
  const patch = (layer, site, replacement) => {
    const row = [...x[layer]];
    row[site] = replacement;
    return score(layer === 'encode' ? [2 * row[0], row[1]] : row);
  };
  const noOp = patch('encode', 0, x.encode[0]);
  requireThat(Math.abs(noOp - corruptedScore) <= tolerance, 'no-op changed corrupted score');
  return { cleanScore: score(c.read), corruptedScore, noOp, tolerance, sites: sites.map(({ layer, site }) => {
    const patched = patch(layer, site, c[layer][site]);
    return { layer, site, restored: patched, deltaFromCorrupted: patched - corruptedScore };
  }), interpretation: 'Toy graph only; no causal claim beyond this intervention.' };
}
