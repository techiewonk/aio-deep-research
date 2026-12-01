import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const sum = values => values.reduce((a, b) => a + b, 0);

function parse(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const starts = lines.flatMap((line, i) => line.trim() === '```design-bound-inference-v1' ? [i] : []);
  requireThat(starts.length === 1 && lines[starts[0]] === '```design-bound-inference-v1', 'Expected one canonical replay block.');
  const start = starts[0];
  const names = ['seed', 'independent-A', 'independent-B', 'baseline', 'candidate', 'sparse-A', 'sparse-B', 'planning'];
  const block = lines.slice(start + 1, start + 1 + names.length);
  requireThat(lines[start + 1 + names.length] === '```', 'Unexpected replay block length or closing fence.');
  const payload = block.map((line, i) => {
    const prefix = `${names[i]}|`;
    requireThat(line.startsWith(prefix), `Expected replay row ${names[i]}.`);
    return line.slice(prefix.length);
  });
  const [seed, a, b, baseline, candidate, sparseA, sparseB, plan] = payload;
  requireThat(seed === '27', 'Unexpected seed.');
  requireThat(plan === '30|40|4|8|0.05|0.80|4', 'Unexpected prespecified planning inputs.');
  const [nA, nB, sigmaA, sigmaB, alpha, power, target] = plan.split('|').map(Number);
  const points = (row, n) => {
    const tokens = row.split(',');
    requireThat(tokens.length === n && tokens.every(x => /^(?:0|[1-9][0-9]?)$/.test(x)), 'Invalid independent values or count.');
    return tokens.map(Number);
  };
  const pairArm = row => {
    const tokens = row.split(',');
    const arm = new Map();
    requireThat(tokens.length === 8, 'Expected eight observations per paired arm.');
    for (const token of tokens) {
      const match = /^(P[0-9]{2}):([1-9][0-9]?)$/.exec(token);
      requireThat(match, 'Invalid pairing ID or measured value.');
      requireThat(!arm.has(match[1]), 'Duplicate pairing ID; paired result blocked.');
      arm.set(match[1], Number(match[2]));
    }
    return arm;
  };
  const flags = (row, n) => {
    requireThat(row.length === n && /^[01]+$/.test(row), 'Invalid binary flags or count.');
    return [...row].map(Number);
  };
  return { fixtureSha256: sha256(block.join('\n')), seed: Number(seed), a: points(a, nA), b: points(b, nB),
    baseline: pairArm(baseline), candidate: pairArm(candidate), sparseA: flags(sparseA, 8), sparseB: flags(sparseB, 9),
    plan: { nA, nB, sigmaA, sigmaB, alpha, power, target } };
}

function moments(values) {
  const mean = sum(values) / values.length;
  const centered = values.map(x => x - mean);
  const ss = sum(centered.map(x => x ** 2));
  requireThat(ss > 0, 'Zero sample dispersion outside replay.');
  return { mean, variance: ss / (values.length - 1), skew: sum(centered.map(x => x ** 3)) / values.length / (ss / values.length) ** 1.5 };
}

function tContrast(effect, se, df, critical) {
  const t = effect / se;
  return { effect, se, t, df, critical, interval: [effect - critical * se, effect + critical * se], rejectsZero: Math.abs(t) > critical };
}

// Fixed-budget Simpson quadrature for the normal planning model only.
function normalCdf(z) {
  const steps = 1024;
  const h = Math.abs(z) / steps;
  let area = 1 + Math.exp(-z * z / 2);
  for (let i = 1; i < steps; i++) area += (i % 2 === 0 ? 2 : 4) * Math.exp(-0.5 * (i * h) ** 2);
  return 0.5 + Math.sign(z) * area * h / (3 * Math.sqrt(2 * Math.PI));
}

function independent({ seed, a, b, plan }) {
  // Replay the two fixed vectors, not a simulation of real sampling or random assignment.
  let state = seed;
  for (const [i, value] of [...a, ...b].entries()) {
    state = (17 * state + 43) % 97;
    const base = state % 7 + (state % 9 === 0 ? 8 : 0);
    requireThat(value === (i < a.length ? base : 2 + 2 * base), 'Independent observations differ from the seeded fixture.');
  }
  const A = moments(a);
  const B = moments(b);
  const vA = A.variance / a.length;
  const vB = B.variance / b.length;
  const df = (vA + vB) ** 2 / (vA ** 2 / (a.length - 1) + vB ** 2 / (b.length - 1));
  requireThat(Math.abs(df - 60.69665475240911) < 1e-10, 'Welch df outside the fixed t-critical reference.');
  const zAlpha = 1.959963984540054;
  const zPower = 0.8416212335729143;
  const plannedSE = Math.sqrt(plan.sigmaA ** 2 / plan.nA + plan.sigmaB ** 2 / plan.nB);
  const detectableEffect = (zAlpha + zPower) * plannedSE;
  const normalPower = delta => normalCdf(delta / plannedSE - zAlpha) + normalCdf(-delta / plannedSE - zAlpha);
  return { method: 'welch-t', unit: 'points', independentUnit: 'device', estimand: 'mean B minus mean A',
    nA: a.length, nB: b.length, confidence: 0.95, targetEffect: plan.target, A, B,
    ...tContrast(B.mean - A.mean, Math.sqrt(vA + vB), df, 1.9998257178447765),
    planning: { ...plan, model: 'two-sided known-variance normal approximation', zAlpha, zPower, plannedSE,
      detectableEffect, powerAtTarget: normalPower(plan.target), powerAtDetectableEffect: normalPower(detectableEffect) } };
}

