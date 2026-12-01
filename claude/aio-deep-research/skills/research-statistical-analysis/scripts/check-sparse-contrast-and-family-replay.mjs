import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = JSON.stringify;
const familyIds = ['equal', 'moderate', 'strong'];
const independentMethod = 'Fisher exact (two-sided probability ordering)';
const pairedMethod = 'two-sided absolute paired sum';
const integer = (x, min, max) => Number.isSafeInteger(x) && x >= min && x <= max;
function keys(x, names) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const actual = Object.keys(x);
  return actual.length === names.length && actual.every((name, i) => name === names[i]);
}

function readFixture(path) {
  const limit = 8192;
  if (!lstatSync(path).isFile()) throw new Error('Expected a bounded regular fixture file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error('Expected a bounded regular fixture file.');
    bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const n = readSync(fd, bytes, length, bytes.length - length, null);
      if (!n) break;
      length += n;
    }
    if (length !== stat.size) throw new Error('Fixture length changed during read.');
    bytes = bytes.subarray(0, length);
  } finally { closeSync(fd); }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error('Fixture must be valid UTF-8.'); }
  text = text.replace(/\r\n/g, '\n');
  const start = '\n## Synthetic input\n';
  const end = '\n## Reference values and lineage\n';
  const sections = text.split(start);
  const after = sections[1]?.split(end);
  if (sections.length !== 2 || after.length !== 2 || /[\r\0\u{FEFF}]/u.test(text)) {
    throw new Error('Expected exactly one synthetic input section.');
  }
  const section = after[0];
  const match = /^\n[^\n]+\n\n```json\n([^\n]+)\n```\n$/u.exec(section);
  if (!match || match[0] !== section || text.split(/^```json.*$/m).length !== 2) {
    throw new Error('Expected one single-line JSON fixture block.');
  }
  const fixture = JSON.parse(match[1]);
  if (json(fixture) !== match[1] || !keys(fixture, ['schemaVersion', 'seed', 'sparse', 'family', 'paired']) ||
      fixture.schemaVersion !== 1 || !integer(fixture.seed, 0, 0xffffffff)) {
    throw new Error('Expected canonical version 1 fixture JSON with a 32-bit seed.');
  }
  return fixture;
}

function greatestCommonDivisor(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}
function fraction(n, d) {
  const g = greatestCommonDivisor(Math.abs(n), d);
  return [n / g, d / g];
}
const compare = (a, b) => a[0] * b[1] - b[0] * a[1];
function choose(n, k) {
  let count = 1;
  for (let i = 1; i <= k; ++i) count = (count * (n - i + 1)) / i;
  return count;
}

function independent(fixture) {
  const { schemaVersion, seed, sparse, family } = fixture;
  if (!Array.isArray(family) || family.length !== familyIds.length) throw new Error('Expected the full three-comparison family.');
  let state = seed;
  const units = [];
  function arm(id, label, n, events) {
    const values = Array.from({ length: n }, (_, i) => Number(i < events));
    for (let i = n - 1; i > 0; --i) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = state % (i + 1);
      [values[i], values[j]] = [values[j], values[i]];
    }
    units.push(...values.map((value, i) => [`${id}-${label}-${i + 1}`, value]));
    return values.reduce((sum, value) => sum + value, 0);
  }
  function contrast(spec, id) {
    if (!Array.isArray(spec) || spec.length !== 5 || spec[0] !== id) throw new Error(`Expected contrast ${id}.`);
    const [, nA, eventsA, nB, eventsB] = spec;
    if (!integer(nA, 1, 12) || !integer(nB, 1, 12) || !integer(eventsA, 0, nA) || !integer(eventsB, 0, nB)) {
      throw new Error(`Contrast ${id} has invalid arm counts.`);
    }
    const a = arm(id, 'A', nA, eventsA);
    const b = arm(id, 'B', nB, eventsB);
    const n = nA + nB;
    const totalEvents = a + b;
    const weight = x => choose(nA, x) * choose(nB, totalEvents - x);
    const observedWeight = weight(a);
    let tail = 0;
    for (let x = Math.max(0, totalEvents - nB); x <= Math.min(nA, totalEvents); ++x) {
      const count = weight(x);
      if (count <= observedWeight) tail += count;
    }
    return {
      resultId: id, method: independentMethod, counts: { a, nA, b, nB },
      effectPp: fraction(100 * (a * nB - b * nA), nA * nB),
      rawP: [tail, choose(n, totalEvents)], adjustedP: null, interval: null,
    };
  }
  const single = contrast(sparse, 'sparse');
  const { a, nA, b, nB } = single.counts;
  const expected = [nA * (a + b), nA * (nA + nB - a - b), nB * (a + b), nB * (nA + nB - a - b)];
  if (!expected.some(x => x < 5 * (nA + nB))) throw new Error('Sparse fallback was not triggered; approximation not implemented.');
  if (a !== nA || b !== 0) throw new Error('Sparse interval supports only all A events and no B events.');
  single.interval = {
    level: [95, 100], method: 'Bonferroni difference of two 97.5% Clopper–Pearson intervals',
    exactPp: [`100*((1/80)^(1/${nA})+(1/80)^(1/${nB})-1)`, '100'],
    decimalPp: [(100 * ((1 / 80) ** (1 / nA) + (1 / 80) ** (1 / nB) - 1)).toFixed(12), '100.000000000000'],
  };
  const results = familyIds.map((id, i) => contrast(family[i], id));
  const sorted = [...results].sort((x, y) => compare(x.rawP, y.rawP));
  let cumulative = [0, 1];
  for (const [rank, row] of sorted.entries()) {
    const [p, d] = row.rawP;
    const corrected = fraction(Math.min((results.length - rank) * p, d), d);
    if (compare(corrected, cumulative) > 0) cumulative = corrected;
    row.adjustedP = cumulative;
  }
  const ledger = {
    schemaVersion, kind: 'synthetic-independent-results', fixtureSha256: sha(json({ schemaVersion, seed, sparse, family })),
    unitRowsSha256: sha(json(units)), analysisUnit: 'independent synthetic unit', effectUnit: 'pp',
    sparseGate: { method: 'Pearson chi-square', minimumExpected: 5, expected: expected.map(x => fraction(x, nA + nB)), passed: false },
    family: { resultIds: familyIds, method: 'Holm', alpha: [1, 20] },
    results: [single, ...results],
  };
  const ledgerSha256 = sha(`${json(ledger)}\n`);
  const table = ledger.results.map(row => ({ ...row, effectUnit: ledger.effectUnit, ledgerSha256 }));
  return { ledger, table };
}

function paired(fixture) {
  const input = fixture.paired;
  if (!keys(input, ['baseline', 'candidate'])) throw new Error('Expected separate paired visits.');
  function visit(rows) {
    if (!Array.isArray(rows) || !integer(rows.length, 1, 16)) throw new Error('Expected 1–16 paired visit rows.');
    const result = new Map();
    for (const row of rows) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string' || !/^p[1-9][0-9]?$/u.test(row[0]) ||
          !integer(row[1], 0, 16) || result.has(row[0])) throw new Error('Invalid or duplicate pairing key or visit value.');
      result.set(...row);
    }
    return result;
  }
  const baseline = visit(input.baseline);
  const candidate = visit(input.candidate);
  if (baseline.size !== candidate.size || [...baseline.keys()].some(key => !candidate.has(key))) {
    throw new Error('Pairing key sets differ; paired analysis blocked.');
  }
  const pairs = [...baseline].map(([key, before]) => ({ key, baseline: before, candidate: candidate.get(key) }));
  if (pairs.reduce((total, row) => total + Math.abs(row.candidate - row.baseline), 0) > 16) {
    throw new Error('Paired differences exceed the randomization checker bound.');
  }
  return { fixtureSha256: sha(json(input)), method: pairedMethod, input: { schemaVersion: 1, pairs } };
}

try {
  const [mode, path, ...extra] = process.argv.slice(2);
  if (!['independent', 'paired'].includes(mode) || !path || extra.length) {
    throw new Error('Usage: check-sparse-contrast-and-family-replay.mjs independent|paired FIXTURE-MARKDOWN');
  }
  const fixture = readFixture(path);
  console.log(json(mode === 'independent' ? independent(fixture) : paired(fixture), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
