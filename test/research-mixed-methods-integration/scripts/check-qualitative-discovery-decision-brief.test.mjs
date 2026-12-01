import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { discoveryDecisionBrief } from '../../../skills/research-mixed-methods-integration/scripts/check-qualitative-discovery-decision-brief.mjs';

const asset = new URL('../../../skills/research-mixed-methods-integration/assets/qualitative-discovery-decision-brief.md', import.meta.url);
const fixture = () => JSON.parse(readFileSync(asset, 'utf8').match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);
const row = (id, stance, source, revision, start, end, excerpt) => ({
  id, stance, locator: { id: source, revision, start, end }, excerpt,
});
const ref = ({ id, locator }) => ({ report: id, locator });

test('a single discovery brief keeps between-group and within-group disagreement decision-facing', () => {
  const brief = discoveryDecisionBrief(fixture());
  const helped = row('a-helped', 'support', 'note-a1', 'toy-v1', 7, 24, 'The arrow helped.');
  const missed = row('a-missed', 'contrary', 'note-a2', 'toy-v1', 0, 19, 'I missed the arrow.');
  const confused = row('b-confused', 'contrary', 'note-b1', 'toy-v2', 0, 22, 'The arrow confused me.');
  const all = [helped, missed, confused].map(ref);
  assert.equal(brief.scope, 'fictional-coded-reports-only');
  assert.deepEqual(brief.jointDisplay, [
    { group: 'group-a', support: [helped], contrary: [missed] },
    { group: 'group-b', support: [], contrary: [confused] },
  ]);
  assert.equal(brief.confidence.level, 'low');
  assert.match(brief.confidence.reason, /conflicting experiences.*not measured/);
  assert.deepEqual(brief.confidence.evidence, all);
  assert.deepEqual(brief.options.map(({ id, disposition, evidence }) => ({ id, disposition, evidence })), [
    { id: 'rollout', disposition: 'not-supported', evidence: all },
    { id: 'redesign', disposition: 'test-only', evidence: [missed, confused].map(ref) },
    { id: 'defer', disposition: 'recommended', evidence: all },
  ]);
  assert.equal(brief.recommendation, 'defer');

  assert.deepEqual(brief.explanations.map(({ id, compatibleWith }) => ({ id, compatibleWith })), [
    { id: 'cue-placement', compatibleWith: all },
    { id: 'prior-practice', compatibleWith: all },
  ]);
  const check = brief.validation;
  assert.match(check.question, /arrow placement or prior practice\?/);
  assert.deepEqual(check.evidence, all);
  assert.equal(check.status, 'proposed-not-performed');
  assert.deepEqual(check.groups, ['group-a', 'group-b']);
  assert.deepEqual(check.vary, { arrowPlacement: ['current', 'relocated'], priorPractice: ['none', 'practice'] });
  assert.deepEqual(check.heldFixed, ['task', 'wording', 'observation-window']);
  assert.match(check.measure, /eligible first attempts.*first correct setup step without a hint/);
  assert.deepEqual(check.discriminators.map(({ countsAgainst }) => countsAgainst), ['prior-practice', 'cue-placement']);
  assert.match(check.discriminators[0].observation, /both practice levels.*higher with relocation.*within each group/);
  assert.match(check.discriminators[1].observation, /[Nn]either practice level shows a relocation advantage.*higher with practice at both arrow placements.*within each group/);
  assert.equal(check.otherwise, 'unresolved');
});

test('a favorable-only slice cannot unlock rollout or erase the open question', () => {
  const input = fixture();
  input.reports = input.reports.filter(report => report.stance === 'support');
  const brief = discoveryDecisionBrief(input);
  assert.deepEqual(brief.jointDisplay[1], { group: 'group-b', support: [], contrary: [] });
  assert.match(brief.confidence.reason, /do not establish/);
  assert.equal(brief.options.find(({ id }) => id === 'rollout').disposition, 'not-supported');
  assert.equal(brief.validation.status, 'proposed-not-performed');
  assert.equal(brief.recommendation, 'defer');
});

test('the brief fails closed when a contrary locator is stale or outside the source', () => {
  const stale = fixture();
  stale.reports[1].span.revision = 'toy-v0';
  assert.throws(() => discoveryDecisionBrief(stale), /Invalid or stale source span/);
  const outside = fixture();
  outside.reports[2].span.end++;
  assert.throws(() => discoveryDecisionBrief(outside), /Invalid or stale source span/);
});
