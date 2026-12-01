import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  checkOnboarding, firstRun, interview, inventoryEvidence, orientCode, planQueries,
  previewContext, receiveIssues, registerObjections, triageQueue,
} from '../../../skills/research-intake/scripts/check-local-intake-planning-operations.mjs';

function held(records, authorized = Object.keys(records)) {
  const bytes = new Map(Object.entries(records).map(([id, body]) => [id, Buffer.from(body)]));
  const manifest = authorized.map(id => ({ id, kind: 'note', access: 'local',
    sha256: createHash('sha256').update(bytes.get(id)).digest('hex') }));
  const requested = [];
  return { manifest, requested, read(id) {
    requested.push(id);
    if (id === 'unavailable') throw new Error('fixture unreadable');
    return bytes.get(id);
  }, locator(id, line) { return `${id}@${manifest.find(row => row.id === id).sha256}#L${line}`; } };
}
const ref = (input, line, contains) => ({ input, line, contains });
const asOf = '2040-05-15';

// Shared orientation fixture: deliberately inert source text, data and a held output.
test('maps pinned entry, input contract and table flow, distinguishes helper changes and pauses at a requested stop', async () => {
  const lookup = held({
    old: 'const clean = x => x.trim();\nconst estimate = xs => xs.length - 1;\nconst legacy = x => x;\n',
    boot: 'analysis="main"\nsetup=npm run prepare-tiles\nmaintainer=npm run private-check\n',
    lock: 'tile-parser=2.3.4\n', alternate: 'export function preview() {}\n',
    main: 'const rows = readCsv("sample.csv", schema);\nconst tidy = (preprocessor?.(rows) ?? rows).map(clean);\nconst sample = tidy.filter(inScope);\nconst count = estimate(sample);\nwriteTable("result.tsv", count);\nrenderer?.(count);\n',
    schema: 'export const schema = { tile: "non-empty string" };\n',
    transform: '// one record per accepted tile\nconst clean = x => x.trim();\nconst estimate = xs => xs.length;\n',
    csv: 'tile\namber\nblue\n', table: 'sample-count\t2\n',
  });
  const route = [
    ['cli', ref('main', 1, 'readCsv')], ['input', ref('csv', 1, 'tile')],
    ['schema', ref('schema', 1, 'non-empty string')], ['normalization', ref('main', 2, '.map(clean)')],
    ['filter', ref('main', 3, 'filter(inScope)')], ['estimate', ref('transform', 3, 'xs.length')],
    ['table', ref('table', 1, 'sample-count\t2')], ['preprocessor', ref('plugin', 1, 'preprocess')],
    ['renderer', ref('renderer', 1, 'render')], ['historical-normalization', ref('legacy', 1, 'normalize')],
  ].map(([id, source]) => ({ id, ref: source, purpose: `Read ${id}` }));
  const opts = { manifest: lookup.manifest, current: 'after', before: 'before', route, setup: 'npm run prepare-tiles',
    links: [ ['cli', 'input', 1, 'sample.csv'], ['input', 'schema', 1, 'schema'], ['schema', 'normalization', 2, '.map(clean)'],
      ['normalization', 'filter', 3, 'tidy.filter'], ['filter', 'estimate', 4, 'estimate(sample)'],
      ['estimate', 'table', 5, 'writeTable'], ['table', 'renderer', 6, 'renderer?.(count)'],
      ['input', 'preprocessor', 2, 'preprocessor?.(rows)'] ]
      .map(([from, to, line, marker]) => ({ from, to, ref: ref('main', line, marker) })),
    revisions: [
      { id: 'before', inputs: ['old'], complete: true, helpers: [
        { id: 'clean', location: 'old.mjs', ref: ref('old', 1, 'clean') },
        { id: 'estimate', location: 'old.mjs', ref: ref('old', 2, 'estimate') },
        { id: 'legacy', location: 'old.mjs', ref: ref('old', 3, 'legacy') },
      ] },
      { id: 'after', inputs: lookup.manifest.map(row => row.id).filter(id => id !== 'old'), complete: true,
        launch: ref('boot', 1, 'analysis='), entries: [{ id: 'main', ref: ref('main', 1, 'readCsv') },
          { id: 'alternate', ref: ref('alternate', 1, 'preview') }], helpers: [
          { id: 'clean', location: 'transform.mjs', ref: ref('transform', 2, 'clean') },
          { id: 'estimate', location: 'transform.mjs', ref: ref('transform', 3, 'estimate') },
        ] },
    ],
  };
  const baseline = await orientCode(opts, lookup.read);
  assert.equal(baseline.actualEntry.id, 'main');
  assert.equal(baseline.actualEntry.launch.locator, lookup.locator('boot', 1));
  assert.deepEqual(baseline.candidates.map(x => x.id), ['main', 'alternate']);
  assert.equal(baseline.revisions[1].inputs.find(row => row.id === 'lock').locator, lookup.locator('lock', 1));
  assert.deepEqual(baseline.itinerary.slice(0, 7).map(x => [x.id, x.anchor.locator]), [
    ['cli', lookup.locator('main', 1)], ['input', lookup.locator('csv', 1)], ['schema', lookup.locator('schema', 1)],
    ['normalization', lookup.locator('main', 2)], ['filter', lookup.locator('main', 3)],
    ['estimate', lookup.locator('transform', 3)], ['table', lookup.locator('table', 1)],
  ]);
  assert.match(baseline.itinerary[2].anchor.source, /non-empty string/u);
  assert.equal(baseline.itinerary[6].anchor.source, 'sample-count\t2');
  assert.deepEqual(baseline.itinerary.slice(7), ['preprocessor', 'renderer', 'historical-normalization']
    .map(id => ({ id, anchor: null, purpose: null, status: 'unknown' })));
  assert.deepEqual(baseline.trace.map(x => x.status), [...Array(6).fill('anchored'), 'unknown', 'unknown']);
  assert.equal(baseline.trace[7].evidence.locator, lookup.locator('main', 2));
  assert.equal(baseline.trace[5].evidence.locator, lookup.locator('main', 5));
  assert.deepEqual(baseline.helpers.map(x => [x.id, x.status]), [['clean', 'moved'], ['estimate', 'changed'], ['legacy', 'removed']]);
  assert.deepEqual(baseline.setup, { command: opts.setup, status: 'untested' });
  assert.deepEqual(lookup.requested, lookup.manifest.map(row => row.id));

  const paused = await orientCode({ ...opts, focus: 'filter', revisions: [opts.revisions[0], { ...opts.revisions[1], complete: false }] }, lookup.read);
  assert.equal(paused.helpers.find(x => x.id === 'legacy').status, 'unknown');
  assert.equal(paused.itinerary[0].id, 'filter');
  assert.equal(paused.cursor.stop.anchor.locator, lookup.locator('main', 3));
  assert.equal(paused.cursor.status, 'waiting-for-learner');

  const checks = await checkOnboarding({ manifest: [lookup.manifest.find(row => row.id === 'boot')],
    canonical: { setup: ref('boot', 2, 'setup='), maintainer: ref('boot', 3, 'maintainer=') }, notes: [
      { key: 'setup', command: 'npm run old-tiles', audience: 'newcomer' },
      { key: 'maintainer', command: 'npm run private-check', audience: 'maintainer' },
    ] }, lookup.read);
  assert.deepEqual(checks, [{ key: 'setup', status: 'stale', supplied: 'npm run old-tiles', correction: opts.setup,
    locator: lookup.locator('boot', 2), execution: 'untested' }]);
});

