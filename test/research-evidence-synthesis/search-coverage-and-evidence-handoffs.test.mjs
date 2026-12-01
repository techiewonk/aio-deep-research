import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coverageMatrix, compareContributions, sourceRevisionImpact, reviewDecisionBrief,
  frontierGate, groundedAnswers, heterogeneityLedger, themeSurvey,
} from '../../skills/research-evidence-synthesis/scripts/check-search-coverage-and-evidence-handoffs.mjs';
import { outlinePin, sectionPin } from '../../skills/research-evidence-synthesis/scripts/check-theme-worksheet-and-interaction-snapshot.mjs';

const pin = c => c.repeat(64);
const at = (sourceId, locator, digest = 'a') => ({ sourceId, sourceSha256: pin(digest), locator });

test('coverage matrix treats only completed, eligible, empty cells as leads', () => {
  const cell = (population, endpoint, ...states) => ({ population, endpoint,
    scope: states.length ? 'eligible' : 'out-of-scope', reason: states.length ? null : 'No time task for visitors',
    plan: states.map((status, i) => ({ id: `query-${i}`, status })) });
  const record = (id, population, endpoint, fit) => ({ id, population, endpoint, fit, ...at(id, '/result') });
  const result = coverageMatrix({ populations: ['staff', 'visitors'], endpoints: ['accuracy', 'time', 'clarity'],
    cells: [cell('staff', 'accuracy', 'completed'), cell('staff', 'time', 'completed'), cell('staff', 'clarity', 'completed', 'completed'),
      cell('visitors', 'accuracy', 'unrun'), cell('visitors', 'time'), cell('visitors', 'clarity', 'failed', 'unrun')],
    studies: [record('S1', 'staff', 'accuracy', 'comparable'), record('S2', 'staff', 'accuracy', 'comparable'),
      record('S3', 'staff', 'time', 'incomparable'), record('S4', 'staff', 'time', 'incomparable')] });
  assert.deepEqual(result.rows.map(row => row.state), ['covered', 'incomparable', 'unsupported', 'unsearched', 'out-of-scope', 'incomplete']);
  assert.deepEqual(result.gapLeads.map(row => row.endpoint), ['clarity']);
  assert.equal(result.rows.flatMap(row => row.studies).length, 4);
});

test('contribution comparison preserves each field and does not rank or pool', () => {
  const contribution = (id, definition, unit, cohort, externalValidation) => ({ id, fields: Object.fromEntries(
    Object.entries({ metric: 'Accuracy', definition, unit, cohort, dataset: 'worksheet-v1', split: 'test-v1', value: 76, externalValidation })
      .map(([key, value]) => [key, { value, ...at(id, `/fields/${key}`, id === 'A' ? 'a' : 'b') }])) });
  const a = contribution('A', 'Correct answers / answered items', 'percent', 'new learners', null);
  const b = contribution('B', 'Points across all items', 'points', 'returning learners', null);
  const shared = compareContributions(a, b);
  assert.deepEqual(shared.records, [a, b]);
  assert.equal(shared.records[1].fields.definition.locator, '/fields/definition');
  assert.equal(shared.sharedSplit, true);
  assert.deepEqual(shared.reasons, ['definition', 'unit', 'cohort', 'shared-dataset-split']);
  assert.equal(shared.ranking, 'withheld');
  assert.deepEqual(shared.externalValidation.map(row => row.status), ['not-demonstrated', 'not-demonstrated']);
  const validated = structuredClone(b);
  validated.fields.dataset.value = 'workbook-v2';
  validated.fields.externalValidation.value = { dataset: 'separate-workbook', ...at('B', '/appendix/validation', 'b') };
  const uneven = compareContributions(a, validated);
  assert.equal(uneven.sharedSplit, false);
  assert.deepEqual(uneven.externalValidation.map(row => row.status), ['not-demonstrated', 'documented-in-input']);
  assert.deepEqual(uneven.reasons, ['definition', 'unit', 'cohort', 'uneven-external-validation']);
  assert.equal(uneven.pooling, 'blocked');
});

