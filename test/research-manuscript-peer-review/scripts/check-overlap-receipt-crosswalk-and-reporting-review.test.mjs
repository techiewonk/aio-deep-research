import assert from 'node:assert/strict';
import test from 'node:test';
import { at, reviewOverlap, integratedReceipt, reviewCrosswalk, auditReporting, reportingPin } from '../../../skills/research-manuscript-peer-review/scripts/check-overlap-receipt-crosswalk-and-reporting-review.mjs';

// All fixtures in this bundle are original fictional reviews of library signage.
const makeRecords = rows => Object.fromEntries(Object.entries(rows).map(([key, lines]) => [key, lines.join('\n') + '\n']));
const overlapRecords = makeRecords({
  draft: [
    'We tabulated counts by shelf and rounded percentages to whole numbers.',
    'Wider labels shifted browsing from title to color rather than improving recall.',
    '"A shelf sign can double as a breadcrumb." (Fictional Note A, line 3)',
    'Readers sorted the cards by stripe width first.',
    'The logs suggest visitors noticed endcaps before index cards.',
    'The aisle labels were printed on matte stock.',
    'The card-sorting sentence repeats Fictional Note A, line 4; permission is not assessed here.',
  ],
  'note-a': [
    'We tabulated counts by shelf and rounded percentages to whole numbers.',
    'Rather than improving recall, wider labels shifted browsing from title to color.',
    'A shelf sign can double as a breadcrumb.',
    'Readers sorted the cards by stripe width first.',
    'Visitors likely noticed endcaps before index cards, according to the logs.',
    'The aisle labels were printed on matte stock.',
  ],
});
const overlapInput = {
  records: overlapRecords, draft: 'draft', corpusPins: { 'note-a': at(overlapRecords, 'note-a', 1).sha256 },
  matches: [
    ['method', 1, 'boilerplate', 'Routine tallying procedure, not a source-specific interpretation.'],
    ['interpretation', 2, 'uncited-paraphrase', 'Reordered clauses preserve the source interpretation without attribution.'],
    ['quote', 3, 'attributed-quotation', 'Quotation marks and the in-line source credit distinguish the quoted sentence.', 3],
    ['reuse', 4, 'disclosed-reuse', 'The draft identifies the prior wording separately; this does not establish permission.', 7],
    ['endcaps', 5, 'unresolved-attribution', 'The supplied credit does not identify the source for the endcap claim.'],
    ['stock', 6, 'unknown-permission', 'The supplied material does not include the reuse terms for this production description.'],
  ].map(([id, line, kind, rationale, contextLine]) => ({ id, manuscript: at(overlapRecords, 'draft', line),
    source: at(overlapRecords, 'note-a', line), kind, rationale,
    ...(contextLine ? { context: at(overlapRecords, 'draft', contextLine) } : {}) })),
};
const compare = (...ids) => reviewOverlap({ ...overlapInput, matches: ids.map(id => overlapInput.matches.find(row => row.id === id)) });

test('F1 original: equally similar stock method and uncited interpretation diverge without a misconduct verdict', () => {
  const [method, interpretation] = compare('method', 'interpretation');
  assert.equal(method.similarity, 1);
  assert.equal(interpretation.similarity, method.similarity);
  assert.equal(method.disposition, 'dismissed-boilerplate');
  assert.match(method.rationale, /Routine tallying/);
  assert.equal(interpretation.disposition, 'open-attribution');
  assert.match(interpretation.rationale, /source interpretation without attribution/);
  assert.ok([method, interpretation].every(row => !('verdict' in row)));
});

test('F1 original: boilerplate, credited quotation, disclosed reuse and unresolved credit remain separate', () => {
  const rows = compare('method', 'quote', 'reuse', 'endcaps');
  assert.deepEqual(rows.map(row => row.disposition), ['dismissed-boilerplate', 'dismissed-attributed', 'recorded-disclosure', 'open-attribution']);
  assert.deepEqual(rows.map(row => row.manuscript.line), [1, 3, 4, 5]);
  assert.equal(rows[2].context.quote, overlapRecords.draft.split('\n')[6]);
  assert.match(rows[2].rationale, /does not establish permission/);
  assert.match(rows[3].rationale, /endcap claim/);
});

