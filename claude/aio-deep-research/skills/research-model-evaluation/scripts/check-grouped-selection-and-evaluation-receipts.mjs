// Offline checks over invented fixtures. No providers, external data or side effects.
export { replayNested } from './grouped-nested-model-selection.mjs';
export { activationDigest, replayIntervention } from './activation-intervention-controls.mjs';

const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const losses = (ys, ps) => ys.map((y, i) => (y - ps[i]) ** 2);

export function reviewPair(card, sheet) {
  const findings = [];
  if (!card.datasetRevision || card.datasetRevision !== sheet.revision) findings.push({ owner: card.id, field: 'datasetRevision' });
  if (typeof sheet.reuseTerms !== 'string' || !sheet.reuseTerms.trim()) findings.push({ owner: sheet.id, field: 'reuseTerms' });
  return { status: findings.length ? 'blocked' : 'pair-fields-complete', findings };
}

const tasks = [
  { id: 'east', start: 0, goal: 2, episodes: [[1, 1], [1]] },
  { id: 'west', start: 2, goal: 0, episodes: [[-1, -1], [-1], [-1, -1, 0]] },
];
export function replayGrid(scale = 1) {
  if (scale !== 1) throw new Error('action scale mismatch');
  return tasks.map(({ id, start, goal, episodes }) => {
    const successes = episodes.filter(actions => actions.reduce((x, a) => Math.min(2, Math.max(0, x + scale * a)), start) === goal).length;
    return { id, successes, trials: episodes.length, rate: successes / episodes.length };
  });
}

const locations = [
  { id: 'A1', block: 'west', cell: 0, y: 0 }, { id: 'A2', block: 'west', cell: 0, y: 0 },
  { id: 'A3', block: 'west', cell: 1, y: 1 }, { id: 'B1', block: 'east', cell: 2, y: 1 },
  { id: 'B2', block: 'east', cell: 3, y: 0 },
];
export function replaySpatial({ crossed = false, shifted = false } = {}) {
  const pred = (shift, values) => values.map((v, i) => ({ cell: i + (i === 2 ? shift : 0), v }));
  const current = pred(Number(shifted), [0, 1, 1, 1]);
  const alternate = pred(0, [0, 1, 0, 1]);
  const train = locations.slice(0, crossed ? 1 : 3);
  const held = locations.slice(crossed ? 1 : 3);
  const problems = [];
  if (held.some(r => train.some(t => t.cell === r.cell || t.block === r.block))) problems.push('crossed split location or block');
  if (![current, alternate].every(grid => same(grid.map(row => row.cell), [0, 1, 2, 3]))) problems.push('misaligned predictor cells');
  if (problems.length) return { problems, heldOut: null, scenario: null, extrapolation: 'withheld' };
  const cutoff = 0.5 * (mean(train.filter(r => r.y === 0).map(r => current[r.cell].v)) +
    mean(train.filter(r => r.y === 1).map(r => current[r.cell].v)));
  const scored = held.map(r => ({ id: r.id, observed: r.y, current: Number(current[r.cell].v > cutoff), alternate: Number(alternate[r.cell].v > cutoff) }));
  return { problems, heldOut: { rows: scored, accuracy: mean(scored.map(r => Number(r.observed === r.current))) },
    scenario: { scope: 'aligned held-out toy cells only', changed: scored.filter(r => r.current !== r.alternate).map(r => r.id) }, extrapolation: 'withheld' };
}

export function replayOrdering(layerIds = ['a', 'b', 'c', 'd']) {
  const ids = ['a', 'b', 'c', 'd'];
  if (!same(layerIds, ids)) throw new Error('layer ID order mismatch');
  const positions = [0, 2, 3, 5];
  const orders = [0, 3].map(root => ({ root: ids[root], order: ids.map((id, i) => [id, Math.abs(positions[i] - positions[root])])
    .sort((a, b) => a[1] - b[1]).map(([id]) => id) }));
  const first = orders[0].order;
  const second = orders[1].order;
  const reversedPairs = first.reduce((count, a, i) => count + first.slice(i + 1)
    .filter(b => second.indexOf(a) > second.indexOf(b)).length, 0);
  return { orders, reversedPairs, comparablePairs: 6, direction: 'withheld' };
}

export function replayCohort({ cachedRevision = 'v2', overlap = false, late = false } = {}) {
  const problems = [];
  const training = ['workshop-A'];
  const held = [{ id: 'p1', group: overlap ? 'workshop-A' : 'workshop-B', available: late ? 5 : 4, cutoff: 4, p: 0.75, y: 1 },
    { id: 'p2', group: 'workshop-C', available: 3, cutoff: 4, p: 0.25, y: 0 },
    { id: 'p3', group: 'workshop-C', available: 2, cutoff: 3, p: 0.5, y: 0 }];
  if (cachedRevision !== 'v2') problems.push('stale cache');
  if (held.some(r => training.includes(r.group))) problems.push('group overlap');
  if (held.some(r => r.available > r.cutoff)) problems.push('late predictor');
  if (problems.length) return { problems, heldOut: null };
  const calibration = ['[0,0.5)', '[0.5,1]'].map((bin, i) => {
    const selected = held.filter(r => Number(r.p >= 0.5) === i);
    return { bin, n: selected.length, meanPrediction: mean(selected.map(r => r.p)), observedRate: mean(selected.map(r => r.y)) };
  });
  return { problems, heldOut: { cachedRevision, rows: held, brier: mean(losses(held.map(r => r.y), held.map(r => r.p))), calibration } };
}
