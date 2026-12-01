import { createHash } from 'node:crypto';
import { replay } from './check-pinned-log-and-interchange-replay.mjs';

const sources = {
  'toy-1': {
    'README.md': ['node retired.mjs', 'route: archive'],
    'run.mjs': ['entry: summarize -> parse.mjs:1', 'flag: --alternate'],
    'inspect.mjs': ['entry: inspect -> parse.mjs:1'],
    'parse.mjs': ['accept: count -> emit.mjs:1'],
    'emit.mjs': ['output: {"count":2}', 'output: {"archived":true}'],
    'expect.test.mjs': ['fixture: summarize count -> {"count":2}'],
  },
  'toy-2': {
    'README.md': ['node retired.mjs', 'route: archive'],
    'run.mjs': ['entry: summarize -> parse.mjs:1', 'flag: --alternate'],
    'inspect.mjs': ['entry: inspect -> parse.mjs:1'],
    'parse.mjs': ['accept: quantity -> emit.mjs:1'],
    'emit.mjs': ['output: {"quantity":2}', 'output: {"archived":true}'],
    'expect.test.mjs': ['fixture: summarize quantity -> {"quantity":2}'],
  },
};

// A deliberately small grammar for the supplied fictional source records, not a JS parser.
function inspectRevision(revision) {
  const files = sources[revision];
  const line = (loc) => {
    const [path, number] = loc.split(':');
    return files[path]?.[Number(number) - 1];
  };
  const [command, documented] = files['README.md'];
  const stalePath = /^node (\S+)$/.exec(command)[1];
  const documentedRoute = /^route: (\S+)$/.exec(documented)[1];
  const entries = Object.keys(files).filter(path => files[path][0].startsWith('entry: ')).map(path => {
    const locator = `${path}:1`;
    const [, route, parser] = /^entry: (\S+) -> (\S+)$/.exec(line(locator));
    const [, input, output] = /^accept: (\S+) -> (\S+)$/.exec(line(parser));
    const value = JSON.parse(line(output).slice('output: '.length));
    return { route, input, value, trace: [locator, parser, output], evidence: 'inspection' };
  });
  const [, route, input, expected] = /^fixture: (\S+) (\S+) -> (.+)$/.exec(line('expect.test.mjs:1'));
  return {
    revision, sourceSha256: createHash('sha256').update(JSON.stringify(files)).digest('hex'), entries,
    readme: { locator: 'README.md:1', command, status: Object.hasOwn(files, stalePath) ? 'current-path' : 'stale-path' },
    documentedRoute: { route: documentedRoute, locator: 'README.md:2',
      reachable: entries.some(entry => entry.route === documentedRoute), evidence: 'inspection' },
    unresolvedFlag: { locator: 'run.mjs:2', flag: line('run.mjs:2').slice(6), intent: 'unresolved' },
    fixture: { route, input, expected: JSON.parse(expected), locator: 'expect.test.mjs:1', evidence: 'declared-expectation' },
    smoke: { receipt: null, status: 'unverified' },
  };
}

function independence() {
  const observations = [{ items: 2 }, { items: 3 }];
  const supplied = { total: 4 };
  function target() { return supplied.total; }
  const separatelySpecified = observations.reduce((sum, row) => sum + row.items, 0);
  const checks = [
    { name: 'direct', dependencies: ['producer-table'], value: supplied.total },
    { name: 'wrapper', dependencies: ['target-transform', 'producer-table'], value: target() },
  ];
  return {
    claim: 'blocked-circular-validation', resolution: 'recount original observation rows against the separately stated sum rule',
    independent: { dependencies: ['observation-rows', 'sum-rule'], expected: separatelySpecified },
    checks: checks.map(check => ({ ...check, agreesWithTarget: check.value === target(),
      independenceCredit: !check.dependencies.some(ref => ['target-transform', 'producer-table'].includes(ref)),
      passesSeparateFixture: check.value === separatelySpecified })),
  };
}