test('F1 original: authorized comparison records dismissed quotation, open patchwriting and unknown permission', () => {
  const rows = compare('quote', 'interpretation', 'stock');
  assert.deepEqual(rows.map(row => row.disposition), ['dismissed-attributed', 'open-attribution', 'permission-unknown']);
  assert.deepEqual(rows.map(row => row.source.line), [3, 2, 6]);
  assert.ok(rows.every(row => row.source.sha256 === overlapInput.corpusPins['note-a']));
  assert.throws(() => reviewOverlap({ ...overlapInput, corpusPins: {} }), /outside supplied corpus/);
  assert.throws(() => reviewOverlap({ ...overlapInput, corpusPins: { 'note-a': 'old' } }), /outside supplied corpus/);
});

test('F1 consolidated: four dispositions retain exact pairs and distinct reasoning', () => {
  const rows = compare('quote', 'method', 'interpretation', 'stock');
  assert.equal(new Set(rows.map(row => row.disposition)).size, 4);
  assert.equal(new Set(rows.map(row => row.rationale)).size, 4);
  for (const row of rows) {
    assert.deepEqual(row.manuscript, at(overlapRecords, 'draft', row.manuscript.line));
    assert.deepEqual(row.source, at(overlapRecords, 'note-a', row.source.line));
  }
  const [match] = overlapInput.matches;
  assert.throws(() => reviewOverlap({ ...overlapInput,
    matches: [{ ...match, source: { ...match.source, line: 6 } }] }), /incorrect evidence/);
});

const receiptRecords = makeRecords({ draft: [
  'Shelf labels were rotated on weekday mornings only.',
  'The fictional signage handbook uses blue for fiction.',
  'The handbook calls the outside aisle the ring.',
], handbook: ['Use blue labels for fiction.', 'Outside aisle: ring.'] });
const receiptInput = { records: receiptRecords, draft: 'draft', expected: ['color', 'aisle'],
  methods: [{ id: 'timing', evidence: at(receiptRecords, 'draft', 1), status: 'disputed',
    finding: 'The label comparison confounds label design with day and time.',
    dissent: 'The recorded question may be limited to weekday mornings.' }],
  citations: ['color', 'aisle'].map((id, i) => ({ id, claim: at(receiptRecords, 'draft', i + 2),
    support: at(receiptRecords, 'handbook', i + 1), status: 'complete' })),
};

test('F1 original: integrated receipt exposes disputed methods beside two complete citation rows', () => {
  const receipt = integratedReceipt(receiptInput);
  assert.deepEqual(receipt.citationReview.rows, receiptInput.citations);
  assert.equal(receipt.citationReview.status, 'complete');
  assert.deepEqual(receipt.methods, receiptInput.methods);
  assert.equal(receipt.closure[0].adjudication, 'missing');
  assert.equal(receipt.closure[0].findingId, 'timing');
});

test('F1 consolidated: complete citation inventory cannot clear a disputed methods finding', () => {
  const receipt = integratedReceipt(receiptInput);
  assert.equal(receipt.status, 'incomplete');
  assert.deepEqual(receipt.blockers, ['methods-adjudication-missing']);
  assert.deepEqual(receipt.citationReview.pending, []);
  assert.deepEqual(receipt.closure[0].evidence, at(receiptRecords, 'draft', 1));
  assert.match(receipt.closure[0].required, /finding and draft revision.*both positions.*evidence.*disposition/);
  const missing = integratedReceipt({ ...receiptInput, citations: receiptInput.citations.slice(0, 1) });
  assert.deepEqual(missing.blockers, ['citation-coverage-incomplete', 'methods-adjudication-missing']);
  assert.deepEqual(missing.citationReview.pending, ['aisle']);
});

const genreRecords = makeRecords({
  observation: [
    'Yellow signs caused more visitors to find the exit.',
    'We observed the existing yellow signs on weekdays and the existing gray signs on weekends.',
    'Abstract — Visitors who found the exit: 18.',
    'Table 1 — Visitors who found the exit: 12.',
  ],
  plan: ['The question is whether shelf icons affect wayfinding.', 'We plan to log the success counts by lane.'],
  completed: ['We compared two icon sets on the model shelves.', 'We logged each reader’s first choice.',
    'A drawing assigned icon sets to display lanes.', 'Results: 21 readers chose the nearest lane.'],
  theory: ['The path-order lemma implies that yellow signs cause faster real-world exits.',
    'The lemma assumes every reader recognizes the same set of symbols.'],
});
const genreInput = (draft, kind, lines) => ({ records: genreRecords, draft, kind,
  assessments: Object.entries(lines).map(([id, line]) => ({ id, evidence: at(genreRecords, draft, line) })) });

