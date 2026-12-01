import test from 'node:test';
import assert from 'node:assert/strict';
import {
  integrationReceipt, dependencyPreflight, mockRuntimeReceipt, capabilityEvidence, toyStructureReceipt,
  storageDecision, forecastDrift, discoverySnapshot, constrainedAdoption, interfaceDecision,
} from '../../../skills/research-software-selection/scripts/check-scoped-capability-and-adoption-receipts.mjs';

const scope = { account: 'sample-account', market: 'north-district' };
const adapter = { pin: 'toy:adapter-r1', capability: 'count-cards', scope };
const integration = { ...adapter, expectedTotal: 7 };
const read = { ...adapter, ok: true, receipt: 'toy:count-receipt', total: [3, 4].reduce((a, b) => a + b, 0) };
const boundary = { ...adapter, receipt: 'toy:denial-receipt', probe: 'restricted-record-denied' };

test('declared capability, wrong account or market, and discrepant totals cannot qualify', () => {
  const declared = integrationReceipt(integration);
  assert.equal(declared.stage, 'declared');
  assert.equal(declared.qualification, 'unqualified');
  for (const wrong of [{ ...scope, account: 'other-account' }, { ...scope, market: 'other-district' }]) {
    const result = integrationReceipt({ ...integration, read: { ...read, scope: wrong }, boundary });
    assert.equal(result.checks.read, 'observed-success');
    assert.equal(result.checks.scope, 'wrong-scope-or-pin');
    assert.equal(result.checks.totals, 'untested');
    assert.equal(result.qualification, 'unqualified');
  }
  const discrepant = integrationReceipt({ ...integration, read: { ...read, total: 8 }, boundary });
  assert.equal(discrepant.stage, 'observed');
  assert.equal(discrepant.checks.totals, 'mismatch');
  assert.equal(discrepant.qualification, 'unqualified');
});

test('reconciled toy adapter still needs separate restricted-data evidence', () => {
  const result = integrationReceipt({ ...integration, read });
  assert.equal(result.checks.totals, 'pass');
  assert.equal(result.stage, 'reconciled');
  assert.equal(result.checks.restrictedData, 'untested');
  assert.equal(result.qualification, 'unqualified');
  assert.equal(integrationReceipt({ ...integration, read, boundary }).qualification, 'fixture-pass');
  assert.equal(integrationReceipt({ ...integration, read, boundary: { ...boundary, pin: 'toy:adapter-r2' } }).qualification, 'unqualified');
});

test('an exact canonical name and revision resolve a local manifest but not registry evidence', () => {
  const revision = 'toy:package-r1';
  const first = { namespace: 'linen', name: 'tray-sort', revision, manifest: 'toy:linen-manifest' };
  const second = { namespace: 'linens', name: 'tray-sort', revision, manifest: 'toy:linens-manifest' };
  const pins = [second, first];
  assert.deepEqual(dependencyPreflight(pins, first), { identity: {
    canonical: 'linen/tray-sort', revision, manifest: first.manifest }, localStatus: 'pinned-match', registry: 'unverified' });
  assert.equal(dependencyPreflight(pins, second).identity.canonical, 'linens/tray-sort');
  assert.equal(dependencyPreflight(pins, { ...first, revision: 'toy:package-r2' }).localStatus, 'missing-pin');
  assert.equal(dependencyPreflight([...pins, first], first).localStatus, 'ambiguous-pin');
});

test('mock runtime blocks missing package and requires the pinned statistic and export', () => {
  const pin = 'toy:runtime-r1';
  const record = { pin, configured: true, requiredPackage: 'table-helper', expectedStatistic: 4, expectedExport: 'toy:export-a' };
  const probe = { pin, readOnly: true, version: 'version-1', toolResponse: 'ok', receipt: 'toy:probe-a', packages: [] };
  const connected = { ...probe, packages: ['table-helper'] };
  const toyRun = { pin, probeReceipt: probe.receipt, receipt: 'toy:toy-run-a', statistic: 4,
    exportArtifact: 'toy:export-a', exportStatistic: 4 };
  const unreachable = mockRuntimeReceipt(record);
  assert.equal(unreachable.status, 'configured-unreachable');
  assert.equal(unreachable.version, null);
  assert.equal(unreachable.toolResponse, null);
  const missingPackage = mockRuntimeReceipt({ ...record, probe, toyRun });
  assert.equal(missingPackage.status, 'detected-missing-package');
  assert.equal(missingPackage.version, 'version-1');
  assert.equal(missingPackage.toolResponse, 'ok');
  assert.equal(missingPackage.fixtureReady, false);
  for (const incomplete of [undefined, { ...toyRun, exportArtifact: null }, { ...toyRun, statistic: 5 },
    { ...toyRun, probeReceipt: 'toy:probe-other' }]) {
    assert.equal(mockRuntimeReceipt({ ...record, probe: connected, toyRun: incomplete }).fixtureReady, false);
  }
  const completed = mockRuntimeReceipt({ ...record, probe: connected, toyRun });
  assert.deepEqual(completed.mockEvidence, { statistic: true, exported: true });
  assert.equal(completed.fixtureReady, true);
  assert.equal(completed.nativeReadiness, 'unverified');
});

