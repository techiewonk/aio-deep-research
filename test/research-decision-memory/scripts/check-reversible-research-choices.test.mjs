import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildBrief, reviewPilot } from '../../../skills/research-decision-memory/scripts/check-reversible-research-choices.mjs';

const asset = readFileSync(new URL('../../../skills/research-decision-memory/assets/reversible-research-brief-and-pilot-review.md', import.meta.url), 'utf8');
const [firstFixtures, secondFixtures] = [...asset.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)].map(match => JSON.parse(match[1]));
const first = (name, body) => test(`F-272ddfc2825ad3fd ${name}`, body);
const { protocol, round, labelPilot } = firstFixtures;

function checkBrief(brief, ids, choice) {
  assert.deepEqual(brief.options.map(option => option.id), ids);
  for (const { tradeoff, evidence } of brief.options) {
    assert.ok(tradeoff && evidence.length);
    for (const entry of evidence) assert.deepEqual(entry, brief.evidence.find(row => row.id === entry.id));
  }
  assert.deepEqual(brief.nextChoice, choice);
  assert.equal(brief.approval, 'pending');
  assert.equal(brief.approvedDecision, null);
}

const protocolChoices = ['try-suggestions', 'write-short-guide', 'keep-hand-tagging'];
const roundChoices = ['fixed-shortlist', 'batch-shortlist', 'keep-alphabetical'];
const protocolChoice = { owner: 'fictional protocol reviewer', date: '2026-12-15', scope: 'choose suggestions or a short guide for one sample batch' };
const roundChoice = { owner: 'fictional round reviewer', date: '2026-12-16', scope: 'decide whether to run one mixed-label batch, with no default change' };

function checkPilot(input, { owner, revision, proposal }) {
  const pilot = reviewPilot(input);
  assert.equal(pilot.status, 'reviewed-synthetic-observation');
  assert.deepEqual(pilot.forecast, { date: '2026-12-01', hoursSavedPerWeek: 3 });
  assert.equal(pilot.verification.owner, owner);
  assert.equal(pilot.verification.date, '2026-12-15');
  assert.ok(pilot.verification.action);
  assert.deepEqual(pilot.review, { date: '2026-12-15', revision, hoursSavedPerWeek: 0, shortfallHoursPerWeek: 3 });
  assert.equal(pilot.reversalProposal, proposal);
  assert.equal(pilot.approval, 'pending');
  assert.equal(pilot.supersedes, null);
  assert.deepEqual(pilot.prior, input.prior);
}

first('f27ec4d2 original: compare act now, wait and pilot before the choice date', () => {
  const record = reviewPilot(labelPilot);
  assert.deepEqual(record.options, [
    { id: 'annotate-now', staffHours: 12, reversible: false, decisionChangingInformation: 'How many annotations the unreleased label guide would invalidate' },
    { id: 'wait-for-guidance', staffHours: 0, delayDays: 14, reversible: true, decisionChangingInformation: 'Whether the guide resolves ambiguous labels' },
    { id: 'small-pilot', staffHours: 2, scope: 'ten duplicate sheets', reversible: true, decisionChangingInformation: 'Whether reviewed labels actually reduce subsequent work' },
  ]);
  assert.equal(record.choiceDate, '2026-12-15');
});
first('f27ec4d2 consolidated: dated check retains the forecast and proposes reversal', () => {
  checkPilot(labelPilot, { owner: 'fictional label lead', revision: 'labels-pilot-v1', proposal: 'Drop the trial labels on the duplicate sheets; keep labels-v1 for the full collection.' });
});

first('241a824d original: plain-language change keeps the access limit, not the answered question', () => {
  const brief = buildBrief(protocol);
  assert.equal(brief.change, 'Instead of tagging each sheet by hand, try suggesting a tag that a reviewer can accept or correct.');
  assert.deepEqual(brief.evidence[1], {
    id: 'agreement', status: 'not-measured', outcome: 'How often reviewers choose the same tag',
    accessLimit: 'Reviewers can see sample sheets, not the restricted answer key.',
  });
  assert.deepEqual(brief.questions, ['Should the next sample test suggestions or a short guide?']);
});
first('241a824d consolidated: compare three approaches without turning missing agreement into an observation', () => {
  const brief = buildBrief(protocol);
  checkBrief(brief, protocolChoices, protocolChoice);
  assert.equal(brief.options[0].evidence[1].status, 'not-measured');
  assert.equal(Object.hasOwn(brief.options[0].evidence[1], 'minutesSavedPerBatch'), false);
});

