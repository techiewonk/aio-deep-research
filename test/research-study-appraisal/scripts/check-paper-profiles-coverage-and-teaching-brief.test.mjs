import test from 'node:test';
import assert from 'node:assert/strict';
import {
  locate, paperProfile, teachingBrief, appraisalCoverage, methodGaps, judgmentRounds, economicProfile,
} from '../../../skills/research-study-appraisal/scripts/check-paper-profiles-coverage-and-teaching-brief.mjs';

// All text, judgments, and events are fictional. This fixture does not simulate evidence of real activity.
const source = {
  'desk@1': {
    abstract: ['Does a reminder change the share of completed forms at Desk A?'],
    methods: ['We compare desks assuming their completion trends would otherwise match.',
      'A submitted form is used as a proxy for a resolved request; the proxy was not validated.'],
    results: ['The Desk A difference is 10 points on 80 forms.', 'The complete-case check gives 8 points on 60 forms.',
      'Completion is 70% with reminders and 60% without.'],
    discussion: ['The authors caution that data came from a single campus.'],
  },
  'rooms@2': {
    abstract: ['How do room-booking instructions differ between offices?'],
    methods: ['Eight convenience-sampled staff described the booking process.',
      'A prior scheduling report supplied a tally without walk-in requests.',
      'A submitted form is used as a proxy for a resolved request; the proxy was not validated.'],
    results: ['Six of eight interviewees described one unclear step.', 'The reused tally reports 15 of 25 rooms booked.'],
  },
  'counter@1': {
    abstract: ['The new counter checklist appears to improve completion.'],
    methods: ['A submitted form is used as a proxy for a resolved request; the proxy was not validated.'],
  },
  'reply@1': {
    results: ['A later comparison reported no change at a different campus.'],
  },
  'budget@1': {
    table: ['Credit T4: 5 tokens under faster processing.', 'Credit T4: the same 5 tokens under time saved.',
      'All credits and costs occur at the valuation instant.'],
  },
};
const span = (revision, section, line) => ({ section, line, quote: source[revision][section][line - 1] });
const at = (revision, section, line) => locate(source, revision, span(revision, section, line));
const field = (revision, section, line, entry) => ({ revision, ...span(revision, section, line), ...entry });
const rows = profile => Object.fromEntries(profile.fields.map(row => [row.id, row]));

const deskEntries = [
  field('desk@1', 'abstract', 1, { id: 'question', kind: 'objective' }),
  field('desk@1', 'methods', 1, { id: 'reconstruction', kind: 'methods', estimand: 'difference in completion share at Desk A', assumption: 'otherwise matching trends' }),
  field('desk@1', 'results', 1, { id: 'main', kind: 'result', role: 'primary', unit: 'form', denominator: 80 }),
  field('desk@1', 'results', 2, { id: 'check', kind: 'result', role: 'robustness', unit: 'form', denominator: 60 }),
  field('desk@1', 'discussion', 1, { id: 'caveat', kind: 'limitation', attribution: 'author' }),
  field('desk@1', 'discussion', 1, { id: 'transfer', kind: 'limitation', attribution: 'reviewer', interpretation: 'Do not assume generalization; test at offices with different workflows.' }),
  { id: 'supplement-findings', section: 'supplement' },
  field('desk@1', 'results', 2, { id: 'sensitivity-conclusion', dependsOn: ['supplement'] }),
];
const rapid = paperProfile(source, 'desk@1', 'rapid', ['abstract'], deskEntries);
const deep = paperProfile(source, 'desk@1', 'deep', ['abstract', 'methods', 'results', 'discussion'], deskEntries);
const counter = paperProfile(source, 'counter@1', 'rapid', ['abstract'], [
  field('counter@1', 'abstract', 1, { id: 'claim', attribution: 'author' }),
  { id: 'methods', kind: 'methods', section: 'methods' },
]);

