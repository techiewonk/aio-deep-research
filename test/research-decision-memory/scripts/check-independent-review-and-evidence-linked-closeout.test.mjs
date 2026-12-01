import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as check from '../../../skills/research-decision-memory/scripts/check-independent-review-and-evidence-linked-closeout.mjs';

const first = 'F-24c48c386282f557';
const dissent = [{ reviewId: 'review-b', text: 'Count a second shelf before changing the rule.' }];
function reviewInput(exposed = false) {
  return {
    comparisonOpenedAt: 30,
    reviews: [
      { id: 'review-a', version: 1, submittedAt: 10, sawOtherReview: false, text: 'Keep the rule.' },
      { id: 'review-b', version: 1, submittedAt: exposed ? 40 : 20, sawOtherReview: exposed, text: 'Revisit the rule.' },
    ],
    amendments: [{ id: 'review-b', version: 2, submittedAt: 50, text: 'Revisit after a second count.' }],
    dissent,
  };
}

test(`${first} 84b3cdfc original: exposed frozen view is non-independent and dissent stays pending`, () => {
  const input = reviewInput(true);
  const result = check.reviewPacket(input);
  assert.deepEqual(result.frozenReviews, input.reviews.map((row, index) => ({
    ...row, label: index === 0 ? 'independent' : 'non-independent',
  })));
  assert.deepEqual(result.dissent, dissent);
  assert.equal(result.disposition, 'pending-authority');
  input.reviews[1].submittedAt = 20;
  assert.equal(check.reviewPacket(input).frozenReviews[1].label, 'non-independent');
});

test(`${first} 97c52b58 original: independent views and late revision preserve versions and dissent`, () => {
  const input = reviewInput();
  const result = check.reviewPacket(input);
  input.reviews[1].text = 'Overwrite attempt';
  assert.deepEqual(result.frozenReviews, reviewInput().reviews.map(row => ({ ...row, label: 'independent' })));
  assert.deepEqual(result.amendments, [{ ...reviewInput().amendments[0], label: 'post-discussion' }]);
  assert.deepEqual(result.dissent, dissent);
  assert.equal(result.disposition, 'pending-authority');
});

function assertReviewConsolidated(exposed) {
  const input = reviewInput(exposed);
  const result = check.reviewPacket(input);
  assert.deepEqual(result.frozenReviews, input.reviews.map((row, index) => ({
    ...row, label: index === 1 && exposed ? 'non-independent' : 'independent',
  })));
  assert.deepEqual(result.amendments, [{ ...input.amendments[0], label: 'post-discussion' }]);
  assert.deepEqual(result.dissent, input.dissent);
  assert.equal(result.disposition, 'pending-authority');
}
test(`${first} 84b3cdfc consolidated: retain two frozen views and a separately labelled amendment`, () => assertReviewConsolidated(true));
test(`${first} 97c52b58 consolidated: retain independent versions and a separately labelled amendment`, () => assertReviewConsolidated(false));

const recordedCheck = { criterion: 'check@2', verified: true, passed: true, evidence: 'shelf-count@2#run-1' };
const verifiedAction = { id: 'count', criterion: 'check@2', status: 'done', check: recordedCheck };
const followUp = { id: 'repeat', criterion: 'check@2', status: 'done', owner: 'reader-c', dueDate: '2030-04-12' };
const closeoutInput = { actions: [verifiedAction, followUp], dissent };
const closedCount = [{ id: 'count', criterion: 'check@2', evidence: 'shelf-count@2#run-1' }];
const carriedRepeat = [{ id: 'repeat', owner: 'reader-c', dueDate: '2030-04-12' }];

test(`${first} 10a7388c original: a done marker without a check carries into the next review`, () => {
  const result = check.closeout(closeoutInput);
  assert.deepEqual(result.closed, closedCount);
  assert.deepEqual(result.carryForward, carriedRepeat);
});

function assertCloseoutConsolidated(input = closeoutInput, closed = closedCount) {
  assert.deepEqual(check.closeout(input), { closed, carryForward: carriedRepeat, dissent });
}
test(`${first} 10a7388c consolidated: only a verified current check closes and dissent survives`, () => {
  for (const invalid of [undefined, { ...recordedCheck, verified: false }, { ...recordedCheck, criterion: 'check@1' }]) {
    assertCloseoutConsolidated({ ...closeoutInput, actions: [verifiedAction, { ...followUp, check: invalid }] });
  }
});

const revisitInput = {
  decision: { id: 'shelf-rule@1', revisitDate: '2030-04-01', minimum: 8, dissent },
  asOf: '2030-04-01', observed: 7, evidence: 'shelf-count@2#run-1',
  owner: 'reader-c', recommendation: 'revise',
};
test(`${first} 20ed27f6 original: missed frozen threshold opens an owned evidenced disposition`, () => {
  assert.deepEqual(check.revisitMinimum(revisitInput), {
    decisionId: 'shelf-rule@1', revisitDate: '2030-04-01', minimum: 8, observed: 7, dissent,
    owner: 'reader-c', evidence: 'shelf-count@2#run-1', recommendation: 'revise', status: 'pending-authority',
  });
  for (const patch of [{ observed: 8 }, { asOf: '2030-03-31' }, { evidence: '' }]) {
    assert.equal(check.revisitMinimum({ ...revisitInput, ...patch }), null);
  }
});
test(`${first} 20ed27f6 consolidated: revisiting the decision leaves dissent and unevidenced work intact`, () => {
  assertCloseoutConsolidated({ ...closeoutInput, dissent: check.revisitMinimum(revisitInput).dissent });
});

