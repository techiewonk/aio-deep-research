import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { poolDigest } from '../../skills/research-topic-exploration/scripts/check-frozen-ideation-pool-and-dissent.mjs';
import { checkSelectedPilotDirectionTrace } from '../../skills/research-topic-exploration/scripts/check-selected-pilot-direction-trace.mjs';

const assets = new URL('../../skills/research-topic-exploration/assets/', import.meta.url);
function fixture(name) {
  const md = readFileSync(new URL(`${name}.md`, assets), 'utf8');
  return JSON.parse(md.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);
}
const dossier = fixture('puzzle-clue-exploration-record');
const dossierPin = '665ca0f83441f5bb31a7c5d94ab6749cf6656912f8507212c1aa6420640a7c9a';
const pool = fixture('frozen-ideation-pool-and-dissent');
const choice = fixture('selected-pilot-direction-trace');
const replay = () => checkSelectedPilotDirectionTrace(pool, choice);
const byId = (rows, id) => rows.find(row => row.id === id);
const initial = ['ink', 'returns', 'turn-shape'];

function checkFrozenOrder(history, review) {
  const before = history.events.slice(0, review.frozen.index);
  const after = history.events.slice(review.frozen.index + 1);
  assert.ok(before.every(row => ['seed', 'option'].includes(row.kind)));
  assert.ok(after.every(row => !['seed', 'option', 'freeze'].includes(row.kind)));
  assert.deepEqual(before.filter(row => row.kind === 'option'), review.options);
  assert.deepEqual(after.filter(row => row.kind === 'assess'), review.assessments);
  assert.deepEqual(review.options.slice(0, 3).map(row => row.id), initial);
}

function checkPassages() {
  assert.deepEqual(dossier.crosswalk.map(row => [row.paper, row.locator]), [
    ['toy-paper-a', 'line:2'], ['toy-paper-b', 'line:2'],
  ]);
  for (const row of dossier.crosswalk) {
    const line = Number(row.locator.slice('line:'.length));
    assert.equal(row.quote, byId(dossier.papers, row.paper).lines[line - 1]);
    assert.equal(row.quote, `Uptake means ${row.definition}. ${row.result}`);
  }
  assert.deepEqual(dossier.crosswalk.map(row => row.result), [
    'Blue inserts increased uptake versus black inserts.',
    'Blue inserts did not increase uptake versus black inserts.',
  ]);
}

function checkUnmatchedComparator() {
  const absent = byId(dossier.signals, 'matched-endpoints');
  assert.equal(absent.kind, 'absent-comparison');
  assert.deepEqual(absent.papers, dossier.crosswalk.map(row => row.paper));
  assert.deepEqual(absent.missingComparator, {
    contrast: 'blue-vs-black-inserts', heldFixed: ['clue-text', 'layout'],
    endpoints: dossier.crosswalk.map(row => row.definition),
  });
  assert.equal(new Set(absent.missingComparator.endpoints).size, 2);
  for (const paper of dossier.papers) {
    assert.equal(absent.missingComparator.endpoints.filter(endpoint =>
      paper.lines.some(line => line.includes(endpoint))).length, 1);
  }
}

function checkDirections() {
  const tension = byId(dossier.signals, 'endpoint-tension');
  assert.equal(tension.kind, 'disputed-effect');
  assert.deepEqual(tension.papers, dossier.crosswalk.map(row => row.paper));
  assert.deepEqual(dossier.directions.map(row => [row.id, row.signal, row.design]), [
    ['measure-both', 'endpoint-tension', 'paired-endpoint-measurement'],
    ['arrange-by-step', 'matched-endpoints', 'layout-intervention'],
  ]);
  const [measure, intervene] = dossier.directions;
  assert.match(measure.probe, /one matched blue\/black puzzle pair.*both early openings and correct branches/);
  assert.equal(measure.prediction, 'Only early opening improves with blue inserts.');
  assert.equal(measure.falsifier, 'Both endpoints improve with blue inserts under the matched contrast.');
  assert.match(intervene.rationale, /vary layout separately to test a rival search explanation/);
  assert.match(intervene.probe, /Hold ink fixed on one puzzle pair and vary grouping/);
  const variant = byId(replay().review.options, intervene.option);
  assert.equal(variant.id, 'grouping');
  assert.equal(variant.observable.prediction, 'Fewer irrelevant clues opened with grouping');
  assert.equal(intervene.prediction, 'Grouping reduces irrelevant opens by narrowing the search.');
  assert.equal(intervene.falsifier, 'Grouped clues produce at least as many irrelevant opens as interleaved clues with the same text and ink.');
}

