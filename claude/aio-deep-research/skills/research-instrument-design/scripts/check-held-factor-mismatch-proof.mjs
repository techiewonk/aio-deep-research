import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const items = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4'];
const keyedValue = (item, raw) => item === 'A2' ? 8 - raw : raw;
const alphaFloor = 0.85;
const loadingGapFloor = 0.20;
const tetradTolerance = 0.10;
const mean = numbers => numbers.reduce((a, b) => a + b, 0) / numbers.length;

function paritySign(bits) {
  let sign = 1;
  for (; bits; bits &= bits - 1) sign *= -1;
  return sign;
}

// Version 1: exactly 32 fixed records per split; no seed, external data, or input path.
export function fixtureRecords() {
  const makeSplit = split => Array.from({ length: 32 }, (_, row) => {
    const a = paritySign(row & 1);
    const b = a * ((row & 6) === 6 ? -1 : 1);
    const raw = items.map((item, i) => {
      const latent = item.startsWith('A') || (split === 'held' && item === 'B4') ? a : b;
      const score = 4 + 2 * latent + paritySign(row & ((split === 'held' ? 16 : 8) + i));
      return item === 'A2' ? 8 - score : score;
    });
    return { id: `${split}-${row}`, raw };
  });
  return { reference: makeSplit('reference'), held: makeSplit('held') };
}

function inspect(records) {
  const keyed = records.map(({ raw }) => raw.map((value, i) => keyedValue(items[i], value)));
  const center = data => {
    const average = mean(data);
    return data.map(value => value - average);
  };
  const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
  const cols = items.map((_, i) => center(keyed.map(row => row[i])));
  const total = center(keyed.map(row => row.reduce((a, b) => a + b, 0)));
  const variances = cols.map(col => dot(col, col));
  const r = (i, j) => dot(cols[i], cols[j]) / Math.sqrt(variances[i] * variances[j]);
  const alpha = items.length / (items.length - 1) * (1 - variances.reduce((a, b) => a + b, 0) / dot(total, total));

  const itemChecks = items.map((item, i) => {
    const own = [], other = [];
    items.forEach((peer, j) => {
      if (i !== j) (peer[0] === item[0] ? own : other).push(r(i, j));
    });
    const ownMean = mean(own), otherMean = mean(other);
    const gap = ownMean - otherMean;
    return { item, ownMean, otherMean, gap, passes: gap >= loadingGapFloor };
  });
  // For a single common factor with uncorrelated item errors, the off-diagonal
  // correlations factor into loading products; these two products would agree.
  const tetrad = r(0, 1) * r(4, 5) - r(0, 4) * r(1, 5);
  return {
    records: records.length,
    rawSha256: createHash('sha256').update(JSON.stringify(records)).digest('hex'),
    reliability: { cronbachAlpha: alpha, high: alpha >= alphaFloor },
    plannedStructure: { itemChecks, passes: itemChecks.every(check => check.passes) },
    singleFactor: { tetrad, passes: Math.abs(tetrad) <= tetradTolerance },
    reversal: records.map(({ id, raw }, i) => ({ id, raw: raw[1], keyed: keyed[i][1] })),
  };
}

export function fixtureStructuralGate({ plannedStructure, singleFactor }) {
  const reasons = [];
  if (plannedStructure?.passes !== true) reasons.push('held-out-planned-structure-mismatch');
  if (singleFactor?.passes !== true) reasons.push('held-out-single-factor-mismatch');
  return { permitted: reasons.length === 0, reasons };
}

export function checkHeldFactorMismatch() {
  const { reference, held } = fixtureRecords();
  const heldResult = inspect(held);
  return {
    fixtureVersion: 1,
    rules: { alphaFloor, loadingGapFloor, tetradTolerance },
    reference: inspect(reference),
    held: heldResult,
    singleTotalInterpretation: fixtureStructuralGate(heldResult),
    retainedComparisons: [],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(checkHeldFactorMismatch(), null, 2));
}
