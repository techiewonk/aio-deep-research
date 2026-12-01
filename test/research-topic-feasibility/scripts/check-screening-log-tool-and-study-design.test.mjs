import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkBundle } from '../../../skills/research-topic-feasibility/scripts/check-screening-log-tool-and-study-design.mjs';

const asset = new URL('../../../skills/research-topic-feasibility/assets/screening-log-tool-and-study-design-fixtures.md', import.meta.url);
const markdown = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
const json = markdown.match(/^```json\n([\s\S]+?)\n```$/m)[1];
assert.equal(createHash('sha256').update(json).digest('hex'), 'bb4d4734157727972219c5c74e5891a9c02ca7a726bddb03ab841536a2e95dd3');
const sample = JSON.parse(json);
const { revision, toolBrief: brief, scenarioMatrix: drivers, shortlist: ledger } = checkBundle(sample);
assert.equal(revision, 'mock-screening-v1');
const need = id => brief.needsFit.find(row => row.id === id);
const transfer = sample.toolReview.protocol;

// The original cases have their own assertions even when the consolidated criterion is shared.
test('original 2d069f87: document export barrier and trace provisional spec before claiming fit', () => {
  const exportNeed = need('N-EXPORT');
  assert.equal(exportNeed.barrier, 'CSV omits exclusion reasons');
  assert.equal(exportNeed.interview, 'I-1');
  assert.deepEqual(brief.provisionalSpec, { ...transfer, status: 'provisional', basedOn: ['I-1', 'O-Q', 'O-L'] });
  assert.equal(brief.provisionalSpec.maxSeconds, 90);
  assert.equal(brief.provisionalSpec.expectedReasons, 12);
  assert.equal(brief.behavioralTest.status, 'required-not-run');
  assert.equal(brief.pilotReadiness, 'not-ready');
  assert.deepEqual(brief.featureComparison.map(({ amount, costFit }) => [amount, costFit]), [[35, 'within-cap'], [45, 'over-cap']]);
});

test('original 487c0d4e: compare verified facts without extrapolating one-sided complaints', () => {
  assert.deepEqual(brief.featureComparison.map(({ id, verifiedFeatures, inspection }) => [id, verifiedFeatures, inspection]), [
    ['quill', ['preview', 'csv-export'], 'INS-Q'], ['leaf', ['preview', 'csv-export', 'offline-cache'], 'INS-L'],
  ]);
  assert.deepEqual(brief.complaintCoverage.find(row => row.need === 'N-EXPORT').tools, [
    { tool: 'quill', observations: ['I-1'] }, { tool: 'leaf', observations: [] },
  ]);
  assert.equal(brief.unmetNeedComparison, 'withheld');
  assert.equal(brief.positioningClaim, 'withheld');
});

test('original 64e91227: keep an unmatched high-priority need and retest under comparable conditions', () => {
  const exportNeed = need('N-EXPORT');
  assert.equal(exportNeed.priority, 'high');
  assert.equal(exportNeed.status, 'unmet');
  assert.deepEqual(exportNeed.outcomes, [
    { id: 'O-Q', tool: 'quill', protocol: 'P-TRANSFER', passed: false },
    { id: 'O-L', tool: 'leaf', protocol: 'P-TRANSFER', passed: false },
  ]);
  assert.deepEqual(brief.comparableTasks, { protocol: 'P-TRANSFER', observations: ['O-Q', 'O-L'] });
  assert.deepEqual(brief.behavioralTest.conditions, transfer);
  const mismatched = structuredClone(sample);
  mismatched.toolReview.observations.find(row => row.id === 'O-L').protocol = 'different-environment';
  const result = checkBundle(mismatched).toolBrief;
  assert.equal(result.comparableTasks, null);
  assert.equal(result.needsFit.find(row => row.id === 'N-EXPORT').status, 'unknown');
});

test('original 98ef5cdf: keep convenience interest and interview behavior distinct from demand', () => {
  assert.deepEqual(brief.interestSignals, ['C-1', 'C-2']);
  assert.equal(need('N-EXPORT').interview, 'I-1');
  assert.match(need('N-EXPORT').workaround, /retypes exclusion reasons/);
  assert.match(brief.behavioralTest.measure, /elapsed seconds without retyping/);
  assert.equal(brief.behavioralTest.status, 'required-not-run');
  assert.equal(brief.purchasingIntent, 'unestablished');
  assert.equal(brief.prevalence, 'unestablished');
});

test('original d654006e: retain three interview needs, untested feature and unverified adoption', () => {
  assert.deepEqual(brief.needsFit.map(({ id, interview, status }) => [id, interview, status]), [
    ['N-EXPORT', 'I-1', 'unmet'], ['N-PREVIEW', 'I-2', 'met-in-observed-task'], ['N-OFFLINE', 'I-3', 'unknown'],
  ]);
  assert.equal(need('N-EXPORT').priority, 'high');
  assert.ok(brief.featureComparison.find(tool => tool.id === 'leaf').verifiedFeatures.includes(need('N-OFFLINE').feature));
  assert.deepEqual(need('N-OFFLINE').outcomes, []);
  assert.deepEqual(brief.adoption, { source: 'CLAIM-1', status: 'unverified' });
});

