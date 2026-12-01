import assert from 'node:assert/strict';
import test from 'node:test';
import { dependencyPlan, dayPlan, digest, dissentHandoff, manuscriptStage, pivotProposal,
  progression, readinessRollup, resourceSchedule, reviewReceipts, routeHandoff, transitionHandoff,
} from '../../../skills/research-workflow-routing/scripts/check-provisional-routing-and-stewardship-handoffs.mjs';

const prior = { locator: 'notes.txt:1', sha256: digest('prior notes') };
const unit = (id, state = 'pending', inputs = [], details = {}) => ({ id, state, inputs, outputType: 'note', ...details });
const edge = from => ({ from, type: 'note' });
const result = (bytes, inputs = {}) => ({ bytes, sha256: digest(bytes), inputs });
const receipt = (id, artifacts) => ({ id, outcome: 'pass', pins: Object.fromEntries(
  Object.entries(artifacts).map(([key, bytes]) => [key, digest(bytes)])) });

test('unknown verification and mixed intent yield one evidence-linked question at a time', () => {
  const base = { goal: 'Review notes', choices: ['synthesis'] };
  const current = { ...prior, verification: 'current', verifiedSha256: prior.sha256 };
  const verified = routeHandoff({ ...base, prior: current });
  assert.deepEqual(verified.proposal, { route: 'synthesis', entry: 'resume' });
  assert.equal(verified.question, null);
  const provisional = routeHandoff({ ...base, prior: { ...current, verification: 'unknown' } });
  assert.equal(provisional.proposal, null);
  assert.equal(provisional.question, 'Was this exact artifact revision verified?');
  assert.deepEqual(provisional.evidence, { ...prior, verification: 'unknown' });
  const mixed = { ...base, choices: ['synthesis', 'screening'], prior: current };
  const cite = receipt('cite', { manuscript: 'draft', citation: 'old note' });
  const intact = receipt('layout', { layout: 'same' });
  const staged = { screeningJudgments: [{ reviewer: 'fictional-1', decision: 'include', inputSha256: prior.sha256 }],
    triage: 'possible inclusion', receipts: [cite, intact], artifacts: { manuscript: 'draft', citation: 'new note', layout: 'same' } };
  const unconfirmed = routeHandoff(mixed);
  assert.equal(unconfirmed.proposal, null);
  assert.equal(unconfirmed.question, 'Which route should be used first: synthesis or screening?');
  assert.equal(transitionHandoff({ ...staged, route: unconfirmed }).screening.state, 'not-entered');
  const out = transitionHandoff({ ...staged, route: routeHandoff({ ...mixed, confirmedRoute: 'screening' }) });
  assert.deepEqual(out.screening, { state: 'pending-second-judgment', triage: { value: 'possible inclusion', final: false } });
  assert.deepEqual(out.reviews.map(item => item.disposition), ['reopen', 'retain']);
});

test('capacity carryover and a resource-constrained join are distinct proposals', () => {
  const out = dayPlan({ capacity: 4, tasks: [{ id: 'blocked', priority: 0, hours: 1, blockedBy: ['notes'] },
    { id: 'sort', priority: 1, hours: 3 }, { id: 'index', priority: 2, hours: 2 }] });
  assert.deepEqual(out, { used: 4, blocks: [{ id: 'sort', start: 0, end: 3 }, { id: 'index', start: 3, end: 4 }],
    carry: [{ id: 'blocked', hours: 1, reason: 'prerequisite', blockedBy: ['notes'] },
      { id: 'index', hours: 1, reason: 'capacity', blockedBy: [] }] });
  const schedule = Object.freeze([{ id: 'scan-a', hours: 4, after: [], resource: 'reader', state: 'pending' },
    { id: 'scan-b', hours: 4, after: [], resource: 'reader', state: 'pending' },
    { id: 'compare', hours: 1, after: ['scan-a', 'scan-b'], state: 'pending' }].map(Object.freeze));
  assert.deepEqual(resourceSchedule(schedule), { finish: 9,
    schedule: [{ id: 'scan-a', start: 0, end: 4 }, { id: 'scan-b', start: 4, end: 8 }, { id: 'compare', start: 8, end: 9 }],
    waits: [{ id: 'scan-b', bottleneck: 'reader', predecessor: 'scan-a', hours: 4 }] });
  assert.ok(schedule.every(task => task.state === 'pending'));
});

