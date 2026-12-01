import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkScorecardGatesAndPreferences as check } from '../../../skills/research-software-selection/scripts/check-scorecard-gates-and-preferences.mjs';

const skill = new URL('../../../skills/research-software-selection/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-scorecard-gates-and-preferences.mjs', skill));
const markdown = readFileSync(new URL('assets/scorecard-gates-and-preferences.md', skill), 'utf8').replace(/\r\n/g, '\n');
const fixtures = [...markdown.matchAll(/^```json\n([^\n]+)\n```$/gm)].map(([, text]) => [JSON.parse(text).scope, text]);
const pins = {
  'mixed-runtime': '9cb9c985e48f871e07487292cbfe229248e1140092ead2fceeba311fa27cdb59',
  'memory-cap': '6495fb19a426190a884a81ffb5805d974f4cce768d1351c667f7e66cd2103d6f',
  'pair-evidence': 'a7edb79e552bb557e55ae593aac2ff19449fa7ae2eb28bb844a7c9ae82a5dd9a',
  'redundant-metrics': '954e471bb44a2b94ac21994b06bee33e71357c75cdc2fff768469d97b2f111d8',
  'retention-gate': '7736dde9b7ff861cd1556ea94c30b98fa35b2311d463691196ebd6bd97456054',
  'elicitation-draft': '75b560cca722f6bbde220bb695d7f93db9d3602569bfe710d3d39f2c106a0fad',
  'elicitation-resolved': '835bb166f91fd4908f245606f1d95f61193683579dd43334b6cfac6980d13a41',
  'four-option-sensitivity': '72be80bef5fbe215cbbda2d57aeee5c2cbca08320d89bd19cb3c437ee292cea0',
};
const fixture = new Map(fixtures);
const input = scope => JSON.parse(fixture.get(scope));
const run = scope => check(Buffer.from(fixture.get(scope)));
const evaluate = record => check(Buffer.from(JSON.stringify(record)));
const row = (result, id) => result.rows.find(row => row.id === id);
const readFraction = s => s.split('/').map(BigInt);

// Independent cross-products: compare against integer seconds and percent points,
// not against utilities or arithmetic read from the existing scorecard.
function equalRatio(actual, expectedNumerator, expectedDenominator) {
  const [n, d] = readFraction(actual);
  assert.ok(d > 0n);
  assert.equal(n * BigInt(expectedDenominator), d * BigInt(expectedNumerator));
}
function auditScores(result, timeRef, weights, expected) {
  assert.deepEqual(result.weights, weights);
  assert.deepEqual(result.rows.filter(r => r.score !== null).map(r => r.id).sort(), Object.keys(expected).sort());
  for (const [id, [seconds, accuracy, timeSource, accuracySource]] of Object.entries(expected)) {
    const { score, contributions } = row(result, id);
    assert.deepEqual(contributions.map(({ id, value, ref }) => [id, value, ref]), [
      ['time', seconds, timeSource], ['accuracy', accuracy, accuracySource],
    ]);
    const [t, a] = weights;
    equalRatio(contributions[0].utility, timeRef - seconds, timeRef);
    equalRatio(contributions[1].utility, accuracy, 100);
    equalRatio(contributions[0].weighted, (timeRef - seconds) * t, timeRef * 100);
    equalRatio(contributions[1].weighted, accuracy * a, 10000);
    equalRatio(score, (timeRef - seconds) * t * 100 + accuracy * a * timeRef, timeRef * 10000);
  }
}
function excluded(result, id, status, reason) {
  const r = row(result, id);
  assert.equal(r.status, status);
  assert.deepEqual(r.reasons, [reason]);
  assert.equal(r.score, null);
  assert.equal(r.contributions, null);
  assert.ok(!result.tiers.flat().includes(id));
}

