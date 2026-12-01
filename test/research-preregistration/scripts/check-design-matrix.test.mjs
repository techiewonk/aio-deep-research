import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-preregistration/scripts/check-design-matrix.mjs', import.meta.url));
const contrast = { id: 'main', hypothesisId: 'mechanism', outcomeId: 'speed', controlIds: ['fixed-input'],
  comparison: 'Change caching only', countsAgainst: 'No change in rerun time within a prespecified tolerance.' };
const input = { schemaVersion: 1, kind: 'preregistration-design-matrix', protocolSha256: 'a'.repeat(64),
  hypotheses: [{ id: 'mechanism', statement: 'Caching improves time.' }, { id: 'rival', statement: 'Variable input size explains time.' }],
  outcomes: [{ id: 'speed', measure: 'Duration in seconds.' }],
  controls: [{ id: 'fixed-input', purpose: 'Hold input constant.' }, { id: 'fixed-cache', purpose: 'Hold caching constant.' }],
  contrasts: [contrast, { ...contrast, id: 'alternative', hypothesisId: 'rival', controlIds: ['fixed-cache'], comparison: 'Change input size with caching held fixed.',
    countsAgainst: 'No change across planned input sizes within prespecified tolerance.' }],
};
function run(contrasts) {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input: JSON.stringify({ ...input, contrasts }) });
  if (result.error) throw result.error;
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, error: result.stderr };
}

test('each preregistered rival needs a traceable planned comparison', () => {
  const complete = run(input.contrasts);
  assert.equal(complete.status, 0);
  assert.equal(complete.report.status, 'links-recorded');
  const missing = run([contrast]);
  assert.equal(missing.status, 1);
  assert.deepEqual(missing.report.uncovered, ['rival']);
  assert.notEqual(missing.report.inputSha256, complete.report.inputSha256);
});

test('rejects undeclared measures or controls and blank contrary evidence', () => {
  for (const changed of [{ outcomeId: 'unknown' }, { controlIds: ['unknown'] }, { countsAgainst: ' ' }]) {
    const result = run([{ ...contrast, ...changed }, input.contrasts[1]]);
    assert.equal(result.status, 1);
    assert.match(result.error, /disconfirming observation/);
  }
});