test('classifies selected evidence without reading a sibling or assigning an anchor to an unreadable input', async () => {
  const lookup = held({ doc: 'Claims tile sorting\nClaims tile counting\n', code: 'export const count = xs => xs.length;\n',
    fixture: 'amber,blue => 2\n', proposal: 'Plan for edge labels\n', unavailable: 'No held bytes\n', sibling: 'Unselected\n' },
  ['doc', 'code', 'fixture', 'proposal', 'unavailable']);
  const inventory = await inventoryEvidence({ manifest: lookup.manifest, capabilities: [
    { id: 'sort', document: ref('doc', 1, 'sorting'), implementation: ref('sibling', 1, 'Unselected') },
    { id: 'count', document: ref('doc', 2, 'counting'), implementation: ref('code', 1, 'const count'), fixture: ref('fixture', 1, '=> 2') },
    { id: 'labels', proposal: ref('proposal', 1, 'edge labels') },
  ] }, lookup.read);
  assert.deepEqual(lookup.requested, ['doc', 'code', 'fixture', 'proposal', 'unavailable']);
  assert.deepEqual(inventory.inputs.map(x => [x.id, x.disposition, x.locator ?? null]), [
    ...['doc', 'code', 'fixture', 'proposal'].map(id => [id, 'supported', lookup.locator(id, 1)]), ['unavailable', 'unknown', null],
  ]);
  assert.deepEqual(inventory.capabilities.map(row => row.status), ['unsupported', 'observed', 'planned']);
  assert.equal(inventory.capabilities[0].locators.implementation, null);
  assert.equal(inventory.capabilities[1].locators.document, lookup.locator('doc', 2));
  assert.equal(inventory.capabilities[1].locators.fixture, lookup.locator('fixture', 1));
  assert.equal(inventory.capabilities[2].locators.proposal, lookup.locator('proposal', 1));
});

