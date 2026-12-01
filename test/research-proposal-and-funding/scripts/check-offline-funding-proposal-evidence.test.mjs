import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backtestAwardTrend, biosketchPreflight, mapAims, proposalTestPlan, reconcileAwards, reviewFinding } from '../../../skills/research-proposal-and-funding/scripts/check-offline-funding-proposal-evidence.mjs';

const rule = { revision: 'paper-call/r2', date: '2025-04-01', sections: [
  { id: 'role', clause: '§3(a)' }, { id: 'contributions', clause: '§3(b)' },
] };
const cv = { contributions: [
  { id: 'c-map', section: 'role', publications: [] },
  { id: 'c-index', section: 'contributions', publications: ['P1', 'P2'] },
], publicationEvidence: [{ id: 'P1', locator: 'mock bibliography r1, row 1' }] };
const template = { revision: 'form/r1', ruleRevision: 'paper-call/r1' };

test('F1 biosketch original: dated rule maps contributions to exact sections', () => {
  const report = biosketchPreflight(rule, cv, template);
  assert.equal(report.ruleDate, '2025-04-01');
  assert.deepEqual(report.sections, [
    { id: 'role', clause: '§3(a)', contributions: ['c-map'] },
    { id: 'contributions', clause: '§3(b)', contributions: ['c-index'] },
  ]);
  assert.equal(report.staleTemplate, true);
  assert.deepEqual(report.unsupportedPublications, ['P2']);
  assert.equal(report.submissionReadiness, 'not-assessed');
});

test('F1 biosketch consolidated: currentness does not follow from a dated rule or a replacement form', () => {
  const stale = biosketchPreflight(rule, cv, template);
  assert.equal(stale.staleTemplate, true);
  assert.deepEqual(stale.unsupportedPublications, ['P2']);
  assert.equal(stale.currentRequirements, 'unverified');
  const repaired = biosketchPreflight(rule, cv, { revision: 'form/r2', ruleRevision: rule.revision });
  assert.equal(repaired.staleTemplate, false);
  assert.equal(repaired.currentRequirements, 'unverified');
  assert.equal(repaired.submissionReadiness, 'not-assessed');
});

const rubric = { revision: 'paper-call/r2', clauses: [
  { id: 'R1', question: 'Can the index be reproduced from the frozen examples?' },
  { id: 'R2', question: 'How will transfer to the second example set be judged?' },
] };
const preliminary = [
  { id: 'E1', locator: 'mock inventory r1, rows 2–3', kind: 'preliminary', status: 'recorded' },
  { id: 'E2', locator: 'mock notes r1, p. 2', kind: 'exploratory', status: 'recorded' },
];
const a = { id: 'A1', clause: 'R1', evidence: ['E1'], criterion: 'All 4 keys reproduced' };
const b = { id: 'A2', clause: 'R2', evidence: ['E2'] };
const risky = { ...b, criterion: 'All 3 transfer cases match', risk: 'high', fallback: 'Limit the draft to the first example set' };
const qa = { id: 'Q1', aimId: 'A1', clause: 'R1' };
const qb = { id: 'Q2', aimId: 'A2', clause: 'R2' };
const replay = { aimId: 'A1', findingId: 'Q1', criterion: a.criterion, outcome: 'met', status: 'recorded', locator: 'mock index replay r2, rows 1–4' };
const transfer = { aimId: 'A2', findingId: 'Q2', criterion: risky.criterion, outcome: 'met', status: 'proposed', locator: 'mock draft r2, test plan §2', illustrative: { value: '3/3', status: 'unobserved' } };

test('F1 aims original 0eec: exploratory-only aim has no metric and carries the call question', () => {
  const [first, second] = mapAims([a, b], rubric, preliminary);
  assert.deepEqual(first.flags, []);
  assert.equal(second.rubricRevision, 'paper-call/r2');
  assert.equal(second.reviewQuestion, rubric.clauses[1].question);
  assert.deepEqual(second.sources, [preliminary[1]]);
  assert.deepEqual(second.flags, ['exploratory-only', 'missing-criterion']);
});

test('F1 aims original 116f: replay resolves one reviewer finding; proposed transfer does not', () => {
  assert.deepEqual(reviewFinding(qa, a, preliminary, [replay]), {
    ...qa, status: 'resolved-in-exercise', resolvingLocators: [replay.locator],
  });
  assert.deepEqual(reviewFinding(qb, risky, preliminary, [transfer]), {
    ...qb, status: 'open', resolvingLocators: [],
  });
});

