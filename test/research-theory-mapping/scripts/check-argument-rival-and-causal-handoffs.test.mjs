import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  argumentGraph, thresholdTradeoff, rivalCoverage, causalEvidenceMap,
} from '../../../skills/research-theory-mapping/scripts/check-argument-rival-and-causal-handoffs.mjs';

const asset = new URL('../../../skills/research-theory-mapping/assets/argument-rival-and-causal-handoffs.md', import.meta.url);
const blocks = [...readFileSync(asset, 'utf8').matchAll(/^```json\r?\n([\s\S]*?)\r?\n```$/gm)];
const [first, second] = blocks.map(([, body]) => JSON.parse(body));

function assertConsolidatedArgument(graph) {
  const links = graph.links.filter(link => link.to === 'c');
  assert.deepEqual(links.map(({ from, type }) => [from, type]), [
    ['p1', 'supports'], ['p2', 'supports'], ['r', 'rebuts'],
  ]);
  assert.deepEqual(links.map(({ spans }) => spans.map(({ start, end }) => [start, end])), [
    [[0, 60], [97, 132]], [[61, 96], [97, 132]], [[133, 170], [97, 132]],
  ]);
  for (const link of graph.links) {
    for (const { sourceId, revision, start, end, quote } of link.spans) {
      assert.equal(sourceId, 'sorting-notes');
      assert.equal(revision, 'synthetic-v1');
      assert.equal(first.argument.source.text.slice(start, end), quote);
    }
  }
  assert.deepEqual(graph.issues.find(issue => issue.type === 'inference'), {
    type: 'inference', nodes: ['p1', 'p2', 'c'], status: 'unresolved',
    missing: "No matched unlabeled batch; the count does not isolate the labels' contribution.",
  });
}

function assertConsolidatedRivals(result, pair, prediction, inaccessible) {
  assert.equal(result.mechanisms.filter(row => row.id === 'null').length, 1);
  assert.equal(result.mechanisms.find(row => row.id === 'null').status, 'untested');
  const missing = result.mechanisms.find(row => row.id === inaccessible);
  assert.equal(missing.coverage, 'inaccessible');
  assert.equal(missing.status, 'untested');
  assert.equal(missing.prediction, null);
  assert.deepEqual(result.indistinguishable, [{ rivals: pair, prediction }]);
  assert.ok(result.mechanisms.every(row => row.status === 'untested'));
}

test('F1 07e7d52e original and consolidated: premises, rebuttal, editable exact links, open inference', () => {
  const graph = argumentGraph(first.argument);
  assertConsolidatedArgument(graph);
  const edited = JSON.parse(JSON.stringify(graph));
  edited.links.splice(2, 1);
  assert.equal(edited.links.filter(link => link.type === 'rebuts').length, 0);
  assert.equal(graph.links.filter(link => link.type === 'rebuts').length, 1);
});

test('F1 b5e0c958 original: conflicting objections and rationale; consolidated: complete premise/rebuttal seed', () => {
  const graph = argumentGraph(first.argument);
  assert.deepEqual(graph.links.slice(3).map(({ from, to, type }) => [from, to, type]), [
    ['o1', 'p1', 'objects'], ['o2', 'p1', 'objects'], ['o1', 'o2', 'contradicts'],
  ]);
  assert.deepEqual(graph.nodes.filter(node => ['p1', 'o1', 'o2'].includes(node.id))
    .map(({ strength, rationale }) => [strength, rationale]), [
    ['bounded', 'Exact count for one labeled batch only.'],
    ['provisional', 'A review assertion without a scoring audit.'],
    ['provisional', 'An incompatible direction asserted for the same scoring pass, without an audit.'],
  ]);
  assert.deepEqual(graph.issues.find(issue => issue.type === 'contradiction'), {
    type: 'contradiction', nodes: ['o1', 'o2'], status: 'unresolved',
    missing: 'No reference rescoring to distinguish upward from downward scoring bias.',
  });
  assertConsolidatedArgument(graph);
});

