import assert from 'node:assert/strict';
import test from 'node:test';
import { auditLocalLinks, registerDebt, lintMockManifests, reviewImpact, retentionFlags } from
  '../../skills/research-code-review/scripts/check-offline-link-debt-and-change-review.mjs';
import { loadFixture, replay } from '../../skills/research-code-review/scripts/check-performance-architecture-and-change-triage.mjs';

// One fictional package: a library cart summary. Paths and pins are supplied records, not checkout observations.
const base = 'cart-A';
const head = 'cart-B';
const mkDebt = (id, level, reason, site, symptoms = [], consumers = [], effort = null) => ({
  id, impact: { level, reason, site },
  symptoms: symptoms.map(([id, site]) => ({ id, site })), consumers: consumers.map(([id, site]) => ({ id, site })), effort,
});
const blocker = 'reproducibility-blocker';
const risk = 'reproducibility-risk';
const dependency = mkDebt('dependency', risk, 'A floating library version makes parsing differ between setups.',
  'package.json:7', [], [['parser', 'src/parse.mjs:2']], { hours: 2, basis: 'Pin one package and update the fixture.' });
const lock = mkDebt('environment-lock', risk, 'The local runtime version is not pinned.', 'docs/setup.md:3');
const staleJob = { ...mkDebt('old-job', 'cosmetic', 'The obsolete alias clutters the local job list.', 'jobs.json:9'),
  retirementAssertion: 'stale job no longer referenced' };
const cosmetic = mkDebt('naming', 'cosmetic', 'Title style has no effect on exported values.', 'docs/title.md:1');
const fixtureGap = mkDebt('fixture-gap', risk, 'The new blank-slot case has no regression fixture.', 'test/missing-cases.txt:2',
  [], [['table', 'src/table.mjs:9']], { hours: 1, basis: 'Add one blank-slot regression case.' });
const cache = mkDebt('cache', blocker, 'One shared stale cache supplies all three views.', 'src/cache.mjs:13',
  [['report-a', 'reports/daily.md:8'], ['report-b', 'reports/weekly.md:6'], ['report-c', 'reports/term.md:2']],
  [['daily', 'src/daily.mjs:4'], ['weekly', 'src/weekly.mjs:4'], ['term', 'src/term.mjs:4'], ['daily', 'src/daily.mjs:8']]);
const schema = mkDebt('schema', blocker, 'Two schema readers disagree on blank slot handling.', 'src/reader.mjs:15',
  [['duplicate-reader', 'src/compact-reader.mjs:3']],
  [['table', 'src/table.mjs:5'], ['csv', 'src/csv.mjs:4'], ['summary', 'src/summary.mjs:8']]);
const denominators = mkDebt('denominators', blocker, 'The two transforms count 2 and 3 slots on the same toy input.', 'fixture/slots.txt:1',
  [['filtered-denominator', 'src/eligible.mjs:11'], ['all-denominator', 'src/raw.mjs:4']]);
const legacy = mkDebt('legacy-transform', risk, 'Neither caller of the shared transform has a regression check.', 'test/coverage-list.txt:2',
  [], [['labels', 'src/labels.mjs:6'], ['notes', 'src/notes.mjs:9']]);
const seed = mkDebt('seed', blocker, 'Unpinned shuffle changes which cart slots are selected.', 'src/shuffle.mjs:8');
const format = mkDebt('formatting', 'cosmetic', 'Whitespace alone does not change the summary.', 'docs/format.md:2');
const debt = {
  base: { revision: base, items: [dependency, lock, staleJob, legacy, cosmetic] },
  head: { revision: head, items: [fixtureGap, { ...dependency, impact: { ...dependency.impact, site: 'package.json:8' } },
    lock, cache, schema, denominators, legacy, seed, cosmetic, format] },
  retirements: [{ id: staleJob.id, revision: head, assertion: staleJob.retirementAssertion, status: 'passed', site: 'fixture/job-census.json:2' }],
};

