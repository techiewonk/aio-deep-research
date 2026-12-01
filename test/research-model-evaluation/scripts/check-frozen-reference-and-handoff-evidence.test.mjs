import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const checkerUrl = new URL('../../../skills/research-model-evaluation/scripts/check-frozen-reference-and-handoff-evidence.mjs', import.meta.url);

// The child only marshals input and output; the existing checker computes both scores.
const metricProgram = `
  const { auditMetric } = await import(process.argv[1]);
  const inputs = JSON.parse(process.argv[2]);
  process.stdout.write(JSON.stringify(inputs.map(input => auditMetric(input))));
`;

test('metric command reproduces both scores but flags the circular reference on its claim', () => {
  const predictions = [
    { id: 'bin-a', value: 1 }, { id: 'bin-b', value: 0 }, { id: 'bin-c', value: 1 },
  ];
  const eligibleIds = ['bin-a', 'bin-b', 'bin-c'];
  const metricId = 'inventory-classification-accuracy';
  const common = { metricId, predictions, eligibleIds };
  const inputs = [
    { ...common, claimId: 'full-inventory', reference: {
      id: 'stock-count', parents: ['manual-count-fixture'],
      rows: [{ id: 'bin-a', value: 1 }, { id: 'bin-b', value: 0 }, { id: 'bin-c', value: 0 }],
    } },
    { ...common, claimId: 'selected-inventory', reference: {
      id: 'prediction-subset', parents: ['predictions'], rows: predictions.slice(0, 1),
    } },
  ];

  // Both child processes execute this exact command with the same two input records.
  const args = ['--input-type=module', '--eval', metricProgram, '--', checkerUrl.href, JSON.stringify(inputs)];
  const runMetricCommand = () => {
    const result = spawnSync(process.execPath, args, {
      encoding: 'utf8', env: {}, shell: false, timeout: 5_000, maxBuffer: 8_192,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  };

  const stdout = runMetricCommand();
  assert.equal(runMetricCommand(), stdout);
  assert.deepEqual(JSON.parse(stdout), [
    { claimId: 'full-inventory', metricId, referenceId: 'stock-count', referenceParents: ['manual-count-fixture'],
      score: 2 / 3, correct: 2, denominator: 3, ids: eligibleIds, expectedIds: eligibleIds, findings: [] },
    { claimId: 'selected-inventory', metricId, referenceId: 'prediction-subset', referenceParents: ['predictions'],
      score: 1, correct: 1, denominator: 1, ids: ['bin-a'], expectedIds: eligibleIds,
      findings: ['reference depends on predictions', 'eligible denominator mismatch'] },
  ]);
});
