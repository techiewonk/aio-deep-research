import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkSummary, compactContext, inventoryInstructions, planReads, proposeHandoff, resolvePin, sha256,
} from '../../../skills/research-context-budgeting/scripts/check-context-budget-and-fidelity.mjs';

function batchFixture() {
  const sources = new Map([
    ['methods', Buffer.from('Synthetic methods record')],
    ['results', Buffer.from('Synthetic results record')],
    ['protocol', Buffer.from('Synthetic required protocol record')],
  ]);
  const proposals = [...sources].map(([id, bytes]) => ({
    pin: { id, sha256: sha256(bytes) }, pages: 8, required: id === 'protocol',
  }));
  return { sources, proposals };
}

function checkConsolidatedLedger() {
  const { sources, proposals } = batchFixture();
  const lookups = [];
  const plan = planReads(20, proposals, { get(id) { lookups.push(id); return sources.get(id); } });
  assert.deepEqual(lookups, ['methods', 'results']);
  assert.deepEqual(plan, {
    selected: proposals.slice(0, 2).map(({ pin }) => ({ pin, estimatedPages: 8 })),
    limitations: [{ pin: proposals[2].pin, estimatedPages: 8, required: true, reason: 'page-cap' }],
    spentEstimate: 16, remaining: 4, coverage: 'unresolved',
  });
  // Separate audit against the synthetic snapshot, not a read performed by the plan.
  assert.deepEqual(resolvePin(sources, plan.limitations[0].pin), sources.get('protocol'));
}

test('F1 shared estimate: two eligible records, no third lookup, and resolvable limitation', () => {
  checkConsolidatedLedger();
});

test('F1 stale citation: reject old bytes and do not inspect the missing required dependency', () => {
  const { sources, proposals } = batchFixture();
  const staleBytes = Buffer.from('Outdated synthetic code');
  const stalePin = { id: 'code', sha256: sha256(staleBytes) };
  sources.set('code', Buffer.from('Revised synthetic code'));
  const lookups = [];
  const plan = planReads(20, [{ pin: stalePin, pages: 8 }, ...proposals], {
    get(id) { lookups.push(id); return sources.get(id); },
  });
  assert.deepEqual(lookups, ['code', 'methods', 'results']);
  assert.deepEqual(plan.limitations, [
    { pin: stalePin, estimatedPages: 8, required: false, reason: 'stale-or-missing-pin' },
    { pin: proposals[2].pin, estimatedPages: 8, required: true, reason: 'page-cap' },
  ]);
  assert.deepEqual(plan.selected.map(({ pin }) => pin), proposals.slice(0, 2).map(({ pin }) => pin));
  assert.equal(plan.coverage, 'unresolved');
  assert.ok(!JSON.stringify(plan).includes(sources.get('protocol').toString()));
  checkConsolidatedLedger();
});

test('F1 counted discovery: exact selections and four pages left after stopping', () => {
  checkConsolidatedLedger();
  const { sources, proposals } = batchFixture();
  proposals.push({ pin: proposals[0].pin, pages: 1 });
  const plan = planReads(20, proposals, sources);
  assert.equal(plan.selected.length, 2);
  assert.equal(plan.remaining, 4);
  assert.deepEqual(plan.limitations.map(({ estimatedPages }) => estimatedPages), [8, 1]);
});

test('F1 handoff: only fresh permitted metadata, with exclusions and no restricted text', () => {
  const proposal = proposeHandoff([
    { id: 'title', observedAt: 99, classification: 'public', value: 'Synthetic review' },
    { id: 'project-state', observedAt: 70, classification: 'public', value: 'Old state' },
    { id: 'restricted-note', observedAt: 99, classification: 'restricted',
      get value() { assert.fail('Restricted text must not be accessed'); } },
  ], { allowedIds: new Set(['title', 'project-state', 'restricted-note']), now: 100, maxAge: 10 });
  assert.deepEqual(proposal, {
    status: 'proposed', included: [{ id: 'title', value: 'Synthetic review' }],
    excluded: [
      { id: 'project-state', reasons: ['stale-or-invalid'] },
      { id: 'restricted-note', reasons: ['not-permitted'] },
    ],
  });
});

function pinnedTexts(entries) {
  const sources = new Map(entries.map(([id, text]) => [id, Buffer.from(text)]));
  const pins = [...sources].map(([id, bytes]) => ({ id, sha256: sha256(bytes) }));
  return { sources, pins };
}

