import assert from 'node:assert/strict';
import test from 'node:test';
import {
  splitClaim, checkReconstruction, sweepPages, checkEvaluationSection,
  checkQuestionCoverage, coverageBinding, coverageReceipt, recordWithdrawal,
} from '../../skills/research-claim-audit/scripts/check-manuscript-claim-coverage-and-withdrawal.mjs';
import { rawDigest, sha256, traceValues } from '../../skills/research-claim-audit/scripts/check-manuscript-inventory-and-quantitative-traceability.mjs';
import { checkDerivativeWorklist } from '../../skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs';

// All records are fictional parts of the same toy tray-sorting manuscript.
test('decomposition retains the disjunction and its scope on each branch', () => {
  const original = { actor: 'Tray A', action: 'improves', operator: 'either', outcomes: ['speed', 'consistency'], subgroup: 'small tiles' };
  assert.deepEqual(splitClaim(original), { operator: 'either', atoms: [
    { actor: 'Tray A', action: 'improves', subgroup: 'small tiles', outcome: 'speed', standalone: false },
    { actor: 'Tray A', action: 'improves', subgroup: 'small tiles', outcome: 'consistency', standalone: false },
  ] });
  const rebuilt = { ...original, outcomes: ['consistency', 'speed'] };
  assert.equal(checkReconstruction(original, rebuilt).status, 'declared-structure-matches');
  assert.deepEqual(checkReconstruction(original, { ...rebuilt, operator: 'both' }), { status: 'hold', issues: ['changed-operator'] });
  const { subgroup: _, ...unrestricted } = rebuilt;
  assert.deepEqual(checkReconstruction(original, unrestricted), { status: 'hold', issues: ['changed-subgroup'] });
});

