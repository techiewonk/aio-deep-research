import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkFrozenIdeationPool, poolDigest } from '../../../skills/research-topic-exploration/scripts/check-frozen-ideation-pool-and-dissent.mjs';

const asset = new URL('../../../skills/research-topic-exploration/assets/frozen-ideation-pool-and-dissent.md', import.meta.url);
const json = readFileSync(asset, 'utf8').match(/```json\r?\n([\s\S]*?)\r?\n```/)[1];
const draft = () => JSON.parse(json);
const freezeIndex = record => record.events.findIndex(event => event.kind === 'freeze');
const seeds = record => record.events.filter(event => event.kind === 'seed');
const repin = record => {
  const index = freezeIndex(record);
  record.events[index].sha256 = poolDigest(record.events.slice(0, index));
};
const replay = () => checkFrozenIdeationPool(draft());
function replaySubset(ids, sha256) {
  const record = draft();
  record.events = record.events.filter(event => {
    if (event.kind === 'option') return ids.includes(event.id);
    return !event.option || ids.includes(event.option);
  });
  record.events[freezeIndex(record)].sha256 = sha256;
  return checkFrozenIdeationPool(record);
}
const byOption = (items, id) => items.find(item => item.option === id);
const byId = (items, id) => items.find(item => item.id === id);
const initialIds = ['ink', 'returns', 'turn-shape'];
const frozenIds = [...initialIds, 'mono-spacing', 'after-error', 'grouping', 'ocean-lettering', 'extra-glances', 'felt-echo'];

function rejects(change, message) {
  const record = draft();
  change(record);
  assert.throws(() => checkFrozenIdeationPool(record), message);
}

test('original 0e4855a5d35b: freeze a conventional explanation and two cross-field alternatives, keeping fit, novelty estimate, and testability separate', () => {
  const ids = ['ink', 'returns', 'felt-echo'];
  const report = replaySubset(ids, 'f76b33ba219efa589826b18c4c34f36624a1028483b69cbdbc6adb974895aa76');
  assert.deepEqual(report.options.map(row => [row.id, row.mechanism]), [
    ['ink', ['add-blue-ink', 'visual-salience']], ['returns', ['count-revisits', 'lookup-burden']],
    ['felt-echo', ['invoke-echo', 'unobservable-recognition']],
  ]);
  assert.deepEqual(report.options.map(row => row.lineage.move), ['baseline', 'recombine', 'recombine']);
  assert.deepEqual(ids.map(id => {
    const { noveltyEstimate, fit } = byOption(report.assessments, id);
    return [noveltyEstimate, fit];
  }), [[0, 3], [2, 3], [3, 1]]);
  const echo = byOption(report.assessments, 'felt-echo');
  assert.deepEqual([echo.noveltyEstimate, echo.fit, echo.outcome], [3, 1, 'untestable']);
  assert.equal(byId(report.options, 'felt-echo').observable, null);
  assert.equal(report.novelty, 'not-evaluated');
});

test('original 50d0fecd89e8: preserve three contributors, exact objections, and role limits', () => {
  const fixture = draft();
  const report = checkFrozenIdeationPool(fixture);
  assert.deepEqual(seeds(fixture).slice(0, 3).map(row => row.actor), ['alex', 'beck', 'casey']);
  assert.deepEqual(report.vetoes, [{ kind: 'veto', actor: 'finn', option: 'mono-spacing', reason: 'The existing toy sheet size is locked for this review.' }]);
  assert.deepEqual(report.dissent, [{ kind: 'dissent', actor: 'ellis', option: 'returns', reason: 'Returns might reflect confusion as well as difficulty finding the clue.', state: 'unresolved' }]);
  assert.deepEqual(report.actors.map(actor => [actor.id, actor.allowedEvents]), [
    ['alex', ['seed', 'option', 'dissent']], ['beck', ['seed', 'option', 'dissent']], ['casey', ['seed', 'option', 'dissent']],
    ['dev', ['freeze']], ['ellis', ['assess', 'dissent']], ['finn', ['veto']], ['gray', ['hold']],
  ]);
});

