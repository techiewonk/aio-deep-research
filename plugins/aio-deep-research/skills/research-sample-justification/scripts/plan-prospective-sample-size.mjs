import { pathToFileURL } from 'node:url';

const maxUnits = 1_000_000_000;
const maxBytes = 32 * 1024;
const labels = ['revision', 'outcome', 'unit', 'effectBasis', 'varianceBasis'];
const pairedFields = ['differenceVariance', 'marginalSd', 'correlation'];

function requireRecord(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field} must be an object.`);
  }
}

function onlyFields(value, fields, field) {
  requireRecord(value, field);
  for (const key of Object.keys(value)) {
    if (!fields.includes(key)) throw new Error(`Unexpected field in ${field}: ${key}`);
  }
}

function positive(value, field) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${field} must be positive and finite.`);
  return value;
}

function integer(value, min, field) {
  if (!Number.isInteger(value) || value < min || value > maxUnits) {
    throw new Error(`${field} must be an integer between ${min} and ${maxUnits}.`);
  }
  return value;
}

// Integrate the normal density using its convergent series on [0, |z|].
// At |z| >= 8 the omitted tail is below 7e-16, far below the supported inputs.
function normalCdf(z) {
  const x = Math.abs(z);
  if (x >= 8) return z < 0 ? 0 : 1;
  let term = x;
  let sum = term;
  for (let k = 3; ; k += 2) {
    term *= x * x / k;
    const next = sum + term;
    if (next === sum) break;
    sum = next;
  }
  const offset = sum * Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  return Math.max(0, Math.min(1, 0.5 + (z < 0 ? -offset : offset)));
}

function criticalValue(alpha) {
  let low = 0;
  let high = 8;
  for (let i = 0; i < 55; i++) {
    const midpoint = (low + high) / 2;
    if (normalCdf(-midpoint) > alpha / 2) low = midpoint;
    else high = midpoint;
  }
  return (low + high) / 2;
}

function smallestCount(powerAt, target) {
  if (powerAt(maxUnits) < target) throw new Error('Target power exceeds the supported sample-size range.');
  let low = 1;
  let high = maxUnits;
  while (low < high) {
    const midpoint = low + Math.floor((high - low) / 2);
    if (powerAt(midpoint) >= target) high = midpoint;
    else low = midpoint + 1;
  }
  return low;
}

function differenceSd(input) {
  if (Object.hasOwn(input, 'differenceVariance')) {
    if (Object.hasOwn(input, 'marginalSd') || Object.hasOwn(input, 'correlation')) {
      throw new Error('Use either differenceVariance or marginalSd with correlation, not both.');
    }
    return Math.sqrt(positive(input.differenceVariance, 'differenceVariance'));
  }
  const { correlation, marginalSd } = input;
  if (!Number.isFinite(correlation) || correlation < -1 || correlation >= 1) {
    throw new Error('Paired planning requires differenceVariance or marginalSd with correlation in [-1, 1).');
  }
  return positive(marginalSd, 'marginalSd') * Math.sqrt(2 * (1 - correlation));
}

// Integer attrition fraction; exact ceiling also avoids floating-point ties.
function inflate(n, attrition) {
  const denominator = BigInt(attrition.denominator - attrition.numerator);
  return integer(Number((BigInt(n) * BigInt(attrition.denominator) + denominator - 1n) / denominator),
    1, 'recruitment target');
}

const arms = perArm => ({ perArm, total: 2 * perArm });
const pairs = n => ({ pairs: n });