test('verify eight fixture byte pins and replay exactly the same inputs through the CLI', () => {
  assert.deepEqual(fixtures.map(([scope]) => scope), Object.keys(pins));
  for (const [scope, text] of fixtures) {
    assert.equal(createHash('sha256').update(text).digest('hex'), pins[scope]);
    const cli = spawnSync(process.execPath, [script], { input: text, encoding: 'utf8', timeout: 5000 });
    assert.equal(cli.status, 0, cli.stderr || cli.error?.message);
    const receipt = JSON.parse(cli.stdout);
    assert.equal(receipt.inputSha256, pins[scope]);
    assert.deepEqual(receipt, run(scope));
  }
});

test('aggregation original: mixed units, exact directional contributions, tie, and missing runtime', () => {
  const { primary } = run('mixed-runtime');
  auditScores(primary, 300, [50, 50], {
    swift: [60, 60, 'toy:swift-clock', 'toy:swift-labels'],
    steady: [120, 80, 'toy:steady-clock', 'toy:steady-labels'],
  });
  assert.deepEqual(primary.rows.slice(0, 2).map(r => r.contributions.map(c => c.weighted)), [['2/5', '3/10'], ['3/10', '2/5']]);
  assert.deepEqual(primary.rows.map(r => r.score), ['7/10', '7/10', null]);
  assert.deepEqual(primary.tiers, [['steady', 'swift']]);
  excluded(primary, 'pending', 'unranked', 'missing:time');
  const probe = input('mixed-runtime');
  probe.options[0].runtime = [1, 'min', 'toy:swift-clock'];
  assert.deepEqual(evaluate(probe).primary, primary);
});

test('veto original: an inclusive memory cap scores only the measured pass and retains distinct reasons', () => {
  const { gate, primary } = run('memory-cap');
  assert.deepEqual(gate, { metric: 'memory', unit: 'mib', operator: '<=', limit: 64, stakeholder: 'operator', source: 'toy:cap-policy', tradeable: false });
  assert.deepEqual(primary.rows.map(r => r.gate), [
    { status: 'pass', value: 64, source: 'toy:edge-memory', reason: null },
    { status: 'fail', value: 65, source: 'toy:over-memory', reason: 'failed-limit:memory' },
    { status: 'unknown', value: null, source: 'toy:unknown-memory-log', reason: 'unmeasured:memory' },
  ]);
  auditScores(primary, 120, [50, 50], { edge: [60, 80, 'toy:edge-clock', 'toy:edge-labels'] });
  assert.deepEqual(primary.tiers, [['edge']]);
  excluded(primary, 'over', 'vetoed', 'failed-limit:memory');
  excluded(primary, 'unknown', 'unranked', 'unmeasured:memory');
  const probe = input('memory-cap');
  probe.options[2].gateValue = [0, 'toy:measured-zero'];
  assert.deepEqual(evaluate(probe).primary.tiers, [['unknown'], ['edge']]);
});

test('pair original: report equal error and one unmeasured runtime separately; emit no ranking', () => {
  const before = run('four-option-sensitivity');
  const pair = run('pair-evidence');
  assert.deepEqual(Object.keys(pair).sort(), ['basis', 'evaluations', 'inputSha256', 'kind', 'limits', 'scope']);
  assert.equal(pair.basis, 'toy:pair-batch-r1');
  assert.deepEqual(pair.evaluations, [
    { metric: 'error', unit: 'percent', direction: 'min', observations: [
      { id: 'cove', revision: 'toy:cove-r1', value: 8, source: 'toy:cove-errors' },
      { id: 'dune', revision: 'toy:dune-r1', value: 8, source: 'toy:dune-errors' },
    ], outcome: 'tie', lower: null, missing: [], evidenceLimit: 'supplied pair and basis only' },
    { metric: 'time', unit: 'seconds', direction: 'min', observations: [
      { id: 'cove', revision: 'toy:cove-r1', value: 60, source: 'toy:cove-clock' },
      { id: 'dune', revision: 'toy:dune-r1', value: null, source: 'toy:dune-not-timed' },
    ], outcome: 'unresolved', lower: null, missing: ['dune'], evidenceLimit: 'both measurements required' },
  ]);
  assert.deepEqual(run('four-option-sensitivity'), before);
});

