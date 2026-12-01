import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkClusteredSurveyProof } from '../../../skills/research-study-design/scripts/check-clustered-survey-spillover-proof.mjs';

const skill = new URL('../../../skills/research-study-design/', import.meta.url);
const asset = new URL('assets/clustered-survey-spillover-proof.md', skill);
const checker = fileURLToPath(new URL('scripts/check-clustered-survey-spillover-proof.mjs', skill));
const consolidatedPin = '4f5774a8549a99c0126027b03939548e056f548dc981f8213f13745ca2b02579';
const originalAPin = '74d70025bd57598c786e84ee2da9372a569eba5bc03d7c279aba1c681b9687a8';
const originalBPin = 'a12a393d3b3fc926c737553dbb6f4d9d265edeb28aa8b2c2d130c606f643c1cb';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = fixture => Buffer.from('```clustered-survey-spillover-v1\n' + JSON.stringify(fixture) + '\n```\n');
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);

const survey = {
  revision: 'household-invitation-survey-v1',
  window: 'days 28-35 after assignment',
  item: 'Did your household use the fictional reading kit in the last seven days?',
};
const village = i => `V0${i + 1}`;
const original = (key, responses, contact) => ({
  datasetRevision: `village-followup-demo-original-${key}-v1`,
  survey: { ...survey },
  assignment: Array.from({ length: 6 }, (_, i) => [village(i), i < 3 ? 'invitation' : 'comparison']),
  roster: responses.map((response, i) => [`H${String(i + 1).padStart(2, '0')}`, village(Math.floor(i / 3)), response]),
  invitationContacts: [contact],
});
const originalA = () => original('a', [1, 1, 0, 1, 1, null, 1, 1, null, 1, 1, 0, 0, 0, null, 0, null, null], ['V02', 'H13']);
const originalB = () => original('b', [1, 1, 0, 1, 1, null, 0, 1, null, 1, 1, 0, 0, 0, null, 0, 1, null], ['V02', 'H17']);

const checkArm = (arm, villages, observed, missing, mean) => {
  assert.deepEqual(arm.villages, villages);
  assert.equal(arm.rostered, 9);
  assert.equal(arm.observed, observed);
  assert.equal(arm.missing, missing);
  close(arm.attritionRate, missing / 9);
  close(arm.observedClusterMean, mean);
};
const checkDesign = (receipt, datasetRevision, pin, exposure, contrast) => {
  assert.equal(receipt.datasetRevision, datasetRevision);
  assert.equal(receipt.inputSha256, pin);
  assert.deepEqual(receipt.survey, survey);
  assert.equal(receipt.assignmentUnit, 'village');
  assert.equal(receipt.analysisUnit, 'village');
  assert.equal(receipt.observationUnit, 'household');
  assert.equal(receipt.clusters.length, 6);
  assert.equal(receipt.contrast.type, 'descriptive-observed-only');
  assert.equal(receipt.contrast.weighting, 'equal-village');
  close(receipt.contrast.invitationMinusComparison, contrast);
  assert.deepEqual(receipt.crossArmSpillover, [exposure]);
  assert.equal(receipt.spilloverStatus, 'detected');
  assert.equal(receipt.naiveIndividualInference, 'withheld');
  assert.equal(receipt.causalClaim, 'not-identified');
};

const invitation = ['V01', 'V02', 'V03'];
const comparison = ['V04', 'V05', 'V06'];
const exposureA = { fromVillage: 'V02', toVillage: 'V05', household: 'H13' };

test('original case A: versioned household measurement traces through assignment to an equal-village contrast', () => {
  const receipt = checkClusteredSurveyProof(encode(originalA()), originalAPin);
  checkDesign(receipt, 'village-followup-demo-original-a-v1', originalAPin, exposureA, 2 / 3);
  checkArm(receipt.byArm.invitation, invitation, 7, 2, 8 / 9);
  checkArm(receipt.byArm.comparison, comparison, 6, 3, 2 / 9);
  assert.equal(receipt.differentialAttrition, true);
});

