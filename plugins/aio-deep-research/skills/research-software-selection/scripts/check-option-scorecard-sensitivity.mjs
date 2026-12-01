import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const maxBytes = 32 * 1024;
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const shape = (row, keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const list = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max;
const id = v => typeof v === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(v);
const toyRef = v => typeof v === 'string' && v.startsWith('toy:') && id(v.slice(4));
const whole = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;
const unique = values => new Set(values).size === values.length;
const observation = (v, max) => list(v, 2, 2) && (v[0] === null || whole(v[0], max)) && toyRef(v[1]);
const tokens = v => list(v, 0, 12) && v.every(x => typeof x === 'string' && /^[A-Za-z0-9:+._-]{1,64}$/.test(x));
const snapshot = v => shape(v, ['format', 'tokens']) && id(v.format) && tokens(v.tokens);
const gcd = (a, b) => b === 0n ? a : gcd(b, a % b);
const fraction = (n, d) => { const g = gcd(n, d); return `${n / g}/${d / g}`; };

function parse(bytes) {
  requireThat(bytes.length > 0 && bytes.length <= maxBytes, 'Expected at most 32 KiB of input.');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const record = JSON.parse(text);
  // Valid JSON is established. Consume strings whole and validate number lexemes
  // before using JS numbers (e.g. 99.9999999999999999 must not round to 100).
  const scopes = [];
  for (const [, name, member, bracket, number] of text.matchAll(/("(?:[^"\\]|\\.)*")([\t\r\n ]*:)?|([{}\[\]])|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/gs)) {
    if (bracket === '{' || bracket === '[') {
      requireThat(scopes.length < 12, 'JSON nesting exceeds the limit.');
      scopes.push(bracket === '{' ? new Set() : null);
    } else if (bracket) scopes.pop();
    else if (member) {
      const key = JSON.parse(name);
      const keys = scopes.at(-1);
      requireThat(!keys.has(key), 'Duplicate JSON member.');
      keys.add(key);
    } else if (number) requireThat(/^\d{1,7}$/.test(number), 'Expected unsigned integer number tokens.');
  }
  return record;
}

function validate(board) {
  requireThat(shape(board, ['kind', 'scope', 'basis', 'metrics', 'weights', 'floors', 'exportContract', 'options', 'cases']) &&
    board.kind === 'toy-option-scorecard-v1' && id(board.scope) && toyRef(board.basis), 'Invalid toy scorecard scope.');
  const { metrics, weights, floors, exportContract, options, cases } = board;
  requireThat(list(metrics, 2, 6) && metrics.every(m => shape(m, ['id', 'unit', 'direction', 'ref', 'input']) &&
    id(m.id) && id(m.unit) && ['min', 'max'].includes(m.direction) && whole(m.ref, 1000000) && m.ref > 0 &&
    (m.input === 'observation' || (m.input === 'ledger' && m.direction === 'min'))) &&
    unique(metrics.map(m => m.id)) && metrics.filter(m => m.input === 'ledger').length <= 1, 'Invalid metrics.');
  const observed = metrics.filter(m => m.input === 'observation');
  const ledger = metrics.find(m => m.input === 'ledger');
  const validWeights = w => list(w, metrics.length, metrics.length) && w.every(x => whole(x, 100)) && w.reduce((a, b) => a + b) === 100;
  requireThat(validWeights(weights), 'Invalid primary weights.');
  const metricById = new Map(metrics.map(m => [m.id, m]));
  requireThat(list(floors, 0, metrics.length) && floors.every(x => list(x, 2, 2) &&
    metricById.get(x[0])?.direction === 'max' && whole(x[1], metricById.get(x[0]).ref)) && unique(floors.map(x => x[0])), 'Invalid floors.');
  requireThat(exportContract === null || (snapshot(exportContract) && exportContract.tokens.length > 0), 'Invalid export contract.');
  requireThat(list(options, 2, 8) && options.every(o => shape(o, ['id', 'revision', 'observations', 'charges', 'export', 'replay']) &&
    id(o.id) && toyRef(o.revision) && list(o.observations, observed.length, observed.length) &&
    o.observations.every((v, i) => observation(v, observed[i].ref)) && observation(o.replay, 100) &&
    list(o.charges, ledger ? 1 : 0, ledger ? 16 : 0) &&
    o.charges.every(c => list(c, 3, 3) && id(c[0]) && observation(c.slice(1), ledger.ref)) &&
    (o.export === null || (exportContract !== null && snapshot(o.export)))), 'Invalid option records.');
  requireThat(unique(options.map(o => o.id)), 'Duplicate option ID.');
  const optionById = new Map(options.map(o => [o.id, o]));
  requireThat(list(cases, 0, 12) && cases.every(c => {
    if (!shape(c, ['id', 'change']) || !id(c.id) || c.id === 'primary') return false;
    const x = c.change;
    if (shape(x, ['kind', 'weights'])) return x.kind === 'weights' && validWeights(x.weights) && x.weights.some((w, i) => w !== weights[i]);
    if (!shape(x, ['kind', 'option', 'field', 'observation'])) return false;
    const option = optionById.get(x.option);
    if (!option) return false;
    if (x.kind === 'observation') {
      const i = observed.findIndex(m => m.id === x.field);
      return i >= 0 && observation(x.observation, observed[i].ref) && x.observation[0] !== option.observations[i][0];
    }
    if (x.kind !== 'charge' || !ledger || !observation(x.observation, ledger.ref)) return false;
    const charge = option.charges.find(row => row[0] === x.field);
    return charge !== undefined && x.observation[0] !== charge[1];
  }) && unique(cases.map(c => c.id)), 'Invalid sensitivity cases.');
  return { observed, ledger };
}

function reconcile(charges, max, change) {
  const bills = new Map();
  for (const [id, amount, ref] of charges) {
    const bill = bills.get(id) ?? { id, amount, refs: [] };
    requireThat(bill.amount === amount, `Conflicting overlapping charge: ${id}.`);
    bill.refs.push(ref);
    bills.set(id, bill);
  }
  const rows = [...bills.values()].map(bill => change?.field === bill.id
    ? { ...bill, amount: change.observation[0], scenarioRef: change.observation[1] } : bill);
  const knownSubtotal = rows.reduce((sum, bill) => sum + (bill.amount ?? 0), 0);
  requireThat(knownSubtotal <= max, 'Known charges exceed the declared normalization reference.');
  return { rows, knownSubtotal, total: rows.some(row => row.amount === null) ? null : knownSubtotal };
}

export function checkOptionScorecard(bytes) {
  const board = parse(bytes);
  const { observed, ledger } = validate(board);
  const { metrics, options, floors, exportContract } = board;
  const scale = metrics.reduce((lcm, m) => { const d = BigInt(m.ref); return lcm / gcd(lcm, d) * d; }, 1n);
  const denominator = 100n * scale;
  function score(id, change) {
    const weights = change?.kind === 'weights' ? change.weights : board.weights;
    const ranked = new Map();
    const rows = options.map(o => {
      const edit = change?.option === o.id ? change : null;
      const charges = ledger ? reconcile(o.charges, ledger.ref, edit?.kind === 'charge' ? edit : null) : null;
      const measurements = observed.map((m, i) => [m.id, edit?.kind === 'observation' && edit.field === m.id ? edit.observation : o.observations[i]]);
      const byMetric = new Map(measurements);
      if (ledger) byMetric.set(ledger.id, [charges.total, null]);
      let weighted = 0n;
      const missing = [];
      const normalized = metrics.map((m, i) => {
        const [value, ref] = byMetric.get(m.id);
        if (value === null) {
          missing.push(`missing:${m.id}`);
          return { id: m.id, value, ref, utility: null };
        }
        const n = BigInt(m.direction === 'min' ? m.ref - value : value);
        const d = BigInt(m.ref);
        weighted += BigInt(weights[i]) * n * (scale / d);
        return { id: m.id, value, ref, utility: fraction(n, d) };
      });
      const vetoes = [];
      if (exportContract) {
        if (o.export?.format !== exportContract.format) vetoes.push('unsupported-export');
        else if (JSON.stringify(o.export.tokens) !== JSON.stringify(exportContract.tokens)) vetoes.push('lossy-export');
      }
      for (const [metric, floor] of floors) {
        const [value] = byMetric.get(metric);
        if (value !== null && value < floor) vetoes.push(`failed-floor:${metric}`);
      }
      const status = vetoes.length ? 'vetoed' : missing.length ? 'unranked' : 'ranked';
      if (status === 'ranked') {
        const group = ranked.get(weighted) ?? [];
        group.push(o);
        ranked.set(weighted, group);
      }
      return { id: o.id, revision: o.revision, status, vetoes, missing, normalized, charges,
        replay: o.replay, rawScore: missing.length ? null : fraction(weighted, denominator) };
    });
    const tiers = [...ranked.keys()].sort((a, b) => a > b ? -1 : 1).flatMap(points => {
      const group = ranked.get(points);
      if (group.length < 2 || group.some(o => o.replay[0] === null)) return [group.map(o => o.id).sort()];
      const counts = [...new Set(group.map(o => o.replay[0]))].sort((a, b) => b - a);
      return counts.map(count => group.filter(o => o.replay[0] === count).map(o => o.id).sort());
    });
    return { id, change, weights, tiers, rows };
  }
  return { kind: 'toy-option-scorecard-receipt-v1', scope: board.scope, basis: board.basis,
    inputSha256: createHash('sha256').update(bytes).digest('hex'), metrics, floors, exportContract,
    tieBreak: 'higher-independent-replay-count-on-exact-score-tie; unresolved-if-any-tied-count-unknown',
    primary: score('primary', null), cases: board.cases.map(c => score(c.id, c.change)),
    limits: 'Synthetic supplied records only. No actual tool, export, price, or adoption decision verified.' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireThat(process.argv.length === 2 && !process.stdin.isTTY, 'Pipe one toy scorecard JSON record on stdin.');
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      requireThat(size <= maxBytes, 'Input exceeds 32 KiB.');
      chunks.push(chunk);
    }
    console.log(JSON.stringify(checkOptionScorecard(Buffer.concat(chunks, size)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
