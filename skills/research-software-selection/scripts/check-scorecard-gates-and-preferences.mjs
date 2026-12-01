import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { checkOptionScorecard } from './check-option-scorecard-sensitivity.mjs';

const maxBytes = 8192;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const shape = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const list = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max;
const id = v => typeof v === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(v);
const ref = v => typeof v === 'string' && v.startsWith('toy:') && id(v.slice(4));
const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
const unique = items => new Set(items).size === items.length;
const observation = (v, max) => list(v, 2, 2) && (v[0] === null || whole(v[0], max)) && ref(v[1]);
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function fraction(n, d) {
  const div = gcd(n, d);
  return `${n / div}/${d / div}`;
}

function seconds(runtime) {
  requireThat(list(runtime, 3, 3) && ['s', 'min'].includes(runtime[1]) &&
    (runtime[0] === null || whole(runtime[0], 10000)) && ref(runtime[2]), 'Invalid runtime.');
  return [runtime[0] === null ? null : runtime[0] * (runtime[1] === 'min' ? 60 : 1), runtime[2]];
}

function gateResult(gate, evidence) {
  if (!gate) return null;
  requireThat(observation(evidence, 10000), 'Invalid gate observation.');
  const [value, source] = evidence;
  const status = value === null ? 'unknown' :
    (gate.metric === 'memory' ? value <= gate.limit : value >= gate.limit) ? 'pass' : 'fail';
  const reason = status === 'pass' ? null : `${status === 'unknown' ? 'unmeasured' : 'failed-limit'}:${gate.metric}`;
  return { status, value, source, reason };
}

function ranking(record) {
  const { timeRef, floor, gate, objective, errorBasis, options } = record;
  requireThat(shape(record, ['kind', 'scope', 'basis', 'timeRef', 'floor', 'gate', 'objective', 'errorBasis', 'weights', 'alternate', 'options']) &&
    whole(timeRef, 600000) && timeRef > 0 && (floor === null || whole(floor, 100)) &&
    (errorBasis === null || errorBasis === record.basis) && list(options, 2, 4), 'Invalid ranking record.');
  requireThat(gate === null || (shape(gate, ['metric', 'limit', 'stakeholder', 'source']) &&
    ['memory', 'retention'].includes(gate.metric) && whole(gate.limit, 10000) && id(gate.stakeholder) && ref(gate.source)), 'Invalid hard gate.');
  requireThat(objective === null || (shape(objective, ['stakeholder', 'prefer', 'source']) && id(objective.stakeholder) &&
    ['time', 'accuracy'].includes(objective.prefer) && ref(objective.source)), 'Invalid tradeable objective.');
  const audit = options.map(o => {
    requireThat(shape(o, ['id', 'revision', 'runtime', 'accuracy', ...(errorBasis ? ['error'] : []), ...(gate ? ['gateValue'] : [])]) &&
      id(o.id) && ref(o.revision) && observation(o.accuracy, 100), 'Invalid ranking option.');
    const time = seconds(o.runtime);
    requireThat(time[0] === null || time[0] <= timeRef, 'Runtime exceeds normalization reference.');
    if (errorBasis) requireThat(observation(o.error, 100) && o.error[0] !== null && o.accuracy[0] !== null &&
      o.error[0] + o.accuracy[0] === 100, 'Declared same-case error and accuracy must be measured complements.');
    return { option: o, time, gate: gateResult(gate, o.gateValue) };
  });
  const metrics = [
    { id: 'time', unit: 'seconds', direction: 'min', ref: timeRef, input: 'observation' },
    { id: 'accuracy', unit: 'percent', direction: 'max', ref: 100, input: 'observation' },
  ];
  const board = { kind: 'toy-option-scorecard-v1', scope: record.scope, basis: record.basis, metrics,
    weights: record.weights, floors: floor === null ? [] : [['accuracy', floor]], exportContract: null,
    options: audit.map(({ option, time, gate }) => ({ id: option.id, revision: option.revision, charges: [], export: null,
      replay: [null, 'toy:no-replay-tiebreak'],
      // Mask both inputs on gate failure/unknown so the core never computes a numeric total for that option.
      observations: gate && gate.status !== 'pass' ? [[null, time[1]], [null, option.accuracy[1]]] : [time, option.accuracy],
    })),
    cases: record.alternate === null ? [] : [{ id: 'alternate', change: { kind: 'weights', weights: record.alternate } }],
  };
  const { primary, cases } = checkOptionScorecard(Buffer.from(JSON.stringify(board)));
  const receipt = result => ({ id: result.id, weights: result.weights, tiers: result.tiers,
    rows: result.rows.map((row, i) => {
      const { gate } = audit[i];
      const blocked = gate && gate.status !== 'pass';
      const status = blocked ? (gate.status === 'fail' ? 'vetoed' : 'unranked') : row.status;
      return { id: row.id, revision: row.revision, gate, status,
        reasons: blocked ? [gate.reason] : [...row.vetoes, ...row.missing],
        score: status === 'ranked' ? row.rawScore : null,
        contributions: status === 'ranked' ? row.normalized.map(({ id, value, ref, utility }, j) => {
          const [n, d] = utility.split('/').map(Number);
          return { id, value, ref, utility, weighted: fraction(n * result.weights[j], d * 100) };
        }) : null,
      };
    }),
  });
  return { objective, gate: gate && { ...gate, unit: gate.metric === 'memory' ? 'mib' : 'days',
    operator: gate.metric === 'memory' ? '<=' : '>=', tradeable: false }, floor: board.floors,
    metrics, observations: options,
    redundancy: errorBasis && { omitted: 'error', retained: 'accuracy', unit: 'percent', direction: 'min',
      basis: errorBasis, reason: 'measured-complement-on-same-cases' },
    primary: receipt(primary), alternate: cases.length ? receipt(cases[0]) : null };
}