test('inventory diff reopens exact old dependencies, not untouched answers', () => {
  const record = (id, c) => ({ id, sha256: pin(c) });
  const old = { id: 'list-1', records: [record('schedule', 'a'), record('old-index', 'b'), record('notes', 'c')] };
  const next = { id: 'list-2', records: [record('schedule', 'd'), record('notes', 'c')] };
  const answers = old.records.map(dep => ({ id: `answer-${dep.id}`, exportId: old.id, dependencies: [dep] }));
  const receipt = sourceRevisionImpact(old, next, answers);
  assert.deepEqual(receipt.changes, [
    { id: 'schedule', kind: 'replaced', before: pin('a'), after: pin('d') },
    { id: 'old-index', kind: 'removed', before: pin('b'), after: null },
  ]);
  assert.deepEqual(receipt.answers.map(row => row.status), ['reopen', 'reopen', 'unchanged']);
  assert.throws(() => sourceRevisionImpact(old, next, [{ ...answers[0], dependencies: [next.records[0]] }]), /prior export/);
});

test('decision brief keeps evidence and trade-offs, and separately flags scope errors', () => {
  const passages = [
    { id: 'timing', ...at('exercise-log', '/timing'), caveat: 'One session only.' },
    { id: 'storage', ...at('room-log', '/storage', 'b'), caveat: 'Demand is unknown.' },
  ];
  const bullets = [{ option: 'Print cue cards', pointer: 'timing', tradeoff: 'Less setup, more printing.' },
    { option: 'Use shared folders', pointer: 'storage', tradeoff: 'Fewer copies, more sorting.' }];
  const brief = { request: 'Which practice material should the team prepare?', owner: 'workshop coordinator', approval: null, bullets };
  const clean = reviewDecisionBrief(brief, passages, 3);
  assert.equal(Object.keys(clean)[0], 'request');
  assert.equal(clean.owner, brief.owner);
  assert.equal(clean.approval, null);
  assert.deepEqual(clean.bullets.map(row => [row.passage.sourceId, row.tradeoff]), [['exercise-log', bullets[0].tradeoff], ['room-log', bullets[1].tradeoff]]);
  const draft = reviewDecisionBrief({ ...brief, bullets: [...bullets,
    { option: 'Alternate sessions', pointer: 'timing', tradeoff: 'Adds scheduling effort.' },
    { option: 'Add a handout', pointer: 'missing', tradeoff: 'Needs supplies.' }] }, passages, 3);
  assert.equal(draft.overCap, true);
  assert.equal(draft.bullets[3].issue, 'invalid-pointer');
  assert.equal(draft.bullets[0].passage.caveat, 'One session only.');
});

test('a pending implementation channel holds the ecosystem-wide conclusion', () => {
  const channels = [
    { id: 'survey', status: 'checked', ...at('puzzle-index', '/survey') },
    { id: 'deep-reading', status: 'checked', ...at('puzzle-note', '/findings') },
    { id: 'implementation', status: 'pending', revision: 'toy-commit-1', ...at('puzzle-calendar', '/inventory') },
  ];
  const receipt = frontierGate('How are puzzle sessions scheduled?', channels);
  assert.deepEqual(receipt.blockers, ['implementation']);
  assert.equal(receipt.ecosystemSynthesis, 'held');
  assert.equal(receipt.channels[2].revision, 'toy-commit-1');
});

test('cited question handoff retains opposed passages and does not invent missing answers', () => {
  const passages = [
    { id: 'r', questionId: 'difference', role: 'support', excerpt: 'The group finished sooner with the guide.', ...at('folding', '/Results/2') },
    { id: 'd', questionId: 'difference', role: 'contrary', excerpt: 'The same group finished later with the guide.', ...at('folding', '/Discussion/1') },
    { id: 'm', questionId: 'method', role: 'method', excerpt: 'Time was recorded in minutes.', ...at('folding', '/Methods/3') },
  ];
  const questions = [
    { id: 'difference', passageIds: ['r', 'd'], missing: ['Unprovided timing report'] },
    { id: 'method', passageIds: ['m'], missing: [] },
    { id: 'subgroup', passageIds: [], missing: ['Unreported beginners subgroup', 'Unavailable supplement'] },
  ];
  const [conflict, method, unresolved] = groundedAnswers(questions, passages);
  assert.equal(conflict.status, 'bounded-conflict');
  assert.deepEqual(conflict.citations.map(row => row.locator), ['/Results/2', '/Discussion/1']);
  assert.deepEqual(conflict.unresolved, questions[0].missing);
  assert.equal(method.answer, passages[2].excerpt);
  assert.equal(method.citations[0].locator, '/Methods/3');
  assert.equal(unresolved.status, 'unresolved');
  assert.deepEqual(unresolved.unresolved, questions[2].missing);
  assert.deepEqual(unresolved.citations, []);
});

