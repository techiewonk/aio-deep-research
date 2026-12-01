import assert from 'node:assert/strict';
import test from 'node:test';
import { checkReachability, triageOpportunity } from '../../skills/research-skill-audit/scripts/check-catalog-and-opportunity-audit.mjs';
import { auditDocReferences, reviewIntake } from '../../skills/research-skill-audit/scripts/check-documentation-inventory-and-rule-scope.mjs';
import { proposeRegression, reviewInstructions, reviewStandard } from '../../skills/research-skill-audit/scripts/check-regression-proposals-and-instruction-scope.mjs';

const revision = 'ab'.repeat(20);
const skillDigest = 'ad'.repeat(32);
const route = { revision, existing: { overlaps: true, skills: ['catalog-audit'] }, proposed: 'catalog-check' };
const summary = (id, fixture, pattern, cause = 'missing-check', score = 0) => ({
  id, kind: 'summary', permitted: true, digest: skillDigest, summary: { fixture, pattern, cause, score },
});
const expectedHandoff = 'Pass the pinned catalog to the next check';
const handoff = [summary('handoff-a', 'index-task-a', 'missed-handoff'),
  summary('handoff-b', 'index-task-b', 'missed-handoff', 'missing-check', 1)];
const regressionInput = (pattern, envelopes, expected = expectedHandoff) => ({ ...route, skillDigest, pattern, envelopes, expected });

test('28214186: two missed handoffs justify one edit; a unique typo does not', () => {
  const cases = [...handoff, summary('typo', 'label-task', 'typo')].map(({ id, summary: fields }) => ({
    id, ...fields, outcome: 'failed',
  }));
  const report = triageOpportunity({ ...route, pattern: 'missed-handoff', cases });
  assert.equal(report.decision, 'extend');
  assert.deepEqual(report.existing, ['catalog-audit']);
  assert.deepEqual(report.evidence, ['handoff-a', 'handoff-b']);
  assert.deepEqual(report.deferred, ['typo']);
  assert.equal(triageOpportunity({ ...route, pattern: 'typo', cases }).decision, 'defer');
});

test('5a4a41d3: one stale pointer gets an unapplied documentation correction only', () => {
  const pages = Object.freeze({ 'guide.md': Object.freeze(['overview']), 'catalog.md': Object.freeze(['labels']) });
  const target = Object.freeze({ page: 'guide.md', anchor: 'labels' });
  const candidate = Object.freeze({ page: 'catalog.md', anchor: 'labels' });
  const stale = Object.freeze({ at: 'local-guide.md:6', kind: 'local', target, candidate });
  assert.deepEqual(auditDocReferences({ pages, references: [stale] }), [
    { at: stale.at, status: 'broken-local', target, proposal: candidate },
  ]);
  assert.equal(auditDocReferences({ pages, references: [{ ...stale, target: candidate }] })[0].status, 'valid-local');
  assert.equal(stale.target.page, 'guide.md');
  const pointer = summary('stale-pointer', 'guide-link', 'stale-pointer');
  assert.equal(proposeRegression(regressionInput('stale-pointer', [pointer])).regression, null);
});

test('5e5c7a65: two stale snapshots justify extending the existing skill; timeout is deferred', () => {
  const pattern = 'stale-snapshot';
  const snapshots = [summary('old-a', 'catalog-a', pattern), summary('old-b', 'catalog-b', pattern)];
  const timeout = summary('timeout', 'catalog-c', pattern, 'transient-outage');
  const input = regressionInput(pattern, [...snapshots, timeout], 'Reject an older catalog snapshot');
  const report = proposeRegression(input);
  assert.equal(report.decision, 'extend');
  assert.deepEqual(report.existing, ['catalog-audit']);
  assert.deepEqual(report.regression.evidence.map(row => row.id), ['old-a', 'old-b']);
  assert.deepEqual(report.deferred, ['timeout']);
  assert.equal(proposeRegression({ ...input, envelopes: [snapshots[0], timeout] }).regression, null);
});

test('65caaa51: regression evidence is independent and tied to one exact skill digest', () => {
  const input = regressionInput('missed-handoff', handoff);
  const report = proposeRegression(input);
  assert.equal(report.execution, 'not-performed');
  assert.equal(report.changes, 'not-applied');
  assert.deepEqual(report.regression, {
    status: 'proposed', skillDigest, pattern: 'missed-handoff', expected: expectedHandoff,
    rationale: 'Independent fixtures for the pinned skill repeat the same failure pattern.',
    evidence: [{ id: 'handoff-a', fixture: 'index-task-a', score: 0 }, { id: 'handoff-b', fixture: 'index-task-b', score: 1 }],
  });
  const rerun = { ...handoff[0], id: 'rerun' };
  const otherDigest = { ...handoff[1], digest: 'bc'.repeat(32) };
  const rejected = proposeRegression({ ...input, envelopes: [handoff[0], rerun, otherDigest] });
  assert.equal(rejected.decision, 'defer');
  assert.equal(rejected.regression, null);
  assert.deepEqual(rejected.blocked, ['handoff-b']);
});

