import { createHash } from 'node:crypto';

const identity = ['buildId', 'reportId', 'scannerId', 'scannerRevision', 'scopeId'];
const comparable = ['scannerId', 'scannerRevision', 'scopeId'];
const kinds = ['accessible-name-mismatch', 'unannounced-status', 'clipped-consent'];
const maxObservations = 64;
const maxReportBytes = 64 * 1024;
const maxInputBytes = 256 * 1024;
const isId = value => typeof value === 'string' && value.length > 0 && value.length <= 96 &&
  /^[A-Za-z0-9]/.test(value) && !/[^A-Za-z0-9._-]/.test(value);
const isSha = value => typeof value === 'string' && value.length === 64 && !/[^a-f0-9]/.test(value);
const isText = value => typeof value === 'string' && value.length <= 500 && value.trim().length > 0;
const hasKeys = (record, keys) => record !== null && typeof record === 'object' && !Array.isArray(record) &&
  Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record, key));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function readSide(side, label) {
  if (!hasKeys(side, ['pin', 'reportJson']) || !hasKeys(side.pin, [...identity, 'sha256']) ||
      !identity.every(key => isId(side.pin[key])) || !isSha(side.pin.sha256)) {
    throw new Error(`${label}: expected a pinned build, report, scanner and scope.`);
  }
  const { pin, reportJson } = side;
  const observations = new Map();
  if (reportJson === null) return { pin, state: 'unknown', observations };
  if (typeof reportJson !== 'string' || Buffer.byteLength(reportJson) > maxReportBytes || sha256(reportJson) !== pin.sha256) {
    throw new Error(`${label}: report bytes do not match the pin or exceed 64 KiB.`);
  }
  const report = JSON.parse(reportJson);
  // Canonical compact JSON provides a single representation here and rejects duplicate report keys.
  if (JSON.stringify(report) !== reportJson || !hasKeys(report, [...identity, 'observations']) ||
      !identity.every(key => report[key] === pin[key]) || !Array.isArray(report.observations) ||
      report.observations.length > maxObservations) {
    throw new Error(`${label}: expected a canonical synthetic report matching the pinned identity.`);
  }
  for (const observation of report.observations) {
    if (!hasKeys(observation, ['id', 'kind', 'locale', 'locator', 'expected', 'observed']) ||
        !isId(observation.id) || !kinds.includes(observation.kind) || !isId(observation.locale) ||
        !['locator', 'expected', 'observed'].every(key => isText(observation[key]))) {
      throw new Error(`${label}: invalid observation.`);
    }
    const key = JSON.stringify([observation.id, observation.locale]);
    if (observations.has(key)) throw new Error(`${label}: duplicate observation ID and locale.`);
    observations.set(key, observation);
  }
  return { pin, state: 'held', observations };
}

function compare(input) {
  if (!hasKeys(input, ['schemaVersion', 'baseline', 'current']) || input.schemaVersion !== 1) {
    throw new Error('Expected a version 1 synthetic interface observation comparison.');
  }
  const baseline = readSide(input.baseline, 'baseline');
  const current = readSide(input.current, 'current');
  if (comparable.some(key => baseline.pin[key] !== current.pin[key]) ||
      baseline.pin.buildId === current.pin.buildId || baseline.pin.reportId === current.pin.reportId) {
    throw new Error('Use distinct builds and report IDs with the same scanner revision and observation scope.');
  }
  const complete = baseline.state === 'held' && current.state === 'held';
  const keys = [...new Set([...baseline.observations.keys(), ...current.observations.keys()])].sort();
  const observations = keys.map(key => {
    const before = baseline.observations.get(key) ?? null;
    const after = current.observations.get(key) ?? null;
    if (before && after && before.kind !== after.kind) throw new Error('Observation kind changed for the same ID and locale.');
    return {
      status: !complete ? 'unknown' : before && after ? 'persistent' : after ? 'newly-observed' : 'no-longer-observed',
      baseline: before,
      current: after,
    };
  });
  return {
    kind: 'synthetic-interface-observation-revision-delta', schemaVersion: 1,
    comparison: complete ? 'compared' : 'unknown',
    baseline: { state: baseline.state, pin: baseline.pin },
    current: { state: current.state, pin: current.pin },
    observations,
  };
}

try {
  if (process.argv.length !== 2 || process.stdin.isTTY) throw new Error('Pipe the synthetic comparison JSON into this checker.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxInputBytes) throw new Error('Comparison input exceeds 256 KiB.');
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  // A JSON reviver cannot detect duplicate envelope keys. Reject them before using any pins.
  const input = JSON.parse(text);
  const stack = [];
  let previous;
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]:]/g)) {
    if (token === '{') stack.push(new Set());
    else if (token === '[') stack.push(null);
    else if (token === '}' || token === ']') stack.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const keys = stack.at(-1);
      if (keys.has(key)) throw new Error('Comparison input contains a duplicate JSON key.');
      keys.add(key);
    }
    previous = token;
  }
  console.log(JSON.stringify(compare(input), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
