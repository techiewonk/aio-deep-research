import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import * as legacy from '../../skills/research-study-screening/scripts/check-screening-and-reporting-receipts.mjs';
import * as canonical from '../../skills/research-study-screening/scripts/check-screening-and-reporting-receipts.mjs';

const { compareCoverage, eligibilityReceipt, mergeScreeningShards, reconcileReporting } = canonical;

test('the published ESM helper retains exactly the original named exports', () => {
  assert.deepEqual(Object.keys(legacy), ['compareCoverage', 'eligibilityReceipt', 'mergeScreeningShards', 'reconcileReporting']);
  assert.deepEqual(legacy, canonical);
});

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => sha(JSON.stringify(value));
const bytes = value => Buffer.from(JSON.stringify(value));
const skill = new URL('../../skills/research-study-screening/', import.meta.url);

function eligibility() {
  const criteria = [{ id: 'age', rule: 'Adults only' }, { id: 'duration', rule: 'Record completion time' },
    { id: 'task', rule: 'Paper folding only' }];
  const protocol = { criteria, revision: digest(criteria) };
  const precedence = ['duration', 'age', 'task'];
  function report(id, failed) {
    const pages = [`${id}: age group; timing method; craft task.`];
    const revision = digest(pages);
    return { id, abstract: null, fullText: { pages, revision }, review: { protocolRevision: protocol.revision,
      assessments: ['task', 'age', 'duration'].map(criterionId => ({ criterionId,
        judgment: failed.includes(criterionId) ? 'not-met' : 'met', revision, page: 1, quote: pages[0] })) } };
  }
  return { schemaVersion: 1, protocol, precedence, reports: [report('fold-a', ['age', 'duration']),
    report('fold-b', ['age', 'task']), { id: 'fold-c', abstract: null, fullText: null, review: null }] };
}

test('F1 eligibility original: retain all overlapping reasons on two papers and hold unavailable evidence', () => {
  const fixture = eligibility();
  const result = eligibilityReceipt(fixture, digest([fixture.protocol.revision, fixture.precedence]));
  assert.deepEqual(result.reports.map(row => [row.id, row.eligibility.decision, row.observedReasons.map(r => r.criterionId), row.primaryReason]), [
    ['fold-a', 'exclude', ['age', 'duration'], 'duration'], ['fold-b', 'exclude', ['task', 'age'], 'age'],
    ['fold-c', 'pending', [], null],
  ]);
  assert.equal(result.reports[2].eligibility.reason, 'full-text-unavailable');
});

test('F1 eligibility consolidated: observed locators survive assessment reordering; precedence itself remains frozen', () => {
  const fixture = eligibility();
  const frozen = digest([fixture.protocol.revision, fixture.precedence]);
  fixture.reports[0].review.assessments.reverse();
  const [a, b, c] = eligibilityReceipt(fixture, frozen).reports;
  assert.deepEqual(a.observedReasons, fixture.reports[0].review.assessments.filter(r => r.judgment === 'not-met'));
  assert.deepEqual(b.observedReasons, fixture.reports[1].review.assessments.filter(r => r.judgment === 'not-met'));
  assert.deepEqual([a.primaryReason, b.primaryReason, c.eligibility.decision], ['duration', 'age', 'pending']);
  fixture.precedence.reverse();
  assert.throws(() => eligibilityReceipt(fixture, frozen), /Frozen precedence mismatch/);
});

function shardFixture() {
  const file = new URL('assets/dual-worklist.json', skill);
  const fixtureBytes = readFileSync(file);
  const { protocolRevision, stage, records } = JSON.parse(fixtureBytes);
  const context = { protocolRevision, stage };
  const additional = ['omitted', 'duplicate', 'stale'].map(id => ({ id, sourceRevision: 'abstract-v2' }));
  const manifest = { schemaVersion: 1, ...context, records: [...records.map(({ id, sourceRevision }) => ({ id, sourceRevision })), ...additional] };
  const shards = [{ id: 'left', ...context, records: [records[0], additional[1]] },
    { id: 'right', ...context, records: [records[1], additional[1], { ...additional[2], sourceRevision: 'abstract-v1' }] }];
  return { file, fixtureBytes, manifest, shards };
}

test('F1 shards original: preserve the exact valid pair for existing digest-bound adjudication', () => {
  const { file, fixtureBytes, manifest, shards } = shardFixture();
  const { issues, worklist, ledgerEligibleWorklist } = mergeScreeningShards(manifest, shards, digest(manifest));
  assert.deepEqual(issues.map(issue => [issue.code, issue.id]), [['stale-source', 'stale'], ['omitted', 'omitted'], ['duplicate-assignment', 'duplicate']]);
  assert.deepEqual(worklist, JSON.parse(fixtureBytes));
  const result = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('scripts/review-pairs.mjs', skill)), fileURLToPath(file)], { encoding: 'utf8' }));
  const differing = worklist.records[1];
  const expectedPair = digest([differing.id, worklist.protocolRevision, worklist.stage, differing.sourceRevision,
    ...[differing.first, differing.second].map(row => [row.reviewerId, row.decision, row.reason])]);
  assert.equal(result.inputSha256, sha(fixtureBytes));
  assert.deepEqual(result.audit.map(row => row.code), ['reviewers-agree', 'adjudication-needed']);
  assert.equal(result.audit[1].pairSha256, expectedPair);
  assert.equal(result.records[1].decision, 'pending');
  assert.equal(ledgerEligibleWorklist, null);
});