test('F1 04af0d77 original and consolidated: coupled harm is distinct from incompatible bounds', () => {
  const result = thresholdTradeoff(first.threshold);
  assert.deepEqual(result.comparisons, [
    { threshold: 0.5, falseAlerts: 1, missedPositives: 0 },
    { threshold: 0.8, falseAlerts: 0, missedPositives: 1 },
  ]);
  assert.deepEqual(result.coupledHarm, { metric: 'missedPositives', increase: 1 });
  assert.equal(result.settingsDisposition, 'competing-settings');
  assert.deepEqual(result.requirements, { min: 0.8, max: 0.5, disposition: 'internally-conflicting' });
  assert.deepEqual(result.disconfirmingCheck, {
    description: 'On held-out labeled rows, repeat both settings on the same rows; if false alerts do not fall or misses do not rise, the coupled pattern fails to repeat.',
    status: 'proposed-not-observed',
  });
  const compatible = thresholdTradeoff({ ...first.threshold, requirements: { min: 0.8, max: 0.8 } });
  assert.equal(compatible.requirements.disposition, 'compatible-bounds');
  assert.equal(compatible.settingsDisposition, 'competing-settings');
});

test('F1 36272b83 original: three paraphrases merge and null added; consolidated: retain inaccessible rival', () => {
  const result = rivalCoverage(first.firstRivals);
  assert.deepEqual(result.mechanisms.map(row => row.id), ['guide', 'practice', 'archive', 'null']);
  assert.deepEqual(result.mechanisms[0].variants, [
    { id: 'g1', wording: 'Labels act as a guide.' },
    { id: 'g2', wording: 'Printed prompts steer the sort.' },
    { id: 'g3', wording: 'Category cues direct placement.' },
  ]);
  assert.equal(result.mechanisms[3].coverage, 'default-null');
  assert.equal(result.observation, null);
  assertConsolidatedRivals(result, ['guide', 'practice'], 'fewer-errors', 'archive');
});

test('F1 guards: ambiguous anchors, bad role links and inconsistent aliases are not silently resolved', () => {
  const fixture = structuredClone(first.argument);
  fixture.source.text += ` ${fixture.nodes[0].quote}`;
  assert.throws(() => argumentGraph(fixture), /unique exact quote/);
  const wrongLink = structuredClone(first.argument);
  wrongLink.links[0].type = 'rebuts';
  assert.throws(() => argumentGraph(wrongLink), /Invalid typed argument link/);
  const rivals = structuredClone(first.firstRivals);
  rivals.variants[0].prediction = 'different';
  assert.throws(() => rivalCoverage(rivals), /Variants disagree/);
});

function assertConsolidatedCausal(map) {
  const independent = map.branches.filter(row => row.kind === 'independent-candidate');
  assert.deepEqual(independent.map(({ id, to }) => [id, to]), [['queue', 'delay'], ['clock', 'delay'], ['staff', 'delay']]);
  const pair = map.branches.find(row => row.kind === 'joint-and');
  assert.equal(pair.to, 'delay');
  assert.deepEqual(pair.toyComparison.inputs, ['A', 'B']);
  assert.deepEqual(Object.fromEntries(pair.toyComparison.rows.map(row => [row.state, row.result])), {
    '00': false, '10': false, '01': false, '11': true,
  });
  assert.equal(pair.toyComparison.disposition, 'matches-AND-in-toy-cases');
  const unknown = map.branches.find(row => row.kind === 'unresolved-path');
  assert.equal(unknown.to, 'delay');
  assert.deepEqual(unknown.path, { origin: null, intermediate: null, status: 'unresolved' });
  assert.equal(unknown.check.observation, null);
  assert.equal(map.effect.originStatus, 'unresolved');
  assert.ok(map.branches.every(row => row.causalStatus === 'not-established'));
}