const second = 'F-fdab67756eaab1e1';
const reflections = [
  { id: 'study-1', type: 'shelf-study', status: 'completed', ...closeoutInput,
    lessons: [{ id: 'lesson-1', observation: 'Evening counts may vary.', verified: false }] },
  { id: 'study-2', type: 'label-study', status: 'completed', ...closeoutInput, lessons: [] },
];

test(`${second} 5a4143fa original: retrieve provisional lesson and verified closure by task type`, () => {
  const [result, ...other] = check.taskReflections(reflections, 'shelf-study');
  assert.deepEqual(other, []);
  assert.equal(result.taskId, 'study-1');
  assert.equal(result.type, 'shelf-study');
  assert.deepEqual(result.lessons, [{ ...reflections[0].lessons[0], status: 'provisional' }]);
  assert.deepEqual(result.closed, closedCount);
  assert.deepEqual(check.taskReflections(reflections, 'unlisted-study'), []);
});
test(`${second} 5a4143fa consolidated: completed study does not close its unsupported action`, () => {
  const [{ closed, carryForward, dissent: retained }] = check.taskReflections(reflections, 'shelf-study');
  assert.deepEqual({ closed, carryForward, dissent: retained }, { closed: closedCount, carryForward: carriedRepeat, dissent });
});

const deviation = {
  originalPlan: { revision: 'plan@1', criterion: 'one-shelf', rationale: 'Begin with the nearest shelf.' },
  amendment: { revision: 'plan@2', supersedes: 'plan@1', criterion: 'two-shelves', rationale: 'Check repeatability.',
    actor: { kind: 'human', id: 'fixture-reviewer' }, disposition: 'approved', evidence: 'review-note@2#disposition' },
  artifact: { revision: 'study@3', amendmentRevision: 'plan@2', status: 'completed' },
  check: { amendmentRevision: 'plan@2', artifactRevision: 'study@3', criterion: 'two-shelves',
    passed: true, verified: true, evidence: 'count-check@2#record' },
  branches: [
    { id: 'initial', status: 'failed', actor: { kind: 'tool', id: 'fixture-counter' }, evidence: 'count@1#shortfall' },
    { id: 'alternative', status: 'pivoted', actor: { kind: 'tool', id: 'fixture-counter' },
      evidence: 'count@2#comparison', suggestion: 'Count both shelves.' },
  ],
};
const staleCheck = { ...deviation.check, criterion: 'one-shelf', amendmentRevision: 'plan@1', evidence: 'count-check@1#record' };

test(`${second} 5e2746a5 original: keep failed and pivoted branch evidence and attribute tool and human separately`, () => {
  const result = check.traceDeviation(deviation);
  assert.deepEqual(result.branches, deviation.branches);
  assert.deepEqual(result.amendment, deviation.amendment);
  assert.equal(result.branches.some(branch => 'disposition' in branch), false);
  const toolAmendment = { ...deviation.amendment, actor: deviation.branches[1].actor, disposition: 'suggested' };
  assert.equal(check.traceDeviation({ ...deviation, amendment: toolAmendment }).closure, 'open');
  assert.equal(check.traceDeviation({ ...deviation, amendment: { ...toolAmendment, disposition: 'approved' } }).closure, 'open');
});

function assertDeviationConsolidated() {
  const current = check.traceDeviation(deviation);
  const obsolete = check.traceDeviation({ ...deviation, check: staleCheck });
  assert.deepEqual(current.branches, deviation.branches);
  assert.deepEqual(obsolete.branches, deviation.branches);
  assert.deepEqual([current.closure, obsolete.closure, obsolete.checkStatus], ['closed-in-record', 'open', 'obsolete-invariant']);
}
test(`${second} 5e2746a5 consolidated: keep both branches and close only on the current approved amendment`, assertDeviationConsolidated);

const missedControl = {
  finding: { outcome: 'positive', evidence: 'comparison@2#finding' },
  prespecifiedControl: { id: 'recount-control@1', performed: false, evidence: 'study-log@1#omission' },
  correctiveAction: { id: 'repeat', owner: 'reader-c', dueDate: '2030-04-12', criterion: 'check@2' },
};
test(`${second} 6c4f1a4f original: keep positive outcome separate from the protocol miss and assign one linked action`, () => {
  const result = check.reviewControl(missedControl);
  assert.deepEqual(result, {
    finding: missedControl.finding,
    protocol: { control: 'recount-control@1', evidence: 'study-log@1#omission', status: 'missed' },
    correctiveActions: [{ ...missedControl.correctiveAction, evidence: 'study-log@1#omission' }],
  });
});
test(`${second} 6c4f1a4f consolidated: protocol miss evidence is not corrective verification`, () => {
  const [correction] = check.reviewControl(missedControl).correctiveActions;
  assertCloseoutConsolidated({ ...closeoutInput, actions: [verifiedAction, correction] });
});

test(`${second} 86ba5f90 original: link implemented deviation and both checks without closing against the obsolete invariant`, () => {
  const current = check.traceDeviation(deviation);
  const stale = check.traceDeviation({ ...deviation, check: staleCheck });
  assert.deepEqual(current, { ...deviation, closure: 'closed-in-record', checkStatus: 'current-passing' });
  assert.deepEqual(stale, { ...deviation, check: staleCheck, closure: 'open', checkStatus: 'obsolete-invariant' });
  for (const patch of [{ amendmentRevision: 'plan@1' }, { artifactRevision: 'study@2' }, { verified: false }]) {
    assert.equal(check.traceDeviation({ ...deviation, check: { ...deviation.check, ...patch } }).closure, 'open');
  }
});
test(`${second} 86ba5f90 consolidated: preserve branches while enforcing the amended closure criterion`, assertDeviationConsolidated);

