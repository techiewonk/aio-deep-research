import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditDocumentation, ruleConflicts, auditSkillCalls, reconcileRevision, auditRunbook,
  auditInventory, reviewIntake, shortlistSkills, procedureWorklist, auditDocReferences,
} from '../../../skills/research-skill-audit/scripts/check-documentation-inventory-and-rule-scope.mjs';

test('documentation parity rejects prior-revision startup evidence', () => {
  const input = {
    count: { at: 'README.md:4', revision: 'r2', value: 3 },
    catalog: { at: 'catalog.json', revision: 'r2', ids: ['sort', 'count'] },
    startup: { at: 'README.md:8', revision: 'r2', id: 'startup-banner', expected: true },
    observation: { at: 'isolated-fixture.json:2', revision: 'r1', claimId: 'startup-banner', isolated: true, observed: true },
  };
  assert.deepEqual(auditDocumentation(input), {
    count: { at: 'README.md:4', catalogAt: 'catalog.json', revision: 'r2', documented: 3, actual: 2, status: 'stale' },
    startup: { at: 'README.md:8', revision: 'r2', observationAt: 'isolated-fixture.json:2', observationRevision: 'r1', status: 'unverified' },
  });
  const observation = { ...input.observation, revision: 'r2', observed: false };
  assert.equal(auditDocumentation({ ...input, observation }).startup.status, 'discrepancy');
  assert.equal(auditDocumentation({ ...input, observation: { ...observation, isolated: false } }).startup.status, 'unverified');
});

test('scoped rules report the intersection and both locators, not disjoint scopes', () => {
  assert.deepEqual(ruleConflicts([
    { at: 'format.yml:2', setting: 'spacing', value: 'compact', scopes: ['appendix', 'summary'] },
    { at: 'format.yml:7', setting: 'spacing', value: 'wide', scopes: ['summary', 'notes'] },
    { at: 'more.yml:3', setting: 'spacing', value: 'wide', scopes: ['cover'] },
    { at: 'more.yml:5', setting: 'page-label', value: 'letters', scopes: ['summary'] },
  ]), [{ setting: 'spacing', scopes: ['summary'], at: ['format.yml:2', 'format.yml:7'] }]);
});

test('only declared skill calls make edges; unresolved calls do not create nodes', () => {
  const alpha = { id: 'Alpha', mentions: ['Gamma', 'notes.md'], calls: [{ target: 'Beta', at: 'alpha.md:3' }] };
  const missing = { target: 'Delta', at: 'beta.md:4' };
  const beta = { id: 'Beta', calls: [missing] };
  const gamma = { id: 'Gamma', calls: [] };
  assert.deepEqual(auditSkillCalls([alpha, beta, gamma]), {
    nodes: ['Alpha', 'Beta', 'Gamma'], edges: [
      { from: 'Alpha', to: 'Beta', at: 'alpha.md:3', status: 'declared' },
      { from: 'Beta', to: 'Delta', at: 'beta.md:4', status: 'unresolved' },
    ], isolates: ['Gamma'],
  });
  // Alternate declaration placement covers both states originating from Beta.
  const result = auditSkillCalls([{ ...alpha, calls: [] }, { ...beta, calls: [{ target: 'Alpha', at: 'beta.md:2' }, missing] }, gamma]);
  assert.deepEqual(result, { nodes: ['Alpha', 'Beta', 'Gamma'], edges: [
    { from: 'Beta', to: 'Alpha', at: 'beta.md:2', status: 'declared' },
    { from: 'Beta', to: 'Delta', at: 'beta.md:4', status: 'unresolved' },
  ], isolates: ['Gamma'] });
  assert.deepEqual(auditSkillCalls([gamma, beta]).isolates, ['Gamma']);
});

test('revision reconciliation preserves layers and only proposes a trigger check', () => {
  const input = { upstream: { revision: 'v3', at: 'upstream-record', change: 'Adds plain labels' },
    adopted: { revision: 'v2', at: 'adoption-record' }, installed: { revision: 'v1', at: 'install-record' },
    followUp: { revision: 'v2', input: 'Request a label list', expected: 'Produces a label list' } };
  assert.deepEqual(reconcileRevision(input), { ...input, activation: 'unobserved',
    followUp: { ...input.followUp, status: 'proposed' } });
  assert.throws(() => reconcileRevision({ ...input, followUp: { ...input.followUp, revision: 'v3' } }), /adopted revision/);
});

test('runbook review locates missing success and failure fields without diagnosing the instrument', () => {
  const complete = { at: 'display-runbook:2', outcome: 'Display shows zero',
    failure: { at: 'display-runbook:3', owner: 'Bench custodian', escalateWhen: 'Zero indicator is absent' } };
  assert.deepEqual(auditRunbook([complete, { at: 'display-runbook:8', outcome: ' ', failure: { at: 'display-runbook:9' } }]), [
    { at: 'display-runbook:8', missing: ['observable-outcome'] },
    { at: 'display-runbook:9', missing: ['owner', 'escalation-condition'] },
  ]);
});