test('dc3f2b3a: use two permitted scores without reading any disallowed or raw record', () => {
  const unread = (id, kind, permitted) => ({ id, kind, permitted, digest: skillDigest,
    get summary() { assert.fail(`accessed blocked record ${id}`); },
    get trace() { assert.fail(`accessed raw trace ${id}`); },
  });
  const allowed = handoff.map(record => ({ ...record, get trace() { assert.fail('accessed raw trace'); } }));
  const input = regressionInput('missed-handoff', [allowed[0], unread('private-trace', 'trace', false),
    unread('denied-summary', 'summary', false), unread('raw-only', 'trace', true), allowed[1]]);
  const report = proposeRegression(input);
  assert.deepEqual(report.blocked, ['private-trace', 'denied-summary', 'raw-only']);
  assert.deepEqual(report.regression.evidence.map(({ score }) => score), [0, 1]);
  const passing = summary('passing', 'index-task-b', 'missed-handoff', 'missing-check', 2);
  assert.equal(proposeRegression({ ...input, envelopes: [allowed[0], passing] }).decision, 'defer');
});

test('b9a06dd4: pinned inert bundle remains in manual review without clearance', () => {
  const manifest = 'labels/manifest.txt';
  const missing = 'labels/reference.txt';
  const report = reviewIntake({ revision: skillDigest, baseline: { revision: 'af'.repeat(32), scopes: ['labels'] },
    proposed: { path: manifest, scopes: ['labels', 'folders'], get body() { assert.fail('read inert bundle body'); } },
    provenance: 'recorded', resources: [{ path: missing, status: 'unreadable',
      get body() { assert.fail('read unavailable resource'); } }],
  });
  assert.equal(report.revision, skillDigest);
  assert.equal(report.baselineRevision, 'af'.repeat(32));
  assert.deepEqual(report.findings, [
    { code: 'scope-expansion', path: manifest, count: 1 }, { code: 'unreadable-resource', path: missing },
  ]);
  assert.equal(report.disposition, 'manual-review-required');
  assert.equal(report.approval, 'not-granted');
  assert.equal(report.execution, 'not-performed');
  assert.equal(report.installation, 'not-performed');
});

test('1ee4c7c5: declared precedence scopes the child conflict without guessing host behavior', () => {
  const root = 'AGENTS.md';
  const nested = 'analysis/AGENTS.md';
  const child = 'analysis/table.txt';
  const sibling = 'analysis-notes/table.txt';
  const files = [{ path: root, lines: ['labels = compact'] },
    { path: nested, lines: ['# Local instructions', 'labels = wide'] }];
  const input = { files, precedence: [nested, root], paths: [child, sibling] };
  const report = reviewInstructions({ ...input, replacement: {
    path: nested, line: 2, before: 'labels = wide', after: 'labels = compact',
  } });
  assert.deepEqual(report.conflicts, [{ setting: 'labels', scopes: [child], at: [`${nested}:2`, `${root}:1`] }]);
  assert.deepEqual(report.applicability, [
    { path: child, effective: [{ setting: 'labels', value: 'wide', at: `${nested}:2` }], notApplicable: [] },
    { path: sibling, effective: [{ setting: 'labels', value: 'compact', at: `${root}:1` }], notApplicable: [`${nested}:2`] },
  ]);
  assert.deepEqual(report.proposal, { status: 'not-applied',
    diff: '--- a/analysis/AGENTS.md\n+++ b/analysis/AGENTS.md\n@@ -2,1 +2,1 @@\n-labels = wide\n+labels = compact\n' });
  assert.equal(report.hostBehavior, 'untested');
  assert.equal(files[1].lines[1], 'labels = wide');
  assert.equal(reviewInstructions({ ...input, precedence: [root, nested] }).applicability[0].effective[0].at, `${root}:1`);
  assert.deepEqual(reviewInstructions({ ...input, files: [files[0], { path: nested, lines: ['# Local instructions', 'labels = compact'] }] }).conflicts, []);
});

test('6d0acacc: only generated files in the narrower scope are exempt; missing index entries convey no contents', () => {
  const rule = { scope: 'analysis', at: 'standards/style.md:3' };
  const exception = { scope: 'analysis/generated', at: 'standards/style.md:7' };
  const fixture = (path, generated) => ({ path, generated, claimedExempt: true });
  const report = reviewStandard({ rule, exception, fixtures: [fixture('analysis/generated/handmade.txt', false),
    fixture('analysis/generated/draft.txt', true), fixture('analysis/generated-extra/table.txt', true),
    fixture('notes/table.txt', false)], standards: ['standards/style.md', 'standards/unlisted.md'], index: ['standards/style.md'],
  });
  assert.deepEqual(report, { incorrectExemptions: ['analysis/generated/handmade.txt', 'analysis/generated-extra/table.txt']
    .map(path => ({ path, ruleAt: rule.at, exceptionAt: exception.at })),
  unindexed: [{ path: 'standards/unlisted.md', contents: 'not-inferred' }] });
});

test('82e658a6: locate duplicate and unique restrictions; reject the late move and verify the alternate route', () => {
  const resources = { 'AGENTS.md': [{ restriction: 'record-source' }, { restriction: 'keep-empty-row' }],
    'reminder.md': [{ restriction: 'record-source' }] };
  const action = { action: 'accept-label' };
  const entry = [{ link: 'reminder.md' }, action, { link: 'AGENTS.md' }];
  const check = entry => checkReachability({ entry, resources, action: action.action });
  const [duplicate, unique] = check(entry);
  assert.deepEqual(duplicate.locations, [{ path: 'AGENTS.md', line: 1 }, { path: 'reminder.md', line: 1 }]);
  assert.equal(duplicate.status, 'before-action');
  assert.deepEqual(unique, { restriction: 'keep-empty-row', locations: [{ path: 'AGENTS.md', line: 2 }],
    links: [3], status: 'late' });
  const proposed = check([entry[0], entry[2], action]);
  assert.deepEqual(proposed[1], { ...unique, links: [2], status: 'before-action' });
});
