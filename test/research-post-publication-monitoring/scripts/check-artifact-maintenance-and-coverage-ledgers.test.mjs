import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  maintenanceQueue, repositoryLedger, requirementRecord, availabilityRecord, literatureDigest,
} from '../../../skills/research-post-publication-monitoring/scripts/check-artifact-maintenance-and-coverage-ledgers.mjs';

test('maintenance: ranked dated findings, shared copies and a proposed supplement consolidation', () => {
  const outputs = [
    { artifact: 'appendix-index', revision: 'i1' },
    { artifact: 'appendix-index', revision: 'i1' },
    { artifact: 'supplement-east', revision: 'e1', overlap: 'tile key' },
    { artifact: 'supplement-west', revision: 'w1', overlap: 'tile key' },
  ];
  const finding = (index, defect, impact, observedOn, owner, closureTest, nextRevision) => ({
    artifact: outputs[index].artifact, revision: outputs[index].revision, defect, impact,
    observedOn, owner, closureTest, nextRevision, ref: `held-notes/${defect}`, checkOn: '2030-04-12',
  });
  const pointer = finding(0, 'broken-appendix-pointer', 'downstream-breaking', '2030-04-04', 'Artifact desk', 'Resolve the pointer in a consuming worksheet', 'i2');
  const citation = finding(2, 'obsolete-citation', 'material', '2030-04-02', 'Citation desk', 'Match the citation to the revised reference', 'e2');
  const cosmetic = finding(3, 'stale-label', 'cosmetic', '2030-04-01', 'Layout desk', 'Compare the revised label to the retained tile key', 'w2');
  const rows = maintenanceQueue({ outputs, findings: [cosmetic, pointer, citation, pointer], asOf: '2030-04-05' });
  assert.deepEqual(rows.map(r => [r.artifact, r.defect, r.action, r.peers]), [
    ['appendix-index', 'broken-appendix-pointer', 'refresh', []],
    ['supplement-east', 'obsolete-citation', 'consolidate', ['supplement-west']],
    ['supplement-west', 'stale-label', 'consolidate', ['supplement-east']],
  ]);
  assert.deepEqual(rows.map(r => [r.impact, r.ref, r.observedOn, r.owner, r.checkOn, r.closureTest, r.nextRevision, r.status]),
    [pointer, citation, cosmetic].map(r => [r.impact, r.ref, r.observedOn, r.owner, r.checkOn, r.closureTest, r.nextRevision, 'pending-check']));
  assert.equal(maintenanceQueue({ outputs, findings: [cosmetic, pointer], asOf: '2030-04-05' })[0].defect, pointer.defect);
});

