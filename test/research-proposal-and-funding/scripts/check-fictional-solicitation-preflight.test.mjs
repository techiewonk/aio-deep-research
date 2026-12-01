import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadExamples, preflight, reviewExportResponse } from '../../../skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs';

const examples = loadExamples();

test('the released solicitation command preserves exports, all example receipts and usage errors', async () => {
  const root = new URL('../../../', import.meta.url);
  const directory = 'skills/research-proposal-and-funding/scripts';
  const old = `${directory}/check-fictional-solicitation-preflight.mjs`;
  const canonical = `${directory}/check-fictional-solicitation-preflight.mjs`;
  assert.deepEqual(await import(new URL(old, root)), await import(new URL(canonical, root)));
  const run = (script, args) => {
    const { error, status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], {
      cwd: root, encoding: 'utf8', timeout: 5000,
    });
    assert.ifError(error);
    return { status, stdout, stderr };
  };
  for (const [id, fixture] of Object.entries(examples)) {
    const report = fixture.response ? reviewExportResponse(fixture) : preflight(fixture);
    const actual = run(old, [id]);
    assert.equal(actual.status, report.status === 'blocked' ? 1 : 0);
    assert.equal(actual.stderr, '');
    assert.deepEqual(JSON.parse(actual.stdout), report);
    assert.deepEqual(actual, run(canonical, [id]));
  }
  for (const args of [[], ['unknown-example'], ['nsfc-track', 'unexpected']]) {
    const actual = run(old, args);
    assert.equal(actual.status, 2);
    assert.deepEqual(actual, run(canonical, args));
  }
});

const receipt = id => preflight(examples[id]);
const blocked = checks => checks.filter(row => row.status === 'blocked')
  .map(({ code, clause, path, observed }) => [code, clause, path, observed]);

test('F-a38b4f341dfca041 nsfc-track: dated alternate format does not satisfy the intended track', () => {
  const report = receipt('nsfc-track');
  assert.deepEqual(report.call, { id: 'mock-nsfc-general', revision: 'v2', date: '2029-02-12' });
  assert.deepEqual(report.alternateFormat.call, { id: 'mock-nsfc-early', revision: 'v1', date: '2028-02-15' });
  assert.deepEqual(report.alternateFormat.checks.map(row => [row.clause, row.status]), [['E1.1', 'matched']]);
  assert.deepEqual(blocked(report.draft), [
    ['wrong-section', 'G2.1', 'section.heading', 'Learning Plan'],
    ['missing-disclosure', 'G2.2', 'disclosure.contributions', null],
  ]);
  assert.equal(report.approval, 'not-determined');
});

test('F-a38b4f341dfca041 generic: intake stops early; matching intake exposes two independent draft blockers', () => {
  const rejected = receipt('generic-intake');
  const draft = receipt('generic-draft');
  assert.deepEqual(rejected.call, draft.call);
  assert.deepEqual(blocked(rejected.intake), [['applicant-kind-mismatch', 'I1', 'applicant.kind', 'hobby club']]);
  assert.equal(rejected.draftStatus, 'not-reviewed');
  assert.deepEqual(rejected.draft, []);
  assert.equal(draft.intake[0].status, 'matched');
  assert.deepEqual(blocked(draft.draft), [
    ['page-limit', 'D1', 'narrative.pages', 5],
    ['disallowed-cost', 'D2', 'budget.line-02.category', 'gift cards'],
  ]);
  const repaired = structuredClone(examples['generic-draft']);
  repaired.packet.narrative.pages = 4;
  assert.deepEqual(blocked(preflight(repaired).draft).map(row => row[0]), ['disallowed-cost']);
  repaired.packet.narrative.pages = 5;
  repaired.packet.budget['line-02'].category = 'ink';
  assert.deepEqual(blocked(preflight(repaired).draft).map(row => row[0]), ['page-limit']);
});

test('F-a38b4f341dfca041 NSF: distinct merit and impact evidence cannot substitute for annex or approval record', () => {
  const report = receipt('nsf-merit-impact');
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.draft.slice(0, 2).map(row => [row.code, row.path, row.observed, row.status]), [
    ['intellectual-merit', 'narrative.intellectualMerit.methods', 'Compare two arrangements of map labels.', 'matched'],
    ['broader-impacts', 'narrative.broaderImpacts.sharing', 'Plan to share a reusable paper-map template.', 'matched'],
  ]);
  const missing = [
    ['missing-annex', 'A1', 'annexes.mapMaterials', null],
    ['approval-unrecorded', 'A2', 'internalReview.approvalRecord', null],
  ];
  assert.deepEqual(blocked(report.draft), missing);
  const repaired = structuredClone(examples['nsf-merit-impact']);
  repaired.packet.annexes.mapMaterials = 'mock annex';
  assert.deepEqual(blocked(preflight(repaired).draft), missing.slice(1));
  delete repaired.packet.annexes.mapMaterials;
  repaired.packet.internalReview.approvalRecord = 'mock approval record';
  assert.deepEqual(blocked(preflight(repaired).draft), missing.slice(0, 1));
});