test('original 2f89441330dd: preserve both recombinations and return resolved components for the held direction', () => {
  const fixture = draft();
  const report = replaySubset(initialIds, '42b74224b84a4ea5b271fbb6c85867e5ec509700e000a5c3fea2fb1abb4b6ce3');
  assert.deepEqual(report.options.map(row => row.id), initialIds);
  assert.deepEqual(report.options.map(row => row.lineage), [
    { move: 'baseline', inputs: ['color-first', 'color-second', 'color-third'] },
    { move: 'recombine', inputs: ['color-second', 'lookup-trace'] },
    { move: 'recombine', inputs: ['color-third', 'route-shape'] },
  ]);
  assert.deepEqual(report.held.inputs, [byId(seeds(fixture), 'color-second'), byId(seeds(fixture), 'lookup-trace')]);
  rejects(record => {
    byId(record.events, 'returns').lineage.inputs[1] = 'missing-component';
    repin(record);
  }, /Unresolved or repeated lineage input/);
  rejects(record => {
    byId(record.events, 'returns').lineage.inputs[1] = 'color-first';
    repin(record);
  }, /different declared fields/);
});

test('original afbe5e707850: register intervention, measurement, and transfer variants and link the held direction to a survivor', () => {
  const report = replay();
  assert.deepEqual(report.options.slice(0, 3).map(row => [row.id, row.category]), [
    ['ink', 'intervention'], ['returns', 'measurement'], ['turn-shape', 'transfer'],
  ]);
  assert.equal(report.held.option, 'returns');
  assert.equal(byOption(report.assessments, report.held.option).outcome, 'eligible');
});

test('original 510785a1e077: three near-identical seeds become distinct declared mechanisms through named generation moves', () => {
  const fixture = draft();
  assert.deepEqual(seeds(fixture).slice(0, 3).map(row => row.idea), [
    'Print clues in blue ink.', 'Use blue lettering for clues.', 'Make the cue text blue.',
  ]);
  const report = checkFrozenIdeationPool(fixture);
  assert.deepEqual(report.options.slice(0, 6).map(row => row.lineage.move), [
    'baseline', 'recombine', 'recombine', 'invert-constraint', 'reframe', 'reframe',
  ]);
  assert.equal(new Set(report.options.slice(0, 6).map(row => JSON.stringify(row.mechanism))).size, 6);
  assert.equal(report.duplicates['ocean-lettering'], 'ink');
});

test('original 69d1c98ebea0: flag both renamed repetitions across rounds without dropping the cross-category option', () => {
  const report = replay();
  assert.deepEqual(report.duplicates, { 'ocean-lettering': 'ink', 'extra-glances': 'returns' });
  for (const [duplicate, original] of Object.entries(report.duplicates)) {
    const earlier = byId(report.options, original), later = byId(report.options, duplicate);
    assert.deepEqual([earlier.round, later.round], [1, 2]);
    assert.notEqual(earlier.label, later.label);
    assert.deepEqual(later.mechanism, earlier.mechanism);
  }
  const transfer = byId(report.options, 'turn-shape');
  assert.equal(transfer.category, 'transfer');
  assert.equal(transfer.lineage.move, 'recombine');
  assert.equal(byOption(report.assessments, transfer.id).outcome, 'eligible');
});

test('original 8beaf64c072d: two reframes of the stalled premise preserve different detectable predictions before assessment', () => {
  const fixture = draft();
  assert.equal(byId(seeds(fixture), 'mono-rule').idea, 'Assume the ink must change for clue use to improve.');
  const report = checkFrozenIdeationPool(fixture);
  const reframes = ['after-error', 'grouping'].map(id => byId(report.options, id));
  assert.deepEqual(reframes.map(row => [row.lineage.move, row.lineage.inputs[0], row.observable]), [
    ['reframe', 'mono-rule', { measure: 'Moves to return to a valid path after a wrong turn',
      comparison: 'Clue repeated at the dead end versus shown only at the start', prediction: 'Fewer recovery moves with the local repeat' }],
    ['reframe', 'mono-rule', { measure: 'Irrelevant clues opened before the next correct clue',
      comparison: 'Step-grouped clues versus an interleaved list with identical text', prediction: 'Fewer irrelevant clues opened with grouping' }],
  ]);
  for (const { id } of reframes) {
    assert.ok(fixture.events.findIndex(row => row.id === id) < report.frozen.index);
    assert.ok(fixture.events.findIndex(row => row.kind === 'assess' && row.option === id) > report.frozen.index);
  }
});

test('original d723812fc7ac: record three initial options then a marked constraint inversion before fit', () => {
  const fixture = draft();
  const report = checkFrozenIdeationPool(fixture);
  assert.deepEqual(report.options.slice(0, 4).map(row => row.id), [...initialIds, 'mono-spacing']);
  const inversion = report.options[3];
  assert.deepEqual(inversion.lineage, { move: 'invert-constraint', inputs: ['mono-rule'] });
  assert.deepEqual(inversion.inversion, { assumption: 'Ink must change for clue use to improve', replacement: 'Hold ink fixed and let spacing change' });
  assert.ok(fixture.events.indexOf(byId(fixture.events, inversion.id)) < report.frozen.index);
  assert.equal(byOption(report.assessments, inversion.id).fit, 2);
  rejects(record => {
    delete byId(record.events, 'mono-spacing').inversion;
    repin(record);
  }, /Record the changed assumption/);
});

