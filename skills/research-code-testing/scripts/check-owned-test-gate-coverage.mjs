import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Only these first-party seeds and plans are executable; no paths or commands are supplied by the caller.
const seedPins = Object.freeze({
  healthy: '7f062e865b5956b17d4cce5c858e267a4d54c7864508c1bfd150493ae80369a3',
  'schema-violation': '7706c1883f15ac4626a92ee7445c73cbd6218f0c8c110df69ecb4770afeec850',
  'changed-result': 'e8f305d89a21bd03aed7842e8767fc056cab732fe1085bf844fd4eb66ce5f41d',
  'version-mismatch': '68d956bbf1428cf06c3cf029bd59fbe2f3ea75777c137b55d48d045f1471785b',
  'split-overlap': 'bb7f5348121842b5c0113ea3ee2ba88674c19d7c5d47a877db4a4dcd70063814',
});
const contractVersion = '1.0.0';
const required = ['unit', 'schema', 'rerun', 'version-alignment', 'split-integrity'];
const plans = Object.freeze({
  complete: required,
  'unit-only': ['unit'],
  'without-schema': required.filter(id => id !== 'schema'),
  'without-rerun': required.filter(id => id !== 'rerun'),
  'skip-schema': required,
  'skip-rerun': required,
});

function loadSeed(name) {
  const seed = {
    schemaVersion: 1,
    rows: [
      { id: 'p01', split: 'train', score: name === 'schema-violation' ? '2' : 2 },
      { id: name === 'split-overlap' ? 'p01' : 'p02', split: 'holdout', score: -1 },
      { id: 'p03', split: 'holdout', score: 4 },
    ],
    reportedTotal: name === 'changed-result' ? 6 : 5,
    version: name === 'version-mismatch' ? '1.0.1' : '1.0.0',
  };
  const bytes = JSON.stringify(seed);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== seedPins[name]) throw new Error('Synthetic seed pin mismatch');
  return { seed: JSON.parse(bytes), sha256 };
}

const hasFields = (value, fields) => value !== null && typeof value === 'object' &&
  Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));

function schemaError(seed) {
  if (!hasFields(seed, ['schemaVersion', 'rows', 'reportedTotal', 'version']) ||
      seed.schemaVersion !== 1 || !Array.isArray(seed.rows) || seed.rows.length !== 3 ||
      !Number.isSafeInteger(seed.reportedTotal) || Math.abs(seed.reportedTotal) > 30 ||
      typeof seed.version !== 'string' || !/^\d\.\d\.\d$/.test(seed.version)) return 'Invalid seed shape';
  for (const [i, row] of seed.rows.entries()) {
    if (!hasFields(row, ['id', 'split', 'score']) || typeof row.id !== 'string' || !/^p\d{2}$/.test(row.id) ||
        !['train', 'holdout'].includes(row.split)) return `Invalid rows[${i}] identity or split`;
    if (!Number.isSafeInteger(row.score) || Math.abs(row.score) > 10) return `Invalid rows[${i}].score: expected bounded integer`;
  }
  return null;
}

const sum = values => values.reduce((total, value) => total + value, 0);
const result = (id, status, detail, evidence = {}) => ({ id, status, detail, ...evidence });

function rerun(name, seed, sha256) {
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), 'recompute', name], {
    encoding: 'utf8', timeout: 5000, maxBuffer: 4096, windowsHide: true,
  });
  if (child.error || child.status !== 0) throw new Error('Local rerun could not execute');
  const { total, inputSha256 } = JSON.parse(child.stdout);
  if (inputSha256 !== sha256 || !Number.isSafeInteger(total)) throw new Error('Invalid local rerun evidence');
  const pass = total === seed.reportedTotal;
  return result('rerun', pass ? 'passed' : 'failed', pass ? 'Exact total reproduced' : 'Recomputed total differs', {
    reportedTotal: seed.reportedTotal, recomputedTotal: total, inputSha256,
  });
}

function splitCheck(rows) {
  const owner = 'dataset-steward';
  const train = new Set(rows.filter(row => row.split === 'train').map(row => row.id));
  const overlap = [...new Set(rows.filter(row => row.split === 'holdout' && train.has(row.id)).map(row => row.id))];
  return result('split-integrity', overlap.length ? 'failed' : 'passed', 'Training and holdout IDs must not overlap', { owner, overlap });
}

function assess(name, plan) {
  const { seed, sha256 } = loadSeed(name);
  const missing = required.filter(id => !plans[plan].includes(id));
  const skipped = plan === 'skip-schema' ? ['schema'] : plan === 'skip-rerun' ? ['rerun'] : [];
  const checks = [];
  const record = (id, run, needsSchema = false) => {
    const row = missing.includes(id) ? result(id, 'not-configured', 'Required gate omitted') :
      skipped.includes(id) ? result(id, 'skipped', 'Configured but explicitly not run') :
      needsSchema && checks.find(check => check.id === 'schema').status !== 'passed' ?
        result(id, 'blocked', 'Schema gate did not pass') : run();
    checks.push(row);
  };
  record('unit', () => result('unit', sum([2, -1, 4]) === 5 ? 'passed' : 'failed', 'Isolated sum on literal integers'));
  record('schema', () => {
    const error = schemaError(seed);
    return result('schema', error ? 'failed' : 'passed', error ?? 'Seed meets local schema v1');
  });
  record('rerun', () => rerun(name, seed, sha256), true);
  record('version-alignment', () => {
    const pass = seed.version === contractVersion;
    return result('version-alignment', pass ? 'passed' : 'failed', 'Exact equality to the fixture contract version; mismatch blocks the gate', {
      expected: contractVersion, actual: seed.version,
    });
  });
  record('split-integrity', () => splitCheck(seed.rows), true);
  checks.push(result('portability', 'skipped', 'Optional second-runtime check not run'));
  const rules = [
    { id: 'dependency-boundary', required: true, status: 'unverified', enforcement: 'advisory-only', check: null },
    { id: 'deletion-policy', required: true, status: 'unverified', owner: null, check: null },
  ];
  const accepted = missing.length === 0 && skipped.length === 0;
  const gate = accepted && checks.slice(0, required.length).every(check => check.status === 'passed') ? 'passed' : 'failed';
  return { seed: name, seedSha256: sha256, plan: { name: plan, accepted, missing, skipped }, gate, checks, rules };
}

const [mode, seed = 'healthy', plan = 'complete', ...extra] = process.argv.slice(2);
if (extra.length || !Object.hasOwn(seedPins, seed) || !Object.hasOwn(plans, plan) ||
    !['evaluate', 'recompute'].includes(mode) || (mode === 'recompute' && process.argv.length !== 4)) {
  console.error('Expected evaluate [known seed] [known plan]');
  process.exitCode = 1;
} else {
  try {
    if (mode === 'recompute') {
      const input = loadSeed(seed);
      const error = schemaError(input.seed);
      if (error) throw new Error(error);
      // Do not use the unit path or the reported total to derive this independent result.
      let total = 0;
      for (const { score } of input.seed.rows) total += score;
      console.log(JSON.stringify({ total, inputSha256: input.sha256 }));
    } else {
      const report = assess(seed, plan);
      console.log(JSON.stringify(report, null, 2));
      process.exitCode = report.gate === 'passed' ? 0 : 2;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