test('criteria original: same-case complementary error is retained as evidence but not weighted', () => {
  const { metrics, observations, redundancy, primary } = run('redundant-metrics');
  assert.deepEqual(metrics.map(({ id, unit, direction }) => [id, unit, direction]), [['time', 'seconds', 'min'], ['accuracy', 'percent', 'max']]);
  assert.deepEqual(redundancy, { omitted: 'error', retained: 'accuracy', unit: 'percent', direction: 'min',
    basis: 'toy:binary-batch-r1', reason: 'measured-complement-on-same-cases' });
  assert.deepEqual(observations.map(o => o.error), [[50, 'toy:birch-errors'], [25, 'toy:cedar-errors']]);
  auditScores(primary, 200, [50, 50], {
    birch: [40, 50, 'toy:birch-clock', 'toy:birch-labels'], cedar: [100, 75, 'toy:cedar-clock', 'toy:cedar-labels'],
  });
  assert.deepEqual(primary.tiers, [['birch'], ['cedar']]);
  // At equal weight for three criteria, duplicate correctness would reverse this ranking.
  assert.ok(80 + 50 + 50 < 50 + 75 + 75);
  const probe = input('redundant-metrics');
  assert.throws(() => evaluate({ ...probe, errorBasis: 'toy:different-batch' }), /ranking record/);
  probe.options[1].error[0] = 24;
  assert.throws(() => evaluate(probe), /measured complements/);
});

test('objective original: stakeholder speed preference is tradeable, retention is not', () => {
  const { objective, gate, primary, alternate } = run('retention-gate');
  assert.deepEqual(objective, { stakeholder: 'analyst', prefer: 'time', source: 'toy:analyst-preference' });
  assert.deepEqual(gate, { metric: 'retention', limit: 30, stakeholder: 'steward', source: 'toy:retention-policy', unit: 'days', operator: '>=', tradeable: false });
  const expected = { brook: [60, 60, 'toy:brook-clock', 'toy:brook-labels'], glade: [120, 90, 'toy:glade-clock', 'toy:glade-labels'] };
  auditScores(primary, 300, [80, 20], expected);
  auditScores(alternate, 300, [20, 80], expected);
  assert.deepEqual(primary.tiers, [['brook'], ['glade']]);
  assert.deepEqual(alternate.tiers, [['glade'], ['brook']]);
  for (const result of [primary, alternate]) {
    assert.deepEqual(row(result, 'sprint').gate, { status: 'fail', value: 29, source: 'toy:sprint-retention', reason: 'failed-limit:retention' });
    excluded(result, 'sprint', 'vetoed', 'failed-limit:retention');
  }
  const probe = input('retention-gate');
  probe.options[2].gateValue = [30, 'toy:at-retention-floor'];
  assert.deepEqual(evaluate(probe).primary.tiers[0], ['sprint']);
});