test('original case B: balanced arm attrition neither rules out spillover nor licenses individual inference', () => {
  const receipt = checkClusteredSurveyProof(encode(originalB()), originalBPin);
  checkDesign(receipt, 'village-followup-demo-original-b-v1', originalBPin,
    { fromVillage: 'V02', toVillage: 'V06', household: 'H17' }, 1 / 3);
  checkArm(receipt.byArm.invitation, invitation, 7, 2, 13 / 18);
  checkArm(receipt.byArm.comparison, comparison, 7, 2, 7 / 18);
  assert.equal(receipt.differentialAttrition, false);
});

test('consolidated case: bundled fixture reconciles all six assignments and denominators', () => {
  const receipt = checkClusteredSurveyProof(readFileSync(asset), consolidatedPin);
  checkDesign(receipt, 'village-followup-demo-v1', consolidatedPin, exposureA, 1 / 2);
  assert.deepEqual(receipt.clusters.map(({ village, arm, rostered, observed, yes, missing }) =>
    [village, arm, rostered, observed, yes, missing]), [
    ['V01', 'invitation', 3, 3, 2, 0], ['V02', 'invitation', 3, 2, 2, 1], ['V03', 'invitation', 3, 2, 1, 1],
    ['V04', 'comparison', 3, 3, 2, 0], ['V05', 'comparison', 3, 2, 0, 1], ['V06', 'comparison', 3, 1, 0, 2],
  ]);
  checkArm(receipt.byArm.invitation, invitation, 7, 2, 13 / 18);
  checkArm(receipt.byArm.comparison, comparison, 6, 3, 2 / 9);
  assert.equal(receipt.differentialAttrition, true);
  assert.notEqual(receipt.contrast.invitationMinusComparison, 5 / 7 - 2 / 6);
});

test('an unrecorded exposure is not evidence of no spillover', () => {
  const fixture = originalA();
  fixture.invitationContacts = [['V02', 'H04']];
  const bytes = encode(fixture);
  const receipt = checkClusteredSurveyProof(bytes, digest(bytes));
  assert.deepEqual(receipt.crossArmSpillover, []);
  assert.equal(receipt.spilloverStatus, 'not-recorded-not-ruled-out');
  assert.equal(receipt.naiveIndividualInference, 'withheld');
  assert.equal(receipt.causalClaim, 'not-identified');
});

test('fails closed on stale pins, oversized data, and repeated blocks', () => {
  const bytes = encode(originalA());
  assert.throws(() => checkClusteredSurveyProof(bytes, originalBPin), /SHA-256 mismatch/);
  assert.throws(() => checkClusteredSurveyProof(Buffer.alloc(16 * 1024 + 1), originalAPin), /16 KiB/);
  const repeated = Buffer.concat([bytes, bytes]);
  assert.throws(() => checkClusteredSurveyProof(repeated, digest(repeated)), /exactly one/);
});

test('rejects irreconcilable assignments, missing rosters, bad survey revisions and unresolved contacts', () => {
  for (const [mutate, diagnostic] of [
    [d => { d.assignment[5][0] = 'V01'; }, /duplicate village/],
    [d => { d.assignment[5][1] = 'invitation'; }, /three villages/],
    [d => { d.roster.pop(); }, /baseline roster/],
    [d => { d.roster[15][2] = null; }, /observed outcome/],
    [d => { d.survey.revision = 'unreviewed'; }, /Unknown survey instrument/],
    [d => { d.invitationContacts[0][1] = 'H99'; }, /Unknown or duplicate invitation contact/],
  ]) {
    const fixture = originalA();
    mutate(fixture);
    const bytes = encode(fixture);
    assert.throws(() => checkClusteredSurveyProof(bytes, digest(bytes)), diagnostic);
  }
});

test('CLI emits a bounded receipt only for the reviewed bundled asset', () => {
  const run = pin => spawnSync(process.execPath, [checker, pin], { encoding: 'utf8', timeout: 5000 });
  const accepted = run(consolidatedPin);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.deepEqual(JSON.parse(accepted.stdout), checkClusteredSurveyProof(readFileSync(asset), consolidatedPin));
  const rejected = run(originalAPin);
  assert.equal(rejected.status, 1);
  assert.equal(rejected.stdout, '');
  assert.match(rejected.stderr, /SHA-256 mismatch/);
});
