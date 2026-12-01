import { createHash } from 'node:crypto';

const family = { outcomes: ['primary', 'secondary'], alternative: 'two-sided', method: 'Holm', alpha: 0.05 };
const pins = {
  independent: '5d29b97b5c78832b219ec680db924a4a5f01c9eeedc50b95b84e7bc10ef7c094',
  repeated: '48d8990018fe14b401775102eb0735d07948ac5b88853ac1163e238c2162dbc9',
};
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const json = JSON.stringify;
const sum = values => values.reduce((a, b) => a + b, 0);

async function readFixture() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    requireThat(length <= 8192, 'Replay exceeds 8 KiB.');
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(Buffer.concat(chunks, length)).replaceAll('\r\n', '\n');
  const lines = text.split('\n');
  const fences = lines.flatMap((line, index) => line.trim().startsWith('```two-outcome-family') ? [index] : []);
  const start = fences[0];
  requireThat(!/[\r\0﻿]/u.test(text) && fences.length === 1 &&
    lines[start] === '```two-outcome-family-v1' && lines[start + 2] === '```',
  'Expected one canonical two-outcome replay block.');
  const payload = lines[start + 1];
  const fixture = JSON.parse(payload);
  requireThat(fixture && json(fixture.family) === json(family), 'Undefined or changed two-outcome confirmatory family.');
  requireThat(json(fixture) === payload && fixture.schemaVersion === 1 &&
    json(Object.keys(fixture)) === json(['schemaVersion', 'family', 'independent', 'repeated']),
  'Expected canonical version 1 fixture JSON.');
  return fixture;
}

function describe(values) {
  const n = values.length;
  const mean = sum(values) / n;
  const centered = values.map(x => x - mean);
  const ss = sum(centered.map(x => x ** 2));
  return { n, mean, variance: ss / (n - 1), range: [Math.min(...values), Math.max(...values)],
    skew: sum(centered.map(x => x ** 3)) / n / (ss / n) ** 1.5 };
}

// With t = sqrt(df) tan(theta), Student's t mass in theta is proportional
// to cos(theta)^(df-1). Normalize on [0, pi/2]; integrate the tail directly.
function twoSidedTail(df) {
  const end = Math.PI / 2;
  function integral(start) {
    const steps = 512;
    const h = (end - start) / steps;
    const density = theta => Math.cos(theta) ** (df - 1);
    let total = density(start) + density(end);
    for (let i = 1; i < steps; i++) total += (i % 2 ? 4 : 2) * density(start + i * h);
    return total * h / 3;
  }
  const norm = integral(0);
  return t => integral(Math.atan(Math.abs(t) / Math.sqrt(df))) / norm;
}

function contrast(outcome, effect, se, df, diagnostics) {
  const tail = twoSidedTail(df);
  const t = effect / se;
  const intervalLevel = 0.95;
  let lo = 0;
  let hi = 8; // Brackets the 95% marginal quantile for the pinned degrees of freedom.
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (tail(mid) > 1 - intervalLevel) lo = mid;
    else hi = mid;
  }
  const half = ((lo + hi) / 2) * se;
  return { outcome, effect, se, t, df, intervalLevel, interval: [effect - half, effect + half],
    intervalType: 'marginal', rawP: tail(t), diagnostics };
}

function independent({ A, B }, outcome, index) {
  const a = describe(A.map(row => row[index]));
  const b = describe(B.map(row => row[index]));
  const va = a.variance / a.n;
  const vb = b.variance / b.n;
  const df = (va + vb) ** 2 / (va ** 2 / (a.n - 1) + vb ** 2 / (b.n - 1));
  return contrast(outcome, b.mean - a.mean, Math.sqrt(va + vb), df, { A: a, B: b });
}

function joinPairs(layout) {
  const visit = rows => {
    requireThat(Array.isArray(rows) && rows.length === 8, 'Expected eight rows per visit; paired analysis blocked.');
    const map = new Map();
    for (const row of rows) {
      requireThat(Array.isArray(row) && row.length === 3 && typeof row[0] === 'string' &&
        /^P[0-9]{2}$/u.test(row[0]) && !map.has(row[0]), 'Invalid or duplicate pairing key; paired analysis blocked.');
      map.set(row[0], row.slice(1));
    }
    return map;
  };
  const before = visit(layout?.baseline);
  const after = visit(layout?.candidate);
  const roster = Array.from({ length: 8 }, (_, i) => `P0${i + 1}`);
  requireThat(roster.every(key => before.has(key) && after.has(key)), 'Pairing roster mismatch; paired analysis blocked.');
  return { before, after, roster };
}

function repeated({ before, after, roster }, outcome, index) {
  const differences = roster.map(key => after.get(key)[index] - before.get(key)[index]);
  const summary = describe(differences);
  return contrast(outcome, summary.mean, Math.sqrt(summary.variance / summary.n), summary.n - 1,
    { roster, differences, summary });
}

function replay(mode, layout) {
  const paired = mode === 'repeated';
  const pairs = paired ? joinPairs(layout) : null;
  const fixtureSha256 = createHash('sha256').update(json(layout)).digest('hex');
  requireThat(fixtureSha256 === pins[mode], 'Frozen route records differ.');
  const results = family.outcomes.map((outcome, index) => paired ? repeated(pairs, outcome, index)
    : independent(layout, outcome, index));
  let cumulative = 0;
  for (const [rank, row] of [...results].sort((a, b) => a.rawP - b.rawP).entries()) {
    cumulative = Math.max(cumulative, Math.min(1, (results.length - rank) * row.rawP));
    row.adjustedP = cumulative;
    row.rejectAtFamilyAlpha = row.adjustedP <= family.alpha;
  }
  return { schemaVersion: 1, kind: 'synthetic-two-outcome-family', design: mode, fixtureSha256, family,
    method: paired ? 'paired-t' : 'welch-t', analysisUnit: 'device', effectUnit: 'points',
    estimand: paired ? 'mean candidate minus baseline within device' : 'mean B minus mean A', results };
}

try {
  const [mode, ...extra] = process.argv.slice(2);
  requireThat(Object.hasOwn(pins, mode) && !extra.length && !process.stdin.isTTY,
    'Usage: pipe bundled Markdown into check-two-outcome-family-replay.mjs independent|repeated');
  const fixture = await readFixture();
  console.log(json(replay(mode, fixture[mode]), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