test('repository: typed identities, deduped evidence, accessible plain text and an unavailable scope', () => {
  const repository = 'tile-catalog-fixture';
  const item = (kind, state, ref, comments = []) => ({ repository, kind, number: 4, state, ref, comments });
  const initial = { id: 'note-1', ref: 'v1/issue/4/1', confirmed: false };
  const confirmed = { id: 'note-1', ref: 'v2/issue/4/1', confirmed: true };
  const repeated = { id: 'note-2', ref: 'evidence/note-2', confirmed: true };
  const pr = item('pr', 'open', 'v2/pr/4');
  const before = { tag: 'v1', items: [item('issue', 'reported', 'v1/issue/4', [initial, repeated]),
    item('pr', 'open', 'v1/pr/4'), item('release', 'tagged', 'v1/release/4')], coverage: [] };
  const after = { tag: 'v2', items: [item('issue', 'rechecked', 'v2/issue/4', [confirmed, confirmed, repeated]),
    pr, pr, item('release', 'tagged', 'v2/release/4')],
    coverage: [{ repository, scope: 'discussion archive', status: 'unavailable', ref: 'v2/scope-note' }] };
  const report = { id: 'report-1', ref: 'report/keyboard', owner: 'Access desk', nextCheck: '2030-04-13',
    scope: 'keyboard navigation', scopeGap: 'discussion archive' };
  const ledger = repositoryLedger({ before, after, reports: [report] });
  assert.deepEqual(ledger.rows.map(r => [r.kind, r.number, r.change]), [
    ['issue', 4, 'changed'], ['pr', 4, 'unchanged'], ['release', 4, 'unchanged'],
  ]);
  assert.equal(ledger.rows[0].comments.length, 2);
  assert.deepEqual(ledger.rows[0].newConfirmed, [confirmed]);
  assert.deepEqual(ledger.openReports, [{ ...report, status: 'unverified' }]);
  assert.deepEqual(ledger.gaps, [{ tag: 'v2', repository, scope: 'discussion archive', ref: 'v2/scope-note' }]);
  assert.match(ledger.plainText, /issue #4: changed; reported -> rechecked; evidence v1\/issue\/4 -> v2\/issue\/4; newly confirmed v2\/issue\/4\/1/);
  assert.match(ledger.plainText, /Unverified report report-1.*owner Access desk; next check 2030-04-13; scope gap discussion archive/);
  const partial = repositoryLedger({ before, after: { ...after, items: [pr] }, reports: [] });
  assert.deepEqual(partial.notObserved.map(r => r.kind), ['issue', 'release']);
  assert.throws(() => repositoryLedger({ before, after: { ...after, items: [...after.items, { ...pr, state: 'closed' }] }, reports: [] }), /Conflicting/);
});

test('requirements: exact affected revisions, early closure reopened, and post-effective evidence gated', () => {
  const rules = [
    { id: 'deposit-rule', kind: 'catalog deposit', submission: 'new', announcedOn: '2030-04-01',
      effectiveOn: '2030-05-01', action: 'Add a manifest heading', ref: 'notice/deposit-r1' },
    { id: 'draft-rule', kind: 'supplemental-data manuscript', submission: 'new', announcedOn: '2030-04-02',
      effectiveOn: '2030-06-01', action: 'Attach a scope note', ref: 'notice/manuscript-r1' },
  ];
  const deposit = { artifact: 'tile-manifest', revision: 'm2', kind: rules[0].kind, submission: 'new', owner: 'Deposit desk', plannedOn: '2030-05-01' };
  const draft = { artifact: 'tiles-manuscript', revision: 'd2', kind: rules[1].kind, submission: 'new', owner: 'Writing desk', plannedOn: '2030-06-02' };
  const revisions = [deposit, draft, { ...draft, revision: 'd1', plannedOn: '2030-05-31' }, { ...draft, revision: 'd0', submission: 'existing' }];
  const claimed = { rule: 'deposit-rule', artifact: deposit.artifact, revision: deposit.revision, on: '2030-04-27', pass: true, claimedClosed: true, ref: 'check/early' };
  const pass = { ...claimed, on: '2030-05-01', claimedClosed: false, ref: 'check/on-effective-date' };
  const wrongRevision = { rule: 'draft-rule', artifact: draft.artifact, revision: 'd1', on: '2030-06-01', pass: true, ref: 'check/wrong-revision' };
  const input = { rules, revisions, checks: [claimed, pass, wrongRevision] };
  const early = requirementRecord({ ...input, asOf: '2030-04-29' });
  assert.deepEqual(early.map(r => [r.id, r.binding, r.affected.map(a => [a.revision, a.owner, a.action, a.notBefore, a.status, a.verificationRefs])]), [
    ['deposit-rule', false, [['m2', 'Deposit desk', 'Add a manifest heading', '2030-05-01', 'reopened', []]]],
    ['draft-rule', false, [['d2', 'Writing desk', 'Attach a scope note', '2030-06-01', 'pending-verification', []]]],
  ]);
  assert.deepEqual(early[1].excluded.map(row => [row.revision, row.reason]), [
    ['m2', 'scope-mismatch'], ['d1', 'before-effective-date'], ['d0', 'scope-mismatch'],
  ]);
  const later = requirementRecord({ ...input, asOf: '2030-06-04' });
  assert.deepEqual(later.map(r => [r.binding, r.affected[0].status, r.affected[0].verificationRefs]), [
    [true, 'verified-in-fixture', ['check/on-effective-date']], [true, 'pending-verification', []],
  ]);
  const failed = requirementRecord({ ...input, asOf: '2030-06-04', checks: [...input.checks, { ...pass, on: '2030-05-03', pass: false }] });
  assert.equal(failed[0].affected[0].status, 'reopened');
});

test('availability: brief degradation, sustained outage, partial recovery and missed alert', () => {
  const probe = (minute, status, revision = null) => ({ minute, status, revision, ref: `probe/${minute}`, diagnostic: 'suppressed fixture field' });
  const input = { owner: 'Catalog operations', slotMinutes: 5, outageSlots: 2, startMinute: 0, slotCount: 8,
    probes: [probe(0, 'failed'), probe(10, 'failed'), probe(15, 'failed'), probe(20, 'partial'),
      probe(25, 'healthy', 'tiles-r5'), probe(30, 'failed'), probe(35, 'healthy', 'tiles-r5')], alerts: [] };
  const record = availabilityRecord(input);
  assert.deepEqual(record.slots.map(s => s.state), ['degradation', 'missing-coverage', 'outage', 'outage', 'degradation', 'healthy', 'degradation', 'healthy']);
  assert.deepEqual(record.outages, [{ owner: input.owner, began: 10, thresholdMinute: 15, observedOutageMinutes: 10,
    alertRefs: [], alertDrill: 'failed-missing-evidence' }]);
  assert.deepEqual(record.recovery, [{ owner: input.owner, outageStart: 10, partialMinutes: [20],
    restored: { minute: 25, ref: 'probe/25', revision: 'tiles-r5' }, onsetToRestoredMinutes: 15 }]);
  assert.doesNotMatch(JSON.stringify(record), /diagnostic|suppressed fixture field/);
  const evidenced = availabilityRecord({ ...input, alerts: [{ outageStart: 10, minute: 10, ref: 'early' }, { outageStart: 10, minute: 15, ref: 'alert/15' }] });
  assert.deepEqual(evidenced.outages[0].alertRefs, ['alert/15']);
  const noBridge = availabilityRecord({ ...input, probes: input.probes.filter(p => p.minute !== 20) });
  assert.equal(noBridge.recovery[0].restored, null);
});

test('saved topic: suppress a work-version, keep a new one and report cutoff and failed channel', () => {
  const capture = (version, observedOn, ref) => ({ work: 'paper-tiles', version, observedOn, ref, channel: 'fixture-index' });
  const older = capture('v1', '2030-04-01', 'index/tiles-v1');
  const newer = capture('v2', '2030-04-10', 'index/tiles-v2');
  const future = capture('v3', '2030-04-11', 'index/tiles-v3');
  const result = literatureDigest({ topic: 'Paper tile patterns', cutoff: '2030-04-10', prior: [older],
    current: [older, newer, newer, future], channels: [
      { id: 'fixture-index', status: 'observed' },
      { id: 'fixture-bulletin', status: 'unavailable', ref: 'scope/bulletin', fallback: 'Manually review a held bulletin copy if supplied' },
    ] });
  assert.deepEqual(result, { topic: 'Paper tile patterns', cutoff: '2030-04-10',
    updates: [{ work: 'paper-tiles', version: 'v2', receipts: [{ channel: newer.channel, ref: newer.ref, observedOn: newer.observedOn }] }],
    suppressed: [{ work: 'paper-tiles', version: 'v1' }],
    gaps: [{ channel: 'fixture-bulletin', ref: 'scope/bulletin', cutoff: '2030-04-10' }],
    proposedFallbacks: [{ channel: 'fixture-bulletin', action: 'Manually review a held bulletin copy if supplied', status: 'proposed-only' }],
  });
});
