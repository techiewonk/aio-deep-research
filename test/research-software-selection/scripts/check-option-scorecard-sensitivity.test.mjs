import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkOptionScorecard } from '../../../skills/research-software-selection/scripts/check-option-scorecard-sensitivity.mjs';

const asset = new URL('../../../skills/research-software-selection/assets/option-scorecard-sensitivity.md', import.meta.url);
const script = new URL('../../../skills/research-software-selection/scripts/check-option-scorecard-sensitivity.mjs', import.meta.url);
const markdown = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
const examples = [...markdown.matchAll(/^```json\n([\s\S]*?)\n```$/gm)].map(([, text]) => [JSON.parse(text).scope, text]);
const fixtures = new Map(examples);
const pins = {
  'chain-export-and-upkeep': '5595cc390acf854e93283eafa33d46a8888fe8727de3ce0d9ed5cfb097a0c51e',
  'calibration-benefit': '3dac5e7d23359fa8b4663217fa02b8020d15d0332f6a5caabed66864fe9a6e89',
  'collection-recruitment': 'f8b7c3f7a7078ff6d954e491f8bbdf98383e5c66b60d9406a5d6a873703aeb3b',
  'design-cost-and-precision': 'e3a42ad81aa683dc97c70a72a0b5642a9622bce778047a269f32c02a395fdb14',
  'baseline-precision-floor': '070034a6eedd3bc6c4d8416c94e6f24970cc16d62b0c37da88596d2ae98bad1f',
};
const evaluate = board => checkOptionScorecard(Buffer.from(JSON.stringify(board)));
const run = scope => checkOptionScorecard(Buffer.from(fixtures.get(scope)));
const row = (result, id) => result.rows.find(option => option.id === id);
const scenario = (report, id) => report.cases.find(result => result.id === id);
const resultIs = (result, scores, tiers) => {
  assert.deepEqual(Object.fromEntries(result.rows.map(r => [r.id, r.rawScore])), scores);
  assert.deepEqual(result.tiers, tiers);
};

const chains = 'chain-export-and-upkeep';
const baselines = 'baseline-precision-floor';

test('all five independently pinned Markdown inputs replay locally through the CLI', () => {
  assert.deepEqual(examples.map(([scope]) => scope), Object.keys(pins));
  for (const [scope, text] of examples) {
    assert.equal(createHash('sha256').update(text).digest('hex'), pins[scope]);
    const cli = spawnSync(process.execPath, [fileURLToPath(script)], { input: text, encoding: 'utf8', timeout: 5000 });
    assert.equal(cli.status, 0, cli.stderr || cli.error?.message);
    const receipt = JSON.parse(cli.stdout);
    assert.equal(receipt.scope, scope);
    assert.equal(receipt.inputSha256, pins[scope]);
    assert.deepEqual(receipt, run(scope));
  }
});

test('pinned chain revisions, exact export parity, and reconciled overlap', () => {
  const primary = run(chains).primary;
  assert.deepEqual(primary.rows.map(({ id, revision }) => [id, revision]), [
    ['reed', 'toy:reed-r3'], ['flint', 'toy:flint-r2'], ['moss', 'toy:moss-r1'],
  ]);
  resultIs(primary, { reed: '141/200', flint: '27/40', moss: null }, [['reed'], ['flint']]);
  assert.deepEqual(row(primary, 'reed').charges, {
    knownSubtotal: 30, total: 30, rows: [
      { id: 'license', amount: 10, refs: ['toy:reed-license'] },
      { id: 'curation', amount: 20, refs: ['toy:reed-work-log', 'toy:reed-bill-copy'] },
    ],
  });
  for (const tokens of [['row-4', '-7'], ['row-4', '7', 'annotation']]) {
    const probe = JSON.parse(fixtures.get(chains));
    probe.options[0].export.tokens = tokens;
    const { primary: fault } = evaluate(probe);
    assert.equal(row(fault, 'reed').status, 'vetoed');
    assert.deepEqual(row(fault, 'reed').vetoes, ['lossy-export']);
    resultIs(fault, { reed: '141/200', flint: '27/40', moss: null }, [['flint']]);
  }
});