test('heterogeneity diagnostics retain outliers and confounding without regression', () => {
  const row = (id, effect, design, moderator) => ({ id, effect, design, moderator, ...at(id, '/effect') });
  const studies = [row('S1', 1, 'paired', 'printed'), row('S2', 2, 'paired', 'printed'),
    row('S3', 1, 'unpaired', 'spoken'), row('S4', 9, 'unpaired', 'spoken')];
  const receipt = heterogeneityLedger(studies, { center: 1, outlierDistance: 5, minimumStudies: 8 });
  assert.deepEqual(receipt.outliers, [studies[3]]);
  assert.deepEqual(receipt.moderator, { confounded: true, records: studies });
  assert.deepEqual(receipt.reasons, ['sparse', 'design-confounded-moderator']);
  assert.equal(receipt.metaRegression, 'not-justified');
});

test('theme worksheet reuses cap semantics and traces taxonomy and the follow-up', () => {
  const outline = [{ id: 'timing', title: 'Timing' }, { id: 'storage', title: 'Storage' }];
  const digest = outlinePin(outline);
  const passage = (id, workId, stance, excerpt) => ({ id, workId, stance, excerpt, sourceSha256: pin('a'), locator: `/report/${id}` });
  const passages = [passage('p1', 'A', 'supporting', 'Less time in the first workshop.'),
    passage('p2', 'B', 'contrary', 'More time in the second workshop.'),
    passage('p3', 'C', 'supporting', 'Stored in a labeled tray.')];
  const q = (id, sectionId, query, terminal, count, failure = null) => ({ id, sectionId, source: id, query, terminal, count, failure });
  const input = { outline, outlineSha256: digest, passages, cap: 3,
    sections: [{ id: 'timing', passageIds: ['p1', 'p2'], minimumWorks: 2, approval: sectionPin(digest, 'timing', passages.slice(0, 2)), followUpId: null },
      { id: 'storage', passageIds: ['p3'], minimumWorks: 2, approval: null, followUpId: 'follow' }],
    searches: [q('catalog', 'timing', 'Guide timing', true, 2), q('index', 'storage', 'Video storage', true, 0),
      q('archive', 'storage', 'Storage records', false, null, 'Issue unreadable'), q('follow', 'storage', 'Card reuse', false, null)],
    chain: { seedId: 'A', edges: [{ citing: 'A', cited: 'R', locator: '/references/1' }, { citing: 'B', cited: 'R', locator: '/references/4' }] },
    comparison: { sectionId: 'timing', supportingId: 'p1', contraryId: 'p2' },
  };
  const anchors = [{ sectionId: 'timing', passageId: 'p1', reason: 'Introduces session duration as the measure.' },
    { sectionId: 'timing', passageId: 'p2', reason: 'Separates results by workshop.' }];
  const report = themeSurvey(input, anchors);
  assert.equal(report.atCap, true);
  assert.equal(report.sections[1].coverage, 'thin');
  assert.equal(report.packetStatus, 'held');
  assert.deepEqual(report.searches.slice(1).map(row => [row.status, row.count, row.unavailable]), [
    ['empty', 0, false], ['failed', null, true], ['unrun', null, false],
  ]);
  assert.deepEqual(report.searches[3].trigger, { kind: 'thin-theme', sectionId: 'storage' });
  assert.equal(report.gapScope, 'searched-coverage-only');
  assert.deepEqual(report.anchors.map(row => [row.passage.locator, row.reason]), anchors.map(row => [`/report/${row.passageId}`, row.reason]));
  assert.deepEqual([report.comparison.supporting.locator, report.comparison.contrary.locator], ['/report/p1', '/report/p2']);
});
