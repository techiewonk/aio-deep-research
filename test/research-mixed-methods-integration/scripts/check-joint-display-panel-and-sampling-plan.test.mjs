import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inspectPlan, reviewPanel } from '../../../skills/research-mixed-methods-integration/scripts/check-joint-display-panel-and-sampling-plan.mjs';

const asset = new URL('../../../skills/research-mixed-methods-integration/assets/panel-and-prospective-sampling-fixture.md', import.meta.url);
const text = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n');
const blocks = [...text.matchAll(/^```mixed-methods-integration-v1\n([\s\S]*?)\n```$/gm)];
assert.equal(blocks.length, 1);
const fixture = JSON.parse(blocks[0][1]);
const at = (root, pointer) => pointer.slice(1).split('/').reduce((current, key) => {
  assert.ok(Object.hasOwn(current, key), `Missing fixture locator ${pointer}`);
  return current[key];
}, root);
const codes = receipt => receipt.issues.map(issue => issue.code);

test('panel receipt preserves failed pretrends and discordant interview evidence; no causal conclusion', () => {
  const { display, inference } = reviewPanel(fixture.panel);
  assert.equal(display.relationship, 'discordant');
  assert.deepEqual(display.questionPair, ['Q1', 'Q1']);
  assert.equal(display.quantitative.contrast, 6);
  assert.equal(display.quantitative.direction, 'up');
  assert.equal(display.quantitative.pretrend.status, 'failed');
  assert.equal(display.quantitative.pretrend.gap, 4);
  assert.deepEqual(display.quantitative.pretrend.locators.map(loc => at(fixture, loc)), [6, 12, 20, 22]);
  assert.deepEqual(display.quantitative.locators.map(loc => at(fixture, loc)), [12, 20, 22, 24]);
  assert.equal(display.qualitative.finding, at(fixture, display.qualitative.locator).finding);
  assert.equal(display.qualitative.direction, 'down');
  assert.equal(inference.seededClaim, at(fixture, inference.locator));
  assert.equal(inference.decision, 'withhold');
  assert.equal(inference.claimCeiling, 'descriptive-only');
  assert.deepEqual(inference.blockers, ['pre-period-divergence']);

  const agreeing = structuredClone(fixture.panel);
  agreeing.interview.direction = 'up';
  agreeing.interview.finding = 'The interview record describes perceived improvement.';
  assert.equal(reviewPanel(agreeing).display.relationship, 'same-direction');
  assert.equal(reviewPanel(agreeing).inference.decision, 'withhold');
  agreeing.treated.scores[0] = 10;
  assert.equal(reviewPanel(agreeing).display.quantitative.pretrend.gap, 0);
  assert.deepEqual(reviewPanel(agreeing).inference.blockers, ['identification-not-established']);
});

test('early interviews break sequential selection and require a separate contextual checkpoint', () => {
  const plan = structuredClone(fixture.plan);
  Object.assign(plan.interviews, structuredClone(fixture.variants.earlyInterviews));
  const receipt = inspectPlan(plan);
  assert.equal(receipt.design, 'explanatory-sequential');
  assert.equal(receipt.status, 'contextual-fallback');
  assert.deepEqual(receipt.issues[0].locators.map(loc => at({ plan }, loc)), [2, 3]);
  assert.deepEqual(codes(receipt), ['interviews-before-selection-evidence', 'selection-not-between-results-and-interviews']);
  assert.equal(receipt.selection, null);
  assert.deepEqual(receipt.checkpoint, { kind: 'compare-strands', plannedAt: 8, at: 10, treatment: 'contextual-only', pooling: false });
  assert.equal(receipt.display.qualitative.sampleRole, 'contextual-only');
  assert.equal(receipt.display.qualitative.finding, at({ plan }, receipt.display.qualitative.locator).finding);
  assert.equal(receipt.display.relationship, 'discordant');
  plan.fallback.at = plan.integration.at;
  const blocked = inspectPlan(plan);
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.display, null);
  assert.ok(codes(blocked).includes('no-valid-revised-checkpoint'));
});