test('local destinations resolve by exact path; ambiguous titles and absent bytes stay distinct', () => {
  const source = 'docs/index.md';
  const layout = [source, 'docs/Guide.md', 'docs/rooms/Carts.md', 'notes/Carts.md'];
  const notes = [{ title: 'Carts', path: layout[2] }, { title: 'Carts', path: layout[3] },
    { title: 'Old Carts', path: 'docs/Old.md' }];
  const markdown = ['# Library carts', '[Guide](./Guide.md)', '[Missing](../Missing.md)', '[Case](./guide.md)',
    '[[Carts]]', '[[Old Carts]]', '[External](https://example.invalid/notes)'].join('\r\n');
  const before = structuredClone({ markdown, layout, notes });
  const rows = auditLocalLinks(source, markdown, Object.freeze(layout), Object.freeze(notes));
  assert.deepEqual(rows.map(r => [r.source, r.line, r.status]), [
    [source, 2, 'ok'], [source, 3, 'missing'], [source, 4, 'wrong-case'], [source, 5, 'ambiguous-title'], [source, 6, 'missing'],
  ]);
  assert.equal(rows[0].resolved, 'docs/Guide.md');
  assert.deepEqual(rows[2].alternatives, ['./Guide.md']);
  assert.deepEqual(rows[3].alternatives, ['./rooms/Carts.md', '../notes/Carts.md']);
  assert.deepEqual(auditLocalLinks(source, rows[3].alternatives.map(path => `[Exact](${path})`).join('\n'), layout)
    .map(r => r.status), ['ok', 'ok']);
  assert.deepEqual(rows[4].absent, ['docs/Old.md']);
  assert.deepEqual({ markdown, layout, notes }, before);
});

test('one ranked debt register carries prior evidence, collapses symptoms, and requires a current retirement record', () => {
  const { current, absent } = registerDebt(debt);
  const row = id => {
    const found = current.find(r => r.id === id);
    assert.ok(found, `missing debt row: ${id}`);
    return found;
  };
  const ahead = (a, b) => assert.ok(current.indexOf(row(a)) < current.indexOf(row(b)), `${a} ranks above ${b}`);
  for (const id of ['cache', 'schema', 'denominators', legacy.id, 'seed', 'dependency', 'fixture-gap']) ahead(id, 'formatting');
  ahead('cache', 'naming');
  ahead('schema', 'naming');
  assert.equal(row('formatting').impact.level, 'cosmetic');
  assert.equal(row('dependency').status, 'persistent');
  assert.deepEqual([row('dependency').priorRevision, row('dependency').prior.impact.site, row('dependency').revision,
    row('dependency').impact.site], [base, 'package.json:7', head, 'package.json:8']);
  assert.equal(row('fixture-gap').status, 'introduced');
  for (const item of [dependency, fixtureGap]) {
    assert.deepEqual(row(item.id).effort, item.effort);
    assert.equal(row(item.id).impact.reason, item.impact.reason);
  }
  assert.equal(current.filter(r => r.id === 'cache').length, 1);
  assert.deepEqual(row('cache').symptoms, cache.symptoms);
  assert.equal(row('cache').symptoms.length, 3);
  assert.equal(row('cache').distinctConsumers, 3);
  for (const item of [cache, schema, legacy]) {
    assert.deepEqual(row(item.id).consumers, item.consumers);
    assert.equal(row(item.id).effort, null);
  }
  assert.equal(row('schema').distinctConsumers, 3);
  assert.equal(row(legacy.id).distinctConsumers, 2);
  assert.equal(row(legacy.id).impact.reason, legacy.impact.reason);
  assert.deepEqual(row('denominators').symptoms, denominators.symptoms);
  assert.match(row('denominators').impact.reason, /2 and 3/);
  assert.equal(row('environment-lock').status, 'persistent');
  assert.deepEqual(absent.map(r => [r.prior.id, r.status, r.receipt.site]), [['old-job', 'retirement-recorded', 'fixture/job-census.json:2']]);
  assert.equal(registerDebt({ ...debt, retirements: [{ ...debt.retirements[0], revision: base }] }).absent[0].status,
    'open-unconfirmed');
});

test('mock manifests identify capability and type conflicts without promoting declarations to live status', () => {
  const contract = { capability: 'readIndex', fields: { limit: 'integer', folder: 'string' } };
  const hostA = { id: 'mock-a', capabilities: { readIndex: 'read-only' }, fields: { limit: 'integer', folder: 'string' } };
  const hostB = { id: 'mock-b', capabilities: { readIndex: 'undeclared' }, fields: { limit: 'string', folder: 'string' } };
  assert.deepEqual(lintMockManifests(contract, [hostA, hostB]), {
    evidenceKind: 'mock declarations', liveStatus: 'unknown', conflicts: [
      { host: 'mock-b', field: 'capabilities.readIndex', expected: 'read-only', actual: 'undeclared' },
      { host: 'mock-b', field: 'fields.limit', expected: 'integer', actual: 'string' },
    ],
  });
});

const renamed = { id: 'flag', before: { name: '--shelf', value: 'shelf-1', site: 'src/flags.mjs:3' },
  after: { name: '--cart', value: 'shelf-1', site: 'src/flags.mjs:4' }, consumers: [],
  alternative: { kind: 'no-change', tradeoff: 'Keep existing automation but keep the older flag name.' },
  rollback: { trigger: 'Legacy callers reject --cart', restore: 'Restore --shelf as the primary spelling.' } };