test('capped typed plan records a timeout and excludes its dependent notes from synthesis', () => {
  const initial = [unit('a'), unit('b'), unit('join', 'pending', [edge('a'), edge('b')])];
  assert.deepEqual(dependencyPlan({ cap: 2, units: initial }).proposed, ['a', 'b']);
  const record = result('generic note A');
  const later = [unit('a', 'recorded', [], { result: record }), unit('b', 'timeout'), initial[2]];
  const out = dependencyPlan({ cap: 2, units: later });
  assert.deepEqual(out.rows, [{ id: 'a', state: 'complete', waitingOn: [] }, { id: 'b', state: 'timeout', waitingOn: [] },
    { id: 'join', state: 'blocked', waitingOn: ['b'] }]);
  assert.deepEqual(out.synthesisInputs, [{ id: 'a', sha256: record.sha256, inputs: {} }]);
  assert.deepEqual(out.proposed, []);
});

test('incompatible edges, uncapped retries and excess fan-out block proposals before progression', () => {
  const roots = [unit('a'), unit('b'), unit('c')];
  const bad = dependencyPlan({ cap: 2, units: [...roots, unit('join', 'pending', [{ from: 'a', type: 'table' }], { retry: {} })] });
  assert.deepEqual(bad.errors.map(entry => entry.problem), ['incompatible-handoff', 'uncapped-retry', 'over-cap']);
  assert.deepEqual(bad.proposed, []);
  assert.deepEqual(dependencyPlan({ cap: 2, units: roots.slice(0, 2) }).proposed, ['a', 'b']);
  const outputs = { a: 'note A', b: 'note B' };
  const correctness = { ...receipt('check', outputs), kind: 'per-task-correctness' };
  const rerun = { ...receipt('rerun', outputs), kind: 'independent-rerun' };
  assert.deepEqual(progression(outputs, correctness, { ...rerun, outcome: 'fail' }),
    { gates: { correctness: true, rerun: false }, disposition: 'hold' });
  assert.equal(progression(outputs, correctness, correctness).disposition, 'hold');
  assert.equal(progression(outputs, correctness, rerun).disposition, 'recorded-gates-current');
  assert.equal(progression({ ...outputs, b: 'changed' }, correctness, rerun).disposition, 'hold');
});

test('independent work remains visible when a cycle and missing result prevent a chapter handoff', () => {
  const out = dependencyPlan({ cap: 2, units: [unit('run', 'unavailable'), unit('parse', 'pending', [edge('extract')]),
    unit('extract', 'pending', [edge('parse')]), unit('chapter', 'pending', [edge('run'), edge('extract')]), unit('outline')] });
  assert.deepEqual(out.errors, [{ id: 'parse', problem: 'cycle' }, { id: 'extract', problem: 'cycle' }]);
  assert.deepEqual(out.rows.find(row => row.id === 'chapter'), { id: 'chapter', state: 'blocked', waitingOn: ['run', 'extract'] });
  assert.deepEqual(out.eligible, ['outline']);
  assert.deepEqual(out.proposed, []);
});

test('revision bytes govern scoped checks and bounded dissent preserves supplied findings', () => {
  const before = Buffer.from('fictional chapter v1'), after = Buffer.from('fictional chapter v2');
  const reviews = [before, after].flatMap(bytes => [{ reviewer: 'A', sha256: digest(bytes), finding: 'accept' },
    { reviewer: 'B', sha256: digest(bytes), finding: 'revise' }]);
  const out = dissentHandoff({ before, after, reviews, revisionLimit: 1, revisionsUsed: 1 });
  assert.equal(out.afterSha, digest(after));
  assert.deepEqual(out.current, reviews.slice(2));
  assert.deepEqual(out.history, reviews);
  assert.equal(out.capReached, true);
  assert.equal(out.dissent, 'open');
  assert.equal(dissentHandoff({ before, after, reviews: reviews.slice(0, 3), revisionLimit: 1, revisionsUsed: 1 }).dissent, 'open');
  const originals = [receipt('scope', { claims: 'old' }), receipt('evidence', { claims: 'old', notes: 'unchanged' }),
    receipt('methods', { methods: 'old' }), receipt('style', { style: 'stable' })];
  const checks = reviewReceipts(originals, { claims: 'new', notes: 'unchanged', methods: 'new', style: 'stable' });
  assert.deepEqual(checks.map(({ disposition }) => disposition), ['reopen', 'reopen', 'reopen', 'retain']);
  assert.deepEqual(checks.map(({ history }) => history), originals);
});

