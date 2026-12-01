import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditGraph, checkSequence, compareTrees, inspectSnapshot, inspectTree, linkedViews,
  networkLayout, reopenedFlow, snapshotDigest,
} from '../../../skills/research-scientific-schematics/scripts/check-graph-tree-and-pinned-source-views.mjs';

const fixture = {
  nodes: [
    { id: 'alpha', type: 'stage' }, { id: 'beta', type: 'stage' },
    { id: 'gamma', type: 'note' }, { id: 'delta', type: 'stage' }, { id: 'solo', type: 'note' },
  ],
  edges: [
    { id: 'forward', from: 'alpha', to: 'beta' }, { id: 'back', from: 'beta', to: 'alpha' },
    { id: 'bad-one', from: 'gamma', to: 'alpha' }, { id: 'bad-two', from: 'gamma', to: 'delta' },
  ],
  typePairs: [['stage', 'stage']],
  cardinality: [{ type: 'stage', direction: 'out', min: 1, max: 1 }],
};

test('graph rules suppress only the exact documented instance', () => {
  const exception = { rule: 'illegal-type', instance: 'bad-one', reason: 'Fixture annotation only' };
  assert.deepEqual(auditGraph(fixture).findings, [
    { rule: 'illegal-type', instance: 'bad-one' }, { rule: 'illegal-type', instance: 'bad-two' },
    { rule: 'cardinality-out', instance: 'delta' }, { rule: 'orphan', instance: 'solo' },
    { rule: 'forbidden-cycle', instance: 'alpha,beta' },
  ]);
  const report = auditGraph({ ...fixture, exceptions: [exception] });
  assert.deepEqual(report.findings, auditGraph(fixture).findings.slice(1));
  assert.deepEqual(report.exceptions, [exception]);
  assert.throws(() => auditGraph({ ...fixture, exceptions: [{ ...exception, instance: '*' }] }), /unmatched/);
  assert.throws(() => auditGraph({ ...fixture, exceptions: [{ ...exception, reason: ' ' }] }), /exception/);
});

test('five-node edge table reconciles degree and preserves the isolate in an order-stable layout', () => {
  const edges = [['alpha', 'beta'], ['beta', 'gamma'], ['alpha', 'gamma'], ['delta', 'gamma']];
  const graph = { nodes: fixture.nodes, edges, seed: 73 };
  const layout = networkLayout(graph);
  assert.deepEqual(layout.nodes.map(({ id, degree }) => [id, degree]),
    [['alpha', 2], ['beta', 2], ['delta', 1], ['gamma', 3], ['solo', 0]]);
  assert.equal(layout.nodes.reduce((sum, n) => sum + n.degree, 0), edges.length * 2);
  assert.equal(layout.coordinateMeaning, 'layout only (not measurements)');
  assert.deepEqual(layout, networkLayout({ ...graph, nodes: [...fixture.nodes].reverse(), edges: [...edges].reverse() }));
  assert.notDeepEqual(layout.nodes, networkLayout({ ...graph, seed: 74 }).nodes);
});

test('tree compare distinguishes reordering, changed split and tip changes; style preserves unknown and support', () => {
  const base = '((A:0,B)90:1,(C,D)85);';
  const reordered = '((D,C)85,(B,A:0)90:1);';
  const tree = inspectTree(base);
  assert.deepEqual(tree.splits, ['A,B|C,D']);
  assert.deepEqual(compareTrees(base, reordered), { equivalent: true, missing: [], added: [] });
  assert.deepEqual(tree, inspectTree(reordered));
  assert.deepEqual(compareTrees(base, '((A,C),(B,D));'), { equivalent: false, missing: [], added: [] });
  assert.deepEqual(compareTrees(base, '((A,B),C);'), { equivalent: false, missing: ['D'], added: [] });
  assert.deepEqual(compareTrees(base, '((A,B),(C,E));'), { equivalent: false, missing: ['D'], added: ['E'] });
  assert.equal(tree.style.rootPolicy, 'unrooted-splits/display-input-root');
  assert.equal(tree.style.branchLengths, 'annotate-not-scale');
  assert.deepEqual(tree.text.split('\n'), [
    'root [length=not applicable]',
    '  split [length=1; support=90]', '    A [length=0]', '    B [length=unknown]',
    '  split [length=unknown; support=85]', '    C [length=unknown]', '    D [length=unknown]',
  ]);
  assert.equal(compareTrees(base, '(A,B,(C,D));').equivalent, true);
  assert.throws(() => inspectTree('((A,B),(A,D));'), /duplicate/);
});

