import { createHash } from 'node:crypto';
import { alignScores } from './check-revision-keyed-score-handoff.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
const span = xs => Math.max(...xs) - Math.min(...xs);
const bounded = xs => Array.isArray(xs) && xs.length >= 2 && xs.length <= 8;
const label = id => typeof id === 'string' && /^toy-[a-z0-9-]{1,20}$/.test(id);
const number = n => Number.isSafeInteger(n) && Math.abs(n) <= 100;

function featureRows(rows, width) {
  if (!bounded(rows) || rows.some(row => !Array.isArray(row) || row.length !== 2 || !label(row[0]) ||
      !Array.isArray(row[1]) || row[1].length !== width || !Array.from(row[1]).every(number))) {
    throw new Error('Expected bounded fictional feature rows.');
  }
  if (new Set(rows.map(([id]) => id)).size !== rows.length) throw new Error('Duplicate feature ID.');
  return new Map(rows);
}

function align(ids, labels) {
  if (!bounded(ids) || !Array.from(ids).every(label)) throw new Error('Expected labeled sample columns.');
  if (!bounded(labels) || Array.from(labels).some(row => !Array.isArray(row) || row.length !== 2 || !label(row[0]))) {
    throw new Error('Missing or invalid sample labels.');
  }
  const revision = { setRevision: 'fixture-2@1', scoreRevision: 'fixture-2@1' };
  const audit = alignScores({ ...revision, columns: ids.map((id, offset) => [id, offset]),
    contrast: revision, render: revision, method: 'fixture ID join' }, labels);
  if (audit.findings.length) throw new Error('Sample ID mismatch.');
  return audit.scores.map(row => row.label);
}

// The two-value, two-block gate is deliberately limited to a fixed toy design.
export function contrastReceipt({ ids, labels, rows }, direction) {
  if (direction !== 'right-left' && direction !== 'left-right') throw new Error('Unknown contrast.');
  const samples = align(ids, labels);
  const features = featureRows(rows, ids.length);
  if (samples.some(s => !Array.isArray(s) || s.length !== 2 || !['left', 'right'].includes(s[0]) || ![0, 1].includes(s[1]))) {
    throw new Error('Expected two group and block labels.');
  }
  const [to, from] = direction.split('-');
  const offsets = (group, block) => samples.flatMap(([g, b], i) => g === group && (block === undefined || b === block) ? [i] : []);
  const blocks = [0, 1].map(block => [offsets(to, block), offsets(from, block)]);
  if (blocks.some(pair => pair.some(xs => xs.length === 0))) throw new Error('Aliased or unsupported toy design: missing block-by-group cell.');
  const difference = (values, a, b) => mean(a.map(i => values[i])) - mean(b.map(i => values[i]));
  const full = [...features].map(([id, values]) => ({ id, effect: difference(values, offsets(to), offsets(from)) }));
  const adjusted = [...features].reverse().map(([id, values]) => ({ id, effect: mean(blocks.map(([a, b]) => difference(values, a, b))) }));
  const run = { inputSha256: digest({ ids, samples, rows }), direction, adjusted };
  const runSha256 = digest(run);
  const plotExports = ['all-rows', 'nonzero-rows'].map(kind => ({ kind, runSha256,
    points: adjusted.filter(row => kind === 'all-rows' || row.effect !== 0).map(row => ({ ...row })) }));
  return { run, runSha256, full, plotExports };
}

export function verifyPlotExport(run, output) {
  if (digest(run) !== output.runSha256) throw new Error('Stale plot export.');
  if (!['all-rows', 'nonzero-rows'].includes(output.kind)) throw new Error('Unknown plot export kind.');
  const expected = run.adjusted.filter(row => output.kind === 'all-rows' || row.effect !== 0);
  if (digest(expected) !== digest(output.points)) throw new Error('Plot rows do not resolve to the adjusted table.');
  return true;
}

const covNumerator = (a, b) => a.length * a.reduce((s, x, i) => s + x * b[i], 0) -
  a.reduce((s, x) => s + x, 0) * b.reduce((s, x) => s + x, 0);

// One pair of fictional arrays, no search or inferred domain mechanism.
export function associationReceipt(rows, blocks) {
  if (!bounded(blocks) || !Array.from(blocks).every(b => b === 0 || b === 1) || new Set(blocks).size !== 2) {
    throw new Error('Expected two block labels.');
  }
  const features = featureRows(rows, blocks.length);
  if (features.size !== 2) throw new Error('Expected exactly two feature rows.');
  const [[left, a], [right, b]] = features;
  const within = [0, 1].map(group => {
    const i = blocks.flatMap((g, index) => g === group ? [index] : []);
    return i.length < 2 ? null : covNumerator(i.map(j => a[j]), i.map(j => b[j]));
  });
  const pooled = covNumerator(a, b);
  return { ids: [left, right], pooled, within, evidence: 'inferred', interpretation: 'noncausal',
    status: pooled !== 0 && within.every(x => x === 0 || x === null) ? 'uncertain-confounded' : 'exploratory-only' };
}

export function moduleReceipt({ ids, rows, traits, modules }) {
  const aligned = align(ids, traits);
  const values = featureRows(rows, ids.length);
  if (!aligned.every(v => v === 0 || v === 1) || new Set(aligned).size !== 2) throw new Error('Expected both trait labels.');
  if (!bounded(modules) || modules.some(m => !Array.isArray(m) || m.length !== 2 || !label(m[0]) ||
      !Array.isArray(m[1]) || m[1].length < 1 || m[1].length > values.size || !Array.from(m[1]).every(id => values.has(id))) ||
      new Set(modules.map(([id]) => id)).size !== modules.length) throw new Error('Invalid declared modules.');
  const summaries = modules.map(([id, members]) => {
    const scores = ids.map((_, i) => mean(members.map(member => values.get(member)[i])));
    return { id, traitDifference: mean(scores.filter((_, i) => aligned[i] === 1)) - mean(scores.filter((_, i) => aligned[i] === 0)),
      evidence: 'exploratory', interpretation: 'noncausal' };
  });
  return { ids: [...ids], aligned, summaries };
}

// A declared leave-one-out check; neither the flag nor the quiet diagnostic validates anything.
export function orientationReceipt(rows, discordantId) {
  if (!bounded(rows) || rows.length < 3 || rows.some(r => !Array.isArray(r) || r.length !== 3 || !label(r[0]) ||
      !number(r[1]) || r[1] === 0 || !number(r[2])) || new Set(rows.map(r => r[0])).size !== rows.length ||
      !rows.some(r => r[0] === discordantId)) throw new Error('Invalid fictional coefficient ledger.');
  const oriented = rows.map(([id, denominator, numerator]) => ({ id, flipped: denominator < 0,
    denominator: Math.abs(denominator), numerator: denominator < 0 ? -numerator : numerator }));
  const all = oriented.map(r => r.numerator / r.denominator);
  const retained = all.filter((_, i) => oriented[i].id !== discordantId);
  return { oriented, excludedId: discordantId, withDiscordant: mean(all), withoutDiscordant: mean(retained),
    diagnostic: span(retained) === 0 ? 'quiet' : 'spread-observed', validity: 'not-established', causalConclusion: null };
}
