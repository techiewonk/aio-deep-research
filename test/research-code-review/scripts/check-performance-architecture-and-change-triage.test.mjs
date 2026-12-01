import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFixture, replay } from '../../../skills/research-code-review/scripts/check-performance-architecture-and-change-triage.mjs';

const fixture = loadFixture();
const result = replay(fixture);

test('traced aggregation and uncalled grouping retain distinct evidence levels', () => {
  const [group, aggregate, legacy] = result.performance.paths;
  assert.equal(result.evidenceKind, 'fictional metadata replay');
  assert.equal(group.site, 'group.mjs:12');
  assert.equal(group.disposition, 'static-candidate');
  assert.equal(group.reachability, 'uncalled');
  assert.match(group.candidate, /rooms × entries/);
  assert.equal(group.ms, undefined);
  assert.equal(aggregate.site, 'aggregate.mjs:8');
  assert.equal(aggregate.disposition, 'measured-in-receipt');
  assert.equal(aggregate.benchmark, 'demo-bench-v1#samples/1');
  assert.equal(aggregate.ms, 18);
  assert.equal(aggregate.totalMs, 30);
  assert.deepEqual([legacy.site, legacy.language, legacy.disposition], ['legacy.py', 'Python', 'uninspected']);
  assert.equal(result.performance.profiler, 'unavailable');
  for (const key of ['revision', 'environment', 'workload', 'input', 'pin', 'site']) {
    const altered = structuredClone(fixture);
    altered.performance.benchmark[key] = key === 'site' ? group.site : '';
    const dispositions = replay(altered).performance.paths.map(p => p.disposition);
    assert.equal(dispositions[0], 'static-candidate');
    assert.ok(!dispositions.includes('measured-in-receipt'), key);
  }
});

test('architecture evidence separates prohibited, observed and unknown wiring and ownership', () => {
  const { revision, edges, terms } = result.architecture;
  assert.equal(revision, 'demo-B');
  assert.deepEqual(edges.map(e => [e.site, e.disposition, e.rule]), [
    ['plot.mjs:3', 'prohibited', 'layout-v2#B1'],
    ['load.mjs:9', 'prohibited', 'layout-v2#B2'],
    ['plot.mjs:4', 'observed-only', undefined],
    ['export.mjs:17', 'unknown', undefined],
  ]);
  assert.equal(edges[1].absentAt, 'demo-A#load.mjs:9');
  assert.deepEqual(terms.map(t => [t.site, t.definition, t.owner, t.disposition]), [
    ['sessions.mjs:2', 'whole practice session', 'sessions', 'conflicting-definition'],
    ['counts.mjs:6', 'one recorded count', 'counts', 'conflicting-definition'],
    ['summary.mjs:8', null, null, 'unknown'],
  ]);
  const altered = structuredClone(fixture);
  altered.architecture.rules[0].approved = false;
  assert.equal(replay(altered).architecture.edges[0].disposition, 'observed-only');
});

test('local handoff binds review and attestations to head and closes only the matching criterion', () => {
  const p = result.change;
  assert.deepEqual([p.base, p.head, p.diff, p.template], ['demo-A', 'demo-B', 'demo-diff-v1#A-to-B', 'local-template-v1']);
  assert.equal(p.regression, true);
  assert.equal(p.regressionReceipt, 'demo-smoke-v1#pair');
  assert.equal(p.dirty, true);
  assert.equal(p.disposition, 'retain for follow-up');
  assert.equal(p.status, 'not-ready');
  assert.equal(p.issue.closure, 'ambiguous');
  assert.deepEqual(p.required, [
    { id: 'required-ci', status: 'stale', checked: false },
    { id: 'cross-platform', status: 'not-run', checked: false },
  ]);
  assert.deepEqual(p.threads, [{ id: 'thread-1', originalAnchor: 'estimate.mjs:5', discussion: 'discussion-2', status: 'stale' }]);
  assert.deepEqual(p.criteria.map(({ id, status }) => [id, status]), [['DEMO-1.a', 'closure-recorded'], ['DEMO-1.b', 'open']]);
  assert.deepEqual([p.checks.build, p.checks.golden, p.checks['seeded-error'], p.checks['manual-replay']],
    ['passed', 'passed', 'not-run', 'not-run']);
  assert.equal(p.actions, 'local draft only; no external or repository changes');
  const altered = structuredClone(fixture);
  altered.change.required.head = 'demo-A';
  altered.change.checks.find(r => r.id === 'golden').head = 'demo-A';
  altered.change.threads[0].resolution = { head: 'demo-B', pin: 'demo-thread-v2' }; // no current anchor
  const held = replay(altered).change;
  assert.equal(held.required, null);
  assert.equal(held.status, 'not-ready');
  assert.equal(held.criteria[0].status, 'open');
  assert.equal(held.threads[0].status, 'stale');
});

test('walkthrough scopes comparison, finding, unchecked replay, display and migration', () => {
  const { groups, estimator, migration } = result.change;
  assert.deepEqual(groups.map(g => [g.kind, g.hunk, g.finding, g.unchecked]), [
    ['behavior', 'estimate.mjs:5', 'DEMO-F1', 'manual-replay'],
    ['formatting', 'estimate.mjs:12', undefined, undefined],
    ['presentation', 'labels.mjs:3', undefined, 'rendered display'],
    ['schema', 'export.mjs:7', undefined, 'migration replay'],
  ]);
  assert.match(groups[0].rationale, /Default to median/);
  assert.match(groups[0].risk, /changes reported values/);
  assert.equal(groups[0].evidence, estimator.pin);
  assert.deepEqual([estimator.pin, estimator.values, estimator.mean, estimator.median],
    ['demo-estimator-v1#case-1', [1, 2, 9], 4, 2]);
  assert.deepEqual(migration, { lastUsable: 'demo-snapshot-v1', rollback: 'not-run',
    manual: 'Replay a row with count=2; compare with entries=2 and confirm the totals remain 2.' });
  const altered = structuredClone(fixture);
  altered.change.estimator.head = 'demo-A';
  assert.equal(replay(altered).change.estimator, null);
});
