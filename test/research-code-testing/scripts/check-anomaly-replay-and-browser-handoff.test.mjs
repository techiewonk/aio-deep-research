import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { replayAnomalies, replayInstrument } from '../../../skills/research-code-testing/scripts/check-anomaly-replay-and-browser-handoff.mjs';

const initialDigest = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('anomaly replay changes one cause at a time and preserves the initial records', t => {
  const { changedInput, calculation, unusual } = replayAnomalies();
  const observed = '{"id":"a","value":3}';
  assert.equal(changedInput.initial.input, `[${observed},{"id":"b","value":0}]`);
  assert.equal(changedInput.initial.inputSha256, initialDigest(changedInput.initial.input));
  assert.equal(changedInput.initial.revision, changedInput.inputOnly.revision);
  assert.notEqual(changedInput.initial.inputSha256, changedInput.inputOnly.inputSha256);
  assert.deepEqual(changedInput.initial.output, { ids: ['a', 'b'], total: 3 });
  assert.deepEqual(changedInput.inputOnly.output, { ids: ['a', 'b'], total: 2 });
  assert.equal(changedInput.verdict, 'changed-input');

  assert.deepEqual(calculation.locator, { reported: 'old-helper:4', locatorRevision: 'toy-old-v1',
    candidateRevision: 'toy-candidate-v2', oldMatch: 'sum', candidateMatch: null, status: 'unconfirmed' });
  assert.deepEqual(calculation.dropped.output, { ids: ['a'], total: 2 });
  assert.notDeepEqual(calculation.dropped.output, calculation.expected);
  assert.equal(calculation.dropped.revision, calculation.formatOnly.revision);
  assert.equal(calculation.dropped.inputSha256, calculation.formatOnly.inputSha256);
  assert.notEqual(calculation.dropped.displayed, calculation.formatOnly.displayed);
  assert.deepEqual(calculation.dropped.output, calculation.formatOnly.output);
  assert.deepEqual(calculation.rivals, { 'import selection': 'untested', 'aggregation join': 'untested' });
  assert.deepEqual(JSON.parse(calculation.faulty.input), [{ id: 'b', value: 0 }]);
  assert.equal(calculation.faulty.revision, calculation.transformOnly.revision);
  assert.equal(calculation.faulty.inputSha256, calculation.transformOnly.inputSha256);
  assert.deepEqual(calculation.faulty.output, { ids: [], total: 0 });
  assert.deepEqual(calculation.transformOnly.output, { ids: ['b'], total: 0 });
  assert.equal(calculation.verdict, 'isolated-calculation-defect');

  assert.deepEqual(unusual.initial, unusual.repeat);
  assert.deepEqual(unusual.repeat.output, { ids: ['c'], total: 101 });
  assert.equal(unusual.watchThreshold, 100);
  assert.equal(unusual.verdict, 'reproducible-unusual-value');
  t.diagnostic(JSON.stringify({ changedInput, calculation, unusual }));
});

test('toy survey checks the next question separately from response writes', t => {
  const skip = replayInstrument();
  const next = replayInstrument('Next');
  assert.equal(skip.before.question, 'question-1');
  assert.equal(skip.expectedNext, 'question-2');
  assert.equal(skip.after.question, 'question-3');
  assert.equal(skip.nextMatches, false);
  assert.deepEqual(skip.after.responses, [{ question: 'intro', value: 'example' }]);
  assert.deepEqual(skip.before.responses, skip.after.responses);
  assert.equal(skip.responsesUnchanged, true);
  assert.equal(next.fixtureSha256, skip.fixtureSha256);
  assert.equal(next.nextMatches, true);
  assert.deepEqual(next.after.responses, [...skip.before.responses, { question: 'question-1', value: 'toy-response' }]);
  assert.equal(next.responsesUnchanged, false);
  assert.equal(skip.scope, 'component-only');
  assert.equal(skip.browser, 'unperformed');
  assert.equal(skip.persistence, 'unperformed');
  t.diagnostic(JSON.stringify(skip));
});