test('F1 aims original 16a6: preliminary support and explicit fallback do not resolve panel concern', () => {
  const [mapped] = mapAims([risky], rubric, [preliminary[0], { ...preliminary[1], kind: 'preliminary' }]);
  assert.equal(mapped.sources[0].kind, 'preliminary');
  assert.equal(mapped.fallback, 'Limit the draft to the first example set');
  assert.equal(mapped.reviewQuestion, rubric.clauses[1].question);
  const unchanged = { ...transfer, status: 'recorded', outcome: 'not-met', locator: preliminary[1].locator };
  assert.equal(reviewFinding(qb, { ...mapped, note: 'rephrased in r2' }, [unchanged], [unchanged]).status, 'open');
});

for (const [label, aim, before, after] of [
  ['0eec missing criterion', b, preliminary, [{ ...transfer, status: 'recorded' }, transfer]],
  ['116f merely proposed test', risky, preliminary, [transfer]],
  ['16a6 unchanged evidence', risky, [{ ...transfer, status: 'recorded' }], [{ ...transfer, status: 'recorded' }, transfer]],
]) {
  test(`F1 aims consolidated ${label}: only the located replay closes`, () => {
    assert.equal(reviewFinding(qa, a, preliminary, [replay]).status, 'resolved-in-exercise');
    assert.equal(reviewFinding(qa, a, preliminary, [{ ...replay, locator: '' }]).status, 'open');
    assert.equal(reviewFinding(qb, aim, before, [replay, ...after]).status, 'open');
    assert.deepEqual(transfer.illustrative, { value: '3/3', status: 'unobserved' });
  });
}

const excerpts = [
  ['paper-A', 'mock paper A r1, p. 4 ¶2', 'association', 'Short labels coincided with fewer lookup steps.'],
  ['paper-B', 'mock paper B r3, p. 7 Table 2 row 3', 'association', 'Label placement varied with folder order.'],
  ['pilot', 'mock index dry run r2, log lines 11–14', 'pilot', 'Four files indexed; no label-order comparison.'],
].map(([id, locator, kind, observation]) => ({ id, locator, kind, observation, status: 'recorded' }));
const mechanismPlan = [{ id: 'M', kind: 'mechanism', procedure: 'Vary label length while holding folder order fixed', sources: ['paper-A', 'paper-B'] },
  { id: 'R', kind: 'replay', procedure: 'Repeat indexing on a frozen file set', sources: ['pilot'] }];

test('F2 aims original 1d86: link both exact paper excerpts and pilot to planned tests, not a causal result', () => {
  const { tests } = proposalTestPlan(mechanismPlan, excerpts);
  assert.deepEqual(tests.map(row => row.sources.map(source => source.locator)), [
    ['mock paper A r1, p. 4 ¶2', 'mock paper B r3, p. 7 Table 2 row 3'], ['mock index dry run r2, log lines 11–14'],
  ]);
  assert.deepEqual(tests[0].sources.map(row => row.kind), ['association', 'association']);
  assert.equal(tests[0].concern, 'open');
  assert.equal(tests[0].status, 'proposed');
});

const causalPlan = [
  { id: 'T1', threat: 'pre-existing batch differences', kind: 'falsification', procedure: 'Compare pre-change batches at a dummy change date', sources: [] },
  { id: 'T2', threat: 'folder reordering rather than label length', kind: 'mechanism', procedure: 'Vary label length without changing folder order', sources: ['paper-B'] },
];
const shell = [
  { testId: 'T1', column: 'Placebo difference', example: 0 },
  { testId: 'T2', column: 'Change in lookup steps', example: -2 },
];

test('F2 aims original af9f: two distinct threats have targeted tests and every shell cell is unobserved', () => {
  const report = proposalTestPlan(causalPlan, excerpts, shell);
  assert.deepEqual(report.tests.map(({ threat, kind, procedure }) => [threat, kind, procedure]), [
    ['pre-existing batch differences', 'falsification', 'Compare pre-change batches at a dummy change date'],
    ['folder reordering rather than label length', 'mechanism', 'Vary label length without changing folder order'],
  ]);
  assert.deepEqual(report.cells, shell.map(row => ({ ...row, status: 'unobserved' })));
});