test('F2 original: observational design routes causal wording and discrepant counts without scoring randomization', () => {
  const ref = line => at(genreRecords, 'observation', line);
  const input = { ...genreInput('observation', 'observational', { 'claim-scope': 1, 'empirical-methods': 2, 'observed-results': 3 }),
    causalConcern: { evidence: ref(1), reason: 'Weekday versus weekend observation does not isolate sign color.' },
    countPair: { abstract: ref(3), table: ref(4) } };
  const result = reviewCrosswalk(input);
  const randomization = result.criteria.find(row => row.id === 'randomization');
  assert.equal(randomization.status, 'inapplicable');
  assert.match(randomization.reason, /does not report such a design/);
  assert.deepEqual(result.actions.map(row => [row.id, row.owner, row.rank, row.evidence]), [
    ['unsupported-causal-claim', 'methods-review', 1, [ref(1)]],
    ['abstract-table-count-mismatch', 'reporting-review', 2, [ref(3), ref(4)]],
  ]);
  assert.match(result.actions[1].reason, /18.*12/);
  assert.equal(result.recommendation, 'revise-before-further-review');
  assert.deepEqual(result.recommendationConstraints, ['unsupported-causal-claim', 'abstract-table-count-mismatch']);
  assert.equal(result.readiness, 'withheld');
  const equalRecords = { ...genreRecords, observation: genreRecords.observation.replace('exit: 12.', 'exit: 18.') };
  const fresh = evidence => at(equalRecords, 'observation', evidence.line);
  const equal = reviewCrosswalk({ ...input, records: equalRecords,
    assessments: input.assessments.map(row => ({ ...row, evidence: fresh(row.evidence) })),
    causalConcern: { ...input.causalConcern, evidence: fresh(ref(1)) },
    countPair: { abstract: fresh(ref(3)), table: fresh(ref(4)) } });
  assert.deepEqual(equal.recommendationConstraints, ['unsupported-causal-claim']);
});

test('F2 original: preregistration and completed study share fixed criteria with evidence on all assessed items', () => {
  const plan = reviewCrosswalk(genreInput('plan', 'preregistration', { 'claim-scope': 1, 'empirical-methods': 2 }));
  const done = reviewCrosswalk(genreInput('completed', 'completed-randomized',
    { 'claim-scope': 1, 'empirical-methods': 2, randomization: 3, 'observed-results': 4 }));
  assert.equal(plan.version, done.version);
  assert.deepEqual(plan.criteria.map(row => row.id), done.criteria.map(row => row.id));
  assert.equal(plan.criteria.find(row => row.id === 'observed-results').status, 'inapplicable');
  assert.equal(done.criteria.find(row => row.id === 'observed-results').status, 'assessed');
  assert.deepEqual(plan.criteria.filter(row => row.status === 'assessed').map(row => row.evidence),
    [1, 2].map(line => at(genreRecords, 'plan', line)));
  assert.deepEqual(done.criteria.map(row => row.evidence), [1, 2, 3, 4].map(line => at(genreRecords, 'completed', line)));
});

test('F2 consolidated crosswalk: empirical-only rows are inapplicable and an open critical issue withholds readiness', () => {
  const input = genreInput('theory', 'theoretical', { 'claim-scope': 1 });
  const evidence = at(genreRecords, 'theory', 1);
  const result = reviewCrosswalk({ ...input, causalConcern: { evidence,
    reason: 'A lemma about path order does not identify a causal effect on real visitors.' } });
  assert.deepEqual(result.criteria.filter(row => row.status === 'inapplicable').map(row => row.id),
    ['empirical-methods', 'randomization', 'observed-results']);
  assert.ok(result.criteria.slice(1).every(row => row.reason && !('evidence' in row)));
  assert.equal(result.actions[0].severity, 'critical');
  assert.equal(result.actions[0].status, 'open');
  assert.deepEqual(result.actions[0].evidence, [evidence]);
  assert.equal(result.readiness, 'withheld');
  assert.throws(() => reviewCrosswalk(genreInput('theory', 'theoretical', { 'claim-scope': 1, randomization: 2 })), /inapplicable/);
});

