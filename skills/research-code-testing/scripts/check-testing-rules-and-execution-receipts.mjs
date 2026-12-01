import { createHash } from 'node:crypto';
import { closeSync, openSync, unlinkSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// An opt-in, line-oriented grammar for synthetic examples. Never evaluate source.
const policies = Object.freeze({
  javascript: /^sample\(([0-9]*)\);$/,
  python: /^sample\((?:seed=([0-9]+))?\)$/,
});
const scales = Object.freeze({ s: ['time', 1], ms: ['time', 0.001], 'm/s': ['speed', 1], 'km/h': ['speed', 1 / 3.6] });
const quantity = '([0-9]{1,6}) (ms|s|m/s|km/h)';
const sum = new RegExp(`^${quantity} \\+ ${quantity}$`);
const convert = new RegExp(`^convert\\(${quantity} -> (ms|s|m/s|km/h)\\)$`);
const normalizedSum = new RegExp(`^convert\\(${quantity} -> (ms|s|m/s|km/h)\\) \\+ ${quantity}$`);

function formula(text) {
  const matches = normalizedSum.exec(text) ?? convert.exec(text) ?? sum.exec(text);
  if (!matches) return ['unchecked', 'unsupported-formula'];
  const [, n, from, toOrOther, rhs, tail] = matches;
  // The direct sum has no conversion; operands must use the same scale and dimension.
  if (!text.startsWith('convert(')) {
    return from === rhs ? ['clear', 'unit-mixing-v1', { value: Number(n) + Number(toOrOther), unit: from }]
      : ['finding', 'unit-mixing-v1'];
  }
  const to = toOrOther;
  if (scales[from][0] !== scales[to][0] || (tail && to !== tail)) return ['finding', 'unit-mixing-v1'];
  return ['clear', 'unit-mixing-v1', {
    value: Number(n) * scales[from][1] / scales[to][1] + (tail ? Number(rhs) : 0), unit: to,
  }];
}

function checkLine(language, text) {
  if (Object.hasOwn(policies, language)) {
    const rng = policies[language].exec(text);
    if (rng) return [rng[1] ? 'clear' : 'finding', 'rng-fixed-seed-v1'];
    if (language === 'javascript') {
      const output = /^(emitTable|formatTable)\(\{value: [0-9]+(?:, unit: "([a-z/]+)")?\}\);$/.exec(text);
      if (output) {
        if (output[1] === 'formatTable') return ['out-of-scope', 'non-output-helper'];
        return [output[2] ? 'clear' : 'finding', 'table-unit-v1'];
      }
    }
    return ['unchecked', 'unsupported-syntax'];
  }
  if (language === 'worksheet') return formula(text);
  return ['unchecked', 'unsupported-language'];
}

export function inspectRuleFixture({ id, language, source }) {
  if (typeof source !== 'string' || source.length > 2048) throw new Error('Invalid fixture source');
  return source.split(/\r?\n/).flatMap((raw, index) => {
    const text = raw.trim();
    if (!text) return [];
    const [status, rule, result] = checkLine(language, text);
    return [{ fixture: id, line: index + 1, status, rule, ...(result === undefined ? {} : { result }) }];
  });
}

const checkpointHash = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const input = Object.freeze([2, 3]);
const inputSha256 = checkpointHash(input);
export function toyJobs() {
  const ids = new Set();
  const canceled = new Map();
  function job(id, next, subtotal, resumedFrom) {
    if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('Expected new task ID');
    ids.add(id);
    let state = 'running';
    let result = null;
    const running = () => { if (state !== 'running') throw new Error('Task is not running'); };
    return Object.freeze({
      read: () => ({ id, state, result, resumedFrom }),
      step() {
        running();
        if (next >= input.length) throw new Error('No work left');
        subtotal += input[next++];
      },
      cancel() {
        running();
        state = 'canceled';
        const checkpoint = { taskId: id, inputSha256, next, subtotal };
        const link = checkpointHash(checkpoint);
        canceled.set(link, checkpoint);
        return { ...checkpoint, link };
      },
      complete() {
        running();
        if (next !== input.length) throw new Error('Incomplete task');
        result = subtotal;
        state = 'completed';
      },
    });
  }
  return {
    start: (id) => job(id, 0, 0, null),
    resume(id, { taskId, inputSha256, next, subtotal, link }) {
      if (!canceled.has(link) || checkpointHash({ taskId, inputSha256, next, subtotal }) !== link) {
        throw new Error('Checkpoint mismatch');
      }
      const saved = canceled.get(link);
      return job(id, saved.next, saved.subtotal, Object.freeze({ taskId: saved.taskId, link }));
    },
  };
}

export function classifyFault({ baselinePass, applicable, completed, sameBehavior, assertionsPass }) {
  if (!baselinePass) return 'invalid';
  if (!applicable) return 'inapplicable';
  if (!completed) return 'invalid';
  if (sameBehavior) return 'equivalent';
  return assertionsPass ? 'missed' : 'caught';
}

export function regressionReceipt(prior, current) {
  const attempts = [...current];
  const ordered = attempts.filter(({ mode }) => mode === 'ordered');
  const outcomes = new Set(attempts.map(({ status }) => status));
  return {
    prior: [...prior], attempts,
    verdict: outcomes.size > 1 ? 'unstable' : outcomes.has('fail') ? 'failing' : outcomes.has('pass') ? 'passing' : 'unchecked',
    orderContrast: ordered.some(({ status }) => status === 'fail') &&
      attempts.some(({ status, mode }) => mode === 'isolated' && status === 'pass'),
    attribution: 'unconfirmed',
  };
}

export function resolveToyConfig({ cli, file, environment, ambient }) {
  const layers = [['cli', cli, 'label'], ['file', file, 'label'], ['environment', environment, 'TOY_LABEL']];
  const winner = layers.find(([, values, key]) => Object.hasOwn(values, key));
  return {
    effective: winner ? { value: winner[1][winner[2]], layer: winner[0] } : null,
    ambientOverrides: Object.hasOwn(ambient, 'TOY_LABEL') &&
      (!Object.hasOwn(environment, 'TOY_LABEL') || !Object.is(ambient.TOY_LABEL, environment.TOY_LABEL))
      ? ['TOY_LABEL'] : [],
  };
}

// Fixed first-party entrypoint, to be run only in a clean disposable directory.
// The interrupted branch is injected after a real staging write, not an OS signal.
function exportFixture(mode) {
  if (mode !== 'complete' && mode !== 'interrupt') {
    console.error(JSON.stringify({ error: 'invalid-mode', recovery: 'none' }));
    return 2;
  }
  const path = 'toy-export.partial.ndjson';
  const rows = [{ id: 'a', count: 2 }, { id: 'b', count: 3 }];
  try {
    const fd = openSync(path, 'wx');
    try {
      writeFileSync(fd, `${JSON.stringify(rows[0])}\n`);
      if (mode === 'complete') writeFileSync(fd, `${JSON.stringify(rows[1])}\n`);
    } finally {
      closeSync(fd);
    }
    if (mode === 'interrupt') {
      console.error(JSON.stringify({ error: 'interrupted', recovery: 'quarantine', partialArtifact: path }));
      return 3;
    }
    unlinkSync(path);
    console.log(JSON.stringify({ rows }));
    return 0;
  } catch {
    console.error(JSON.stringify({ error: 'staging-error', recovery: 'inspect-staging', partialArtifact: path }));
    return 4;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = exportFixture(process.argv.length === 3 ? process.argv[2] : undefined);
}