test('two mapped questions require measures and a declared comparison after both strands are ready', () => {
  const plan = structuredClone(fixture.plan);
  const receipt = inspectPlan(plan);
  assert.equal(receipt.status, 'ready-for-comparison');
  assert.equal(receipt.mapping.length, 2);
  for (const { locator, ...row } of receipt.mapping) {
    assert.deepEqual(row, at(fixture, locator));
    for (const field of ['source', 'instrument', 'measure', 'analysis']) assert.ok(row[field]);
  }
  assert.deepEqual(receipt.checkpoint, { kind: 'compare-strands', at: 8 });
  assert.deepEqual(receipt.display.questionPair, ['Q1', 'Q2']);
  const earlyCheckpoint = structuredClone(plan);
  earlyCheckpoint.integration.at = 6;
  assert.deepEqual(codes(inspectPlan(earlyCheckpoint)), ['comparison-before-both-ready']);

  delete plan.questions.find(row => row.id === fixture.variants.missingMeasureQuestion).measure;
  const blocked = inspectPlan(plan);
  assert.deepEqual(blocked, { status: 'blocked', display: null, issues: [
    { code: 'missing-measure', question: 'Q2', locator: '/plan/questions/1/measure' },
  ] });
});

test('prospectively bound discrepancy rule selects from the pilot, unlike concurrent sampling', () => {
  const plan = structuredClone(fixture.plan);
  const receipt = inspectPlan(plan);
  const { selection, display } = receipt;
  assert.equal(receipt.status, 'ready-for-comparison');
  assert.equal(receipt.priority, 'quantitative');
  assert.equal(selection.ruleId, 'gap-v1');
  assert.equal(at(fixture, selection.ruleLocator).minGap, 5);
  assert.deepEqual([selection.boundAt, selection.evidenceReadyAt, selection.selectedAt, plan.interviews.startAt], [1, 3, 4, 5]);
  assert.deepEqual(selection.records.map(({ id, gap }) => [id, gap]), [['station-b', 7], ['station-c', 5]]);
  assert.deepEqual(selection.records.map(({ locator }) => at(fixture, locator).change), [-1, 1]);
  assert.equal(display.quantitative.meanChange, 2);
  assert.equal(display.qualitative.finding, at(fixture, display.qualitative.locator).finding);
  assert.equal(display.relationship, 'discordant');

  const invalid = structuredClone(plan);
  invalid.sampling.selected = ['station-a', 'station-b'];
  assert.deepEqual(codes(inspectPlan(invalid)), ['sample-violates-discrepancy-rule']);
  const lateRule = structuredClone(plan);
  lateRule.sampling.boundAt = lateRule.interviews.startAt;
  assert.ok(codes(inspectPlan(lateRule)).includes('rule-not-bound-prospectively'));
  assert.equal(inspectPlan(lateRule).selection, null);

  plan.design = 'concurrent';
  plan.priority = 'equal';
  assert.deepEqual(codes(inspectPlan(plan)), ['invalid-independent-sample']);
  plan.sampling = structuredClone(fixture.variants.concurrentSampling);
  Object.assign(plan.interviews, structuredClone(fixture.variants.earlyInterviews));
  plan.interviews.finding.finding = 'The independently sampled interview record describes less ease.';
  const concurrent = inspectPlan(plan);
  assert.equal(concurrent.status, 'ready-for-comparison');
  assert.equal(concurrent.selection.kind, 'independent-frame');
  assert.ok(concurrent.selection.selectedAt < plan.pilot.readyAt);
  assert.equal(at({ plan }, concurrent.selection.records[0].locator), 'station-a');
  assert.equal(concurrent.selection.evidenceReadyAt, undefined);
  assert.equal(concurrent.display.relationship, 'discordant');
});