test('versioned rapid, deep and mixed-design paper profiles do not borrow unread fields', () => {
  assert.equal(rapid.revision, deep.revision);
  assert.deepEqual(rapid.checkedSections, ['abstract']);
  assert.equal(rapid.fullMethodsClaim, 'blocked');
  assert.deepEqual(rows(rapid).question.locator, at('desk@1', 'abstract', 1));
  assert.equal(rows(rapid).reconstruction.status, 'unknown');
  const d = rows(deep);
  assert.equal(deep.fullMethodsClaim, 'review-applicability');
  assert.deepEqual(d.reconstruction.locator, at('desk@1', 'methods', 1));
  assert.equal(d.reconstruction.estimand, 'difference in completion share at Desk A');
  assert.equal(d.reconstruction.assumption, 'otherwise matching trends');
  assert.deepEqual([d.main, d.check].map(r => [r.role, r.denominator, r.locator.line]), [['primary', 80, 1], ['robustness', 60, 2]]);
  assert.equal(d.caveat.attribution, 'author');
  assert.equal(d.transfer.attribution, 'reviewer');
  assert.deepEqual(d.transfer.locator, at('desk@1', 'discussion', 1));
  assert.deepEqual(d['supplement-findings'].unchecked, ['supplement']);
  assert.equal(d['sensitivity-conclusion'].status, 'unknown');
  assert.throws(() => paperProfile(source, 'desk@1', 'deep', ['supplement'], []), /reading scope/);
  assert.throws(() => paperProfile(source, 'rooms@2', 'deep', ['methods'], [deskEntries[1]]), /Wrong profile revision/);
  assert.throws(() => paperProfile(source, 'rooms@2', 'deep', ['methods'], [{ ...deskEntries[1], revision: 'rooms@2' }]), /Unchecked passage/);

  const mixed = rows(paperProfile(source, 'rooms@2', 'deep', ['abstract', 'methods', 'results'], [
    field('rooms@2', 'abstract', 1, { id: 'question', kind: 'objective' }),
    field('rooms@2', 'methods', 1, { id: 'interview-method', kind: 'methods' }),
    field('rooms@2', 'methods', 2, { id: 'reuse-method', kind: 'methods' }),
    field('rooms@2', 'results', 1, { id: 'interviews', kind: 'result', role: 'primary', unit: 'staff member', denominator: 8 }),
    field('rooms@2', 'results', 2, { id: 'reuse', kind: 'result', role: 'reused', unit: 'room', denominator: 25 }),
    { id: 'author-limitations', section: 'discussion' },
  ]));
  assert.deepEqual([mixed.interviews, mixed.reuse].map(r => [r.role, r.unit, r.denominator, r.locator]), [
    ['primary', 'staff member', 8, at('rooms@2', 'results', 1)],
    ['reused', 'room', 25, at('rooms@2', 'results', 2)],
  ]);
  assert.match(mixed['interview-method'].locator.quote, /convenience-sampled/);
  assert.match(mixed['reuse-method'].locator.quote, /without walk-in/);
  assert.deepEqual(mixed['author-limitations'], { id: 'author-limitations', status: 'unknown', unchecked: ['discussion'] });
});

test('coverage keeps an abstract-only claim scoped and an included study visibly unassessed', () => {
  const comparison = [counter, deep].map(p => ({ revision: p.revision, scope: p.checkedSections,
    abstractLocator: p.fields.find(r => r.locator?.section === 'abstract').locator, methods: p.fullMethodsClaim }));
  assert.equal(comparison[0].methods, 'blocked');
  assert.deepEqual(comparison[0].abstractLocator, at('counter@1', 'abstract', 1));
  assert.deepEqual(rows(counter).methods.unchecked, ['methods']); // Read next before relying on the claim.
  const ledger = appraisalCoverage(['desk@1', 'rooms@2', 'counter@1'], [
    { revision: 'desk@1', judgment: 'unclear', locator: at('desk@1', 'methods', 1) },
    { revision: 'rooms@2', judgment: 'low', locator: at('rooms@2', 'methods', 2) },
  ]);
  assert.deepEqual(ledger.map(row => row.judgment), ['unclear', 'low', 'missing-assessment']);
  assert.deepEqual(ledger[2], { revision: 'counter@1', judgment: 'missing-assessment' });
  const scoped = comparison.map(row => ({ ...row, appraisal: ledger.find(a => a.revision === row.revision).judgment,
    readNext: row.methods === 'blocked' ? 'Request the methods and results before relying on the reported claim.' : null }));
  assert.deepEqual(scoped.map(row => row.appraisal), ['missing-assessment', 'unclear']);
  assert.match(scoped[0].readNext, /Request the methods and results/);
  assert.throws(() => appraisalCoverage(['counter@1'], [{ ...ledger[0], revision: 'counter@1' }]), /Invalid appraisal row/);
});

test('shared methods gap is counted once and validation precedes cosmetic changes', () => {
  const issueKey = 'forms-as-resolution-proxy';
  const observations = [['desk', at('desk@1', 'methods', 2)], ['rooms', at('rooms@2', 'methods', 3)],
    ['counter', at('counter@1', 'methods', 1)]].map(([study, locator]) => ({ issueKey, study, locator }));
  const gaps = methodGaps([...observations, observations[0]], [
    { issueKey, kind: 'cosmetic', feasible: true, proposal: 'Rename the caption' },
    { issueKey, kind: 'validation', feasible: false, proposal: 'Check records that are not available' },
    { issueKey, kind: 'validation', feasible: true, proposal: 'Compare the proxy against adjudicated labels in a fictional training set' },
  ]);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].studyCount, 3);
  assert.deepEqual(gaps[0].evidence.flatMap(row => row.locators), observations.map(row => row.locator));
  assert.deepEqual(gaps[0].remedies.map(r => [r.kind, r.feasible]), [['validation', true], ['cosmetic', true], ['validation', false]]);
});