export function planProspectiveSample(input) {
  requireRecord(input, 'declaration');
  const { design } = input;
  if (design === 'survival' || design === 'non-inferiority') {
    const key = design === 'survival' ? 'eventProbability' : 'margin';
    const valid = Object.hasOwn(input, key) && Number.isFinite(input[key]) &&
      input[key] > 0 && (design !== 'survival' || input[key] <= 1);
    return { design, status: valid ? 'unsupported' : 'blocked', missingOrInvalid: valid ? [] : [key],
      analyzable: null, recruits: null };
  }
  if (!['independent', 'clustered', 'paired'].includes(design)) throw new Error('Unrecognized design.');
  const paired = design === 'paired';
  const clustered = design === 'clustered';
  onlyFields(input, ['design', 'effect', 'alpha', 'targetPower', 'attrition', ...labels,
    ...(paired ? pairedFields : ['sd']), ...(clustered ? ['clusterSize', 'icc'] : [])], 'declaration');
  for (const label of labels) {
    if (!Object.hasOwn(input, label) || typeof input[label] !== 'string' || !input[label].trim() ||
        input[label].length > 512) throw new Error(`${label} must be nonblank text of at most 512 characters.`);
  }
  const { alpha, targetPower, effect, attrition } = input;
  if (!Number.isFinite(alpha) || alpha < 1e-6 || alpha > 0.5 || !Number.isFinite(targetPower) ||
      targetPower <= alpha || targetPower > 0.999999) {
    throw new Error('Use alpha in [0.000001, 0.5] and targetPower greater than alpha and at most 0.999999.');
  }
  positive(effect, 'effect');
  onlyFields(attrition, ['numerator', 'denominator'], 'attrition');
  integer(attrition.denominator, 1, 'attrition denominator');
  integer(attrition.numerator, 0, 'attrition numerator');
  if (attrition.numerator >= attrition.denominator) throw new Error('Attrition must be less than one.');

  const sd = positive(paired ? differenceSd(input) : input.sd, 'analysis SD');
  const standardizedEffect = positive(effect / sd, 'standardized effect');
  const critical = criticalValue(alpha);
  const powerAt = n => {
    const shift = standardizedEffect * Math.sqrt(n / (paired ? 1 : 2));
    return n === 0 ? alpha : Math.min(1, normalCdf(shift - critical) + normalCdf(-shift - critical));
  };
  const n = smallestCount(powerAt, targetPower);
  const count = paired ? pairs : arms;
  const assumptions = { ...input, attrition: { ...attrition }, analysisSd: sd,
    test: paired ? 'two-sided known-difference-SD paired z test' : 'two-sided known-common-SD equal-allocation two-arm z test',
    attritionUnit: paired ? 'complete pairs' : 'individuals within each arm', alternative: 'nonzero mean difference' };
  const base = { status: 'planned-under-declared-assumptions', assumptions, criticalZ: critical,
    unclusteredAnalyzable: count(n), powerAtUnclusteredTarget: powerAt(n), powerAtOneFewerPerGroupOrPair: powerAt(n - 1) };
  if (!clustered) {
    return { ...base, analyzable: count(n), recruits: count(inflate(n, attrition)), plannedPower: powerAt(n) };
  }

  const { icc, clusterSize } = input;
  integer(clusterSize, 2, 'clusterSize');
  if (!Number.isFinite(icc) || icc < 0 || icc >= 1) throw new Error('icc must be in [0, 1).');
  const designEffect = 1 + (clusterSize - 1) * icc;
  const analyzableClusters = Math.ceil(n * designEffect / clusterSize);
  const analyzable = integer(analyzableClusters * clusterSize, 1, 'cluster-adjusted analyzable target');
  const recruitmentClusters = Math.ceil(inflate(analyzable, attrition) / clusterSize);
  const recruits = integer(recruitmentClusters * clusterSize, 1, 'cluster-adjusted recruitment target');
  return { ...base, designEffect, analyzable: arms(analyzable), recruits: arms(recruits),
    analyzableClusters: arms(analyzableClusters), recruitmentClusters: arms(recruitmentClusters),
    plannedPower: powerAt(analyzable / designEffect) };
}

function parseDeclaration(text) {
  const result = JSON.parse(text);
  // A JSON string followed by a colon is a key; track keys in each object.
  const scopes = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\.)*")(?=[ \t\r\n]*:)|"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    if (key !== undefined) {
      const names = scopes.at(-1);
      const name = JSON.parse(key);
      if (names.has(name)) throw new Error('Duplicate JSON object key.');
      names.add(name);
    } else if (token === '{') scopes.push(new Set());
    else if (token === '[') scopes.push(null);
    else if (token === '}' || token === ']') scopes.pop();
  }
  return result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    let size = 0;
    const chunks = [];
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > maxBytes) throw new Error('Declaration exceeds 32 KiB.');
      chunks.push(chunk);
    }
    const report = planProspectiveSample(parseDeclaration(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    if (report.status !== 'planned-under-declared-assumptions') process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