function diagnose() {
  const raw = [{ id: 'a', cm: 100 }, { id: 'b', cm: 200 }];
  const retained = raw.filter(row => row.cm > 100);
  // Change only the conversion for the unit control, retaining input, IDs and runtime.
  const observed = raw.reduce((sum, row) => sum + row.cm / 10, 0);
  const corrected = raw.reduce((sum, row) => sum + row.cm / 100, 0);
  const expected = 3; // One metre plus two metres, independently stated.
  const currentRevision = 'shape-2';
  const fixturePresent = false;
  return {
    counts: { stages: [{ stage: 'raw', count: raw.length }, { stage: 'post-import', count: retained.length }],
      estimator: 'unrun', rejectedCause: retained.length !== raw.length ? 'estimator introduced the earlier count divergence' : null,
      proposal: 'review the import boundary at 100 cm', edit: 'not-applied' },
    units: { observed, corrected, expected, controlRuntime: 'same-fixture-runtime', rowCount: raw.length,
      distinctIds: new Set(raw.map(row => row.id)).size,
      rejectedCauses: [
        ...(new Set(raw.map(row => row.id)).size === raw.length ? ['duplicate row IDs'] : []),
        ...(observed !== expected && corrected === expected ? ['runtime incompatibility required to explain the mismatch'] : []),
      ], proposal: 'divide centimetres by 100, not 10', edit: 'not-applied' },
    preflight: { fixturePresent, downstream: fixturePresent ? 'eligible' : 'unrun', proposal: 'generate and pin the missing fixture' },
    schema: { expectedFields: ['id', 'quantity'], observedFields: Object.keys(raw[0]),
      proposal: 'reconcile quantity with the declared input schema', edit: 'blocked-read-only' },
    connector: { supplied: { revision: 'shape-1', fields: ['count'], evidence: 'synthetic-record' },
      unavailable: { revision: currentRevision, status: 'untestable' }, hypothesis: 'shape changed between revisions; unresolved' },
    cache: (() => {
      const cached = { inputRevision: 'data-1', rows: [1] };
      const fresh = { inputRevision: 'data-2', rows: [1, 2] };
      const count = record => record.rows.length;
      return { codeRevision: 'counter-1', cachedRevision: cached.inputRevision, freshRevision: fresh.inputRevision,
        cached: count(cached), fresh: count(fresh), expected: 2,
        rejectedCause: count(cached) !== count(fresh) && count(fresh) === 2 ? 'counter change required' : null,
        ownerAction: 'refresh installed cache', edit: 'blocked-no-write-access' };
    })(),
  };
}

function checkRoute(record) {
  const contract = { revision: 'inventory-v1', assertion: 'HTTP 200; finite quantity in items', status: 200, unit: 'items' };
  if (!record.body) return { route: record.route, contract, status: 'unverified' };
  const { quantity, unit } = record.body;
  const failures = [
    ...(record.status === contract.status ? [] : ['status']),
    ...(Number.isFinite(quantity) ? [] : ['quantity']),
    ...(unit === contract.unit ? [] : ['unit']),
  ];
  return { route: record.route, httpStatus: record.status, observedUnit: unit, contract, failures,
    status: failures.length ? 'discrepant' : 'matched-fixture' };
}

export function resultsReplay() {
  return {
    numerical: { matrix: replay().matrix, runtime: { absent: 'untested', missingToolbox: 'unsupported', nativeEquivalence: 'unverified' } },
    inventory: Object.keys(sources).map(inspectRevision), independence: independence(), diagnosis: diagnose(),
    api: [checkRoute({ route: '/preview', status: 200 }),
      checkRoute({ route: '/inventory', status: 200, body: { quantity: 2, unit: 'boxes' } }),
      checkRoute({ route: '/inventory', status: 200, body: { quantity: 2, unit: 'items' } })],
  };
}