function paired(baseline, candidate) {
  const ids = Array.from({ length: 8 }, (_, i) => `P0${i + 1}`);
  requireThat(ids.every(id => baseline.has(id) && candidate.has(id)), 'Pairing roster mismatch; paired result blocked.');
  const differences = ids.map(id => candidate.get(id) - baseline.get(id));
  const { mean, variance } = moments(differences);
  const critical = 2.3646242515927844;
  const plannedDifferenceSD = 2;
  return { method: 'paired-t', unit: 'points', independentUnit: 'device pair', estimand: 'mean candidate minus baseline within device',
    nPairs: ids.length, confidence: 0.95, targetEffect: 2, differences, variance,
    ...tContrast(mean, Math.sqrt(variance / ids.length), ids.length - 1, critical),
    planning: { plannedDifferenceSD, targetHalfWidth: 1.7, plannedHalfWidth: critical * plannedDifferenceSD / Math.sqrt(ids.length) } };
}

function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let result = 1;
  for (let i = 1; i <= k; i++) result = result * (n - i + 1) / i;
  return result;
}

// A group-wise 97.5% Clopper-Pearson lower endpoint, inverted at tail 0.0125.
function lowerBinomial(x, n) {
  if (x === 0) return 0;
  let lo = 0;
  let hi = 1;
  for (let j = 0; j < 52; j++) {
    const p = (lo + hi) / 2;
    let tail = 0;
    for (let k = x; k <= n; k++) tail += choose(n, k) * p ** k * (1 - p) ** (n - k);
    if (tail < 0.0125) lo = p;
    else hi = p;
  }
  return (lo + hi) / 2;
}

function sparse(a, b) {
  const nA = a.length;
  const nB = b.length;
  const xA = sum(a);
  const xB = sum(b);
  requireThat(xA === 0 && xB === 3, 'Sparse event margins differ from the fixture.');
  const events = xA + xB;
  const weight = x => choose(nA, x) * choose(nB, events - x);
  const observed = weight(xA);
  let tailWeight = 0;
  for (let x = 0; x <= events; x++) if (weight(x) <= observed) tailWeight += weight(x);
  const assignmentWeight = choose(nA + nB, events);
  const pValue = tailWeight / assignmentWeight;
  const lowA = lowerBinomial(xA, nA);
  const highA = 1 - lowerBinomial(nA - xA, nA);
  const lowB = lowerBinomial(xB, nB);
  const highB = 1 - lowerBinomial(nB - xB, nB);
  return { method: 'fisher-exact', unit: 'percentage points', independentUnit: 'device', estimand: 'risk B minus risk A',
    nA, nB, xA, xB, confidence: 0.95, targetEffect: 20, pValue, tailWeight, assignmentWeight, rejectsZero: pValue < 0.05,
    effect: 100 * (xB / nB - xA / nA), interval: [100 * (lowB - highA), 100 * (highB - lowA)] };
}

try {
  requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe the bundled Markdown replay into the checker.');
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    requireThat(length <= 16384, 'Replay exceeds 16 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('Replay must be valid UTF-8.'); }
  const parsed = parse(text);
  const pairedResult = paired(parsed.baseline, parsed.candidate);
  const independentResult = independent(parsed);
  const sparseResult = sparse(parsed.sparseA, parsed.sparseB);
  requireThat(parsed.fixtureSha256 === 'e1a73cfa03a1874b4a98b5fd4a315f3f56ec64ee3b91c352613195a78228e32d',
    'Frozen replay payload differs.');
  console.log(JSON.stringify({ kind: 'synthetic-design-bound-inference', schemaVersion: 1,
    inputSha256: sha256(bytes), fixtureSha256: parsed.fixtureSha256,
    independent: independentResult, paired: pairedResult, sparse: sparseResult }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