const caller = {
  id: 'clean', package: 'prep', path: 'prep/clean.flow',
  source: [
    'import shared', 'import archived', 'dynamic selection', '  if empty rows -> exit',
    'for row in rows -> clean-row', 'early-return empty -> exit', 'callback formatter -> display',
    'on-error invalid -> note', 'call summary -> tally', 'return-from summary -> result',
  ].join('\n'),
};
const summary = { id: 'summary', package: 'report', path: 'report/summary.flow', source: 'import shared' };
const shared = { id: 'shared', package: 'prep', path: 'prep/shared.flow', source: '' };
const archived = { id: 'archived', package: 'prep', path: 'prep/archived.flow', source: '' };
const snapshot = components => ({ components, revision: snapshotDigest(components) });
const current = snapshot([caller, summary, shared, archived]);
const proposed = snapshot([{ ...caller, source: caller.source.replace('if empty', 'if blank').replace('\nimport archived', '') }, summary, shared]);

test('linked views retain pinned import locations, reject stale IDs/states and do not draw dynamic links', () => {
  const links = [
    { package: 'prep', component: 'clean' }, { package: 'report', component: 'summary' },
    { package: 'prep', component: 'shared' }, { package: 'prep', component: 'archived' },
    { package: 'report', component: 'unknown' },
  ];
  const request = { current, proposed, links, states: ['ready', 'done'], transitions: [['ready', 'done'], ['done', 'lost']] };
  const views = linkedViews(request);
  assert.equal(views.currentRevision, current.revision);
  assert.equal(views.proposedRevision, proposed.revision);
  assert.deepEqual(views.packages, ['prep', 'report']);
  assert.deepEqual(views.components.find(r => r.id === 'archived'), { id: 'archived', current: 'prep', proposed: null });
  assert.deepEqual(views.links, links.slice(0, 3));
  assert.deepEqual(views.transitions, [['ready', 'done']]);
  assert.deepEqual(views.issues, [
    { rule: 'invalid-cross-view-link', package: 'prep', component: 'archived' },
    { rule: 'invalid-cross-view-link', package: 'report', component: 'unknown' },
    { rule: 'undeclared-state', from: 'done', to: 'lost' },
  ]);
  assert.deepEqual(views.proposedImports.map(r => [r.component, r.args[0], r.span.path, r.span.line]),
    [['clean', 'shared', 'prep/clean.flow', 1], ['summary', 'shared', 'report/summary.flow', 1]]);
  assert.ok(views.currentImports.some(r => r.args[0] === 'archived'));
  assert.deepEqual(views.unresolved.map(r => [r.kind, r.status]), [['dynamic', 'unverified'], ['callback', 'unverified']]);
  assert.match(views.text, /^Context prep contains component clean$/m);
  assert.doesNotMatch(views.text, /contains component archived|selection|State done -> lost/);
  const staleImport = linkedViews({ ...request, proposed: snapshot([caller, summary, shared]) });
  assert.ok(staleImport.issues.some(r => r.rule === 'missing-component' && r.component === 'archived'));
  assert.ok(!staleImport.proposedImports.some(r => r.args[0] === 'archived'));
});

test('control-flow locators match source slices and a changed guard requires review at its new pin', () => {
  const { records } = inspectSnapshot(current);
  const flow = records.filter(r => ['branch', 'loop', 'early-return', 'callback', 'exception'].includes(r.kind));
  assert.deepEqual(flow.map(r => [r.kind, r.span.line, r.span.column]), [
    ['branch', 4, 3], ['loop', 5, 1], ['early-return', 6, 1], ['callback', 7, 1], ['exception', 8, 1],
  ]);
  for (const { text, span, revision } of flow) {
    assert.equal(revision, current.revision);
    assert.equal(span.path, caller.path);
    assert.equal(caller.source.split('\n')[span.line - 1].slice(span.column - 1, span.endColumn - 1), text);
  }
  assert.equal(flow.find(r => r.kind === 'callback').status, 'unverified');
  assert.throws(() => inspectSnapshot({ ...proposed, revision: current.revision }), /pin mismatch/);
  assert.deepEqual(reopenedFlow(current, current), []);
  const reopened = reopenedFlow(current, proposed);
  assert.equal(reopened.length, 1);
  assert.equal(reopened[0].status, 'reopen');
  assert.equal(reopened[0].before.text, 'if empty rows -> exit');
  assert.equal(reopened[0].after.text, 'if blank rows -> exit');
  assert.equal(reopened[0].after.span.line, 3);
});

test('call and return order must match revision and locations in the caller source', () => {
  const claim = { revision: current.revision, events: [
    { kind: 'call', target: 'summary', path: 'prep/clean.flow', line: 9 },
    { kind: 'return', target: 'summary', path: 'prep/clean.flow', line: 10 },
  ] };
  const result = checkSequence(current, 'clean', claim);
  assert.equal(result.valid, true);
  assert.deepEqual(result.events.map(r => r.revision), [current.revision, current.revision]);
  assert.equal(checkSequence(current, 'clean', { ...claim, events: [...claim.events].reverse() }).valid, false);
  assert.equal(checkSequence(current, 'clean', { ...claim, revision: proposed.revision }).valid, false);
  assert.equal(checkSequence(proposed, 'clean', claim).valid, false);
});