test('early access and later dissenting dropout are separate stop reasons', () => {
  const seals = [
    { rater: 'A', vote: 'support', sealedAt: 1 }, { rater: 'B', vote: 'support', sealedAt: 2 },
    { rater: 'C', vote: 'dissent', sealedAt: 4, reason: 'The rubric overlooks missing denominators.' },
    { rater: 'D', vote: 'abstain', sealedAt: 5, reason: 'Insufficient material to judge.' },
  ];
  const result = judgmentRounds(3, [
    { id: 'initial', seals, revealAt: 6, earlyAccess: [{ at: 3, viewer: 'C', viewed: 'A' }] },
    { id: 'recorded-retry', seals: seals.filter(s => s.rater !== 'C').map(s => ({ ...s, sealedAt: 6 + s.sealedAt })), revealAt: 12, earlyAccess: [] },
  ]);
  assert.deepEqual(result.history.map(r => r.eligibleCount), [3, 2]);
  assert.deepEqual(result.history.map(r => r.stopReasons), [['independence failure'], ['quorum failure']]);
  assert.deepEqual(result.history[0].abstentions, [seals[3]]);
  assert.deepEqual(result.history[1].absentPriorRaters, ['C']);
  assert.deepEqual(result.dissentHistory, [{ round: 'initial', ...seals[2] }]);
  assert.equal(result.disposition, 'stopped');
});

test('located economic duplication is separate from applicable-but-missing evidence', () => {
  const benefits = [1, 2].map(line => ({ reviewedBenefitKey: 'credit-T4', locator: at('budget@1', 'table', line) }));
  const discounting = { status: 'not-applicable', timing: 'same-accounting-instant', locator: at('budget@1', 'table', 3),
    reason: 'All amounts are already at the same valuation instant.' };
  assert.deepEqual(economicProfile(benefits, discounting), {
    duplicates: [{ key: 'credit-T4', locators: benefits.map(row => row.locator) }], discounting,
  });
  assert.equal(economicProfile(benefits, { status: 'missing-evidence' }).discounting.status, 'missing-evidence');
  assert.throws(() => economicProfile(benefits, { status: 'not-applicable' }), /applicability rationale/);
});

test('Chinese teaching brief keeps later evidence, reasoning and conjecture distinguishable', () => {
  const brief = teachingBrief(source, 'desk@1', [
    { kind: 'author', text: '作者提醒：数据只来自一个校园。', passage: at('desk@1', 'discussion', 1) },
    { kind: 'external', text: '后续比较在另一校园未报告变化。', passage: at('reply@1', 'results', 1) },
    { kind: 'inference', text: '两组的完成率相差十个百分点，不等同于因果效应。', passage: at('desk@1', 'results', 3) },
    { kind: 'conjecture', text: '作者也许为了降低成本才选择了这个校园。' },
  ], { treatment: 70, comparison: 60, passage: at('desk@1', 'results', 3) }, [
    { question: '提醒组与对比组的完成率有何差别？', passage: at('desk@1', 'results', 3) },
    { question: '仅使用资料完整的表单时，差值有何变化？', passage: at('desk@1', 'results', 2) },
  ], ['检查其他校园的结果是否类似。']);
  assert.equal(brief.language, 'zh');
  assert.deepEqual(brief.claims.map(row => [row.tag, row.locator?.revision]), [
    ['作者陈述', 'desk@1'], ['外部证据', 'reply@1'], ['推论', 'desk@1'], ['猜测', undefined],
  ]);
  assert.deepEqual(brief.workedExample, { tag: '推论', locator: at('desk@1', 'results', 3), equation: '70 − 60 = 10' });
  assert.deepEqual(brief.experimentMap.map(row => row.locator), [at('desk@1', 'results', 3), at('desk@1', 'results', 2)]);
  assert.deepEqual(brief.proposedChecks, [{ text: '检查其他校园的结果是否类似。', status: '未执行' }]);
  assert.throws(() => teachingBrief(source, 'desk@1', [
    { kind: 'external', text: '错误的归类。', passage: at('desk@1', 'results', 1) },
  ], {}, [], []), /Invalid attribution/);
});