test('elicitation original: preserve cycle and incomplete judgments; release only resolved supplied points', () => {
  const draft = run('elicitation-draft');
  assert.deepEqual(draft.conflicts, [['a', 'b', 'toy:draft-ab'], ['b', 'c', 'toy:draft-bc'], ['c', 'a', 'toy:draft-ca']]);
  assert.deepEqual(draft.judgments, draft.conflicts);
  assert.deepEqual(draft.unanswered, ['d']);
  assert.deepEqual(draft.missingPairs, [['a', 'd'], ['b', 'd'], ['c', 'd']]);
  assert.deepEqual(draft.blockers, ['cycle', 'missing-judgments', 'no-points']);
  assert.equal(draft.weights, null);
  const resolved = run('elicitation-resolved');
  assert.deepEqual(resolved.blockers, []);
  assert.deepEqual(resolved.weights, [
    { criterion: 'a', weight: '2/5', source: 'toy:point-a' }, { criterion: 'b', weight: '3/10', source: 'toy:point-b' },
    { criterion: 'c', weight: '1/5', source: 'toy:point-c' }, { criterion: 'd', weight: '1/10', source: 'toy:point-d' },
  ]);
  for (const [i, points] of [4, 3, 2, 1].entries()) equalRatio(resolved.weights[i].weight, points, 10);
  const probe = input('elicitation-resolved');
  const noPoints = evaluate({ ...probe, points: null });
  assert.deepEqual(noPoints.blockers, ['no-points']);
  assert.equal(noPoints.weights, null);
  const partial = evaluate({ ...probe, judgments: probe.judgments.slice(1) });
  assert.deepEqual(partial.blockers, ['missing-judgments']);
  assert.equal(partial.weights, null);
  const inconsistent = evaluate({ ...probe, points: [...probe.points].reverse() });
  assert.deepEqual(inconsistent.blockers, ['points-disagree-with-judgments']);
  assert.equal(inconsistent.weights, null);
  probe.judgments[1] = ['c', 'a', 'toy:cycle-probe'];
  const cyclic = evaluate(probe);
  assert.deepEqual(cyclic.missingPairs, []);
  assert.deepEqual(cyclic.blockers, ['cycle', 'points-disagree-with-judgments']);
  assert.equal(cyclic.weights, null);
});

test('ranking original: four designs, two exclusions, and a weight-only reversal', () => {
  const { primary, alternate } = run('four-option-sensitivity');
  assert.deepEqual(primary.rows.map(r => [r.id, r.revision]), [
    ['linen', 'toy:linen-r1'], ['silk', 'toy:silk-r1'], ['fray', 'toy:fray-r1'], ['woven', 'toy:woven-r1'],
  ]);
  const expected = { linen: [60, 60, 'toy:linen-clock', 'toy:linen-labels'], silk: [120, 90, 'toy:silk-clock', 'toy:silk-labels'] };
  auditScores(primary, 240, [80, 20], expected);
  auditScores(alternate, 240, [20, 80], expected);
  assert.deepEqual(primary.tiers, [['linen'], ['silk']]);
  assert.deepEqual(alternate.tiers, [['silk'], ['linen']]);
  for (const result of [primary, alternate]) {
    excluded(result, 'fray', 'vetoed', 'failed-floor:accuracy');
    excluded(result, 'woven', 'unranked', 'missing:time');
  }
  const probe = input('four-option-sensitivity');
  probe.floor = 59;
  const admitted = evaluate(probe);
  assert.deepEqual(admitted.primary.tiers, [['fray'], ['linen'], ['silk']]);
  assert.deepEqual(admitted.alternate.tiers, [['silk'], ['fray'], ['linen']]);
  excluded(admitted.primary, 'woven', 'unranked', 'missing:time');
});

test('bounded synthetic input rejects ambiguous or out-of-contract records', () => {
  const text = fixture.get('mixed-runtime');
  assert.throws(() => check(Buffer.from(`${text}${' '.repeat(8192)}`)), /8 KiB/);
  assert.throws(() => check(Buffer.from(text.replace('"timeRef":300', '"timeRef":300,"timeRef":300'))), /compact JSON/);
  assert.throws(() => check(Buffer.from(text.replace('"timeRef":300', '"timeRef":300.00000000000001'))), /compact JSON/);
  const probe = input('mixed-runtime');
  probe.options[0].runtime[1] = 'hours';
  assert.throws(() => evaluate(probe), /runtime/);
  const retention = input('retention-gate');
  assert.throws(() => evaluate({ ...retention, weights: [50, 25, 25] }), /primary weights/);
  assert.throws(() => evaluate({ ...retention, recommendation: 'sprint' }), /ranking record/);
});