test('consolidated S-98b3ab01ede058fb: actor workaround, unmet priority, unknown coverage and behavioral prerequisite', () => {
  const exportNeed = need('N-EXPORT');
  assert.deepEqual([exportNeed.actor, exportNeed.interview, exportNeed.workaround], [
    'screening assistant', 'I-1', 'retypes exclusion reasons into the audit sheet',
  ]);
  assert.deepEqual([exportNeed.priority, exportNeed.status, need('N-OFFLINE').status], ['high', 'unmet', 'unknown']);
  assert.equal(brief.behavioralTest.status, 'required-not-run');
  assert.equal(brief.pilotReadiness, 'not-ready');
  const passingObservation = structuredClone(sample);
  Object.assign(passingObservation.toolReview.observations[0], { retainedReasons: 12, seconds: 90 });
  const result = checkBundle(passingObservation).toolBrief;
  assert.equal(result.needsFit[0].status, 'met-in-observed-task');
  assert.equal(result.pilotReadiness, 'not-ready', 'an exploratory observation is not the proposed behavioral test');
});

test('original 207c08a8: cost, recruitment and room have independent impact and uncertainty evidence', () => {
  assert.deepEqual(drivers.map(row => [row.id, row.impact.rating, row.impact.evidence, row.uncertainty.rating, row.uncertainty.evidence]), [
    ['cost', 'high', 'CAP-IMPACT', 'low', 'COST-Q'],
    ['recruitment', 'high', 'RECRUIT-IMPACT', 'unknown', null],
    ['room', 'low', 'ROOM-IMPACT', 'unknown', null],
  ]);
});

test('consolidated S-bc2e1c8694b59095: wrong-axis or missing evidence cannot become low uncertainty', () => {
  const unknown = { rating: 'unknown', evidence: null };
  assert.deepEqual(drivers.map(row => [row.id, row.impact.rating, row.uncertainty.rating]), [
    ['cost', 'high', 'low'], ['recruitment', 'high', 'unknown'], ['room', 'low', 'unknown'],
  ]);
  const mismatched = structuredClone(sample);
  const [cost, recruitment, room] = mismatched.scenarioReview.drivers;
  cost.uncertainty.evidence = 'ROOM-IMPACT';
  recruitment.uncertainty.evidence = 'RECRUIT-IMPACT';
  room.impact.evidence = null;
  const [revisedCost, revisedRecruitment, revisedRoom] = checkBundle(mismatched).scenarioMatrix;
  assert.deepEqual(revisedCost.uncertainty, unknown);
  assert.deepEqual(revisedRecruitment.uncertainty, unknown);
  assert.deepEqual(revisedRecruitment.impact, drivers[1].impact);
  assert.deepEqual(revisedRoom.impact, unknown);
});

const [old, revised] = [1, 2].map(version => ledger.find(row => row.idea === 'paired-review' && row.version === version));
const alternative = ledger.find(row => row.idea === 'archived-audit');

test('original 0e7524e3: preserve pre-search experiment and revise population and judgments after a near match', () => {
  assert.equal(old.decision, 'superseded');
  assert.deepEqual(old.sources, ['IDEA-1']);
  assert.deepEqual(revised.search, { id: 'SEARCH-1', idea: 'paired-review', from: 1, to: 2,
    matchedPopulation: 'trained screeners', coverage: 'one synthetic near match; not exhaustive' });
  assert.deepEqual([old.population, old.feasibility, old.novelty], ['trained screeners', 'plausible', 'overlap']);
  assert.deepEqual([revised.population, revised.feasibility, revised.novelty], ['first-time screeners', 'constrained', 'distinct population; provisional']);
  assert.match(old.experiment, /trained screeners each screen/);
  assert.match(revised.experiment, /first-time screeners each screen/);
  assert.notEqual(old.experiment, revised.experiment);
});

test('original 0e8f65a1: contrast designs and explain stop versus proceed from their own checks', () => {
  assert.deepEqual([revised.design, revised.dependency], ['paired tool crossover', 'calibration']);
  assert.deepEqual([alternative.design, alternative.dependency], ['blinded audit', 'archive completeness']);
  assert.deepEqual(revised.dependencyCheck, { owner: null, evidence: 'CAL-FAIL', metric: 'agreement fraction on 10 mock records', value: 0.5, threshold: 0.8 });
  assert.ok(revised.blockers.includes('dependency-test-failed'));
  assert.equal(revised.decision, 'stop-current-design');
  assert.deepEqual(alternative.dependencyCheck, { owner: 'audit lead', evidence: 'ARCH-PASS', metric: 'fraction with required fields on 12 mock records', value: 1, threshold: 1 });
  assert.deepEqual(alternative.blockers, []);
  assert.equal(alternative.decision, 'proceed-to-proposed-pilot');
  const mismatched = structuredClone(sample);
  mismatched.shortlistReview.checks.find(row => row.idea === 'archived-audit').evidence = 'CAL-FAIL';
  assert.equal(checkBundle(mismatched).shortlist.find(row => row.idea === 'archived-audit').decision, 'not-ready');
});

test('consolidated S-d1fbf60d6261c368: merge duplicate sources, preserve alternative and block ownerless calibration even if passing', () => {
  assert.equal(ledger.length, 3);
  assert.deepEqual(revised.sources, ['IDEA-2', 'IDEA-3']);
  assert.deepEqual(alternative.sources, ['IDEA-4']);
  assert.equal(revised.ready, false);
  assert.equal(revised.dependencyCheck.owner, null);
  assert.ok(revised.blockers.includes('dependency-owner-missing'));
  const noOwner = structuredClone(sample);
  noOwner.evidence['CAL-FAIL'].value = 1;
  const row = checkBundle(noOwner).shortlist.find(item => item.idea === 'paired-review' && item.version === 2);
  assert.equal(row.ready, false);
  assert.equal(row.decision, 'not-ready');
  assert.deepEqual(row.blockers, ['dependency-owner-missing']);
  const conflicting = structuredClone(sample);
  conflicting.shortlistReview.proposals.find(item => item.source === 'IDEA-3').population = 'review leads';
  assert.throws(() => checkBundle(conflicting), /Conflicting proposals/);
});