test('doubling curation flips the chain ranking past its pinned break-even; upgrade stays unknown', () => {
  const report = run(chains);
  const crossover = scenario(report, 'curation-crossover');
  resultIs(crossover, { reed: '27/40', flint: '27/40', moss: null }, [['flint', 'reed']]);
  assert.equal(row(crossover, 'reed').charges.total, 35);
  const high = scenario(report, 'double-curation');
  resultIs(high, { reed: '117/200', flint: '27/40', moss: null }, [['flint'], ['reed']]);
  assert.deepEqual(high.weights, [60, 15, 25]);
  assert.deepEqual(row(high, 'reed').charges, {
    knownSubtotal: 50, total: 50, rows: [
      { id: 'license', amount: 10, refs: ['toy:reed-license'] },
      { id: 'curation', amount: 40, refs: ['toy:reed-work-log', 'toy:reed-bill-copy'], scenarioRef: 'toy:curation-stress' },
    ],
  });
  assert.deepEqual(row(high, 'flint'), row(report.primary, 'flint'));
  assert.deepEqual(row(high, 'moss'), row(report.primary, 'moss'));
  assert.deepEqual(row(high, 'moss').charges, {
    knownSubtotal: 12, total: null, rows: [
      { id: 'license', amount: 12, refs: ['toy:moss-license'] },
      { id: 'upgrade', amount: null, refs: ['toy:moss-upgrade-not-measured'] },
    ],
  });
  assert.deepEqual(row(high, 'moss').missing, ['missing:cost']);
});

test('equal correctness, opposing cost and latency, and an unsupported format probe', () => {
  const report = run(chains);
  assert.deepEqual(row(report.primary, 'reed').normalized.map(m => m.utility), ['7/10', '2/5', '9/10']);
  assert.deepEqual(row(report.primary, 'flint').normalized.map(m => m.utility), ['11/20', '4/5', '9/10']);
  const weighted = scenario(report, 'latency-emphasis');
  assert.deepEqual(weighted.rows.map(r => r.normalized), report.primary.rows.map(r => r.normalized));
  resultIs(weighted, { reed: '117/200', flint: '31/40', moss: null }, [['flint'], ['reed']]);
  const copy = JSON.parse(fixtures.get(chains));
  copy.options[1].export.format = 'toy-text';
  const rejected = scenario(evaluate(copy), 'latency-emphasis');
  assert.deepEqual(row(rejected, 'flint').vetoes, ['unsupported-export']);
  assert.equal(row(rejected, 'flint').status, 'vetoed');
  resultIs(rejected, { reed: '117/200', flint: '31/40', moss: null }, [['reed']]);
});

test('three chains: disclosed weights flip the eligible pair, not the unknown-charge option', () => {
  const report = run(chains);
  assert.deepEqual(report.primary.weights, [60, 15, 25]);
  assert.deepEqual(scenario(report, 'latency-emphasis').weights, [20, 55, 25]);
  assert.deepEqual(report.primary.tiers, [['reed'], ['flint']]);
  assert.deepEqual(scenario(report, 'latency-emphasis').tiers, [['flint'], ['reed']]);
  for (const result of [report.primary, ...report.cases]) {
    assert.equal(result.rows.length, 3);
    assert.equal(row(result, 'moss').status, 'unranked');
    assert.deepEqual(row(result, 'moss').normalized[0], { id: 'cost', value: null, ref: null, utility: null });
  }
  const knownZero = JSON.parse(fixtures.get(chains));
  knownZero.options[2].charges[1][1] = 0;
  const { primary } = evaluate(knownZero);
  assert.equal(row(primary, 'moss').charges.total, 12);
  assert.equal(row(primary, 'moss').status, 'ranked');
  assert.deepEqual(primary.tiers[0], ['moss']);
});

test('calibration: sourced effort, exact formula, and lower benefit bound without rewriting primary', () => {
  const report = run('calibration-benefit');
  const low = scenario(report, 'lower-benefit-bound');
  const cross = scenario(report, 'benefit-crossover');
  resultIs(report.primary, { panel: '7/10', pulse: '13/20' }, [['panel'], ['pulse']]);
  resultIs(cross, { panel: '13/20', pulse: '13/20' }, [['panel', 'pulse']]);
  resultIs(low, { panel: '11/20', pulse: '13/20' }, [['pulse'], ['panel']]);
  assert.deepEqual(row(report.primary, 'panel').normalized, [
    { id: 'effort', ref: 'toy:panel-effort-log', value: 4, utility: '3/5' },
    { id: 'benefit', ref: 'toy:panel-benefit-high', value: 80, utility: '4/5' },
  ]);
  assert.deepEqual(row(low, 'panel').normalized, [
    { id: 'effort', ref: 'toy:panel-effort-log', value: 4, utility: '3/5' },
    { id: 'benefit', ref: 'toy:panel-benefit-low', value: 50, utility: '1/2' },
  ]);
  assert.deepEqual(row(low, 'pulse'), row(report.primary, 'pulse'));
});