test('null and premise evidence count separately from fictional tool failures; owner decision stays pending', () => {
  const kinds = ['tool-failure', 'valid-null', 'premise-failed', 'premise-failed'];
  const observations = kinds.map((kind, i) => ({ kind, sha256: digest(`generic record ${i}: ${kind}`) }));
  const rule = { sha256: digest('three stalled iterations'), stallLimit: 3 };
  const out = pivotProposal(rule, observations);
  assert.deepEqual(out.observations, observations);
  assert.equal(out.stalls, 3);
  assert.equal(out.toolFailures, 1);
  assert.equal(out.premiseFailures, 2);
  assert.equal(out.thresholdMet, true);
  assert.equal(out.recommendation, 'pivot');
  assert.equal(out.decision, 'awaiting-owner-review');
  assert.equal(pivotProposal(rule, observations.slice(0, 3)).thresholdMet, false);
});

test('readiness keeps historic completion, missing records and connector uncertainty distinct', () => {
  const historic = result('old notes');
  const graph = dependencyPlan({ cap: 4, units: [unit('notes', 'recorded', [], { result: { ...historic, bytes: 'new notes' } }),
    unit('summary', 'pending', [edge('notes')]), unit('outline'), unit('decision'), unit('active'),
    unit('unrelated', 'recorded', [], { result: result('current notes') })] });
  const records = graph.rows.map(({ id }) => ({ id, supplied: true }));
  Object.assign(records[0], { history: historic.sha256 });
  Object.assign(records[1], { owner: 'summary owner' });
  Object.assign(records[3], { owner: 'decision owner', activity: 'awaiting-owner' });
  Object.assign(records[4], { activity: 'reported-in-progress-unverified' });
  records.push({ id: 'missing-report', supplied: false });
  const out = readinessRollup({ graph, records, connectors: [
    { id: 'configured', configured: true, access: 'unknown', history: 'old success' },
    { id: 'denied', configured: true, access: 'denied' },
  ] });
  assert.deepEqual(out.items.map(({ id, state }) => [id, state]), [['notes', 'stale-completion'], ['summary', 'blocked'],
    ['outline', 'eligible'], ['decision', 'awaiting-owner'], ['active', 'reported-in-progress-unverified'],
    ['unrelated', 'complete'], ['missing-report', 'unknown']]);
  assert.equal(out.items[0].history, historic.sha256);
  assert.equal(out.items[1].owner, 'summary owner');
  assert.deepEqual(out.items[1].waitingOn, ['notes']);
  assert.deepEqual(out.connectors, [{ id: 'configured', configured: true, access: 'unknown', reachability: 'unknown' },
    { id: 'denied', configured: true, access: 'denied', reachability: 'unknown' }]);
});

test('localized headings and conflicting review pins are only provisional signals', () => {
  const manuscript = Buffer.from('# 摘要\nFictional content\n## 方法：\n方法 is not a heading.\n## 结果\n');
  const priorSha = digest('older fictional draft');
  const reviews = Object.freeze([{ locator: 'old:1', manuscriptSha256: priorSha },
    { locator: 'new:1', manuscriptSha256: digest(manuscript) }].map(Object.freeze));
  const out = manuscriptStage({ manuscript, locator: 'draft', reviews });
  assert.deepEqual(out.candidates.map(({ locator, stage }) => [locator, stage]),
    [['draft:1', 'draft'], ['draft:3', 'methods-review'], ['draft:5', 'results-review']]);
  assert.deepEqual(out.reviews.map(({ locator, state }) => [locator, state]), [['old:1', 'stale'], ['new:1', 'current-record']]);
  assert.equal(out.proposal, 'results-review');
  assert.equal(out.ready, false);
  assert.equal(out.question, 'Can you confirm the intended stage and review revision?');
  assert.equal(digest(manuscript), reviews[1].manuscriptSha256);
});
