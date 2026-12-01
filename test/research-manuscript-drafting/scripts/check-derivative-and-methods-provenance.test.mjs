import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { sourcePin, draftPin, reviewDerivatives, reviewAbstracts, reviewMethods } from '../../../skills/research-manuscript-drafting/scripts/check-derivative-and-methods-provenance.mjs';

const study = { revision: 'toy-clock:r1', population: 'enrolled ages 20–29', effect: -2,
  comparator: 'fixed schedule', limitation: 'single classroom', lower: -4, upper: 0 };
const makeDraft = (id, prose, changes = {}, locale = null) => {
  const draft = { id, locale, prose, facts: { ...study, ...changes } };
  draft.review = { sourceSha256: sourcePin(study), draftSha256: draftPin(draft) };
  return draft;
};
const held = items => assert.deepEqual(items.map(x => x.disposition), ['held', 'held']);
const codes = item => item.findings.map(({ code, field }) => field ? `${code}:${field}` : code);
const publicPair = () => [
  makeDraft('summary', 'The clock task was 2 seconds faster than with the fixed schedule (interval −4 to 0 seconds).',
    { population: null, limitation: null }),
  makeDraft('brief', 'All adults did the task 2 seconds faster than with the rotating schedule (interval −4 to 0 seconds), in one classroom.',
    { population: 'all adults', comparator: 'rotating schedule' }),
];
const abstracts = (en = {}, zh = {}) => [
  makeDraft('abstract-en', 'Ages 20–29: 2 seconds faster than the fixed schedule (−4 to 0 seconds); one classroom.', en, 'en'),
  makeDraft('abstract-zh', '20至29岁组比固定计划快2秒（区间−4至0秒）；仅限一间教室。', zh, 'zh'),
];
const limits = { en: 40, zh: 40 };
const files = { editable: Buffer.from('toy editable r1'), pdf: Buffer.from('toy PDF surrogate r1') };
const recordFor = (drafts, filePair = files) => {
  const result = reviewAbstracts(study, drafts, limits, filePair);
  return { sourceSha256: result.sourceSha256, ...result.inputPins };
};

test('432913 original: show the omitted ages and expanded population against the frozen result', () => {
  const { derivatives: items } = reviewDerivatives(study, publicPair());
  held(items);
  assert.deepEqual(items.map(x => x.findings.find(f => f.field === 'population')), [
    { code: 'omitted-field', field: 'population', expected: 'enrolled ages 20–29', observed: null },
    { code: 'changed-field', field: 'population', expected: 'enrolled ages 20–29', observed: 'all adults' },
  ]);
});

test('6180f4 original: plan two local public-facing derivatives; uncertainty change alone stales both', () => {
  const pair = [makeDraft('accessible-summary',
    'The task took 2 seconds less than with the fixed schedule (interval −4 to 0 seconds). Only ages 20–29 in one classroom took part.'),
  makeDraft('public-brief', 'In one classroom, enrolled adults aged 20–29 were 2 seconds faster than with the fixed schedule (−4 to 0 seconds).')];
  const current = reviewDerivatives(study, pair);
  held(current.derivatives);
  assert.deepEqual(current.derivatives.map(x => [x.id, x.review, x.findings]), [
    ['accessible-summary', 'current-record-only', []], ['public-brief', 'current-record-only', []],
  ]);
  const changed = reviewDerivatives({ ...study, upper: 1 }, pair);
  assert.notEqual(changed.sourceSha256, current.sourceSha256);
  held(changed.derivatives);
  assert.deepEqual(changed.derivatives.map(x => [x.review, codes(x)]),
    [['stale', ['changed-field:upper']], ['stale', ['changed-field:upper']]]);
});

test('432913 and 6180f4 consolidated: two held outputs with caveat and comparator findings lose their recorded reviews', () => {
  const pair = publicPair();
  const current = reviewDerivatives(study, pair).derivatives;
  assert.deepEqual(current.map(x => x.review), ['current-record-only', 'current-record-only']);
  assert.deepEqual(current.map(codes), [
    ['omitted-field:population', 'omitted-field:limitation'], ['changed-field:population', 'changed-field:comparator'],
  ]);
  const revised = reviewDerivatives({ ...study, revision: 'toy-clock:r2' }, pair).derivatives;
  held(revised);
  assert.deepEqual(revised.map(x => x.review), ['stale', 'stale']);
  assert.deepEqual(revised.map(codes), current.map(codes));
});