test('fixture integrity: pin the entire synthetic dossier', () => {
  assert.equal(createHash('sha256').update(JSON.stringify(dossier)).digest('hex'), dossierPin);
});

test('original 03f9ef8fe318: confirmed exceptions support a bounded mechanism question', () => {
  const { cases, supports, question } = dossier.exceptions;
  assert.deepEqual(cases.map(row => [row.id, row.comparison, row.outcome]), [
    ['dead-end-a', 'start-only clue: 5 moves', '3 recovery moves'],
    ['dead-end-b', 'start-only clue: 4 moves', '2 recovery moves'],
    ['dead-end-story', null, null],
  ]);
  const confirmed = cases.filter(row => row.comparison && row.outcome);
  assert.deepEqual(supports, confirmed.map(row => row.id));
  const { option, condition, scope, mechanism, ...observable } = question;
  assert.ok(confirmed.every(row => row.condition === condition));
  assert.equal(scope, 'first wrong turn on one matched paper puzzle');
  assert.equal(mechanism, 'local repeat avoids searching back to the start');
  assert.deepEqual(observable, byId(replay().review.options, option).observable);
});

test('original 1ecde751ab69: two parent purposes, three linked methods and an orphan', () => {
  const { goal, purposes, methods, orphan } = dossier.fan;
  assert.deepEqual(purposes.map(row => [row.id, row.parent]), [
    ['lookup', goal.id], ['navigation', goal.id],
  ]);
  assert.deepEqual(methods.map(row => [row.option, row.parent]), [
    ['ink', 'lookup'], ['returns', 'lookup'], ['turn-shape', 'navigation'],
  ]);
  const { review } = replay();
  assert.deepEqual(methods.map(row => byId(review.options, row.option).mechanism[1]), [
    'visual-salience', 'lookup-burden', 'route-guidance',
  ]);
  assert.deepEqual(orphan, { label: 'Number the copies for inventory', parent: null, serves: [],
    reason: 'Inventory numbers change neither clue lookup nor route guidance.' });
});

test('original 6a1d7af7c020: compare a baseline and two mechanisms without allowing implementation', () => {
  const { review, selection, authorization, pilot } = replay();
  assert.deepEqual(review.options.slice(0, 3).map(row => [row.lineage.move, row.mechanism]), [
    ['baseline', ['add-blue-ink', 'visual-salience']],
    ['recombine', ['count-revisits', 'lookup-burden']],
    ['recombine', ['mark-clue-with-turn-shape', 'route-guidance']],
  ]);
  assert.deepEqual(review.assessments.slice(0, 3).map(row => [row.option, row.noveltyEstimate, row.fit]), [
    ['ink', 0, 3], ['returns', 2, 3], ['turn-shape', 2, 2],
  ]);
  assert.deepEqual(dossier.review.implementationGate, {
    requires: 'separately-authorized-selection', toyChoiceSatisfies: false, status: 'blocked',
  });
  assert.equal(review.held.state, 'held-not-authorized');
  assert.equal(selection.state, 'selected-in-toy-record-only');
  assert.equal(authorization, 'none');
  assert.equal(pilot, 'not-scheduled');
  for (const invalid of [undefined, pool.events.at(-1), { ...choice, authorized: true }]) {
    assert.throws(() => checkSelectedPilotDirectionTrace(pool, invalid), /separate, bounded toy pilot choice/);
  }
});

test('original d6fb358d2e00: registered candidates precede criticism and keep the failed identification', () => {
  const { history, review } = replay();
  checkFrozenOrder(history, review);
  assert.deepEqual(dossier.review.criteria.map(row => row.key), ['noveltyEstimate', 'fit', 'identification']);
  const failed = dossier.review.failedIdentification;
  assert.equal(failed.argument, 'Faster completion would identify the proposed mental echo.');
  assert.equal(failed.rival, 'Faster completion could instead reflect easier lookup.');
  const assessment = review.assessments.find(row => row.option === failed.option);
  assert.equal(byId(review.options, failed.option).observable, null);
  assert.deepEqual([assessment.outcome, assessment.reason], ['untestable', failed.missing]);
  assert.equal(failed.outcome, assessment.outcome);
});