test('recruitment crossover preserves both conditional preferences and their toy sources', () => {
  const report = run('collection-recruitment');
  const cross = scenario(report, 'recruitment-crossover');
  const high = scenario(report, 'high-recruitment-cost');
  resultIs(report.primary, { single: '7/10', split: '3/4' }, [['split'], ['single']]);
  resultIs(cross, { single: '7/10', split: '7/10' }, [['single', 'split']]);
  resultIs(high, { single: '7/10', split: '3/5' }, [['single'], ['split']]);
  assert.deepEqual(report.metrics.map(({ id, unit }) => [id, unit]), [['recruitment', 'credits'], ['precision', 'precision-points']]);
  assert.deepEqual(row(report.primary, 'split').normalized[0], { id: 'recruitment', ref: 'toy:split-recruitment-estimate', value: 40, utility: '3/5' });
  assert.deepEqual(cross.change.observation, [50, 'toy:recruitment-break-even']);
  assert.deepEqual(high.change.observation, [70, 'toy:split-recruitment-high']);
  assert.deepEqual(row(high, 'single'), row(report.primary, 'single'));
  assert.deepEqual(row(high, 'split').normalized[1], row(report.primary, 'split').normalized[1]);
});

test('cost and precision normalize with separate scales; weights alone reverse rank', () => {
  const report = run('design-cost-and-precision');
  const precision = scenario(report, 'precision-emphasis');
  assert.deepEqual(report.metrics.map(m => [m.direction, m.ref]), [['min', 200], ['max', 20]]);
  assert.deepEqual(report.primary.rows.map(r => r.normalized.map(m => m.utility)), [['4/5', '1/2'], ['1/2', '9/10']]);
  assert.deepEqual(report.primary.weights, [70, 30]);
  assert.deepEqual(precision.weights, [20, 80]);
  assert.deepEqual(precision.rows.map(r => r.normalized), report.primary.rows.map(r => r.normalized));
  resultIs(report.primary, { mesh: '71/100', lattice: '31/50' }, [['mesh'], ['lattice']]);
  resultIs(precision, { mesh: '14/25', lattice: '41/50' }, [['lattice'], ['mesh']]);
});

test('three baselines: raw leader vetoed, exact tie settled only by reproducibility', () => {
  const report = run(baselines);
  assert.deepEqual(report.floors, [['precision', 70]]);
  resultIs(report.primary, { chalk: '449/500', ink: '19/25', graphite: '19/25' }, [['graphite'], ['ink']]);
  assert.deepEqual(row(report.primary, 'chalk').vetoes, ['failed-floor:precision']);
  assert.equal(row(report.primary, 'chalk').status, 'vetoed');
  assert.deepEqual(row(report.primary, 'ink').replay, [2, 'toy:ink-reruns']);
  assert.deepEqual(row(report.primary, 'graphite').replay, [3, 'toy:graphite-reruns']);
  for (const replays of [2, null]) {
    const copy = JSON.parse(fixtures.get(baselines));
    copy.options[2].replay[0] = replays;
    assert.deepEqual(evaluate(copy).primary.tiers, [['graphite', 'ink']]);
    copy.options.reverse();
    assert.deepEqual(evaluate(copy).primary.tiers, [['graphite', 'ink']]);
  }
  const accuracy = scenario(report, 'accuracy-emphasis');
  const time = scenario(report, 'time-emphasis');
  assert.deepEqual(accuracy.tiers, [['ink'], ['graphite']]);
  assert.deepEqual(time.tiers, [['graphite'], ['ink']]);
  const missing = scenario(report, 'accuracy-unmeasured');
  assert.deepEqual(missing.tiers, [['ink']]);
  assert.equal(row(missing, 'graphite').rawScore, null);
  assert.equal(row(missing, 'graphite').status, 'unranked');
});

// New inputs isolate the consolidated contracts from the worked original examples.
const metric = (id, ref, direction, input = 'observation') => ({ id, unit: `${id}-units`, ref, direction, input });
const option = (id, values, extra = {}) => ({ id, revision: `toy:${id}-r1`, observations: values.map((value, i) => [value, `toy:${id}-m${i}`]),
  replay: [1, `toy:${id}-replay`], export: null, charges: [], ...extra });
const board = extra => ({ kind: 'toy-option-scorecard-v1', scope: 'independent-check', basis: 'toy:independent-r1',
  floors: [], exportContract: null, cases: [], ...extra });
const reweight = weights => ({ id: 'alternate', change: { kind: 'weights', weights } });