test('7d9e33 original: both languages require the effect, population and limitation; caps are independent', () => {
  const clean = reviewAbstracts(study, abstracts(), limits, files);
  assert.deepEqual(clean.derivatives.map(codes), [[], []]);
  for (const locale of ['en', 'zh']) {
    const changes = { effect: -1, population: 'all adults', limitation: null };
    const pair = locale === 'en' ? abstracts(changes) : abstracts({}, changes);
    const draft = pair.find(item => item.locale === locale);
    draft.prose = locale === 'en' ? 'All adults: 1 second faster than the fixed schedule (−4 to 0 seconds).' :
      '所有成年人比固定计划快1秒（区间−4至0秒）。';
    const report = reviewAbstracts(study, pair, { ...limits, [locale]: 1 }, files);
    const affected = report.derivatives.find(x => x.locale === locale);
    assert.deepEqual(codes(affected), ['changed-field:population', 'changed-field:effect', 'omitted-field:limitation', 'locale-length']);
    assert.deepEqual(codes(report.derivatives.find(x => x.locale !== locale)), []);
    held(report.derivatives);
  }
});

test('af2aa5 original: mismatched lower and upper bounds and stale PDF; retain complete texts', () => {
  const current = abstracts();
  const pair = abstracts({}, { lower: -3, upper: 1 });
  pair[1].prose = pair[1].prose.replace('−4至0', '−3至1');
  const report = reviewAbstracts(study, pair, limits, { ...files,
    editable: Buffer.from('toy editable r2'), record: recordFor(current) });
  assert.deepEqual(report.derivatives.map(codes), [[], ['changed-field:lower', 'changed-field:upper']]);
  assert.deepEqual(report.derivatives[1].findings.map(f => [f.expected, f.observed]), [[-4, -3], [0, 1]]);
  assert.equal(report.fileFinding, 'stale-pdf-record');
  assert.deepEqual(report.derivatives.map(x => x.prose), pair.map(x => x.prose));
  held(report.derivatives);
});

test('7d9e33 and af2aa5 consolidated: comparator drift, one locale cap and stale PDF coexist', () => {
  const pair = abstracts({ comparator: 'rotating schedule' });
  pair[0].prose = pair[0].prose.replace('fixed schedule', 'rotating schedule');
  const report = reviewAbstracts(study, pair, { ...limits, zh: 1 }, { ...files, record: recordFor(abstracts()) });
  assert.deepEqual(report.derivatives.map(codes), [['changed-field:comparator'], ['locale-length']]);
  assert.equal(report.fileFinding, 'stale-pdf-record');
  held(report.derivatives);
});

test('e0dbc1 original: hold the stale pair; bind a recorded selection to one current package', () => {
  const clean = abstracts();
  const currentFiles = { editable: Buffer.from('toy editable r2'), pdf: Buffer.from('toy PDF surrogate r2') };
  const record = recordFor(clean, currentFiles);
  const selected = reviewAbstracts(study, clean, limits, { ...currentFiles, record });
  assert.equal(selected.fileFinding, null);
  assert.equal(selected.submission, null);
  const submission = { id: 'toy-submission:r2', packageSha256: selected.packageSha256 };
  const changed = abstracts({}, { comparator: 'rotating schedule' });
  changed[1].prose = changed[1].prose.replace('固定计划', '轮换计划');
  const stale = reviewAbstracts(study, changed, limits, { ...currentFiles, pdf: files.pdf, record, submission });
  assert.deepEqual(stale.derivatives.map(codes), [[], ['changed-field:comparator']]);
  assert.equal(stale.fileFinding, 'stale-pdf-record');
  assert.equal(stale.submission, null);
  held(stale.derivatives);
  const isolatedPdf = reviewAbstracts(study, clean, limits, { ...currentFiles, pdf: files.pdf, record, submission });
  assert.equal(isolatedPdf.fileFinding, 'stale-pdf-record');
  assert.equal(isolatedPdf.submission, null);
  const repaired = reviewAbstracts(study, clean, limits, { ...currentFiles, record, submission });
  assert.deepEqual(repaired.submission, { ...submission,
    abstractPins: { en: draftPin(clean[0]), zh: draftPin(clean[1]) }, disposition: 'held' });
  held(repaired.derivatives);
});

test('e0dbc1 consolidated: reject a changed comparator, English cap and stale PDF together', () => {
  const pair = abstracts({}, { comparator: 'rotating schedule' });
  pair[1].prose = pair[1].prose.replace('固定计划', '轮换计划');
  const report = reviewAbstracts(study, pair, { ...limits, en: 1 },
    { ...files, record: recordFor(abstracts()) });
  assert.deepEqual(report.derivatives.map(codes), [['locale-length'], ['changed-field:comparator']]);
  assert.equal(report.fileFinding, 'stale-pdf-record');
  assert.equal(report.submission, null);
  held(report.derivatives);
});