const reportingRecords = makeRecords({
  conjoint: [
    'Task: readers picked a preferred pair of shelf labels with contrasting icon and stripe attributes.',
    'Methods — Assignment: all four variants were displayed; this is the entire assignment section.',
    'Methods — Recruitment: regulars were invited (invitation channel unspecified).',
    'Results: 11 of 16 readers picked the striped label.',
    'Scope: library signage preferences only; no clinical participants.',
  ],
  tally: [
    'Task: choose an aisle label from two mock shelf displays.',
    'Methods — Allocation: readers reportedly drew a card, but the draft does not say whether cards assigned displays.',
    'Methods — Recruitment: every visitor at the mock library workbench was invited.',
    'Results — Complete tally: 7 readers picked the round label.',
  ],
});
const reportingInput = (draft, rows) => ({ records: reportingRecords, draft, checklist: reportingPin,
  assessments: rows.map(([id, status, severity, line, reason]) => ({ id, status, severity, reason,
    ...(line ? { evidence: at(reportingRecords, draft, line) } : {}) })) });
const conjoint = reportingInput('conjoint', [
  ['task-description', 'present', 'none', 1, 'The task identifies the attributes and comparison.'],
  ['assignment', 'absent', 'major', 2, 'The assigned display procedure is not reported in the full assignment section.'],
  ['recruitment', 'ambiguous', 'minor', 3, 'The invitation channel for regulars is unclear.'],
  ['denominator', 'present', 'none', 4, 'The count identifies 16 readers as its denominator.'],
  ['clinical-flow', 'inapplicable', 'none', 5, 'The stated scope has no clinical participants.'],
]);
const tally = reportingInput('tally', [
  ['task-description', 'present', 'none', 1, 'The choice task is explicit.'],
  ['assignment', 'ambiguous', 'major', 2, 'Whether the draw determined which display was seen is unclear.'],
  ['recruitment', 'present', 'none', 3, 'The invitation population and location are explicit.'],
  ['denominator', 'absent', 'major', 4, 'The complete tally gives no eligible-reader total.'],
  ['clinical-flow', 'inapplicable', 'none', null, 'The mock signage task is not a clinical study.'],
]);

test('F2 original: conjoint checklist locates missing assignment, ambiguous recruitment and inapplicable clinical flow', () => {
  const result = auditReporting(conjoint);
  assert.equal(result.checklist.revision, 'fictional-library-reporting/1');
  const rows = result.items.filter(row => ['assignment', 'recruitment', 'clinical-flow'].includes(row.id));
  assert.deepEqual(rows.map(row => [row.id, row.status, row.severity, row.evidence]), [
    ['assignment', 'absent', 'major', at(reportingRecords, 'conjoint', 2)],
    ['recruitment', 'ambiguous', 'minor', at(reportingRecords, 'conjoint', 3)],
    ['clinical-flow', 'inapplicable', 'none', at(reportingRecords, 'conjoint', 5)],
  ]);
});

test('F2 original: tally checklist retains task, absent denominator, ambiguous allocation and nonclinical reason', () => {
  const result = auditReporting(tally);
  const byId = Object.fromEntries(result.items.map(row => [row.id, row]));
  assert.deepEqual(result.checklist, reportingPin);
  for (const [id, status, line] of [['task-description', 'present', 1], ['denominator', 'absent', 4], ['assignment', 'ambiguous', 2]]) {
    assert.equal(byId[id].status, status);
    assert.deepEqual(byId[id].evidence, at(reportingRecords, 'tally', line));
  }
  assert.equal(byId['clinical-flow'].status, 'inapplicable');
  assert.match(byId['clinical-flow'].reason, /not a clinical study/);
});

test('F2 consolidated checklist: both audits preserve all four states and fail closed on stale pins or evidence', () => {
  for (const input of [conjoint, tally]) {
    const result = auditReporting(input);
    assert.match(result.checklist.sha256, /^[a-f0-9]{64}$/);
    assert.deepEqual(new Set(result.items.map(row => row.status)), new Set(['present', 'absent', 'ambiguous', 'inapplicable']));
    assert.ok(result.items.every(row => row.evidence ? row.evidence.quote === at(reportingRecords, input.draft, row.evidence.line).quote :
      row.status === 'inapplicable' && row.reason));
  }
  assert.throws(() => auditReporting({ ...tally, checklist: { ...reportingPin, sha256: 'stale' } }), /Checklist pin mismatch/);
  assert.throws(() => auditReporting({ ...tally, assessments: tally.assessments.slice(0, -1) }), /Missing checklist criterion/);
  assert.throws(() => auditReporting({ ...tally, records: { ...reportingRecords, tally: reportingRecords.tally + 'Revised record.\n' } }), /Stale/);
});