test('F1 shards consolidated: omitted, duplicate and stale source block use of the partial replay for totals', () => {
  const { manifest, shards } = shardFixture();
  const frozen = digest(manifest);
  const receipt = mergeScreeningShards(manifest, shards, frozen);
  assert.deepEqual(receipt.issues, [{ code: 'stale-source', id: 'stale', shardId: 'right' },
    { code: 'omitted', id: 'omitted' }, { code: 'duplicate-assignment', id: 'duplicate', shardIds: ['left', 'right'] }]);
  assert.equal(receipt.ledgerEligibleWorklist, null);
  const [omitted, duplicate, stale] = manifest.records.slice(-3);
  shards[0].records.push({ ...omitted, first: null, second: null });
  shards[1].records.splice(1, 2, { ...stale, first: null, second: null });
  const repaired = mergeScreeningShards(manifest, shards, frozen);
  assert.deepEqual(repaired.issues, []);
  assert.deepEqual(repaired.ledgerEligibleWorklist.records.map(row => row.id), manifest.records.map(row => row.id));
  assert.equal(repaired.ledgerEligibleWorklist.records.find(row => row.id === duplicate.id).first, undefined);
  manifest.records.pop();
  assert.throws(() => mergeScreeningShards(manifest, shards, frozen), /Frozen manifest mismatch/);
});

function intake() {
  const older = { schemaVersion: 1, protocolRevision: 'paper-v1', asOf: '2025-01-10',
    denominators: { database: { include: 1, exclude: 1, pending: 1 } }, records: [
      { id: 'r1', sourceClass: 'database', status: 'pending' },
      { id: 'r2', sourceClass: 'supplement', status: 'include' },
    ] };
  const newer = structuredClone(older);
  newer.asOf = '2025-02-10';
  newer.records[0].status = 'include';
  newer.records.push({ id: 'r3', sourceClass: 'database', status: 'include' });
  return [bytes(older), Buffer.from(JSON.stringify(newer, null, 2) + '\n')];
}

test('F1 coverage original (dated views): filter database, reconcile totals and label the older snapshot', () => {
  const [older, newer] = intake();
  const result = compareCoverage(newer, older, 'database');
  assert.deepEqual(result.map(row => [row.asOf, row.selected, row.unselected, row.total, row.stale]), [
    ['2025-02-10', 2, 1, 3, false], ['2025-01-10', 1, 1, 2, true],
  ]);
  assert.deepEqual(result.map(row => row.counts), [{ include: 2, exclude: 0, pending: 0 }, { include: 0, exclude: 0, pending: 1 }]);
});

test('F1 coverage original (exact ledger): bind exact bytes and flag computed counts over the declared status denominator', () => {
  const [older, newer] = intake();
  const [, report] = compareCoverage(older, newer, 'database');
  assert.equal(report.ledgerSha256, sha(newer));
  assert.notEqual(report.ledgerSha256, digest(JSON.parse(newer)));
  assert.deepEqual(report.overDenominator, [{ status: 'include', count: 2, denominator: 1 }]);
});

test('F1 coverage consolidated: reconcile filtered totals and return exceedance data, not an alert or action', () => {
  const result = compareCoverage(...intake(), 'database');
  assert.deepEqual(result.map(row => [row.sourceClass, row.stale, row.overDenominator]), [
    ['database', true, []], ['database', false, [{ status: 'include', count: 2, denominator: 1 }]],
  ]);
  for (const row of result) {
    assert.equal(row.total, row.selected + row.unselected);
    assert.equal(row.selected, Object.values(row.counts).reduce((a, b) => a + b, 0));
    assert.equal(Object.hasOwn(row, 'alert'), false);
  }
});

