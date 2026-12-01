import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { armFlow, procedureFlow, transitionLedger } from '../../../skills/research-flow-diagrams/scripts/check-branching-research-flows.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');

const fixture = {
  arms: { schemaVersion: 1, received: 12, widthMm: 148, arms: [
    { name: 'arm-a', assigned: 5, lost: 1, continued: 4 },
    { name: 'arm-b', assigned: 7, lost: 2, continued: 5 },
  ] },
  procedure: {
    schemaVersion: 1, entry: 'validate',
    clauses: [
      ['a1', 'validate', 'decision', 'Check form'],
      ['a2', 'correct', 'decision', 'Correct form'],
      ['a3', 'finish', 'terminal', 'Form recorded'],
      ['a4', 'withdraw', 'terminal', 'Withdrawn'],
    ].map(([locator, step, kind, text]) => ({ locator, step, kind, text })),
    routes: [
      ['validate', 'valid', 'finish'],
      ['validate', 'invalid', 'correct'],
      ['validate', 'withdraw', 'withdraw'],
      ['correct', 'retry', 'validate'],
      ['correct', 'stop', 'withdraw'],
    ].map(([from, outcome, to]) => ({ from, outcome, to })),
  },
  movement: {
    schemaVersion: 1, participants: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'],
    stages: ['intake', 'review', 'close'], observations: [
      ['ready', 'keep', 'done'], ['ready', 'keep', 'done'], ['ready', 'hold', 'done'],
      ['ready', 'hold', 'out'], ['queued', 'keep', 'done'], ['queued', null, 'out'],
    ].flatMap((states, i) => states.flatMap((state, j) => state === null ? [] :
      [{ participant: `p${i + 1}`, stage: ['intake', 'review', 'close'][j], state }])),
  },
};

test('arm counts reconcile before export; physical SVG geometry is preflight only', () => {
  const corrupt = structuredClone(fixture.arms);
  corrupt.arms[1].continued = 6;
  assert.throws(() => armFlow(corrupt), /Arm counts do not reconcile/);
  corrupt.arms[1].assigned = 8;
  assert.throws(() => armFlow(corrupt), /Allocation does not reconcile/);
  assert.throws(() => armFlow({ ...fixture.arms, widthMm: 80 }), /intended-size layout budget/);
  const result = armFlow(fixture.arms);
  assert.equal(result.received, 12);
  assert.deepEqual(result.arms, fixture.arms.arms);
  assert.match(result.svg, /width="148mm" height="56mm" viewBox="0 0 148 56"/);
  assert.match(result.svg, /Ledger SHA-256: [a-f0-9]{64}/);
  assert.match(result.svg, /font-size="3\.2"/);
  assert.deepEqual([...result.svg.matchAll(/<text [^>]+>([^<]+)/g)].map(match => match[1]),
    ['Received: 12', 'arm-a', 'Assigned: 5', 'Lost: 1', 'Continued: 4', 'arm-b', 'Assigned: 7', 'Lost: 2', 'Continued: 5']);
  assert.equal(result.svgSha256, sha(result.svg));
  assert.equal(result.observationStatus, 'not-tested');
});

test('procedure export has exact reviewed routes and refuses disconnected or unsourced flows', () => {
  const reviewedText = JSON.stringify(fixture.procedure);
  const reviewedSha256 = sha(reviewedText);
  const run = (change = () => {}) => {
    const { schemaVersion, entry, clauses: steps, routes } = structuredClone(fixture.procedure);
    const graph = { schemaVersion, entry, steps, routes };
    change(graph);
    return procedureFlow({ reviewedText, reviewedSha256, graph });
  };
  assert.equal(run(), [
    `%% Reviewed procedure SHA-256: ${reviewedSha256}`,
    'flowchart TD', '  n0{"Check form (a1)"}', '  n1{"Correct form (a2)"}',
    '  n2(["Form recorded (a3)"])', '  n3(["Withdrawn (a4)"])',
    '  n0 -->|valid| n2', '  n0 -->|invalid| n1', '  n0 -->|withdraw| n3',
    '  n1 -->|retry| n0', '  n1 -->|stop| n3', '',
  ].join('\n'));
  assert.throws(() => run(graph => graph.routes.splice(1, 1)), /Unreachable procedure step/);
  assert.throws(() => run(graph => graph.routes.pop()), /Missing reviewed route/);
  assert.throws(() => run(graph => delete graph.steps[0].locator), /no matching reviewed clause/);
  assert.throws(() => run(graph => { graph.steps[0].locator = 'a2'; }), /no matching reviewed clause/);
  assert.throws(() => run(graph => { graph.steps[0].text = 'Another decision'; }), /no matching reviewed clause/);
});

test('transition ledger reconciles each interval and retains one missing state as unknown', () => {
  const { stageTotals, transitions } = transitionLedger(fixture.movement);
  assert.deepEqual(stageTotals, [
    { stage: 'intake', total: 6, states: { ready: 4, queued: 2 } },
    { stage: 'review', total: 6, states: { keep: 3, hold: 2, unknown: 1 } },
    { stage: 'close', total: 6, states: { done: 4, out: 2 } },
  ]);
  assert.deepEqual(transitions, [
    ['intake', 'review', 'ready', 'keep', 2], ['intake', 'review', 'ready', 'hold', 2],
    ['intake', 'review', 'queued', 'keep', 1], ['intake', 'review', 'queued', 'unknown', 1],
    ['review', 'close', 'keep', 'done', 3], ['review', 'close', 'hold', 'done', 1],
    ['review', 'close', 'hold', 'out', 1], ['review', 'close', 'unknown', 'out', 1],
  ].map(([fromStage, toStage, fromState, toState, count]) => ({ fromStage, toStage, fromState, toState, count })));
  const duplicate = structuredClone(fixture.movement);
  duplicate.observations.push({ ...duplicate.observations[0], state: 'different' });
  assert.throws(() => transitionLedger(duplicate), /Duplicate participant-stage key/);
});