first('dab4a645 original: retain both estimates with separate, revisioned input links', () => {
  const brief = buildBrief(round);
  assert.deepEqual(brief.evidence.slice(0, 2), [
    { id: 'first', status: 'estimate', inputId: 'round-a', inputRevision: 'round-a-v1', minutesSavedPerBatch: 6 },
    { id: 'repeat', status: 'failed-replication', inputId: 'round-b', inputRevision: 'round-b-v2', minutesSavedPerBatch: -1 },
  ]);
  assert.deepEqual(brief.nextChoice, roundChoice);
  assert.throws(() => buildBrief({ ...round, inputs: { 'round-a': round.inputs['round-a'] } }), /Missing numeric inputs for repeat/);
});
first('dab4a645 consolidated: options retain the failed replication and the bounded choice is pending', () => {
  const brief = buildBrief(round);
  checkBrief(brief, roundChoices, roundChoice);
  assert.deepEqual(brief.options[0].evidence.map(row => row.status), ['estimate', 'failed-replication']);
  assert.equal(brief.options[1].evidence[0].status, 'not-measured');
});

first('e4b44ee1 original: compare tradeoffs and give a conditional recommendation, not a decision', () => {
  const brief = buildBrief(round);
  checkBrief(brief, roundChoices, roundChoice);
  assert.deepEqual(brief.options.map(option => option.tradeoff), [
    'Fast in the first batch; did not reproduce in the second.',
    'Can match local labels, but adds setup and has not been timed.',
    'Predictable order; no setup and no demonstrated speed gain.',
  ]);
  assert.equal(brief.recommendation, 'Test a batch-specific shortlist only if a mixed-label batch is available; otherwise keep alphabetical order.');
});
first('e4b44ee1 consolidated: bounded one-batch recommendation keeps the contrary and missing findings', () => {
  const brief = buildBrief(round);
  checkBrief(brief, roundChoices, roundChoice);
  assert.deepEqual(brief.evidence.map(row => row.status), ['estimate', 'failed-replication', 'not-measured']);
});

const second = (name, body) => test(`F-4879142130b8909f ${name}`, body);
const { annotation, measurement, followUp, switchReview } = secondFixtures;

second('821d46a6 original: quantify displaced checks and apply the recorded shortfall threshold', () => {
  const record = reviewPilot(annotation);
  const [change, baseline] = record.options;
  assert.deepEqual([change.id, baseline.id], ['new-scheme', 'unchanged-baseline']);
  assert.deepEqual([change.staffHours, baseline.staffHours], [12, 4]);
  assert.deepEqual(change.displacedWork, { task: 'transcript checks', staffHours: change.staffHours - baseline.staffHours });
  assert.deepEqual(baseline.displacedWork, { task: 'transcript checks', staffHours: 0 });
  assert.equal(record.rule.minimumShortfallHoursPerWeek, 2);
  assert.equal(record.review.shortfallHoursPerWeek, 3);
  assert.equal(record.reversalProposal, 'Reverse the proposed adoption and continue tags-v1.');
  const smaller = reviewPilot({ ...annotation, observation: { ...annotation.observation, hoursSavedPerWeek: 2 } });
  assert.equal(smaller.review.shortfallHoursPerWeek, 1);
  assert.equal(smaller.reversalProposal, null);
});
second('821d46a6 consolidated: preserve the forecast and propose reversal of the new scheme', () => {
  checkPilot(annotation, { owner: 'fictional annotation lead', revision: 'tags-v2-sample', proposal: 'Reverse the proposed adoption and continue tags-v1.' });
});