const unchanged = { id: 'field', before: { name: 'label', value: 'Items', site: 'src/export.mjs:2' },
  after: { name: 'label', value: 'Items', site: 'src/export.mjs:2' }, consumers: [] };
const alias = { id: 'schema', before: { name: 'slots', value: 3, site: 'src/export.mjs:5' },
  after: { name: 'entries', value: 3, site: 'src/export.mjs:6' },
  consumers: [{ id: 'downstream', site: 'src/parser.mjs:9', expected: { slots: 3 } }],
  alternative: { kind: 'reuse', tradeoff: 'Keep slots on the wire and reuse the parser; consumers do not learn the new term.' },
  rollback: { trigger: 'Parser stops resolving slots', restore: 'Reinstate the old export and defer the alias.' } };
const receipt = (surface, kind, value, consumer = null, rev = head) => ({ surface, kind, revision: rev, consumer,
  outcome: 'pass', expected: value, actual: value, fixture: 'fixture/cart-empty-slot.json:1',
  command: 'node --test test/research-code-review/offline-link-debt-and-change-review.test.mjs', assertion: `${surface}: ${kind}` });
const impact = { base, head, surfaces: [renamed, unchanged, alias], observations: [
  receipt('flag', 'current', 'shelf-1'), receipt('flag', 'legacy', 'shelf-1', null, base),
  receipt('field', 'current', 'Items'), receipt('schema', 'current', 3), receipt('schema', 'legacy', 3),
  receipt('schema', 'consumer', { slots: 3 }, 'downstream'),
], charter: { revision: base, site: 'charter.md:2', allowed: ['parser'], exceptions: [] },
proposed: [{ id: 'parser', site: 'src/parser.mjs:9' }, { id: 'new-report', site: 'proposal.md:3' }],
ownerRecords: [{ id: 'new-report', base, head, separate: false, site: 'proposed-charter.md:5' }],
};

test('impact review preserves the public field, rejects stale legacy coverage, and keeps added scope open', () => {
  const result = reviewImpact(impact);
  const [flag, field, schema] = result.changes;
  assert.deepEqual(flag.issues, ['legacy-coverage-missing']);
  assert.deepEqual(field.issues, []);
  assert.deepEqual(schema.issues, []);
  assert.equal(schema.consumerCoverage.rows[0].site, 'src/parser.mjs:9');
  assert.equal(schema.consumerCoverage.rows[0].observation.fixture, 'fixture/cart-empty-slot.json:1');
  assert.deepEqual(schema.alternative, alias.alternative);
  assert.deepEqual(schema.rollback, alias.rollback);
  assert.deepEqual(result.scope.map(r => r.status), ['fits-base-charter', 'separate-owner-decision-required']);
  const withSeparate = reviewImpact({ ...impact, ownerRecords: [{ ...impact.ownerRecords[0], separate: true, site: 'mock-decisions.json:4' }] });
  assert.equal(withSeparate.scope[1].status, 'separate-record-present-needs-validation');
  assert.equal(withSeparate.authorization, 'not-established');
  const withoutConsumer = reviewImpact({ ...impact, observations: impact.observations.filter(o => o.kind !== 'consumer') });
  assert.deepEqual(withoutConsumer.changes[2].issues, ['consumer-coverage-missing']);
});

test('retention adds unmerged work without promoting an unrun checkpoint to closure', () => {
  const records = [{ id: 'task-checkout', site: 'fixture/state.json:2', dirty: true, unmerged: false },
    { id: 'other-branch', site: 'fixture/state.json:3', dirty: false, unmerged: true },
    { id: 'clean-record', site: 'fixture/state.json:4', dirty: false, unmerged: false }];
  assert.deepEqual(retentionFlags(Object.freeze(records)), [
    { id: 'task-checkout', site: 'fixture/state.json:2', reasons: ['dirty'], disposition: 'retain' },
    { id: 'other-branch', site: 'fixture/state.json:3', reasons: ['unmerged'], disposition: 'retain' },
  ]);
  const existing = loadFixture();
  const outcome = replay(existing).change;
  assert.equal(outcome.dirty, true);
  assert.equal(outcome.checks['manual-replay'], 'not-run');
  assert.deepEqual(outcome.criteria.map(r => [r.check, r.status]), [['golden', 'closure-recorded'], ['seeded-error', 'open']]);
  assert.equal(outcome.disposition, 'retain for follow-up');
  assert.equal(outcome.actions, 'local draft only; no external or repository changes');
});