test('original e31b3ea1f315: reject the ethics reframe and tie the viable reframe to detection', () => {
  const { history, review } = replay();
  const [fixed, changeable] = dossier.constraints;
  assert.deepEqual([fixed.kind, fixed.decision, fixed.option, fixed.detection], ['ethics-fixed', 'reject', null, null]);
  assert.match(fixed.challenge, /without consent/);
  assert.equal(fixed.reason, 'Consent remains required for observations.');
  assert.deepEqual([changeable.kind, changeable.decision], ['changeable', 'retain']);
  assert.equal(byId(history.events, changeable.seed).idea, changeable.assumption);
  assert.match(changeable.challenge, /Keep ink fixed; group clues by step/);
  const option = byId(review.options, changeable.option);
  assert.deepEqual([option.lineage.move, option.lineage.inputs[0]], ['reframe', changeable.seed]);
  assert.deepEqual(option.observable, changeable.detection);
});

test('consolidated S-421c01a4e832ec07: distinguish exclusions and resolve the selected variant and dissent', () => {
  const { history, review, selection, pilot } = replay();
  checkFrozenOrder(history, review);
  assert.equal(review.frozen.sha256, '3ced3abc011652fb1c5d6c37dc54ff52c3311251c3bd7ee07947b7d8bb02dc59');
  assert.equal(new Set(review.options.slice(0, 3).map(row => JSON.stringify(row.mechanism))).size, 3);
  assert.equal(review.options[0].lineage.move, 'baseline');
  assert.deepEqual(review.assessments.slice(0, 3).map(row => row.outcome), ['eligible', 'eligible', 'eligible']);
  const [duplicate, baseline, untestable] = ['ocean-lettering', 'ink', 'felt-echo'].map(id => byId(review.options, id));
  assert.notEqual(duplicate.label, baseline.label);
  assert.deepEqual(duplicate.mechanism, baseline.mechanism);
  assert.equal(review.duplicates[duplicate.id], baseline.id);
  assert.equal(untestable.observable, null);
  assert.deepEqual(review.assessments.filter(row => [duplicate.id, untestable.id].includes(row.option))
    .map(row => [row.option, row.outcome, row.reason]), [
    ['ocean-lettering', 'duplicate', 'Same blue ink and salience pathway as ink.'],
    ['felt-echo', 'untestable', 'No observable that could distinguish the proposed echo.'],
  ]);
  assert.equal(selection.variant.id, 'returns');
  assert.equal(poolDigest(selection.variant), choice.optionSha256);
  assert.equal(review.assessments.find(row => row.option === selection.variant.id).outcome, 'eligible');
  assert.deepEqual(selection.inputs, ['color-second', 'lookup-trace'].map(id => byId(history.events, id)));
  assert.deepEqual(review.dissent.map(row => [row.option, row.state, row.reason]), [
    ['returns', 'unresolved', 'Returns might reflect confusion as well as difficulty finding the clue.'],
  ]);
  assert.equal(pilot, 'not-scheduled');
});

test('original b6b7374a363a: exact quotations and locators with only comparable fields normalized', () => {
  checkPassages();
  assert.deepEqual(dossier.crosswalk.map(row => row.comparable), [
    { task: 'paper-puzzle', contrast: 'blue-vs-black-inserts' },
    { task: 'paper-puzzle', contrast: 'blue-vs-black-inserts' },
  ]);
  assert.notEqual(dossier.crosswalk[0].definition, dossier.crosswalk[1].definition);
  assert.equal(dossier.definitionStatus, 'disputed-not-pooled');
});

test('consolidated S-503b71b30586fa88: separate uptake cases survive the crosswalk', () => {
  checkPassages();
  const [a, b] = dossier.crosswalk;
  assert.deepEqual(a.comparable, b.comparable);
  assert.deepEqual(Object.keys(a.comparable), ['task', 'contrast']);
  assert.deepEqual([a.definition, b.definition], [
    'opening the clue before a wrong turn', 'taking the correct branch after opening the clue',
  ]);
  assert.equal(dossier.definitionStatus, 'disputed-not-pooled');
});

test('original 50285b6a4289: two measured passages, unmatched comparator, and signal-to-candidate trace', () => {
  checkPassages();
  checkUnmatchedComparator();
  const candidate = byId(dossier.directions, 'measure-both');
  const signal = byId(dossier.signals, candidate.signal);
  assert.deepEqual(signal.papers, dossier.crosswalk.map(row => row.paper));
  assert.equal(candidate.design, 'paired-endpoint-measurement');
  assert.match(candidate.probe, /both early openings and correct branches/);
});

test('original a9d279bf5752: distinct directions trace to a disputed effect and absent comparison', () => {
  checkUnmatchedComparator();
  checkDirections();
});

test('consolidated S-70e048da8dc1d377: passages, missing comparison, two linked falsifiable directions', () => {
  checkPassages();
  checkUnmatchedComparator();
  checkDirections();
});