test('page record sweep locates a missing declaration and stale plot without a verdict', () => {
  const input = {
    pages: [{ page: 1, text: '40% declared. Pocket sorter reached 42%.' }, { page: 2, text: '[Plot:tile-count] Exhibit.' }],
    declarations: [{ id: 'p1:0', value: '40%' }],
    plots: [{ id: 'tile-count', generatorRevision: 'plot-v1' }], currentGeneratorRevision: 'plot-v2',
  };
  const { inputSha256, findings } = sweepPages(input);
  assert.match(inputSha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(findings, [
    { id: 'p1:36', page: 1, offset: 36, code: 'undeclared-percentage', value: '42%' },
    { id: 'p2:0', plotId: 'tile-count', page: 2, offset: 0, code: 'stale-generator', recorded: 'plot-v1', currentGeneratorRevision: 'plot-v2' },
  ]);
});

test('evaluation section checks each sentence against its own run and leaves citations intact', () => {
  const runs = [{ id: 'a', model: 'Amber', protocol: 'Tile-A' }, { id: 'b', model: 'Cobalt', protocol: 'Tile-B' }];
  const section = [
    { id: 's1', runId: 'a', text: 'Model Amber under Tile-A scored 40% [R1].' },
    { id: 's2', text: 'Tile-B is described in the section notes [R2].' },
    { id: 's3', runId: 'b', text: 'Model Amber scored 42% [R2] [R3].' },
  ];
  assert.deepEqual(checkEvaluationSection(section, runs), {
    findings: [{ id: 's3', issues: ['conflicting-model-label', 'missing-protocol-anchor'] }],
    proposals: [{ id: 's3', original: section[2].text, proposed: 'Model Cobalt under Tile-B scored 42% [R2] [R3].' }],
    changedSentenceIds: ['s3'],
  });
  assert.equal(section[2].text, 'Model Amber scored 42% [R2] [R3].');
  assert.deepEqual(checkEvaluationSection([{ id: 'x', runId: 'b', text: 'See Tile-B. Model Cobalt scored 42%.' }], runs), {
    findings: [{ id: 'x', issues: ['unparsed-score-sentence'] }], proposals: [], changedSentenceIds: [],
  });
});

test('registered questions do not borrow support from another answer', () => {
  const questions = [{ id: 'q1', text: 'How many tiles?' }, { id: 'q2', text: 'Was the tray easy to carry?' }, { id: 'q3', text: 'Did the tray stack?' }];
  const answers = [
    { id: 'a1', questionId: 'q1', text: 'Eight.', locator: 'draft line 2', support: { answerId: 'a1', questionId: 'q1', judgment: 'supports', locator: 'ledger row 1' } },
    { id: 'a2', questionId: 'q2', text: 'It was easy to carry.', locator: 'draft line 3', support: { answerId: 'a9', questionId: 'q9', judgment: 'supports', locator: 'ledger row 2' } },
    { id: 'a9', questionId: 'q9', text: 'It was blue.', locator: 'draft line 5', support: { answerId: 'a9', questionId: 'q9', judgment: 'supports', locator: 'ledger row 2' } },
  ];
  assert.deepEqual(checkQuestionCoverage(questions, answers), [
    { id: 'q1', status: 'supported', answerIds: ['a1'], supportingAnswerIds: ['a1'] },
    { id: 'q2', status: 'addressed-without-support', answerIds: ['a2'], supportingAnswerIds: [] },
    { id: 'q3', status: 'omitted', answerIds: [], supportingAnswerIds: [] },
  ]);
});

test('trace pointed displays and keep backlink, formula, unmapped output and stale rerun distinct', () => {
  const source = 'const tiles = trays * perTray;\nconst unused = spare + extra;';
  const revision = 'count-v2';
  const results = [
    { id: 'tiles', revision, line: 1, sourceText: 'const tiles = trays * perTray;', inputs: ['trays', 'perTray'], value: '8.24', primary: true },
    { id: 'unused', revision, line: 2, sourceText: 'const unused = spare + extra;', inputs: ['spare', 'extra'], value: '2', primary: true },
  ];
  const { traces, findings, rerunIndependence } = traceValues({ revision, source, results,
    displays: [
      { id: 'prose', locator: 'p1 sentence 1', resultId: 'tiles', value: '8.2', decimals: 1, pdfAnchor: 'prose-anchor' },
      { id: 'table', locator: 'p2 table 1 r2c2', resultId: 'tiles', value: '8.24', pdfAnchor: 'missing-anchor' },
    ], pdfAnchors: ['prose-anchor'], equations: [{ id: 'formula', line: 1, expression: 'trays + perTray' }],
    rerun: { id: 'rerun', revision: 'count-v1', sourceSha256: sha256(source), resultsSha256: rawDigest(results), resultId: 'tiles', value: '8.24', tolerance: '0' },
  });
  assert.deepEqual(traces, ['prose', 'table'].map((id, i) => ({ id, locator: ['p1 sentence 1', 'p2 table 1 r2c2'][i],
    resultId: 'tiles', revision, line: 1, sourceText: results[0].sourceText, inputs: ['trays', 'perTray'] })));
  assert.deepEqual(findings, [
    { id: 'table', code: 'broken-backlink' }, { id: 'unused', code: 'unmapped-primary-output' },
    { id: 'formula', code: 'formula-not-in-pinned-line' }, { id: 'rerun', code: 'stale-rerun' },
  ]);
  assert.equal(rerunIndependence, 'unverified');
});

const draft = '# Tray review\nTray: Tiles = 8.\n[Literature] Other trays fit this shelf.\nCaption: Tray: Boxes = 2.';
const supplement = 'Toy supplement v1';
const raw = [
  { id: 'r1', kind: 'measured-result', scope: 'Tray', metric: 'Tiles', value: '8' },
  { id: 'r2', kind: 'source-passage', text: 'The tray is blue.' },
  { id: 'r3', kind: 'plan', text: 'Try stacking two trays.' },
];
function withReviews(draft, specs) {
  const { binding, claims } = coverageReceipt({ draft, raw, supplement });
  return { binding, verdicts: specs.map(([position, judgment, row]) => ({ claimId: claims[position].id, draftSha256: binding.draftSha256,
    judgment, rawBindings: [{ id: row.id, sha256: rawDigest(row) }] })) };
}

test('coverage receipt reports joinable omissions, keeps contextual judgments distinct and detects draft or supplement changes', () => {
  const receipt = withReviews(draft, [[0, 'supports', raw[0]], [1, 'uncertain', raw[1]]]);
  const output = coverageReceipt({ draft, raw, supplement, receipt });
  assert.equal(output.status, 'not-ready');
  assert.deepEqual(output.claims.map(row => row.status), ['recorded-support', 'review-open', 'missing-verdict']);
  assert.deepEqual(output.gaps, output.gapJsonl.split('\n').map(line => JSON.parse(line)));
  assert.ok(output.gaps.every(row => output.report.includes(row.id)));
  assert.match(output.report, /Caption: Tray: Boxes = 2\./);
  const changedSupplement = coverageReceipt({ draft, raw, supplement: 'Toy supplement v2', receipt });
  assert.deepEqual(changedSupplement.staleInputs, ['supplementSha256']);
  assert.deepEqual(changedSupplement.claims.map(row => row.status), ['stale', 'stale', 'missing-verdict']);
  const changedDraft = coverageReceipt({ draft: draft.replace(' = 8.', ' = 9.'), raw, supplement, receipt });
  assert.deepEqual(changedDraft.staleInputs, ['draftSha256']);
  assert.equal(changedDraft.status, 'not-ready');
  assert.deepEqual(changedDraft.orphanedVerdictIds, [output.claims[0].id]);
  const numericOnly = 'Tray: Tiles = 8.';
  const complete = coverageReceipt({ draft: numericOnly, raw, supplement, receipt: withReviews(numericOnly, [[0, 'supports', raw[0]]]) });
  assert.equal(complete.status, 'coverage-recorded');
  assert.equal(complete.independence, 'unverified');
});

test('coverage locates typed and ambiguous candidates and rejects a stale all-support receipt with a missing caption', () => {
  const fullDraft = `${draft}\n[Proposal] Try stacking.\nSome fit maybe.`;
  const receipt = withReviews(fullDraft, [[0, 'supports', raw[0]], [1, 'supports', raw[1]], [3, 'supports', raw[2]], [4, 'supports', raw[1]]]);
  const base = coverageReceipt({ draft: fullDraft, raw, supplement, receipt });
  assert.deepEqual(base.binding, coverageBinding(fullDraft, raw, supplement));
  assert.deepEqual(base.claims.map(({ kind, locator, status }) => [kind, locator, status]), [
    ['numeric', 'line 2', 'recorded-support'], ['literature', 'line 3', 'recorded-support'], ['numeric', 'line 4', 'missing-verdict'],
    ['proposal', 'line 5', 'recorded-support'], ['ambiguous', 'line 6', 'needs-interpretation'],
  ]);
  const changed = coverageReceipt({ draft: fullDraft, raw: [{ ...raw[0], value: '9' }, ...raw.slice(1)], supplement, receipt });
  assert.deepEqual(changed.staleInputs, ['resultsSha256']);
  assert.equal(changed.status, 'not-ready');
  assert.equal(changed.independence, 'unverified');
  assert.deepEqual(changed.claims.map(row => row.status), ['stale', 'stale', 'missing-verdict', 'stale', 'stale']);
  assert.equal(changed.gaps[2].id, base.claims[2].id);
});

test('derivatives keep a faithful locale or stylistic edit and block unsupported semantic changes', () => {
  const result = { resultId: 'sort', revision: 'source-v1', population: 'small tiles',
    limitation: 'under dry conditions', uncertainty: 'might vary', quotation: 'check the tray', count: 8, denominator: 10,
    relation: 'association', certainty: 'tentative', display: { amount: '1.50', unit: 's' },
    text: 'For small tiles under dry conditions, 8 of 10 showed an association at 1.50 s. Results might vary; “check the tray”.' };
  const observed = { population: result.population, quotation: result.quotation, count: 8, denominator: 10,
    display: { amount: '1500', unit: 'ms' }, relation: 'association', certainty: 'tentative' };
  const first = { id: 'locale', brief: 'local summary', resultId: 'sort', revision: 'draft-v1', observed,
    text: 'Under dry conditions, 8 of 10 small tiles were associated at 1 500 ms. This might vary; “check the tray”.' };
  const second = { ...first, id: 'population', text: 'Under dry conditions, 8 of 10 large tiles were caused to change at 1500 ms. This might vary; “check the stack”.',
    observed: { ...observed, population: 'large tiles', quotation: 'check the stack', relation: 'causation' } };
  const third = { ...first, id: 'guarantee', text: 'For small tiles, 8 of 10 are guaranteed to change after 1.50 ms. “check the tray”.',
    observed: { ...observed, relation: 'causation', certainty: 'certain', display: { amount: '1.50', unit: 'ms' } } };
  result.locator = `p1:[0,${result.text.length})`;
  for (const row of [first, second, third]) row.locator = `${row.id}:[0,${row.text.length})`;
  const report = checkDerivativeWorklist({ kind: 'derivative-fidelity-worklist', schemaVersion: 1, results: [result], drafts: [first, second, third] });
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.findings.map(row => [row.draftId, row.status, row.issues, row.locator, row.source.locator]), [
    ['locale', 'declared-fields-match', [], first.locator, result.locator],
    ['population', 'blocked', ['population', 'quotation', 'stronger-causality'], second.locator, result.locator],
    ['guarantee', 'blocked', ['display-value', 'uncertainty', 'limitation', 'stronger-causality', 'overstated-certainty'], third.locator, result.locator],
  ]);
});

