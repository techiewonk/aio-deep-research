import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Each case pins its own literal UTF-8 JSON bytes, including the shared gate fixture.
const fixtures = {
  exclusion: ['{"permitted":[2,4]}', '802159f6a56f1b1e0fa673e26e4e7b24018a0af3e4691b31fd6d9c7628513e70'],
  'merge-identity': ['{"rows":["a","b"],"groups":[["b","south"],["a","north"]]}', '0b235443926a49853c490748d438bccc860f7906c6a084b791329b3a48b1895e'],
  'risk-map': ['{"train":["a","b"],"holdout":["b","c"],"measurements":[2,null],"ids":["a","a"],"joinKeys":["missing"]}', '755ba8ad0ded73ab88a758765bd261300b9cb02d05c65130ce815fddf6e396bf'],
  'dialog-tier': ['{"values":[-2,5]}', '5352f2ebc5ccbc12fbcafacdcf45eac1a1203d2bf0df1c611f53b4866e7b0a86'],
  'cli-substitution': ['{"values":[2,3]}', '8759dfa8458714769d8740af0e8272fb0945ce2fd50a95cc0acdb637baa60a0b'],
  'planned-check': ['{"seed":"healthy","seedSha256":"7f062e865b5956b17d4cce5c858e267a4d54c7864508c1bfd150493ae80369a3","retired":"overlap-v0","replacement":null}', '0b55ec972ba504b3c9c7f544c2326775556f188d1532c9a3fd35f92a017bad6a'],
  'storage-delivery': ['{"values":[4,-1,2]}', '10c86728f97339c70af63f1a6c811fa13f333082a8df95e4f5b22cddd8c6a65d'],
  'missing-runtime': ['{"values":[6,1],"runtime":null}', '201d34f8757537b1e44f365d0757e0d1f1b145d2cdbcbcaee402e0e1cdccb852'],
  'shared-gate': ['{"retired":"scanner-fixture-v1","replacement":null,"setupFault":"synthetic setup failure"}', '5d61a0e2578e2f9c93ea6cc44e63d4aae7c1de33a8a1c8b991c42cad14555778'],
};

const formatExport = values => `value\n${values.join('\n')}\n`;
function emitExport(values, write) {
  write(formatExport(values));
}
function calculateThenRoute(values, store, deliver) {
  const total = values.reduce((sum, value) => sum + value, 0);
  deliver(store(total));
  return total;
}
const row = (criterion, level, status, detail) => ({ criterion, level, status, detail });
const unit = (criterion, actual) => row(criterion, 'unit', 'observed', { actual });
const missing = (criterion, level, reason, status = 'unverified') => row(criterion, level, status, { reason });

function checkLeakage({ seed, seedSha256 }) {
  const checker = new URL('./check-owned-test-gate-coverage.mjs', import.meta.url);
  const child = spawnSync(process.execPath, [fileURLToPath(checker), 'evaluate', seed, 'complete'], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 8192, windowsHide: true,
  });
  if (child.error || child.status !== 0 || child.signal || child.stderr) throw new Error('Local split checker did not complete');
  const result = JSON.parse(child.stdout);
  const check = result.checks.find(check => check.id === 'split-integrity');
  if (result.seedSha256 !== seedSha256 || result.seed !== seed || check?.status !== 'passed' || check.overlap?.length !== 0) {
    throw new Error('Split proof was not tied to the pinned healthy fixture');
  }
  return row('split-leakage', 'fixture', 'passed', { overlap: check.overlap, seedSha256, checkerSha256: sha(readFileSync(checker)) });
}

function retirement(retired, replacement) {
  return replacement === null
    ? row('fixture-retirement', 'evidence-gate', 'open', { retired, replacement, reason: 'Retired fixture has no replacement' })
    : row('fixture-retirement', 'evidence-gate', 'unverified', { retired, replacement, reason: 'Replacement named but not verified' });
}

function scanWithSetup(setup, scan) {
  try {
    setup();
  } catch (error) {
    return row('scanner', 'evidence-gate', 'open', {
      execution: 'setup-failed', findings: null, assertionsRun: false, reason: error.message,
    });
  }
  return scan();
}