test('inventory shares duplicate handling, origin, digest refresh, and unknown runtime status', () => {
  const entry = (path, digest) => ({ id: 'labels', path, digest: digest.repeat(64) });
  const local = (root, ...entries) => ({ root, state: 'local', entries });
  const roots = [local('workspace', entry('workspace/labels', 'a')), local('shared', entry('shared/labels', 'b')),
    { root: 'missing', state: 'unavailable' }, { root: 'session', state: 'session-only', entries: [entry('session/labels', 'c')] }];
  const before = auditInventory(roots);
  const after = auditInventory([local('workspace', entry('workspace/labels', 'd')), ...roots.slice(1)], before.winners);
  const record = (root, digest) => ({ root, ...entry(`${root}/labels`, digest) });
  assert.deepEqual(after, { winners: [record('workspace', 'd')],
    conflicts: [{ id: 'labels', winner: record('workspace', 'd'), shadowed: [record('shared', 'b')] }],
    changes: [{ id: 'labels', root: 'workspace', path: 'workspace/labels', before: 'a'.repeat(64), after: 'd'.repeat(64) }],
    unavailable: ['missing'], sessionOnly: [record('session', 'c')], runtimeEnablement: 'unknown', invocation: 'unobserved' });
  assert.deepEqual(auditInventory([roots[1], roots[0]], before.winners).changes, []);
});

test('intake preserves both pins, reports discrepancy and unreadable metadata, and never copies body text', () => {
  const path = 'bundle/settings.txt';
  const result = reviewIntake({ revision: 'r2', baseline: { revision: 'r1', path, scopes: ['labels'] },
    proposed: { path, scopes: ['labels', 'folders'], body: 'Fictional text excluded from receipt' },
    provenance: 'unknown', resources: [{ path: 'bundle/notes.txt', status: 'unreadable' }] });
  assert.deepEqual(result, { revision: 'r2', baselineRevision: 'r1', findings: [
    { code: 'scope-expansion', path, count: 1 }, { code: 'unresolved-provenance' },
    { code: 'unreadable-resource', path: 'bundle/notes.txt' },
  ], disposition: 'manual-review-required', execution: 'not-performed', approval: 'not-granted', installation: 'not-performed' });
});

test('shortlist ranks exact fit among accessible candidates and explains a blocked near match', () => {
  assert.deepEqual(shortlistSkills({ artifact: 'label inventory', availableAccess: ['local'], candidates: [
    { id: 'Label export', artifacts: ['label list'], requires: ['archive'] },
    { id: 'Folder notes', artifacts: ['folder notes'], requires: ['local'] },
    { id: 'File labels', artifacts: ['label inventory'], requires: ['local'] },
  ] }), [
    { id: 'File labels', exactFit: true, missingAccess: [] },
    { id: 'Folder notes', exactFit: false, missingAccess: [] },
    { id: 'Label export', exactFit: false, missingAccess: ['archive'] },
  ]);
});

test('procedure worklist records revisions and orders cleanup without retiring anything', () => {
  const home = 'bench/display.md';
  assert.deepEqual(procedureWorklist({ asOf: '2000-04-02', procedures: [
    { path: home, revision: 'r3', nominated: true, owner: 'Bench custodian' }, { path: 'notes/display.md', revision: 'r2' },
  ], retiredNotes: [{ path: 'notes/old-note.md', revision: 'r1', retiredOn: '2000-04-01' }] }), {
    asOf: '2000-04-02', evidence: [{ path: home, revision: 'r3' }, { path: 'notes/display.md', revision: 'r2' },
      { path: 'notes/old-note.md', revision: 'r1', retiredOn: '2000-04-01' }],
    canonical: { path: home, owner: 'Bench custodian', status: 'proposed' }, work: [
      { path: 'notes/display.md', priority: 1, action: 'reconcile-copy' },
      { path: 'notes/old-note.md', priority: 2, action: 'review-retirement' },
    ], deletion: 'not-performed',
  });
});

test('reference review checks local candidate and preserves valid local reference while external availability stays unchecked', () => {
  const pages = { 'guide.md': ['intro'], 'details.md': ['setup'] };
  const moved = { at: 'index.md:3', kind: 'local', target: { page: 'guide.md', anchor: 'setup' },
    candidate: { page: 'details.md', anchor: 'setup' } };
  const valid = { at: 'index.md:4', kind: 'local', target: { page: 'guide.md', anchor: 'intro' } };
  const external = { at: 'index.md:5', kind: 'external', target: 'https://example.invalid/guide' };
  const before = auditDocReferences({ pages, references: [moved, valid, external] });
  assert.deepEqual(before, [
    { at: moved.at, status: 'broken-local', target: moved.target, proposal: moved.candidate },
    { at: valid.at, status: 'valid-local', target: valid.target }, { at: external.at, status: 'availability-unchecked' },
  ]);
  const after = auditDocReferences({ pages, references: [{ ...moved, target: before[0].proposal }, valid, external] });
  assert.equal(after[0].status, 'valid-local');
  assert.deepEqual(after.slice(1), before.slice(1));
  assert.equal(auditDocReferences({ pages, references: [{ ...moved, candidate: { page: 'details.md', anchor: 'absent' } }] })[0].proposal, null);
});