test('license evidence does not verify an advertised export at another revision', () => {
  const pin = 'toy:tool-r1';
  const record = { pin, claims: { license: 'toy-license', exportFormat: 'tsv' }, evidence: [
    { pin, field: 'license', value: 'toy-license', receipt: 'toy:license-note' },
    { pin: 'toy:tool-r2', field: 'exportFormat', value: 'tsv', receipt: 'toy:export-note' },
  ] };
  assert.deepEqual(capabilityEvidence(record), {
    license: { value: 'toy-license', status: 'evidenced', receipt: 'toy:license-note' },
    exportFormat: { value: 'tsv', status: 'unverified', receipt: null },
  });
  const conflict = { pin, field: 'license', value: 'other-license', receipt: 'toy:other-note' };
  assert.equal(capabilityEvidence({ ...record, evidence: [...record.evidence, conflict] }).license.status, 'unverified');
});

test('preserve benign stereoisomer rows and original bytes; do not identify the malformed row', () => {
  const text = 'N[C@@H](C)C(=O)O\r\n?\r\nN[C@H](C)C(=O)O\r\n';
  const bytes = Buffer.from(text);
  const receipt = toyStructureReceipt(bytes);
  assert.equal(bytes.toString(), text);
  assert.deepEqual(receipt.original, Buffer.from(text));
  assert.notStrictEqual(receipt.original, bytes);
  assert.equal(receipt.equality, 'exact spelling of allowlisted stereospecific tokens');
  assert.deepEqual(receipt.rows, [
    { row: 1, status: 'retained', identity: 'toy:alanine-a' },
    { row: 2, status: 'malformed', identity: null },
    { row: 3, status: 'retained', identity: 'toy:alanine-b' },
  ]);
  assert.deepEqual(toyStructureReceipt(Buffer.from('other')).rows, [{ row: 1, status: 'unsupported', identity: null }]);
});

test('storage decision binds both alternatives and the reopen threshold to the frozen workload', () => {
  const pin = 'toy:workload-r1';
  const input = { workload: { pin, rows: 20 }, revisitOwner: 'fixture-steward', options: [
    { id: 'tray', revision: 'toy:tray-r1', workload: pin, rowCeiling: 20, cost: 3 },
    { id: 'rack', revision: 'toy:rack-r1', workload: pin, rowCeiling: 100, cost: 7 },
  ] };
  const result = storageDecision(input);
  assert.equal(result.chosen, 'tray');
  assert.deepEqual(result.revisit, { owner: 'fixture-steward', metric: 'rows-per-run', reopenAbove: 20 });
  assert.throws(() => storageDecision({ ...input, workload: { ...input.workload, pin: 'toy:workload-r2' } }), TypeError);
});

test('changed windows and late features invalidate the backtest comparison and reopen adoption', () => {
  const baseline = { pin: 'toy:forecast-r1', train: [0, 10], test: [10, 15] };
  const late = { id: 'final-total', predictionAt: 12, availableAt: 13 };
  const timely = { id: 'known-count', predictionAt: 12, availableAt: 12 };
  const update = { pin: 'toy:forecast-r2', train: [0, 12], test: [11, 16], features: [timely, late] };
  const result = forecastDrift({ baseline, update });
  assert.deepEqual(result.changedWindows, ['train', 'test']);
  assert.deepEqual(result.leakage, [late]);
  assert.equal(result.splitLeakage, true);
  assert.equal(result.comparison, 'invalid');
  assert.equal(result.decision, 'reopen');
  assert.equal(forecastDrift({ baseline, update: { ...baseline, pin: update.pin, features: [timely] } }).decision, 'no-trigger-in-fixture');
});

