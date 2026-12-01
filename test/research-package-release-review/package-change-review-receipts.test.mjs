import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patchReadiness } from '../../skills/research-package-release-review/scripts/check-redistribution-readiness-and-patch-review.mjs';
import { digest } from '../../skills/research-package-release-review/scripts/check-dependency-lock-rollout-and-dispatch-guards.mjs';
import { reviewContribution, reviewDependencyUpdates, reviewOnboarding, routeChange }
  from '../../skills/research-package-release-review/scripts/check-package-change-review-receipts.mjs';

const bytes = text => Buffer.from(text, 'utf8');
const pin = record => digest(JSON.stringify(record));

// All records describe the same fictional classroom packet.
test('patch receipts refuse stale, absent and merely asserted evidence without applying anything', () => {
  const target = { text: 'Count the classroom cards.' };
  const patchA = bytes('Count the blue classroom cards.');
  const patchB = bytes('Count all classroom cards.');
  const scope = { revision: 'classroom-r1', action: 'fixture-edit' };
  const reviewA = { ...scope, patchSha256: digest(patchA), outcome: 'pass' };
  const reviewB = { ...reviewA, patchSha256: digest(patchB) };
  const decision = { ...scope, patchSha256: digest(patchB), outcome: 'allow', authority: 'self-asserted' };
  const rollback = { rollbackPreimage: target.text, rollbackSha256: digest(target.text) };
  for (const [fixture, blockers] of [
    [{ ...rollback, review: reviewA, decision }, ['stale-review-scope', 'authority-unverified']],
    [{ review: reviewB, decision }, ['rollback-preimage-unverified', 'authority-unverified']],
    [{ ...rollback, review: reviewB }, ['decision-scope-unmatched', 'authority-unverified']],
    [{ ...rollback, review: reviewB, decision }, ['authority-unverified']],
  ]) {
    const receipt = patchReadiness({ ...fixture, ...scope, patchBytes: patchB });
    assert.deepEqual(receipt, { patchSha256: digest(patchB), blockers, status: 'not-ready', applied: false });
    assert.equal(target.text, 'Count the classroom cards.');
  }
});

test('the local contribution receipt retains the changed draft pin and suspected overlap', () => {
  const patchBytes = bytes(JSON.stringify({ from: 'worksheet', to: 'worksheets' }));
  const patch = JSON.parse(patchBytes);
  const observed = 'Sort two worksheet.'.replace(patch.from, patch.to);
  const expected = 'Sort two worksheets.';
  const policyBytes = bytes('Check plural labels before sharing draft text.');
  const originalDraft = bytes('Pluralize the worksheet label.');
  const draftBytes = bytes('Pluralize the worksheet label.\r\n');
  const inputs = { patchBytes, policyBytes, draftBytes, candidateDuplicate: 'classroom-note-7',
    verification: { patchSha256: digest(patchBytes), expectedSha256: digest(expected), observedSha256: digest(observed) } };
  const receipt = reviewContribution(inputs, digest(originalDraft));
  assert.deepEqual(receipt, {
    local: { status: 'unsent-local-draft', patchSha256: digest(patchBytes), policySha256: digest(policyBytes),
      draftSha256: digest(draftBytes), localOutputSha256: digest(expected),
      duplicate: { id: 'classroom-note-7', status: 'unconfirmed' }, remoteAction: 'not-run' },
    duplicate: { id: 'classroom-note-7', status: 'unconfirmed' },
    draft: { expectedSha256: digest(originalDraft), observedSha256: digest(draftBytes) },
    blockers: ['draft-bytes-changed', 'duplicate-unconfirmed'], readiness: 'withheld', publication: 'not-run',
  });
  assert.deepEqual(reviewContribution(inputs, digest(draftBytes)).blockers, ['duplicate-unconfirmed']);
  const missingReplay = reviewContribution({ ...inputs, verification: undefined }, digest(originalDraft));
  assert.deepEqual(missingReplay.blockers, ['local-check-missing-or-mismatched', 'draft-bytes-changed', 'duplicate-unconfirmed']);
});

test('valid local links do not excuse superseded target or conflicting quickstarts', () => {
  const catalog = { installOptions: [], skillIds: [], supersededPlugins: { 'card-helper': 'card-guide' } };
  const guide = (id, target) => ({ id, headings: ['first-activity'], links: ['first-activity'], options: [], skills: [],
    quickstarts: [{ goal: 'first-activity', argv: ['toy-package', 'open', target] }] });
  const docs = [guide('intro', 'card-helper'), guide('handout', 'card-guide')];
  const receipt = reviewOnboarding(docs, catalog, pin(catalog));
  assert.deepEqual(receipt.guides.map(row => row.findings), [[], []]);
  assert.deepEqual(receipt.staleTargets, [
    { goal: 'first-activity', document: 'intro', target: 'card-helper', replacement: 'card-guide' },
  ]);
  assert.deepEqual(receipt.duplicates, [{ goal: 'first-activity', status: 'conflicting-quickstarts', examples: [
    { document: 'intro', argv: docs[0].quickstarts[0].argv }, { document: 'handout', argv: docs[1].quickstarts[0].argv },
  ] }]);
  const same = reviewOnboarding([guide('intro', 'card-guide'), docs[1]], catalog, pin(catalog));
  assert.equal(same.duplicates[0].status, 'duplicate-quickstarts');
  assert.deepEqual(same.staleTargets, []);
  assert.equal(receipt.commands, 'not-run');
});