function reporting() {
  const handoff = { schemaVersion: 1, kind: 'search-screening-handoff', protocolSha256: sha('paper-folding protocol'),
    exports: [
      { id: 'database', exportSha256: sha('fictional database export'), status: 'complete', recordIds: ['db-1', 'db-2'] },
      { id: 'other-methods', exportSha256: sha('fictional supplementary export'), status: 'complete', recordIds: ['sup-1', 'sup-2'] },
    ],
    links: [['database', 'db-1', 'fold-report-1'], ['database', 'db-2', 'fold-report-2'],
      ['other-methods', 'sup-1', 'fold-report-1'], ['other-methods', 'sup-2', 'fold-report-3']]
      .map(([exportId, recordId, reportId]) => ({ exportId, recordId, reportId, basis: 'Fictional report identity' })),
    reports: ['fold-report-1', 'fold-report-2', 'fold-report-3'].map((id, index) => ({ id, revisionSha256: sha(id),
      titleAbstract: 'include', fullText: 'include', studyId: index < 2 ? 'fold-study-a' : 'fold-study-b' })),
  };
  const handoffBytes = bytes(handoff);
  const checked = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL('scripts/check-search-handoff.mjs', skill))],
    { input: handoffBytes, encoding: 'utf8' }));
  assert.equal(checked.includedStudies, null);
  const crosswalk = { schemaVersion: 1, handoffSha256: sha(handoffBytes),
    flowStudyIds: ['fold-study-a', 'fold-study-b'],
    synthesis: ['fold-study-b', 'fold-study-a'].map(studyId => ({ studyId, estimandId: 'completion-seconds' })),
    appraisals: [{ studyId: 'fold-study-a', locator: 'Fictional checklist A / methods' },
      { studyId: 'fold-study-b', locator: 'Fictional checklist B / methods' }],
    sensitivities: [{ id: 'omit-short-session', retainedStudyIds: ['fold-study-a'],
      omissions: [{ studyId: 'fold-study-b', reason: 'Single short session in this sensitivity scenario.' }] }],
    registrationDisclosure: null,
  };
  return { handoffBytes, checked, crosswalk, run: (proposed = crosswalk) => reconcileReporting(handoffBytes, checked, proposed) };
}

const expectedFlow = { records: 4, reports: 3, duplicateRecordLinks: 1, includedReports: 3, includedStudies: 2 };

test('F2 reporting original (streams): reconcile database and other methods but leave missing registration open', () => {
  const { run, crosswalk } = reporting();
  const receipt = run();
  assert.deepEqual(receipt.streams, [{ id: 'database', records: 2 }, { id: 'other-methods', records: 2 }]);
  assert.deepEqual(receipt.flow, expectedFlow);
  assert.equal(receipt.synthesisStudyCount, 2);
  assert.deepEqual(receipt.openItems, ['registration-disclosure']);
  assert.equal(receipt.status, 'open');
  crosswalk.registrationDisclosure = 'This fictional review was not registered.';
  assert.equal(run().status, 'declared-crosswalk-reconciled');
});

test('F2 reporting original (sensitivity): distinct reports of one study and a supplementary stream do not inflate synthesis', () => {
  const { run, crosswalk } = reporting();
  const receipt = run();
  assert.deepEqual(receipt.flow, expectedFlow);
  assert.deepEqual(receipt.studyIds, ['fold-study-a', 'fold-study-b']);
  assert.deepEqual(receipt.sensitivities[0], { id: 'omit-short-session', retainedStudyIds: ['fold-study-a'],
    omissions: [{ studyId: 'fold-study-b', reason: 'Single short session in this sensitivity scenario.' }] });
  crosswalk.synthesis[0].studyId = 'outside-study';
  assert.throws(() => run(), /Synthesis must name each included study exactly once/);
});

test('F2 reporting original (estimands): bind two checklist IDs and require a linked no-pool rationale for a mismatch', () => {
  const { run, crosswalk } = reporting();
  assert.equal(run().estimandCheck, 'common');
  assert.deepEqual(run().studyIds, crosswalk.appraisals.map(row => row.studyId));
  crosswalk.synthesis[0].estimandId = 'folds-per-session';
  assert.throws(() => run(), /Mismatched declared estimands/);
  crosswalk.noPool = { reason: 'Counting folds per session is not timing completion.', sensitivityId: 'not-recorded' };
  assert.throws(() => run(), /valid sensitivity link/);
  crosswalk.noPool.sensitivityId = 'omit-short-session';
  const receipt = run();
  assert.equal(receipt.estimandCheck, 'mismatched');
  assert.deepEqual(receipt.noPool, crosswalk.noPool);
});

test('F2 reporting original (appraisal): reject a study double-count from two reports and a missing required appraisal separately', () => {
  const { run, crosswalk } = reporting();
  crosswalk.flowStudyIds.unshift('fold-study-a');
  assert.throws(() => run(), /Flow must name each included study exactly once/);
  crosswalk.flowStudyIds.shift();
  crosswalk.appraisals.shift();
  assert.throws(() => run(), /Missing or invalid required study appraisal/);
});

test('F2 reporting consolidated: shared unique-study total and independent unknown-study and appraisal blockers', () => {
  const { run, crosswalk, handoffBytes, checked } = reporting();
  crosswalk.registrationDisclosure = 'This fictional review was not registered.';
  const receipt = run();
  assert.equal(receipt.flow.includedReports, 3);
  assert.equal(receipt.flow.includedStudies, receipt.synthesisStudyCount);
  assert.equal(receipt.synthesisStudyCount, 2);
  assert.equal(receipt.status, 'declared-crosswalk-reconciled');
  assert.equal(receipt.crosswalkSha256, digest(crosswalk));
  const unknown = structuredClone(crosswalk);
  unknown.synthesis[0].studyId = 'outside-study';
  assert.throws(() => run(unknown), /Synthesis must name each included study exactly once/);
  crosswalk.appraisals.pop();
  assert.throws(() => run(), /Missing or invalid required study appraisal/);
  assert.throws(() => reconcileReporting(Buffer.concat([handoffBytes, Buffer.from('\n')]), checked, crosswalk), /exact handoff bytes/);
});
