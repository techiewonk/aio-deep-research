import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkSurveyRows, mapHandoffs, mapSurvey,
} from '../../../skills/research-flow-diagrams/scripts/check-handoff-and-survey-sequence-maps.mjs';

const screening = {
  schemaVersion: 1,
  cases: [{
    id: 'Catalog cards',
    events: [
      { minute: 0, type: 'start', stage: 'Review', owner: 'Reviewer lane' },
      { minute: 30, type: 'handoff', stage: 'Adjudication', owner: null },
      { minute: 41, type: 'receive' },
      { minute: 45, type: 'rework' },
      { minute: 48, type: 'resume' },
      { minute: 49, type: 'finish' },
    ],
  }, {
    id: 'Index cards',
    events: [
      { minute: 5, type: 'start', stage: 'Review', owner: 'Reviewer lane' },
      { minute: 9, type: 'handoff', stage: 'Index check', owner: 'Indexer lane' },
      { minute: 14, type: 'receive' },
      { minute: 15, type: 'rework' },
      { minute: 17, type: 'finish' },
    ],
  }],
};

const survey = {
  schemaVersion: 1,
  messages: [
    { type: 'ask-consent', certainty: 'known' },
    { type: 'give-consent', certainty: 'known' },
    { type: 'clarify', certainty: 'uncertain' },
    { type: 'prompt', certainty: 'known' },
    { type: 'response', certainty: 'known' },
    { type: 'transfer', certainty: 'uncertain', owner: null, impact: 'possible follow-up delay' },
    { type: 'record', certainty: 'known' },
  ],
};

test('frozen administrative lab handoffs reconcile across three disjoint duration buckets', () => {
  const { lanes, flags, rankedWaits } = mapHandoffs(screening);
  assert.deepEqual(lanes.map(lane => lane.totals), [
    { active: 35, wait: 11, rework: 3 }, { active: 5, wait: 5, rework: 2 },
  ]);
  assert.deepEqual(lanes[1].spans[2], {
    kind: 'active', stage: 'Index check', owner: 'Indexer lane', from: 14, to: 15, duration: 1,
  });
  assert.deepEqual(flags, [{ kind: 'unknown-owner', caseId: 'Catalog cards', stage: 'Adjudication', minute: 30 }]);
  assert.deepEqual(rankedWaits.map(({ caseId, stage, owner, duration }) => [caseId, stage, owner, duration]), [
    ['Catalog cards', 'Adjudication', null, 11], ['Index cards', 'Index check', 'Indexer lane', 5],
  ]);
  assert.equal(lanes[0].spans[0].duration, 30);
  const reversedTime = structuredClone(screening);
  reversedTime.cases[1].events[2].minute = 8;
  assert.throws(() => mapHandoffs(reversedTime), /event at Index cards #3/);
  const invalidTransition = structuredClone(screening);
  invalidTransition.cases[1].events[2].type = 'finish';
  assert.throws(() => mapHandoffs(invalidTransition), /event at Index cards #3/);
});

test('mock sequence preserves ordered roles, uncertainty, and separate participant impact', () => {
  const { rows, flags, participantImpacts } = mapSurvey(survey);
  assert.deepEqual(rows.map(({ type, from, to, lane, visibility }) => [type, from, to, lane, visibility]), [
    ['ask-consent', 'coordinator', 'participant', 'consent session', 'participant-facing'],
    ['give-consent', 'participant', 'coordinator', 'consent session', 'participant-facing'],
    ['clarify', 'coordinator', 'participant', 'consent session', 'participant-facing'],
    ['prompt', 'coordinator', 'participant', 'survey session', 'participant-facing'],
    ['response', 'participant', 'coordinator', 'survey session', 'participant-facing'],
    ['transfer', 'coordinator', 'recorder', 'data entry', 'internal'],
    ['record', 'recorder', 'record store', 'data entry', 'internal'],
  ]);
  assert.equal(rows[2].certainty, 'uncertain');
  assert.equal(rows[5].certainty, 'uncertain');
  assert.equal(rows[5].owner, null);
  assert.equal(Object.hasOwn(rows[5], 'impact'), false);
  assert.deepEqual(flags, [{ kind: 'unknown-owner', step: 6 }]);
  assert.deepEqual(participantImpacts, [{ step: 6, impact: 'possible follow-up delay' }]);
  assert.equal(checkSurveyRows(survey, rows), true);
  assert.throws(() => checkSurveyRows(survey, rows.filter(row => row.type !== 'clarify')), /differs/);
  const assertedCertain = structuredClone(rows);
  assertedCertain[2].certainty = 'known';
  assert.throws(() => checkSurveyRows(survey, assertedCertain), /differs/);
  for (const index of [4, 6]) {
    const prematurelySubmitted = structuredClone(survey);
    const [early] = prematurelySubmitted.messages.splice(index, 1);
    prematurelySubmitted.messages.splice(1, 0, early);
    assert.throws(() => mapSurvey(prematurelySubmitted), /before consent/);
  }
});
