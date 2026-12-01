import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readDeskFixture, reviewProtocolRecords } from '../../../skills/research-protocol-review/scripts/check-pinned-protocol-desk-packet.mjs';

const fixture = new URL('../../../skills/research-protocol-review/assets/aggregate-readiness-and-obligation-receipts.md', import.meta.url);

test('protocol desk review: aggregate readiness, trial metadata, and recurring obligations', () => {
  const { records, fixtureSha256 } = readDeskFixture(readFileSync(fixture));
  assert.match(fixtureSha256, /^[a-f0-9]{64}$/);
  const { aggregate, trial, crosswalk, authorization } = reviewProtocolRecords(records);

  const [forward, reverse] = aggregate.directions;
  assert.equal(aggregate.plan, 'aggregate-plan@1');
  assert.deepEqual(aggregate.sources, ['reading-summary@2', 'puzzles-summary@3']);
  assert.deepEqual(aggregate.primaryDecisionFamily, ['reading-to-puzzles']);
  assert.equal(reverse.id, 'puzzles-to-reading');
  assert.equal(reverse.role, 'exploratory');
  assert.deepEqual(reverse.missingInputs, [{ role: 'to', ref: null }]);
  assert.equal(reverse.analysisFeasibility, 'missing-inputs');
  assert.equal(forward.analysisFeasibility, 'inputs-listed-analysis-not-run');
  assert.deepEqual(forward.evidenceGaps, ['population-noncomparable', 'overlap-unknown', 'compatibility-unreported',
    'assumption-invalid', 'alignment-unresolved', 'opposing-sensitivity-estimates']);
  assert.deepEqual(forward.alignmentGaps, [{ ref: 'ambiguous-summary@1', status: 'ambiguous' }]);
  assert.deepEqual(forward.primaryRefs, ['main-summary@1']);
  assert.deepEqual(forward.sensitivityRefs, ['alternate-positive@1', 'alternate-negative@1']);
  assert.deepEqual(forward.opposingSensitivity, [{ context: 'toy-points-v1', positive: ['alternate-positive@1'], negative: ['alternate-negative@1'] }]);
  assert.equal(aggregate.readiness, 'conditional');
  assert.equal(aggregate.robustCausalWording, 'withheld');
  assert.equal(aggregate.supportedClaimScope, 'descriptive-account-of-supplied-records-only');

  assert.equal(trial.protocol, 'reading-club-protocol@2');
  assert.equal(trial.plan, 'reading-club-plan@1');
  assert.deepEqual(trial.findings, ['allocation-foreknowledge', 'unplanned-interim-look']);
  assert.deepEqual(trial.looks, [{ id: 'extra-look', ref: 'review-minutes@2', disposition: 'exploratory' }]);
  assert.deepEqual(trial.followUpStatus, { censored: ['status-note-a@1'], event: ['status-note-b@1'], unclassified: [] });
  assert.equal(trial.interpretation, 'withhold-confirmatory-interpretation');

  const [checklist, register, outside] = crosswalk.obligations;
  assert.equal(crosswalk.schedule, 'office-review-calendar@4');
  assert.deepEqual(crosswalk.receipts[0], {
    ref: 'control-test-jan@2', period: '2027-01', covers: ['checklist-filed', 'register-checked'],
  });
  for (const obligation of [checklist, register]) {
    assert.equal(obligation.evidenceStatus, 'gaps');
    assert.deepEqual(obligation.periods, [
      { period: '2027-01', status: 'recorded', evidenceRefs: ['control-test-jan@2'] },
      { period: '2027-02', status: 'missing', evidenceRefs: [] },
      { period: '2027-03', status: 'recorded', evidenceRefs: ['control-test-mar@1'] },
    ]);
    assert.equal(obligation.actualAuthorityDisposition, 'open');
  }
  assert.deepEqual([checklist, register].map(o => [o.owner, o.authority, o.coverage, o.recordedDecision]), [
    ['records-desk', 'records-chair', 'checklist-filed', 'review-requested'],
    ['oversight-desk', 'oversight-chair', 'register-checked', 'not-recorded'],
  ]);
  assert.equal(outside.evidenceStatus, 'not-assessed');
  assert.deepEqual(outside.periods, []);
  assert.equal(outside.actualAuthorityDisposition, 'open');
  assert.equal(crosswalk.attestation, 'not-assessed');
  assert.equal(authorization, 'open');

  // Change document metadata to check the decisions are derived rather than fixture constants.
  const variant = structuredClone(records);
  variant.aggregate.results[3].context = 'other-scale-v1';
  variant.aggregate.results.push({ ...variant.aggregate.results[0], ref: 'reverse-summary@1', direction: reverse.id });
  variant.trial.prespecifiedLooks.push('extra-look');
  variant.trial.followUp[1].code = 'unknown';
  variant.crosswalk.receipts[0].covers = ['register-checked'];
  variant.crosswalk.requirements[1].cites[1] = 'control-test-mar@2';
  const replay = reviewProtocolRecords(variant);
  assert.deepEqual(replay.aggregate.directions[0].opposingSensitivity, []);
  assert.deepEqual(replay.aggregate.primaryDecisionFamily, [forward.id]);
  assert.deepEqual(replay.aggregate.directions[1].primaryRefs, []);
  assert.deepEqual(replay.aggregate.directions[1].exploratoryRefs, ['reverse-summary@1']);
  assert.equal(replay.trial.looks[0].disposition, 'prespecified');
  assert.deepEqual(replay.trial.followUpStatus.event, []);
  assert.deepEqual(replay.trial.followUpStatus.unclassified, ['status-note-b@1']);
  const [alteredChecklist, alteredRegister] = replay.crosswalk.obligations;
  assert.equal(alteredChecklist.periods[0].status, 'missing');
  assert.equal(alteredRegister.periods[0].status, 'recorded');
  assert.deepEqual(alteredRegister.unresolvedCitations, ['control-test-mar@2']);
  assert.equal(alteredRegister.periods[2].status, 'missing');
});