for (const [label, plan, cells] of [['1d86 paper-to-test', mechanismPlan, [{ ...shell[1], testId: 'M' }]], ['af9f causal threats', causalPlan, shell]]) {
  test(`F2 aims consolidated ${label}: scope the replay closure and withhold planned results`, () => {
    const report = proposalTestPlan(plan, excerpts, cells);
    assert.equal(reviewFinding(qa, a, preliminary, [replay]).status, 'resolved-in-exercise');
    const planned = report.tests.map(row => ({ ...transfer, status: row.status }));
    assert.equal(reviewFinding(qb, risky, preliminary, [replay, ...planned]).status, 'open');
    assert.ok(report.tests.every(row => row.concern === 'open'));
    assert.deepEqual(report.cells.map(({ status }) => status), cells.map(() => 'unobserved'));
  });
}

const award = (awardId, locator) => ({ awardId, locator });
const awards = [award('W1', 'mock awards r1 row 1'), award('W1', 'mock awards r1 row 2'), award('W2', 'mock awards r1 row 3')];
const links = [
  { awardId: 'W1', doi: '10.0000/Fictional-Index', status: 'confirmed', locator: 'mock link sheet r2 row 4' },
  { awardId: 'W2', doi: 'https://doi.org/10.0000/fictional-index', status: 'confirmed', locator: 'mock link sheet r2 row 5' },
];
const candidate = { awardId: 'W2', doi: '10.0000/ambiguous-index', status: 'ambiguous', locator: 'mock link sheet r2 row 6' };
const confirmed = [{ doi: '10.0000/fictional-index', edges: links.map(({ awardId, locator }) => ({ awardId, locators: [locator] })) }];

test('F2 awards original: distinct counts retain both supported edges and duplicate provenance', () => {
  const report = reconcileAwards(awards, links);
  assert.equal(report.awardCount, 2);
  assert.equal(report.confirmedPublicationCount, 1);
  assert.deepEqual(report.publications, confirmed);
  assert.deepEqual(report.awards[0], { awardId: 'W1', locators: [awards[0].locator, awards[1].locator] });
});

test('F2 awards consolidated: ambiguous DOI remains unresolved without changing confirmed totals', () => {
  const report = reconcileAwards(awards, [...links, candidate]);
  assert.equal(report.awardCount, 2);
  assert.equal(report.confirmedPublicationCount, 1);
  assert.deepEqual(report.publications, confirmed);
  assert.deepEqual(report.unresolved, [candidate]);
});

const years = [2020, 2021, 2022, 2023, 2024];
const topic = 'paper indexing';
const trend = { revision: 'mock award export r4', topic, startYear: 2020,
  coverage: years.map(year => ({ year, complete: true, locator: `mock manifest r4 year ${year}` })),
  awardRows: years.flatMap((year, i) => Array.from({ length: 2 * i }, (_, j) => ({ year, topic,
    awardId: `${year}-${j}`, locator: `mock award export r4 ${year} row ${j + 1}` }))),
};

test('F2 trend original: aggregate five years with a seeded coverage break and withhold the backtest', () => {
  const coverage = trend.coverage.map(row => row.year === 2022 ? { ...row, complete: false } : row);
  const report = backtestAwardTrend({ ...trend, coverage });
  assert.equal(report.revision, trend.revision);
  assert.deepEqual(report.series.map(row => row.count), [0, 2, null, 6, 8]);
  assert.equal(report.series[2].awardLocators.length, 4);
  assert.deepEqual(report.gaps, [2022]);
  assert.equal(report.holdoutYear, 2024);
  assert.equal(report.backtest, null);
  assert.equal(backtestAwardTrend(trend).backtest.naiveAbsoluteError, 2);
});

test('F2 trend consolidated: withhold last year, compare errors, then suppress rather than zero-fill', () => {
  const report = backtestAwardTrend(trend);
  assert.deepEqual(report.series.map(row => row.count), [0, 2, 4, 6, 8]);
  assert.deepEqual(report.backtest, {
    trainingYears: years.slice(0, -1), forecast: 8, naive: 6, actual: 8, forecastAbsoluteError: 0, naiveAbsoluteError: 2,
  });
  const changed = backtestAwardTrend({ ...trend, awardRows: trend.awardRows.filter(row => row.year < 2024) });
  assert.equal(changed.backtest.forecast, report.backtest.forecast);
  assert.equal(changed.backtest.actual, 0);
  assert.equal(changed.backtest.forecastAbsoluteError, 8);
  const missing = backtestAwardTrend({ ...trend, coverage: trend.coverage.filter(row => row.year !== 2024) });
  assert.equal(missing.series.at(-1).count, null);
  assert.equal(missing.backtest, null);
});