const lock = version => bytes(JSON.stringify({ packages: [
  { name: 'toy-card-guide', version: '1', scope: 'direct' },
  { name: 'toy-tally', version, scope: 'transitive' },
] }));
const baselineLock = lock('1');
const rerun = counts => [`mean:${counts.reduce((sum, count) => sum + count, 0) / counts.length}`];
const frozenRows = ['mean:4'];
const prior = { revision: 'classroom-r1', lockBytes: baselineLock, lockSha256: digest(baselineLock), rows: rerun([2, 4, 6]) };
const snapshot = { complete: true, advisory: { id: 'classroom-count-drift', name: 'toy-tally', version: '1', dueOn: '2025-01-01' } };
const notices = [
  { name: 'toy-card-guide', version: '1' }, ...['1', '2', '3'].map(version => ({ name: 'toy-tally', version })),
].map(row => ({ ...row, license: 'fictional-classroom-license', maintenance: 'current' }));
function update(version, previous, counts) {
  const lockBytes = lock(version);
  const checkedLockSha256 = digest(lockBytes);
  return { id: `update-${version}`, revision: `classroom-lock-${version}`, owner: 'worksheet-steward',
    rollbackRevision: previous.revision, rollbackLockSha256: previous.lockSha256 ?? previous.checkedLockSha256,
    lockBytes, checkedLockSha256, notices, stages: [{ id: 'classroom-mean', rows: rerun(counts), lockSha256: checkedLockSha256 }] };
}
const stillAffected = update('1', prior, [2, 4, 6]);
const first = update('2', prior, [2, 4, 6]);
const second = update('3', first, [2, 4]);
const register = (updates, overrides = {}) => reviewDependencyUpdates({
  snapshot, snapshotSha256: pin(snapshot), reviewOn: '2025-01-02', prior, frozenRows, updates, ...overrides,
});

test('pinned advisory matches the transitive version, but incomplete or changed snapshots cannot clear it', () => {
  assert.deepEqual(register([stillAffected]).receipts[0].advisory, {
    id: 'classroom-count-drift', dueOn: '2025-01-01', affected: true, disposition: 'open',
  });
  const incomplete = { ...snapshot, complete: false };
  const held = register([first], { snapshot: incomplete, snapshotSha256: pin(incomplete) });
  assert.equal(held.snapshot, 'unverified-incomplete');
  assert.equal(held.receipts[0].advisory.affected, false);
  assert.equal(held.receipts[0].advisory.disposition, 'unverified');
  assert.equal(held.receipts[0].result, 'hold');
  assert.equal(register([first], { snapshot: incomplete }).snapshot, 'unverified-pin');
});

test('the comparable mean passes on the first update and nominates only the second for revert', () => {
  const result = register([first, second]);
  assert.deepEqual(result.receipts.map(row => [row.id, row.result, row.advisory.disposition, row.advisory.affected]), [
    ['update-2', 'keep-in-fixture', 'closed-in-fixture', false], ['update-3', 'hold', 'open', false],
  ]);
  assert.equal(result.receipts[1].firstFailingStage, 'classroom-mean');
  assert.equal(result.receipts[1].retainedPriorLockSha256, first.checkedLockSha256);
  assert.equal(result.revertCandidate, 'update-3');
  assert.equal(result.rollback, 'not-run');
});

test('an overdue entry needs a review owner, comparable rerun and the actual prior revision and preimage', () => {
  for (const [overrides, context, blocker] of [
    [{ owner: '' }, {}, 'owner-missing'],
    [{ stages: [] }, {}, 'comparable-rerun-missing-or-mismatched'],
    [{ rollbackRevision: 'other' }, {}, 'rollback-revision-unverified'],
    [{ rollbackLockSha256: first.checkedLockSha256 }, {}, 'rollback-revision-unverified'],
    [{}, { prior: { ...prior, lockBytes: first.lockBytes } }, 'rollback-preimage-unverified'],
    [{ checkedLockSha256: prior.lockSha256 }, {}, 'lock-pin-mismatch'],
  ]) {
    const receipt = register([{ ...first, ...overrides }], context).receipts[0];
    assert.equal(receipt.reviewOverdue, true);
    assert.ok(receipt.blockers.includes(blocker));
    assert.equal(receipt.advisory.disposition, 'open');
  }
});

test('routine edits, package scope and proposed policy amendments use separate review routes', () => {
  assert.deepEqual(['typo', 'archive-scope', 'permission-amendment'].map(routeChange), [
    { route: 'copy-review', status: 'awaiting-review' },
    { route: 'package-scope-review', status: 'awaiting-review' },
    { route: 'policy-review', status: 'pending-authority' },
  ]);
  assert.deepEqual(routeChange('unrecognized'), { route: 'triage', status: 'unclassified' });
});
