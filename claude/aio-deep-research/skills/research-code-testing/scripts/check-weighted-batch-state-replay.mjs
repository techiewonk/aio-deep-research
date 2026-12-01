import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Only fixed synthetic inputs. The second run has the same values and weights
// but different IDs on the same two eligible rows.
const left = [['a', 2], ['b', 10], ['c', null], ['d', '.a'], ['e', 0], ['f', 12]];
const right = [['b', 3], ['a', 1], ['c', 5], ['d', 7], ['e', 11], ['g', 13]];
const baseline = { left, right };
const revised = {
  left: [['p', 2], ['q', 10], ...left.slice(2)],
  right: [['q', 3], ['p', 1], ...right.slice(2)],
};
const duplicate = { left, right: [...right, ['a', 2]] };
const cases = new Map([
  ['original', [baseline]],
  ['consolidated', [baseline, revised]],
  ['duplicate-key', [duplicate]],
]);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const weightSemantics = 'positive integer frequency weights';

function replay(input) {
  const pin = { inputSha256: sha256(JSON.stringify(input)) };
  const weights = new Map(input.right);
  if (new Set(input.left.map(([id]) => id)).size !== input.left.length ||
      weights.size !== input.right.length) {
    return { ...pin, status: 'failed', reason: 'duplicate merge key', result: null };
  }

  const seen = new Set();
  const merge = { matched: [], leftOnly: [], rightOnly: [] };
  const excluded = { missing: [], nonpositive: [] };
  const sample = [];
  let weightedSum = 0;
  let weightTotal = 0;
  for (const [id, value] of input.left) {
    seen.add(id);
    if (!weights.has(id)) {
      merge.leftOnly.push(id);
      continue;
    }
    merge.matched.push(id);
    if (value === null || value === '.a') {
      excluded.missing.push(id);
      continue;
    }
    if (value <= 0) {
      excluded.nonpositive.push(id);
      continue;
    }
    const weight = weights.get(id);
    sample.push(id);
    weightedSum += value * weight;
    weightTotal += weight;
  }
  merge.rightOnly = [...weights.keys()].filter(id => !seen.has(id));
  sample.sort();
  return { ...pin, status: 'completed', result: {
    merge, excluded, sample, weightSemantics, weightedSum, weightTotal, mean: weightedSum / weightTotal,
  } };
}

const [name, ...extra] = process.argv.slice(2);
if (extra.length || !cases.has(name)) {
  console.error('Usage: check-weighted-batch-state-replay.mjs original|consolidated|duplicate-key');
  process.exitCode = 2;
} else {
  const runs = cases.get(name).map(replay);
  const receipt = {
    schemaVersion: 1,
    case: name,
    checkerSha256: sha256(readFileSync(new URL(import.meta.url))),
    runs,
  };
  if (name === 'consolidated') {
    const [a, b] = runs.map(run => run.result);
    const sameMean = a.mean === b.mean;
    const sameSample = a.sample.length === b.sample.length && a.sample.every((id, i) => id === b.sample[i]);
    receipt.comparison = { sameMean, sameSample, equivalent: sameMean && sameSample };
  }
  if (runs.some(run => run.status === 'failed') || receipt.comparison?.equivalent === false) process.exitCode = 1;
  console.log(JSON.stringify(receipt));
}