test('consolidated: pin the exact frozen pool, exclude for separate reasons, and retain lineage and dissent on a discussion-only hold', () => {
  const fixture = draft();
  assert.equal(poolDigest(fixture), '5e9b36f2b5d22475e314c2ac6dfa6695c0285056e88c69a4862d888c066619fe');
  const report = checkFrozenIdeationPool(fixture);
  assert.deepEqual(report.frozen, { index: 15, sha256: '3ced3abc011652fb1c5d6c37dc54ff52c3311251c3bd7ee07947b7d8bb02dc59' });
  assert.deepEqual(report.options.map(row => row.id), frozenIds);
  assert.deepEqual(fixture.events.slice(0, report.frozen.index).filter(row => row.kind === 'option'), report.options);
  assert.deepEqual(fixture.events.slice(report.frozen.index + 1).filter(row => row.kind === 'assess'), report.assessments);
  assert.deepEqual(initialIds.map(id => byOption(report.assessments, id).outcome), ['eligible', 'eligible', 'eligible']);
  assert.deepEqual(report.assessments.filter(row => row.outcome !== 'eligible').map(row => [row.option, row.outcome, row.reason]), [
    ['ocean-lettering', 'duplicate', 'Same blue ink and salience pathway as ink.'],
    ['extra-glances', 'duplicate', 'Same revisit count and lookup pathway as returns.'],
    ['felt-echo', 'untestable', 'No observable that could distinguish the proposed echo.'],
  ]);
  assert.equal(report.held.option, 'returns');
  assert.deepEqual(report.held.inputs.map(row => row.id), ['color-second', 'lookup-trace']);
  assert.deepEqual(report.dissent.map(row => [row.option, row.state]), [['returns', 'unresolved']]);
  assert.equal(report.held.state, 'held-not-authorized');
  assert.equal(report.pilot, 'not-scheduled');
});

test('reject early scoring, late options, and modified or reordered frozen content', () => {
  rejects(record => {
    const index = freezeIndex(record);
    [record.events[index], record.events[index + 1]] = [record.events[index + 1], record.events[index]];
  }, /Review must follow the pool freeze/);
  rejects(record => {
    const index = freezeIndex(record);
    const late = { ...byId(record.events, 'ink'), id: 'late' };
    record.events.splice(index + 1, 0, late);
  }, /Generation is closed after freeze/);
  rejects(record => { byId(record.events, 'ink').observable.prediction += '.'; }, /Freeze does not match/);
  rejects(record => { [record.events[6], record.events[7]] = [record.events[7], record.events[6]]; }, /Freeze does not match/);
});

test('reject changed exclusion classes, missing review, and holds on vetoed, duplicate or untestable options', () => {
  for (const id of ['mono-spacing', 'ocean-lettering', 'felt-echo']) {
    rejects(record => { record.events.at(-1).option = id; }, /eligible non-vetoed direction/);
  }
  rejects(record => { byOption(record.events.filter(row => row.kind === 'assess'), 'felt-echo').outcome = 'eligible'; }, /Separate duplicate identity and testability/);
  rejects(record => {
    const duplicate = byOption(record.events, 'ocean-lettering');
    Object.assign(duplicate, { outcome: 'eligible', noveltyEstimate: 3, fit: 3 });
  }, /Separate duplicate identity and testability/);
  rejects(record => { record.events.splice(freezeIndex(record) + 1, 1); }, /full review/);
});

test('reject role overreach, empty objection reasons and attempts to resolve dissent or schedule a pilot', () => {
  rejects(record => { record.events.find(row => row.kind === 'veto').actor = 'ellis'; }, /Actor not authorized/);
  rejects(record => { record.events.find(row => row.kind === 'dissent').actor = 'gray'; }, /Actor not authorized/);
  rejects(record => { record.events.find(row => row.kind === 'veto').reason = ''; }, /requires a reason/);
  rejects(record => { record.events.find(row => row.kind === 'dissent').state = 'resolved'; }, /requires a reason/);
  rejects(record => { record.events.at(-1).actor = 'finn'; }, /Actor not authorized/);
  rejects(record => { record.events.at(-1).kind = 'schedule'; }, /Actor not authorized/);
});