test('F-a38b4f341dfca041 general program: abstract entries disagree and heading is obsolete', () => {
  const { draft } = receipt('bilingual-general');
  assert.deepEqual(blocked(draft), [
    ['abstract-disagreement', 'B1', 'abstract.en.arms', '2'],
    ['obsolete-heading', 'B2', 'section.heading', 'Methods Plan'],
  ]);
  assert.deepEqual([draft[0].otherPath, draft[0].otherObserved, draft[1].expected], ['abstract.zh.arms', '3', 'Approach']);
});

test('F-c353202cc30c1f1d Horizon: partner blockers are separate from evaluator links', () => {
  const { draft } = receipt('horizon-consortium');
  assert.deepEqual(blocked(draft), [
    ['unverified-partner-role', 'H3.1', 'partners.print.roleVerification', null],
    ['ineligible-partner-cost', 'H4.2', 'partners.print.cost.category', 'gift cards'],
  ]);
  assert.equal(draft[0].otherObserved, 'print templates');
  assert.deepEqual(draft.slice(0, 2).map(row => row.wording), [
    "The print partner's assigned role must have a verification record.",
    'The print partner may charge paper or ink only.',
  ]);
  assert.deepEqual(draft.slice(2).map(row => [row.code, row.clause, row.path, row.status]), [
    ['excellence', 'H6.1', 'narrative.excellence.comparison', 'matched'],
    ['impact', 'H6.2', 'narrative.impact.sharing', 'matched'],
    ['implementation', 'H6.3', 'narrative.implementation.workAllocation', 'matched'],
  ]);
});

test('F-c353202cc30c1f1d NSSFC: blind-copy leak and inapplicable field do not determine approval', () => {
  const report = receipt('nssfc-blind-copy');
  assert.deepEqual(blocked(report.draft), [
    ['identity-leak', 'N2.1', 'blindCopy.summary', 'Prepared by [INVENTED-APPLICANT-17] for the paper-map project.'],
    ['inapplicable-category-field', 'N2.4', 'form.fellowshipCategory', 'early-career'],
  ]);
  const repaired = structuredClone(examples['nssfc-blind-copy']);
  repaired.packet.blindCopy.summary = 'A paper-map project.';
  repaired.packet.form.fellowshipCategory = null;
  assert.equal(preflight(repaired).status, 'no-fixture-blockers');
  assert.equal(preflight(repaired).approval, 'not-determined');
  assert.equal(report.approval, 'not-determined');
});

test('F-c353202cc30c1f1d mock mechanism: complete aims do not support a mapped innovation claim', () => {
  const { draft } = receipt('mock-mechanism');
  assert.deepEqual(draft.map(row => [row.clause, row.wording, row.path, row.status]), [
    ['R1', 'Aims: state the objective and the deliverable.', 'narrative.aims.objective', 'matched'],
    ['R2', 'Approach: describe the comparison plan.', 'narrative.approach.plan', 'matched'],
    ['R3', 'Innovation: support the claimed novelty with a comparison reference.', 'narrative.innovation.comparisonReference', 'blocked'],
  ]);
  assert.deepEqual([draft[0].observed, draft[0].otherObserved], ['Compare map layouts.', 'Two paper templates.']);
  assert.deepEqual([draft[2].otherPath, draft[2].otherObserved, draft[2].observed],
    ['narrative.innovation.claim', 'The folded layout is novel.', null]);
});

test('F-c353202cc30c1f1d export response: compare call pins, reject edited export, keep promised fix open', () => {
  const fixture = examples['export-response'];
  const asset = readFileSync(new URL('../../../skills/research-proposal-and-funding/assets/amended-application-preflight.md', import.meta.url));
  const report = reviewExportResponse(fixture, asset);
  assert.equal(report.originalCall.revision, 'v1');
  assert.equal(report.amendedCall.revision, 'v2');
  assert.notEqual(report.originalCall.sha256, report.amendedCall.sha256);
  assert.deepEqual(report.changes.map(({ before, after }) => [before?.clause ?? null, after.clause]),
    [['4.1', '4.1'], [null, '4.2']]);
  assert.equal(report.draft.status, 'unsent');
  assert.equal(report.draft.sha256, report.previousCheck.draftSha256);
  assert.equal(report.status, 'blocked');
  assert.deepEqual(report.reviewerFinding, {
    id: 'reviewer-finding-01', clause: '4.2', exportPath: 'declaration',
    wording: 'Declare any donated materials, or state that none were received.',
    promisedValue: 'No donated materials were received.', observed: null, status: 'open',
  });
  const edited = asset.toString('utf8').replace('"narrativePages":7,"declaration":null',
    '"narrativePages":7,"declaration":"No donated materials were received."');
  assert.throws(() => reviewExportResponse(fixture, Buffer.from(edited)), /SHA-256 pin mismatch: draft/);
});
