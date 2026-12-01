import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const digest = (record) => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const sum = (rows) => rows.reduce((total, row) => total + row.value, 0);
const render = ({ ids, total }) => `${ids.join(',')}: ${total}`;
const record = (revision, rows, transform, format = render) => {
  const output = transform(rows);
  return Object.freeze({ revision, input: JSON.stringify(rows), inputSha256: digest(rows),
    output, displayed: format(output) });
};
const compute = (rows) => Object.freeze({ ids: Object.freeze(rows.map(({ id }) => id)), total: sum(rows) });
const dropZero = (rows) => compute(rows.filter(({ value }) => value !== 0));
const revision = 'toy-candidate-v2';

// Compare raw outputs before presentation. Each verdict is about the intervention
// actually replayed, not an inference about any other stage or revision.
export function replayAnomalies() {
  const expected = Object.freeze({ ids: Object.freeze(['a', 'b']), total: 2 });
  const baseline = Object.freeze([Object.freeze({ id: 'a', value: 2 }), Object.freeze({ id: 'b', value: 0 })]);
  const changed = Object.freeze([Object.freeze({ id: 'a', value: 3 }), baseline[1]]);
  const initial = record(revision, changed, compute);
  const inputOnly = record(revision, baseline, compute);

  const dropped = record(revision, baseline, dropZero);
  const formatOnly = record(revision, baseline, dropZero, ({ ids, total }) => JSON.stringify([ids, total]));
  const rivals = Object.freeze({ 'import selection': 'untested', 'aggregation join': 'untested' });
  // Remove all other rows; a valid zero row must survive even when it is alone.
  const witness = Object.freeze([baseline[1]]);
  const faulty = record(revision, witness, dropZero);
  const transformOnly = record(revision, witness, compute);
  const minimalExpected = { ids: ['b'], total: 0 };
  const reported = 'old-helper:4';
  const oldSymbols = Object.freeze({ [reported]: 'sum' });
  const candidateSymbols = Object.freeze({ 'row-transform:2': 'dropZero' });
  const locator = Object.freeze({ reported, locatorRevision: 'toy-old-v1', candidateRevision: revision,
    oldMatch: oldSymbols[reported], candidateMatch: candidateSymbols[reported] ?? null, status: 'unconfirmed' });

  const unusualInput = Object.freeze([Object.freeze({ id: 'c', value: 101 })]);
  const unusual = record(revision, unusualInput, compute);
  const repeat = record(revision, unusualInput, compute);
  const unusualExpected = { ids: ['c'], total: 101 };
  return {
    changedInput: { initial, inputOnly, expected, verdict:
      initial.inputSha256 !== inputOnly.inputSha256 && !isDeepStrictEqual(initial.output, expected) &&
      isDeepStrictEqual(inputOnly.output, expected) ? 'changed-input' : 'open' },
    calculation: { dropped, formatOnly, expected, rivals, locator, faulty, transformOnly, minimalExpected,
      verdict: faulty.inputSha256 === transformOnly.inputSha256 && !isDeepStrictEqual(faulty.output, minimalExpected) &&
        isDeepStrictEqual(transformOnly.output, minimalExpected) ? 'isolated-calculation-defect' : 'open' },
    unusual: { initial: unusual, repeat, expected: unusualExpected, watchThreshold: 100, verdict:
      unusual.output.total > 100 && unusual.inputSha256 === repeat.inputSha256 &&
      isDeepStrictEqual(unusual.output, unusualExpected) && isDeepStrictEqual(repeat.output, unusualExpected)
        ? 'reproducible-unusual-value' : 'open' },
  };
}

const instrument = Object.freeze({ revision: 'toy-instrument-v1', expectedAfterSkip: 'question-2',
  transitions: Object.freeze({ 'question-1': Object.freeze({ Skip: 'question-3', Next: 'question-2' }) }) });

// A component contract: the returned question is the display projection, not a
// DOM observation. The response list is local memory, not a persistence check.
export function replayInstrument(action = 'Skip') {
  if (action !== 'Skip' && action !== 'Next') throw new RangeError('unknown toy action');
  const before = { question: 'question-1', responses: [{ question: 'intro', value: 'example' }] };
  const next = instrument.transitions[before.question][action];
  const after = { question: next, responses: action === 'Skip' ? [...before.responses] :
    [...before.responses, { question: before.question, value: 'toy-response' }] };
  return { scope: 'component-only', fixtureSha256: digest(instrument), action, before, after,
    expectedNext: instrument.expectedAfterSkip,
    nextMatches: next === instrument.expectedAfterSkip,
    responsesUnchanged: isDeepStrictEqual(before.responses, after.responses),
    browser: 'unperformed', persistence: 'unperformed' };
}