const cases = {
  exclusion: ({ permitted }) => [
    unit('export-bytes', formatExport(permitted)),
    row('data-exclusion', 'negative-fixture', 'unverified', {
      risk: 'Permitted-only input cannot show that withheld rows are excluded',
      requiredBeforeRelease: 'Export mixed permitted and withheld rows; assert permitted rows are present and every withheld row is absent',
    }),
  ],
  'merge-identity': ({ rows, groups }) => {
    const byKey = new Map(groups);
    const reference = rows.map(id => [id, byKey.get(id)]);
    // An intentionally broken local change joins by position instead of key.
    const candidate = rows.map((id, i) => [id, groups[i][1]]);
    const mismatches = candidate.filter(([, group], i) => group !== reference[i][1]).map(([id]) => id);
    return [
      row('merge-row-count', 'unit', candidate.length === reference.length ? 'passed' : 'failed', {
        actual: candidate.length, expected: reference.length, gate: 'merge cardinality',
      }),
      row('seeded-group-identity', 'diagnostic', mismatches.length ? 'failed' : 'passed', { mismatches, gate: 'merge membership' }),
      missing('production-group-identity', 'integration', 'No production merge path run; require per-key group membership at the merge gate'),
    ];
  },
  'risk-map': ({ train, holdout, measurements, ids, joinKeys }) => [
    unit('split-leakage', holdout.filter(id => train.includes(id))),
    unit('missing-measurement', measurements.flatMap((value, i) => value === null ? [i] : [])),
    unit('duplicate-identity', [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]),
    row('join-integrity', 'integration', 'unverified', {
      severity: 'high', pendingKeys: joinKeys, disposition: 'block pending verification',
      reason: 'No join executed; the unit probes do not check join behavior',
      required: 'Check join cardinality and reject unmatched keys before clearing the blocker',
    }),
  ],
  'dialog-tier': ({ values }) => [
    unit('export-bytes', formatExport(values)),
    missing('native-file-dialog', 'host', 'No supported GUI host run; observe the save dialog and its result on the intended host', 'blocked'),
  ],
  'cli-substitution': ({ values }) => {
    const writes = [];
    emitExport(values, bytes => writes.push(bytes));
    return [
      row('helper-export-bytes', 'unit', 'observed', { actual: writes, entry: 'direct helper', output: 'in-memory callback' }),
      missing('cli-file-export', 'integration', 'Production CLI and file output both bypassed; invoke the real command and inspect the file'),
    ];
  },
  'planned-check': input => [
    checkLeakage(input),
    missing('missing-value-policy', 'unit', 'Check planned, not run; missing-value handling has no evidence'),
    retirement(input.retired, input.replacement),
  ],
  'storage-delivery': ({ values }) => {
    const calls = [];
    const total = calculateThenRoute(values, value => {
      calls.push(['store-stub', value]);
      return 'stub-receipt';
    }, receipt => calls.push(['deliver-stub', receipt]));
    return [
      row('calculation', 'unit', 'observed', { actual: total, substitutedCalls: calls }),
      missing('persistence', 'integration', 'Storage substituted; no durable write or readback'),
      missing('delivery', 'integration', 'Delivery substituted; no real handoff or receipt'),
    ];
  },
  'missing-runtime': ({ values, runtime }) => [
    unit('export-bytes', formatExport(values)),
    missing('target-runtime-export', 'environment', `Target runtime ${runtime === null ? 'unavailable' : 'not run'}; no environment run`, 'blocked'),
  ],
  'shared-gate': ({ retired, replacement, setupFault }) => {
    const checks = [retirement(retired, replacement), scanWithSetup(
      () => { throw new Error(setupFault); },
      () => { throw new Error('Scan callback must not run after setup failure'); },
    )];
    const blockers = checks.filter(check => check.status !== 'passed').map(check => check.criterion);
    return { gate: blockers.length ? 'open' : 'satisfied', checks, blockers };
  },
};

function evaluate(name) {
  const [bytes, inputSha256] = fixtures[name];
  if (sha(bytes) !== inputSha256) throw new Error(`Synthetic input pin mismatch: ${name}`);
  return { case: name, inputSha256, result: cases[name](JSON.parse(bytes)) };
}

const [mode, ...args] = process.argv.slice(2);
if (mode !== 'evaluate' || args.length !== 1 || !Object.hasOwn(fixtures, args[0])) {
  console.error('Expected evaluate <known synthetic case>');
  process.exitCode = 1;
} else {
  try {
    console.log(JSON.stringify({ checkerSha256: sha(readFileSync(new URL(import.meta.url))), ...evaluate(args[0]) }, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