second('b18b7363 original: record staff time, participant burden, rollback cost and verification', () => {
  const record = reviewPilot(measurement);
  assert.deepEqual(record.options[0], {
    id: 'extra-self-check', researcherHoursSavedPerWeek: 3, extraMinutesPerParticipant: 6, rollbackStaffHours: 2,
  });
  assert.deepEqual(record.verification, {
    owner: 'fictional measurement lead', date: '2026-12-15', expectedRevision: 'measure-v2-sample',
    action: 'Check staff time records and fictional participant time logs; budget two staff hours to restore the prior form.',
  });
});
second('b18b7363 consolidated: retain the forecast even when the added check saves no staff time', () => {
  checkPilot(measurement, { owner: 'fictional measurement lead', revision: 'measure-v2-sample', proposal: 'Remove the added self-check and restore the previous form.' });
});

second('ddea5e16 original: compare both groups and record the reversal rule before irreversible collection', () => {
  const record = reviewPilot(followUp);
  assert.deepEqual(record.options, [
    { id: 'mandatory', workload: { participantMinutesPerPerson: 10, analystHoursPerWeek: 2 }, laterInterpretability: {
      participants: 'Everyone can clarify their first answer.', analysts: 'Can compare reasons across all mock responses.',
    } },
    { id: 'optional', workload: { participantMinutesPerPerson: 0, analystHoursPerWeek: 5 }, laterInterpretability: {
      participants: 'People who skip it have no recorded clarification.', analysts: 'Missing clarifications may reflect who chose to respond, not a lack of reasons.',
    } },
  ]);
  assert.equal(record.rule.minimumShortfallHoursPerWeek, 2);
  assert.ok(record.rule.recordedOn < record.review.date);
  assert.ok(record.review.date <= record.choiceDate);
  assert.ok(record.choiceDate < record.rule.beforeIrreversibleCollectionOn);
  assert.equal(record.reversalProposal, 'Remove the mandatory setting before irreversible collection and keep follow-up optional.');
  const late = reviewPilot({ ...followUp, choiceDate: '2026-12-16' });
  assert.equal(late.status, 'pre-collection-review-not-confirmed');
  assert.equal(late.reversalProposal, null);
});
second('ddea5e16 consolidated: no mock savings means propose optional follow-up, not a supersession', () => {
  checkPilot(followUp, { owner: 'fictional follow-up lead', revision: 'follow-v2-mock', proposal: 'Remove the mandatory setting before irreversible collection and keep follow-up optional.' });
});

second('de0dcc88 original: two-week review appends zero without overwriting the forecast or prior rule', () => {
  const before = structuredClone(switchReview);
  const record = reviewPilot(switchReview);
  assert.deepEqual(record.prior, { revision: 'sorting-v1', rule: 'Sort batches individually.', recordedOn: '2026-11-25' });
  assert.deepEqual(record.forecast, { date: '2026-12-01', hoursSavedPerWeek: 3 });
  assert.equal(Date.parse(record.review.date) - Date.parse(record.forecast.date), 14 * 24 * 60 * 60 * 1000);
  assert.equal(record.review.hoursSavedPerWeek, 0);
  assert.equal(record.reversalProposal, 'Stop the trial of batched sorting and retain the prior sort rule.');
  assert.deepEqual(switchReview, before);
});
second('de0dcc88 consolidated: require dated revision-matched evidence; leave absent checks open', () => {
  checkPilot(switchReview, { owner: 'fictional sorting lead', revision: 'sorting-v2-sample', proposal: 'Stop the trial of batched sorting and retain the prior sort rule.' });
  for (const observation of [undefined, { ...switchReview.observation, date: '2026-12-12' }, { ...switchReview.observation, revision: 'sorting-v3' }]) {
    const open = reviewPilot({ ...switchReview, observation });
    assert.equal(open.status, 'awaiting-verification');
    assert.equal(open.review, null);
    assert.equal(open.reversalProposal, null);
    assert.equal(open.supersedes, null);
    assert.deepEqual(open.forecast, switchReview.forecast);
  }
});