test('held snapshot separates first sightings, activity, pinned releases and missing coverage', () => {
  const date = '2031-04-20';
  const entry = (id, popularity, relevance) => ({ id, pin: `toy:${id}-r1`, date, popularity, relevance });
  const news = entry('leaf', 1, 'relevant');
  const activity = entry('pine', 99, 'not-relevant');
  const update = entry('fern', 15, 'unreviewed');
  const coverage = [{ source: 'local-index', status: 'held' }, { source: 'spare-index', status: 'unavailable' }];
  const result = discoverySnapshot({ pin: 'toy:monthly-r1', month: '2031-04', coverage,
    prior: ['pine', 'fern'], entries: [news, activity, update], releases: [
      { ...activity, pin: 'toy:pine-r0', receipt: 'toy:pine-note' }, { ...update, receipt: 'toy:fern-note' },
    ] });
  assert.deepEqual(result.coverage, coverage);
  assert.deepEqual(result.entries.map(({ event, release, popularity, relevance }) => [event, release, popularity, relevance]), [
    ['new-tool', null, 1, 'relevant'], ['activity', null, 99, 'not-relevant'], ['confirmed-release', 'toy:fern-note', 15, 'unreviewed'],
  ]);
});

test('same-task synthetic timing, cost and quality gains do not override a data-use failure', () => {
  const basis = 'toy:card-set-r1';
  const pair = { kind: 'toy-pair-v1', scope: 'adoption', basis, options: [
    { id: 'baseline', revision: 'toy:baseline-r1', error: [10, 'toy:baseline-error'], runtime: [1, 'min', 'toy:baseline-clock'] },
    { id: 'candidate', revision: 'toy:candidate-r1', error: [0, 'toy:candidate-error'], runtime: [20, 's', 'toy:candidate-clock'] },
  ] };
  const costs = [{ id: 'baseline', credits: 8, receipt: 'toy:baseline-cost' }, { id: 'candidate', credits: 3, receipt: 'toy:candidate-cost' }];
  const input = { pair, costs, fallback: 'baseline', dataUse: { basis, revision: 'toy:candidate-r1',
    status: 'fail', receipt: 'toy:data-use-note' } };
  const result = constrainedAdoption(input);
  assert.equal(result.comparison.basis, basis);
  assert.deepEqual(result.comparison.evaluations.map(e => [e.metric, e.observations.map(o => o.value), e.lower]), [
    ['error', [10, 0], 'candidate'], ['time', [60, 20], 'candidate'],
  ]);
  assert.deepEqual(result.costs, costs);
  assert.deepEqual(result.fallback, { id: 'baseline', revision: 'toy:baseline-r1' });
  assert.equal(result.dataUseReceipt, 'toy:data-use-note');
  assert.equal(result.decision, 'blocked-data-use');
  assert.equal(constrainedAdoption({ ...input, dataUse: { ...input.dataUse, basis: 'toy:different-set' } }).dataUse, 'untested');
});

test('both interfaces reproduce a pinned table and itemize migration for two callers', () => {
  const pin = 'toy:reference-r1';
  const reference = [{ id: 'first', value: 10 }, { id: 'second', value: 18 }];
  const callers = [
    { id: 'first', samples: [2, 3], scale: 2, sharedEdits: ['adapt-call'], scatteredEdits: ['adapt-values', 'adapt-scale'] },
    { id: 'second', samples: [1, 2, 3], scale: 3, sharedEdits: ['adapt-call'], scatteredEdits: ['adapt-values', 'adapt-scale', 'adapt-default'] },
  ];
  const result = interfaceDecision({ pin, reference, callers });
  assert.equal(result.pin, pin);
  assert.deepEqual(result.shared, reference);
  assert.deepEqual(result.scattered, reference);
  assert.deepEqual(result.parity, { shared: true, scattered: true });
  assert.deepEqual(result.migration.map(r => [r.id, r.unit, r.shared, r.scattered]), [
    ['first', 'planned-edits', 1, 2], ['second', 'planned-edits', 1, 3],
  ]);
  assert.equal(result.decision, 'prefer-shared-for-fixture');
  assert.equal(interfaceDecision({ pin, reference, callers: [callers[0], { ...callers[1], scale: 4 }] }).decision, 'hold');
});