test('issues merge by receipt key without promoting repeated or failed evidence to corroboration', () => {
  const one = { issueId: 'tally-42', reportId: 'r-one', version: '1.0.2', duplicatedCount: 2, raw: 'private fixture identifier' };
  const owners = { 'tally-42': 'screening-maintainer' };
  const [initial] = receiveIssues({ reports: [one], owners });
  assert.deepEqual(initial, { issueId: 'tally-42', owner: owners['tally-42'], impact: 'uncertain',
    reports: [{ reportId: 'r-one', version: '1.0.2', observation: { kind: 'duplicate-screening-ids', count: 2 } }],
    reproductions: [], route: { owner: owners['tally-42'], channel: 'internal' }, reproduction: 'unperformed', corroboration: 'unconfirmed' });
  const merged = receiveIssues({ reports: [one, { ...one, reportId: 'r-two' }], owners,
    reproductions: [{ issueId: 'tally-42', attemptId: 'a-one', version: '1.0.2', outcome: 'failed' }] });
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].reports.map(x => x.reportId), ['r-one', 'r-two']);
  assert.deepEqual(merged[0].reproductions, [{ attemptId: 'a-one', version: '1.0.2', outcome: 'failed', status: 'reported-independent' }]);
  assert.equal(merged[0].corroboration, 'unconfirmed');
  assert.deepEqual(merged[0].route, initial.route);
});

test('context previews scoped preferences, does not promote recurring topics, and asks only for material access', () => {
  const scope = 'tile-study';
  const fresh = { scope, confirmedOn: '2040-05-01', expiresOn: '2040-06-01' };
  const entries = [
    { id: 'venue', kind: 'constraint', value: 'One-page abstract', ...fresh },
    { id: 'style', kind: 'preference', value: 'Use short labels', ...fresh },
    { id: 'tiles', kind: 'access', value: 'Tile archive', ...fresh, expiresOn: '2040-05-03' },
    { id: 'audience', kind: 'audience', scope },
  ];
  const context = { entries, readingTopics: ['glaze', 'kilns', 'glaze', 'kilns'], scope, asOf, taskId: 'tally', needed: ['style', 'tiles'] };
  const before = structuredClone(context);
  const preview = previewContext(context);
  assert.deepEqual(context, before);
  assert.deepEqual(preview.fields.map(x => [x.id, x.status]), [['venue', 'reusable'], ['style', 'reusable'], ['tiles', 'expired'], ['audience', 'unknown']]);
  assert.deepEqual(preview.fields[1], { id: 'style', kind: 'preference', value: 'Use short labels', scope,
    freshness: { confirmedOn: fresh.confirmedOn, expiresOn: fresh.expiresOn }, status: 'reusable' });
  assert.deepEqual(preview.topics, ['glaze', 'kilns'].map(topic => ({ topic, count: 2, status: 'unconfirmed' })));
  assert.deepEqual(preview.questions, [{ id: 'tiles', action: 'independently-confirm-access' }]);
  const retry = { ...entries[2], ...fresh, accessReceipt: { taskId: 'another-task', fieldId: 'tiles', scope,
    on: fresh.confirmedOn, decision: 'confirmed' } };
  assert.deepEqual(previewContext({ ...context, entries: [retry] }).questions.map(x => x.id), ['style', 'tiles']);
  const verified = { ...retry, accessReceipt: { ...retry.accessReceipt, taskId: context.taskId } };
  assert.deepEqual(previewContext({ ...context, entries: [entries[1], verified] }).questions, []);
});