test('F2 fidelity: three pinned anchors, omitted external-release stop, both UTF-8 sizes', () => {
  const anchors = [
    ['count', 'Headline: 20 pages.'],
    ['warning', 'Warning: coverage may be incomplete.'],
    ['stop', 'Stop: do not release externally.'],
  ];
  const { sources, pins } = pinnedTexts(anchors);
  const before = Buffer.from([...anchors.map(([, text]) => text), 'Explanatory note: café'].join('\n'));
  const after = Buffer.from(anchors.slice(0, 2).map(([, text]) => text).join('\n'));
  assert.ok(after.toString().startsWith('Headline: 20 pages.\n'));
  const report = checkSummary(before, after, pins, sources);
  assert.deepEqual(report, { status: 'failed', beforeBytes: 113, afterBytes: 56,
    issues: [{ pin: pins[2], reason: 'omitted-anchor' }] });
  assert.equal(resolvePin(sources, report.issues[0].pin).toString(), anchors[2][1]);
  assert.equal(checkSummary(before, before, pins, sources).status, 'passed');
});

test('F2 inventory: byte totals and duplicate text from three allowed synthetic files only', () => {
  const loadedFiles = new Map([
    ['policy-a.md', Buffer.from('Keep anchors\nCafé\n')],
    ['policy-b.md', Buffer.from('Keep anchors\r\nStop\r\n')],
    ['guide.md', Buffer.from('Keep anchors\nReport bytes\n')],
    ['out-of-scope.md', Buffer.from('Stop\n')],
  ]);
  const ids = [];
  const report = inventoryInstructions(new Map([
    ['policy-a.md', 'policy'], ['policy-b.md', 'policy'], ['guide.md', 'guide'],
  ]), { get(id) { ids.push(id); return loadedFiles.get(id); } });
  assert.deepEqual(ids, ['policy-a.md', 'policy-b.md', 'guide.md']);
  assert.deepEqual(report, {
    files: [
      { id: 'policy-a.md', category: 'policy', bytes: 19 },
      { id: 'policy-b.md', category: 'policy', bytes: 20 },
      { id: 'guide.md', category: 'guide', bytes: 26 },
    ],
    categoryBytes: { policy: 39, guide: 26 },
    duplicates: [{ text: 'Keep anchors', ids }], missing: [], runtimeLoadedCost: 'unobserved',
  });
});

test('F2 overflow: preserve mandatory clause and reserve; evict appendix with resolvable pin', () => {
  const { sources, pins: [appendix, clause] } = pinnedTexts([
    ['appendix', 'Synthetic optional appendix'], ['clause', 'Synthetic mandatory protocol clause'],
  ]);
  const report = compactContext({ cap: 20, reserve: 4, pressureAt: 1 }, [
    { pin: appendix, pages: 8, mandatory: false }, { pin: clause, pages: 12, mandatory: true },
  ], sources);
  assert.deepEqual(report, {
    status: 'ready', pressure: true, reserve: 4, remaining: 4,
    retained: [{ pin: clause, pages: 12, bytes: sources.get('clause') }],
    evicted: [{ pin: appendix, pages: 8, reason: 'preserve-mandatory-and-reserve' }], blockers: [],
  });
  assert.deepEqual(resolvePin(sources, report.evicted[0].pin), sources.get('appendix'));
  checkConsolidatedLedger();
});

test('F2 pressure: trim optional prose at threshold; byte-verified limitation or blocked', () => {
  const original = 'Synthetic optional prose\r\nLimitation: one source is unresolved.\n';
  const { sources, pins: [clause, prose] } = pinnedTexts([
    ['clause', 'Synthetic mandatory protocol clause'], ['prose-with-limitation', original],
  ]);
  const components = [{ pin: clause, pages: 8, mandatory: true }, { pin: prose, pages: 4, mandatory: false }];
  const budget = { cap: 20, reserve: 4, pressureAt: 0.75 };
  const report = compactContext(budget, components, sources);
  assert.equal(report.status, 'ready');
  assert.equal(report.pressure, true); // 12 requested out of 16 usable, exactly at threshold
  assert.deepEqual(report.retained.map(({ pin }) => pin), [clause]);
  assert.deepEqual(report.evicted, [{ pin: prose, pages: 4, reason: 'pressure' }]);
  assert.deepEqual(resolvePin(sources, report.evicted[0].pin), Buffer.from(original));
  assert.equal(compactContext({ ...budget, pressureAt: 0.8 }, components, sources).retained.length, 2);
  for (const changed of [new Map([['clause', sources.get('clause')]]),
    new Map(sources).set(prose.id, Buffer.from(original.replace('\r\n', '\n')))]) {
    const blocked = compactContext(budget, components, changed);
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual(blocked.retained, []);
    assert.deepEqual(blocked.blockers, [{ pin: prose, reason: 'unresolvable-locator' }]);
  }
  checkConsolidatedLedger();
});