test('F2 97dadf4a original: bench mechanism coverage; consolidated: null, inaccessible and matching rival predictions', () => {
  const result = rivalCoverage(second.benchRivals);
  assert.deepEqual(result.mechanisms.map(({ id, coverage }) => [id, coverage]), [
    ['measurement', 'represented'], ['selection', 'represented'], ['treatment', 'represented'],
    ['controller-history', 'inaccessible'], ['null', 'represented'],
  ]);
  assert.deepEqual(result.mechanisms[0].variants, [
    { id: 'm1', wording: 'The display offset moved readings up.' },
    { id: 'm2', wording: 'A shifted gauge zero lifted indicated values.' },
  ]);
  assert.equal(result.mechanisms[4].prediction, 'unchanged-from-baseline');
  assert.deepEqual(result.observation, {
    code: 'higher-bin', classification: 'non-discriminating',
    span: { sourceId: 'bench-demo', revision: 'synthetic-v1', start: 0, end: 71,
      quote: 'The end-of-demo reading was in a higher bin than the reference reading.' },
  });
  assertConsolidatedRivals(result, ['measurement', 'treatment'], 'higher-bin', 'controller-history');
});

test('F2 391abb6c original: independent process and measurement edge checks; consolidated: joint and unknown routes', () => {
  const map = causalEvidenceMap(second.delay);
  const [process, measurement] = map.branches;
  assert.equal(process.family, 'infrastructure');
  assert.deepEqual(process.check, {
    description: 'Check whether the queue log records a waiting job in the delayed slot.',
    evidenceStatus: 'observation-recorded',
    observation: { sourceId: 'bench-log', revision: 'synthetic-v1', start: 70, end: 106, quote: 'The queue log shows one waiting job.' },
  });
  assert.equal(measurement.family, 'measurement');
  assert.deepEqual(measurement.check, {
    description: 'Compare display and reference timestamps for the same slot.', evidenceStatus: 'untested', observation: null,
  });
  assert.equal(measurement.causalStatus, 'not-established');
  assertConsolidatedCausal(map);
});

test('F2 419e6315 original and consolidated: both A and B necessary in toy cases, actual origin unknown', () => {
  const map = causalEvidenceMap(second.delay);
  assertConsolidatedCausal(map);
  assert.equal(map.effect.observation.quote, 'The timestamped bench record shows a sample logged five minutes late.');
  const { toyComparison } = map.branches.find(row => row.id === 'pair');
  assert.ok(toyComparison.rows.every(row => row.expected === row.result));
});

test('F2 a608934f original: delay and cause-family provenance; consolidated: joint and unresolved routes stay distinct', () => {
  const map = causalEvidenceMap(second.delay);
  assert.deepEqual(map.families, [
    { family: 'infrastructure', routes: ['queue'], status: 'observation-recorded' },
    { family: 'measurement', routes: ['clock'], status: 'provisional' },
    { family: 'staffing', routes: ['staff'], status: 'observation-recorded' },
    { family: 'paired-failure', routes: ['pair'], status: 'provisional' },
    { family: 'environment', routes: ['unknown'], status: 'provisional' },
  ]);
  assert.equal(map.branches.find(row => row.id === 'staff').check.observation.quote, 'The roster shows no assigned operator in that slot.');
  for (const { sourceId, revision, start, end, quote } of [map.effect.observation,
    ...map.branches.map(row => row.check.observation).filter(Boolean)]) {
    assert.equal(sourceId, 'bench-log');
    assert.equal(revision, 'synthetic-v1');
    assert.equal(second.delay.source.text.slice(start, end), quote);
  }
  assertConsolidatedCausal(map);
});

test('F2 guards: missing cases stay open, mismatches are retained, and invented anchors are rejected', () => {
  const fixture = structuredClone(second.delay);
  const pair = fixture.routes.find(row => row.id === 'pair');
  delete pair.toyCases['10'];
  const readPair = () => causalEvidenceMap(fixture).branches.find(row => row.id === 'pair').toyComparison;
  assert.equal(readPair().disposition, 'unresolved');
  assert.equal(readPair().rows.find(row => row.state === '10').result, null);
  pair.toyCases['10'] = true;
  assert.equal(readPair().disposition, 'does-not-match-AND');
  fixture.routes[1].check.quote = 'The clocks disagreed.';
  assert.throws(() => causalEvidenceMap(fixture), /unique exact quote/);
});