const requests = [
  { id: 'replicate', key: 'replication', owner: 'reader', scores: { fit: 3, urgency: 1 } },
  { id: 'repeat', key: 'replication', owner: 'reader' },
  { id: 'data', key: 'data', owner: 'reader', dependsOn: ['tile-access'], revisitOn: '2040-05-20' },
  { id: 'extension', key: 'extension', parked: true, revisitOn: '2040-06-01' },
];
const queueOptions = { criteria: { fit: 2, urgency: 1 }, asOf };
test('queue deduplicates and ranks owned work, preserves conflicts and records but does not execute a scope disposition', () => {
  const initial = triageQueue({ ...queueOptions, requests });
  assert.deepEqual(initial.ready, [{ id: 'replicate', owner: 'reader', ranking: [
    { criterion: 'fit', weight: 2, value: 3 }, { criterion: 'urgency', weight: 1, value: 1 },
  ], score: 7 }]);
  assert.deepEqual(initial.duplicates, [{ id: 'repeat', duplicateOf: 'replicate' }]);
  assert.deepEqual(initial.blocked, [{ id: 'data', owner: 'reader', dependencies: ['tile-access'], reconsiderOn: '2040-05-20',
    trigger: 'dependencies-complete', capacityExceeded: false }]);
  assert.deepEqual(initial.parked, [{ id: 'extension', revisitOn: '2040-06-01' }]);
  const note = JSON.parse(`[
    {"id":"idea-a","key":"labels","kind":"idea","title":"Try edge labels","deadline":"2040-05-20"},
    {"id":"idea-b","key":"labels","kind":"idea","title":"Try edge labels","deadline":"2040-05-22"},
    {"id":"no-owner","key":"proof"},
    {"id":"appendix","key":"appendix","owner":"reader","scores":{"fit":1,"urgency":4}}
  ]`);
  const disposition = { action: 'defer', by: 'scope-owner', on: asOf };
  const big = { id: 'new-study', key: 'study', owner: 'reader', effort: 5, revisitOn: '2040-06-01', disposition };
  const opts = { ...queueOptions, requests: [...requests, ...note, big], authority: 'scope-owner',
    capacity: { remaining: 2, milestone: 'Finish tile inventory', milestoneEffort: 3 } };
  const queue = triageQueue(opts);
  assert.deepEqual(queue.ready.map(x => x.id), ['replicate', 'appendix']);
  assert.deepEqual(queue.selected, []);
  assert.deepEqual(queue.proposed, [{ id: 'idea-a', task: 'Try edge labels' }]);
  assert.deepEqual(queue.conflicts, [{ id: 'idea-a', deadlines: ['2040-05-20', '2040-05-22'], status: 'unresolved' }]);
  assert.ok(queue.duplicates.some(x => x.id === 'idea-b' && x.duplicateOf === 'idea-a'));
  assert.ok(queue.blocked.some(x => x.id === 'no-owner' && x.owner === null));
  assert.deepEqual(queue.tradeoffs, [{ id: 'new-study', deficit: 3, displacedMilestone: 'Finish tile inventory', options: [
    { action: 'defer', displacedMilestone: null }, { action: 'substitute', displacedMilestone: 'Finish tile inventory', fits: true },
  ], disposition }]);
  assert.equal(triageQueue({ ...opts, authority: 'other' }).tradeoffs[0].disposition, null);
});

const answer = (id, value, revision = 1) => ({ id, revision, answer: value });
const conflict = (id, ...alternatives) => ({ id, revision: 1, alternatives });
test('interview resumes one question, stops at a specification, and invalidates only dependent decisions', () => {
  const questions = [
    { id: 'Q1', prompt: 'Which audience?' }, { id: 'Q2', prompt: 'Which schema?' },
    { id: 'Q3', prompt: 'Which export columns?', dependsOn: ['Q2'] },
  ];
  const ledger = [answer('Q1', 'Readers'), answer('Q2', 'Wide')];
  const paused = interview({ questions, ledger });
  assert.deepEqual(paused.next, { id: 'Q3', prompt: questions[2].prompt });
  const missingSchema = interview({ questions, ledger: ledger.slice(0, 1) });
  assert.equal(missingSchema.next.id, 'Q2');
  assert.equal(missingSchema.rows[2].status, 'blocked');
  const finished = interview({ questions, ledger, updates: [answer('Q3', 'Tile, glaze')] });
  assert.equal(finished.next, null);
  assert.equal(finished.documentCheck, 'complete');
  assert.equal(finished.nextAction, 'stop-at-specification');
  assert.deepEqual(finished.specification, [...ledger, answer('Q3', 'Tile, glaze')]);
  const revised = interview({ questions, ledger: finished.ledger, updates: [answer('Q2', 'Long', 2)] });
  assert.deepEqual(revised.rows.map(x => [x.id, x.status]), [['Q1', 'resolved'], ['Q2', 'resolved'], ['Q3', 'open']]);
  assert.equal(revised.specification, null);
  assert.equal(revised.next.id, 'Q3');

  const branches = [
    { id: 'definition', prompt: 'What is an eligible record?' },
    { id: 'inclusion', dependsOn: ['definition'], prompt: 'Which records enter?' },
    { id: 'acceptance', dependsOn: ['inclusion'], prompt: 'How are they checked?' },
    { id: 'access', prompt: 'Is the archive available?' },
    { id: 'method', dependsOn: ['access'], prompt: 'Which method?', fallback: 'Use toy counts', owner: 'method-lead' },
    { id: 'unrelated', prompt: 'Which heading?' },
  ];
  const disputed = interview({ questions: branches, ledger: [conflict('definition', 'Any row', 'Labeled tiles'),
    answer('inclusion', 'All rows'), answer('acceptance', 'Count rows'), conflict('access', 'Allowed', 'Not yet'),
    answer('method', 'Archive counts'), answer('unrelated', 'Tile study')] });
  assert.deepEqual(disputed.rows.map(x => x.status), ['conflict', 'blocked', 'blocked', 'conflict', 'blocked', 'resolved']);
  assert.deepEqual([disputed.rows[4].fallback, disputed.rows[4].owner], ['Use toy counts', 'method-lead']);
  const agreed = interview({ questions: branches, ledger: disputed.ledger, updates: [answer('definition', 'Rows with a tile label', 2)] });
  assert.equal(agreed.rows[0].decision.revision, 2);
  assert.deepEqual(agreed.history[0].alternatives, ['Any row', 'Labeled tiles']);
  assert.deepEqual(agreed.rows.map(x => x.status), ['resolved', 'open', 'blocked', 'conflict', 'blocked', 'resolved']);
  assert.equal(agreed.rows[2].decision.stale, true);
  const settled = interview({ questions: branches, ledger: agreed.ledger, updates: [answer('access', 'Use fixture only', 2)] });
  assert.deepEqual(settled.rows.map(x => x.status), ['resolved', 'open', 'blocked', 'resolved', 'open', 'resolved']);
});