test('withdrawal keeps the original annual mechanism claim and explicit counterevidence', () => {
  const scope = { year: 2040, metric: 'matched tiles', scope: 'tray pilot' };
  const claim = { ...scope, id: 'c1', text: 'Because of the tray design, 40 tiles matched during the year.', period: 'annual', count: 40,
    revision: 'draft-v1', locator: 'p1 sentence 4' };
  const quarters = [10, 7, 8, 5].map((count, i) => ({ ...scope, count, quarter: i + 1, locator: `quarter ledger row ${i + 1}` }));
  const contrary = { ...scope, period: 'annual', count: 30, revision: 'file-v2', locator: 'fictional filing p3 table 2' };
  const record = recordWithdrawal({ claim, quarters, contrary });
  assert.equal(record.status, 'withdrawn');
  assert.deepEqual(record.claim, claim);
  assert.deepEqual(record.contrary, contrary);
  assert.deepEqual(record.conversion, { rule: 'sum-four-observed-quarters', quarters, annualCount: 30 });
  assert.equal(recordWithdrawal({ claim, quarters, contrary: { ...contrary, count: 31 } }).status, 'needs-review');
  assert.throws(() => recordWithdrawal({ claim, quarters: quarters.slice(0, 1), contrary }), /four distinct aligned quarters/);
});