test('independent consolidated chain case: lossy veto, opposite weights, unknown is not free', () => {
  const record = { format: 'toy-record', tokens: ['datum', '-2'] };
  const stack = (id, cost, wait, snapshot = record) => option(id, [wait], {
    charges: [['setup', cost, `toy:${id}-invoice`]], export: snapshot,
  });
  const input = board({ metrics: [metric('cost', 12, 'min', 'ledger'), metric('wait', 21, 'min')],
    weights: [75, 25], exportContract: record, cases: [reweight([25, 75])], options: [
      stack('north', 3, 14), stack('south', 9, 7), stack('loss', 0, 0, { ...record, tokens: ['datum'] }), stack('hold', null, 0),
    ] });
  const result = evaluate(input);
  resultIs(result.primary, { north: '31/48', south: '17/48', loss: '1/1', hold: null }, [['north'], ['south']]);
  resultIs(result.cases[0], { north: '7/16', south: '9/16', loss: '1/1', hold: null }, [['south'], ['north']]);
  for (const trial of [result.primary, ...result.cases]) {
    assert.deepEqual(row(trial, 'loss').vetoes, ['lossy-export']);
    assert.equal(row(trial, 'hold').charges.total, null);
    assert.equal(row(trial, 'hold').status, 'unranked');
  }
  input.options[3].charges[0][1] = 0;
  assert.deepEqual(evaluate(input).primary.tiers, [['hold'], ['north'], ['south']]);
});

test('independent consolidated metric case: normalize time and accuracy, inclusive floor, missing metric and reversal', () => {
  const input = board({ metrics: [metric('time', 20, 'min'), metric('accuracy', 50, 'max')], floors: [['accuracy', 20]],
    weights: [80, 20], cases: [reweight([20, 80])], options: [
      option('oat', [4, 20]), option('tea', [12, 45]), option('rye', [0, 19]), option('pea', [0, null]),
    ] });
  const result = evaluate(input);
  resultIs(result.primary, { oat: '18/25', tea: '1/2', rye: '219/250', pea: null }, [['oat'], ['tea']]);
  resultIs(result.cases[0], { oat: '12/25', tea: '4/5', rye: '63/125', pea: null }, [['tea'], ['oat']]);
  for (const trial of [result.primary, ...result.cases]) {
    assert.deepEqual(row(trial, 'oat').normalized.map(m => m.utility), ['4/5', '2/5']);
    assert.deepEqual(row(trial, 'tea').normalized.map(m => m.utility), ['2/5', '9/10']);
    assert.deepEqual(row(trial, 'rye').vetoes, ['failed-floor:accuracy']);
    assert.deepEqual(row(trial, 'pea').missing, ['missing:accuracy']);
    assert.equal(row(trial, 'pea').status, 'unranked');
  }
});

test('near ties use exact arithmetic before replay counts', () => {
  const report = evaluate(board({ metrics: [metric('time', 3, 'min'), metric('precision', 1000000, 'max')],
    weights: [99, 1], options: [option('more-replays', [1, 1], { replay: [99, 'toy:many-reruns'] }), option('more-precise', [1, 2])] }));
  resultIs(report.primary, { 'more-replays': '66000001/100000000', 'more-precise': '33000001/50000000' }, [['more-precise'], ['more-replays']]);
});

test('strict records reject duplicate keys, inexact numbers, and ambiguous or conflicting inputs', () => {
  const text = fixtures.get(chains);
  const check = text => checkOptionScorecard(Buffer.from(text));
  assert.throws(() => check(text.replace('"ref":100', '"ref":100,"r\\u0065f":100')), /Duplicate JSON member/);
  assert.throws(() => check(text.replace('"ref":100', '"ref":99.9999999999999999')), /unsigned integer/);
  assert.throws(() => check(text.replace('"ref":100', '"ref":1e2')), /unsigned integer/);
  assert.throws(() => check(text.replace('"ref":100', '"ref":-0')), /unsigned integer/);
  assert.throws(() => check(`${text} {}`), SyntaxError);
  assert.throws(() => check(`${text}${' '.repeat(32768)}`), /32 KiB/);
  assert.throws(() => checkOptionScorecard(Buffer.from([0xff])), /encoded data/i);
  assert.throws(() => evaluate({ ...JSON.parse(text), recommended: 'reed' }), /scorecard scope/);
  assert.throws(() => check(text.replace('[60,15,25]', '[60,15,24]')), /primary weights/);
  assert.throws(() => check(text.replace('["curation",20,"toy:reed-bill-copy"]', '["curation",21,"toy:reed-bill-copy"]')), /Conflicting overlapping charge/);
  assert.throws(() => check(text.replace('["curation",20,"toy:reed-bill-copy"]', '["curation",null,"toy:reed-bill-copy"]')), /Conflicting overlapping charge/);
  assert.throws(() => check(text.replace('"field":"curation"', '"field":"unknown-bill"')), /sensitivity cases/);
  assert.throws(() => check(text.replace('"id":"flint"', '"id":"reed"')), /Duplicate option ID/);
  assert.throws(() => check(text.replace('"observation":[40,', '"observation":[100,')), /exceed the declared normalization reference/);
});