test('stakeholder holds, first-run preview and query worklist keep readiness separate from approval or execution', () => {
  const groups = [{ id: 'steward' }, { id: 'participants' }, { id: 'downstream' }];
  const objection = { id: 'retain', raisedBy: 'participants', authority: 'steward', followUpOwner: 'research-coordinator',
    activity: 'collection', issue: 'Retention duration unresolved', status: 'open' };
  const register = registerObjections({ groups, activities: [{ id: 'collection' }, { id: 'fixture-review' }], objections: [objection] });
  assert.deepEqual(register.groups, groups);
  assert.deepEqual(register.objections, [objection]);
  assert.deepEqual(register.activities.map(x => [x.id, x.disposition, x.openObjections]), [
    ['collection', 'blocked', ['retain']], ['fixture-review', 'no-open-objections', []],
  ]);
  const scope = 'tile-study';
  const access = { sourceId: 'tiles', scope, decision: 'confirmed', on: '2040-05-01', expiresOn: '2040-06-01' };
  const opts = { scope, asOf, sourceId: 'tiles', missing: ['real schema'], fixture: [{ bucket: 'red' }, { bucket: 'blue' }, { bucket: 'red' }] };
  const preview = firstRun(opts);
  assert.deepEqual(preview.deliverable.rows, [{ bucket: 'red', count: 2 }, { bucket: 'blue', count: 1 }]);
  assert.deepEqual(preview.checks.slice(1).map(x => [x.status, x.reason]), [['skipped', 'access-not-confirmed'], ['skipped', 'project-inputs-incomplete']]);
  assert.deepEqual(preview.resume, { sourceId: 'tiles', requires: 'confirmed-access', status: 'waiting-for-access' });
  const resumed = firstRun({ ...opts, access });
  assert.equal(resumed.resume.status, 'access-confirmed');
  assert.equal(resumed.approval, 'not-granted');
  assert.equal(resumed.checks[1].status, 'skipped');
  assert.equal(firstRun({ ...opts, access: { ...access, scope: 'different' } }).resume.status, 'waiting-for-access');

  const plan = planQueries({ revision: 'query-v2', scope, asOf, access: [access], criteria: [
    { id: 'color', name: 'Color descriptions' }, { id: 'shape', name: 'Shape descriptions' },
  ], buckets: [ { id: 'c', criterionId: 'color', sourceId: 'tiles', queries: ['glaze shade'] },
    { id: 's', criterionId: 'shape', sourceId: 'catalog', queries: ['tile outline'] } ] });
  assert.equal(plan.revision, 'query-v2');
  assert.deepEqual(plan.buckets.map(b => [b.criterionId, b.queries[0], b.access, b.execution, b.resultCount]), [
    ['color', 'glaze shade', 'confirmation-recorded', 'not-executed', null], ['shape', 'tile outline', 'blocked', 'not-executed', null],
  ]);
});