function comparePair(record) {
  requireThat(shape(record, ['kind', 'scope', 'basis', 'options']) && list(record.options, 2, 2), 'Invalid pair.');
  const evidence = record.options.map(o => {
    requireThat(shape(o, ['id', 'revision', 'error', 'runtime']) && id(o.id) && ref(o.revision) && observation(o.error, 100), 'Invalid pair option.');
    return { id: o.id, revision: o.revision, error: o.error, time: seconds(o.runtime) };
  });
  requireThat(unique(evidence.map(o => o.id)), 'Pair options must differ.');
  return { evaluations: ['error', 'time'].map(metric => {
    const observations = evidence.map(o => ({ id: o.id, revision: o.revision, value: o[metric][0], source: o[metric][1] }));
    const [a, b] = observations.map(o => o.value);
    const missing = observations.filter(o => o.value === null).map(o => o.id);
    return { metric, unit: metric === 'time' ? 'seconds' : 'percent', direction: 'min', observations,
      outcome: missing.length ? 'unresolved' : a === b ? 'tie' : 'lower',
      lower: missing.length || a === b ? null : observations[a < b ? 0 : 1].id,
      missing, evidenceLimit: missing.length ? 'both measurements required' : 'supplied pair and basis only' };
  }) };
}

function elicit(record) {
  const { stakeholder, criteria, judgments, points } = record;
  requireThat(shape(record, ['kind', 'scope', 'basis', 'stakeholder', 'criteria', 'judgments', 'points']) && id(stakeholder) &&
    list(criteria, 2, 4) && criteria.every(id) && unique(criteria) && list(judgments, 0, 6), 'Invalid elicitation.');
  const pairKey = (a, b) => [a, b].sort().join(':');
  const pairs = new Set();
  const edges = new Map(criteria.map(c => [c, []]));
  for (const judgment of judgments) {
    requireThat(list(judgment, 3, 3), 'Invalid judgment.');
    const [higher, lower, source] = judgment;
    requireThat(edges.has(higher) && edges.has(lower) && higher !== lower && ref(source), 'Invalid judgment.');
    const key = pairKey(higher, lower);
    requireThat(!pairs.has(key), 'Repeated judgment.');
    pairs.add(key);
    edges.get(higher).push(lower);
  }
  const reaches = (from, to, seen = new Set()) => {
    if (from === to) return true;
    if (seen.has(from)) return false;
    seen.add(from);
    return edges.get(from).some(next => reaches(next, to, seen));
  };
  const conflicts = judgments.filter(([higher, lower]) => reaches(lower, higher));
  const missingPairs = criteria.flatMap((a, i) => criteria.slice(i + 1).filter(b => !pairs.has(pairKey(a, b))).map(b => [a, b]));
  const unanswered = criteria.filter(c => judgments.every(([a, b]) => c !== a && c !== b));
  requireThat(points === null || (list(points, criteria.length, criteria.length) && points.every(p => list(p, 2, 2) && whole(p[0], 1000) && p[0] > 0 && ref(p[1]))), 'Invalid elicited points.');
  const consistent = points && judgments.every(([a, b]) => points[criteria.indexOf(a)][0] > points[criteria.indexOf(b)][0]);
  const blockers = [...(conflicts.length ? ['cycle'] : []), ...(missingPairs.length ? ['missing-judgments'] : []),
    ...(points === null ? ['no-points'] : consistent ? [] : ['points-disagree-with-judgments'])];
  const total = points?.reduce((sum, [value]) => sum + value, 0);
  return { stakeholder, criteria, judgments, points, conflicts, missingPairs, unanswered, blockers,
    weights: blockers.length ? null : criteria.map((criterion, i) => ({ criterion, weight: fraction(points[i][0], total), source: points[i][1] })) };
}

export function checkScorecardGatesAndPreferences(bytes) {
  requireThat(bytes.length > 0 && bytes.length <= maxBytes, 'Expected at most 8 KiB of input.');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).trim();
  const record = JSON.parse(text);
  requireThat(JSON.stringify(record) === text && id(record?.scope) && ref(record.basis), 'Expected a compact JSON toy record.');
  const run = record.kind === 'toy-gated-ranking-v1' ? ranking : record.kind === 'toy-pair-v1' ? comparePair :
    record.kind === 'toy-elicitation-v1' ? elicit : null;
  requireThat(run, 'Unsupported toy record kind.');
  return { kind: record.kind, scope: record.scope, basis: record.basis,
    inputSha256: createHash('sha256').update(bytes).digest('hex'), ...run(record),
    limits: 'Supplied synthetic records only; no deployment or recommendation.' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe one compact toy JSON record on stdin.');
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      requireThat(size <= maxBytes, 'Input exceeds 8 KiB.');
      chunks.push(chunk);
    }
    console.log(JSON.stringify(checkScorecardGatesAndPreferences(Buffer.concat(chunks)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