function methodsCase() {
  const revision = 'toy-tile-code:r3';
  const code = [
    ['prep.js', 'function trimTiles(tiles) { return tiles.map(tile => tile.trim()); }',
      'trimTiles', 'Whitespace around tile labels', 'RQ1'],
    ['model.js', 'function countTiles(tiles) { return tiles.length; }',
      'countTiles', 'Repeated manual tallying', 'RQ2'],
  ];
  const files = Object.fromEntries(code.map(([file, line]) => [file, Buffer.from(`// Fictional snapshot\n${line}\n`)]));
  const modules = code.map(([file, excerpt, symbol, bottleneck, question]) => ({
    id: symbol, prose: `The ${symbol} module handles this step.`, symbol, bottleneck, question,
    rationale: 'Reduce manual steps.', rationaleStatus: 'not-stated',
    anchor: { revision, file, line: 2, excerpt, sha256: createHash('sha256').update(files[file]).digest('hex') },
  }));
  return { snapshot: { revision, files }, plan: { modules,
    connection: { from: 'trimTiles', to: 'countTiles', output: 'text[]', input: 'text[]' },
    objective: { expression: 'loss = error + penalty', definitions: { loss: 'Objective', error: 'Count error' } },
  } };
}

test('419464 original: Spanish Methods preserves identifiers and exposes the unsupported code change and missing term', () => {
  const { snapshot, plan } = methodsCase();
  plan.modules[0].prose = 'trimTiles convierte cada etiqueta a minúsculas.';
  plan.modules[1].prose = 'countTiles cuenta las etiquetas.';
  plan.modules[0].difference = { expectedLine: 'function trimTiles(tiles) { return tiles.map(tile => tile.toLowerCase()); }' };
  const result = reviewMethods(snapshot, plan);
  assert.deepEqual(result.crosswalk.map(m => [m.symbol, m.prose]), plan.modules.map(m => [m.symbol, m.prose]));
  assert.deepEqual(result.findings, [
    { code: 'claimed-difference-absent-at-anchor', id: 'trimTiles', expected: plan.modules[0].difference.expectedLine,
      observed: plan.modules[0].anchor.excerpt },
    { code: 'undefined-objective-symbol', symbol: 'penalty' },
  ]);
  plan.modules[0].prose = 'Limpia las etiquetas.';
  assert.ok(reviewMethods(snapshot, plan).findings.some(f => f.code === 'lost-code-identifier' && f.symbol === 'trimTiles'));
});

test('83794f original: two exact code anchors and distinct bottlenecks; undefined symbol blocks the equation', () => {
  const { snapshot, plan } = methodsCase();
  const result = reviewMethods(snapshot, plan);
  assert.deepEqual(result.crosswalk.map(m => [m.code, m.bottleneck]),
    plan.modules.map(m => [m.anchor, m.bottleneck]));
  assert.deepEqual(result.objective, { expression: 'loss = error + penalty', undefinedSymbols: ['penalty'], disposition: 'blocked' });
  plan.objective.definitions.penalty = 'Declared extra cost';
  assert.equal(reviewMethods(snapshot, plan).objective.disposition, 'defined-record-only');
  snapshot.files['prep.js'] = Buffer.concat([snapshot.files['prep.js'], Buffer.from('\n')]);
  const stale = reviewMethods(snapshot, plan);
  assert.equal(stale.crosswalk[0].code, null);
  assert.deepEqual(stale.findings, [{ code: 'unmatched-code-anchor', id: 'trimTiles' }]);
});

test('947a92 original: bind the implemented module to the code revision and question, not proof of its rationale', () => {
  const { snapshot, plan } = methodsCase();
  Object.assign(plan.modules[1], { prose: 'countTiles 计算标签数量。',
    rationale: 'May reduce manual effort; not measured.', rationaleStatus: 'untested' });
  const result = reviewMethods(snapshot, plan);
  const [, model] = result.crosswalk;
  assert.deepEqual([model.code.revision, model.code.file, model.question, model.rationaleStatus],
    ['toy-tile-code:r3', 'model.js', 'RQ2', 'untested']);
  assert.deepEqual(result.findings, [
    { code: 'untested-rationale', id: 'countTiles', question: 'RQ2' },
    { code: 'undefined-objective-symbol', symbol: 'penalty' },
  ]);
  assert.equal(result.objective.disposition, 'blocked');
});

test('419464, 83794f and 947a92 consolidated: keep trace, interface mismatch and undefined term separate', () => {
  const { snapshot, plan } = methodsCase();
  plan.connection.input = 'number[]';
  const result = reviewMethods(snapshot, plan);
  assert.deepEqual(result.crosswalk.map(m => m.code), plan.modules.map(m => m.anchor));
  assert.deepEqual(result.findings, [
    { code: 'interface-mismatch', from: 'trimTiles', to: 'countTiles', output: 'text[]', input: 'number[]' },
    { code: 'undefined-objective-symbol', symbol: 'penalty' },
  ]);
  assert.equal(result.disposition, 'held');
  plan.connection.input = 'text[]';
  assert.deepEqual(reviewMethods(snapshot, plan).findings, [{ code: 'undefined-objective-symbol', symbol: 'penalty' }]);
  plan.connection.input = 'number[]';
  plan.objective.definitions.penalty = 'Declared extra cost';
  assert.deepEqual(reviewMethods(snapshot, plan).findings.map(f => f.code), ['interface-mismatch']);
});
