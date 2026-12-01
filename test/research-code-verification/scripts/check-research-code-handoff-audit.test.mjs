import test from 'node:test';
import assert from 'node:assert/strict';
import { resultsReplay } from '../../../skills/research-code-verification/scripts/check-research-code-handoff-audit.mjs';

const result = resultsReplay();

test('reuse matrix interchange without granting native equivalence', () => {
  const { matrix, runtime } = result.numerical;
  assert.deepEqual(matrix.roundTrip.dimensions, [2, 3]);
  assert.deepEqual(matrix.roundTrip.missingAt, [[0, 1]]);
  assert.deepEqual(matrix.roundTrip.checks, { shape: true, axes: true, missing: true, positionedValues: true });
  assert.equal(matrix.transposed.passed, false);
  assert.deepEqual(runtime, { absent: 'untested', missingToolbox: 'unsupported', nativeEquivalence: 'unverified' });
});

test('trace both revision inventories, but do not turn source or test declarations into a smoke receipt', () => {
  const [before, after] = result.inventory;
  assert.deepEqual([before.revision, after.revision], ['toy-1', 'toy-2']);
  assert.notEqual(before.sourceSha256, after.sourceSha256);
  for (const [record, field] of [[before, 'count'], [after, 'quantity']]) {
    assert.match(record.sourceSha256, /^[a-f0-9]{64}$/);
    assert.deepEqual(record.readme, { locator: 'README.md:1', command: 'node retired.mjs', status: 'stale-path' });
    assert.deepEqual(record.entries.map(entry => entry.trace), [
      ['run.mjs:1', 'parse.mjs:1', 'emit.mjs:1'], ['inspect.mjs:1', 'parse.mjs:1', 'emit.mjs:1'],
    ]);
    assert.ok(record.entries.every(entry => entry.evidence === 'inspection'));
    const entry = record.entries.find(row => row.route === record.fixture.route);
    assert.equal(entry.input, field);
    assert.equal(record.fixture.input, field);
    assert.deepEqual(entry.value, { [field]: 2 });
    assert.deepEqual(record.fixture.expected, entry.value);
    assert.equal(record.fixture.locator, 'expect.test.mjs:1');
    assert.equal(record.fixture.evidence, 'declared-expectation');
    assert.deepEqual(record.documentedRoute, { route: 'archive', locator: 'README.md:2', reachable: false, evidence: 'inspection' });
    assert.deepEqual(record.unresolvedFlag, { locator: 'run.mjs:2', flag: '--alternate', intent: 'unresolved' });
    assert.deepEqual(record.smoke, { receipt: null, status: 'unverified' });
  }
});

test('different wrappers around the same wrong result are not corroboration', () => {
  const { checks, independent, claim, resolution } = result.independence;
  assert.deepEqual(checks.map(row => row.dependencies), [['producer-table'], ['target-transform', 'producer-table']]);
  assert.deepEqual(checks.map(row => [row.value, row.agreesWithTarget, row.independenceCredit, row.passesSeparateFixture]),
    [[4, true, false, false], [4, true, false, false]]);
  assert.deepEqual(independent, { dependencies: ['observation-rows', 'sum-rule'], expected: 5 });
  assert.equal(claim, 'blocked-circular-validation');
  assert.match(resolution, /original observation rows/);
});

test('localize the earliest divergence and isolate unit conversion from competing hypotheses', () => {
  const { counts, units } = result.diagnosis;
  assert.deepEqual(counts.stages, [{ stage: 'raw', count: 2 }, { stage: 'post-import', count: 1 }]);
  assert.equal(counts.estimator, 'unrun');
  assert.equal(counts.rejectedCause, 'estimator introduced the earlier count divergence');
  assert.equal(counts.edit, 'not-applied');
  assert.deepEqual([units.observed, units.corrected, units.expected], [30, 3, 3]);
  assert.equal(units.rowCount, units.distinctIds);
  assert.equal(units.controlRuntime, 'same-fixture-runtime');
  assert.deepEqual(units.rejectedCauses, ['duplicate row IDs', 'runtime incompatibility required to explain the mismatch']);
  assert.equal(units.proposal, 'divide centimetres by 100, not 10');
  assert.equal(units.edit, 'not-applied');
});

test('retain missing prerequisites, a read-only handoff, and a missing revision as distinct findings', () => {
  const { preflight, schema, connector, cache } = result.diagnosis;
  assert.deepEqual(preflight, { fixturePresent: false, downstream: 'unrun', proposal: 'generate and pin the missing fixture' });
  assert.deepEqual(schema.expectedFields, ['id', 'quantity']);
  assert.deepEqual(schema.observedFields, ['id', 'cm']);
  assert.match(schema.proposal, /reconcile/);
  assert.equal(schema.edit, 'blocked-read-only');
  assert.deepEqual(connector.supplied, { revision: 'shape-1', fields: ['count'], evidence: 'synthetic-record' });
  assert.deepEqual(connector.unavailable, { revision: 'shape-2', status: 'untestable' });
  assert.match(connector.hypothesis, /unresolved/);
  assert.deepEqual(cache, { codeRevision: 'counter-1', cachedRevision: 'data-1', freshRevision: 'data-2',
    cached: 1, fresh: 2, expected: 2, rejectedCause: 'counter change required',
    ownerAction: 'refresh installed cache', edit: 'blocked-no-write-access' });
});

test('a visit is not a contract assertion and HTTP 200 does not rescue incorrect units', () => {
  const [visited, wrong, right] = result.api;
  assert.equal(visited.status, 'unverified');
  assert.equal(wrong.httpStatus, 200);
  assert.equal(wrong.contract.revision, 'inventory-v1');
  assert.equal(wrong.contract.unit, 'items');
  assert.equal(wrong.observedUnit, 'boxes');
  assert.deepEqual(wrong.failures, ['unit']);
  assert.equal(wrong.status, 'discrepant');
  assert.deepEqual(right.failures, []);
  assert.equal(right.status, 'matched-fixture');
});
