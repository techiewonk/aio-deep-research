import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { planIntake } from '../../skills/research-intake/scripts/plan-intake-handoff.mjs';

const day = '2026-04-12';
const ref = (artifact, locator = 'line 1', revision = 'toy-r1') => ({ artifact, revision, locator });
const owner = 'catalog steward';

test('resume a cited interview without reopening independent work', () => {
  const questions = [
    { id: 'interpret', question: 'How should trends be interpreted?', use: 'interpretation', requires: [{ id: 'method', value: 'cohort' }] },
    { id: 'method', question: 'Which identification design?', use: 'method', fallback: 'summary', requires: [{ id: 'access', value: 'eligible' }] },
    { id: 'access', question: 'May this catalog be used for cohort analysis?', use: 'cohort analysis' },
    { id: 'summary', question: 'Can we describe aggregates instead?', use: 'summary', owner, mandatory: false },
    { id: 'format', question: 'Which reporting format?', use: 'format' },
    { id: 'release', question: 'When may we release?', use: 'release' },
  ];
  const artifact = (id, question, use, value, extra = {}) => ({ id, question, use, value, ...ref(`${id}.md`, 'section 2'), ...extra });
  const artifacts = [
    artifact('consent', 'access', 'cohort analysis', 'eligible'),
    artifact('restriction', 'access', 'cohort analysis', 'denied'),
    artifact('wrong-use', 'access', 'catalog display', 'eligible'),
    artifact('uncited', 'access', 'cohort analysis', 'eligible', { locator: '' }),
    artifact('incomplete', 'access', 'cohort analysis', 'eligible', { kind: 'ruling', addresses: ['consent'] }),
    artifact('ruling', 'access', 'cohort analysis', 'eligible', { kind: 'ruling', addresses: ['consent', 'restriction'] }),
    artifact('denial', 'access', 'cohort analysis', 'denied', { kind: 'ruling', addresses: ['consent', 'restriction'] }),
    artifact('reissued', 'access', 'cohort analysis', 'eligible', { kind: 'ruling', addresses: ['consent', 'restriction'] }),
    artifact('design', 'method', 'method', 'cohort'), artifact('design-update', 'method', 'method', 'cohort'),
    artifact('limits', 'interpret', 'interpretation', 'descriptive'), artifact('format-note', 'format', 'format', 'table'),
  ];
  const observe = (question, source, value) => ({ type: 'observe', question, source, value });
  const resolve = (question, source, value) => ({ type: 'resolve', question, source, value, decider: owner, date: day });
  const defer = { type: 'defer', question: 'release', owner, until: '2026-05-01' };
  const access = (source, value = 'eligible') => resolve('access', source, value);
  const method = resolve('method', 'design', 'cohort');
  const run = (...events) => planIntake({ interview: { questions, artifacts, events } }).interview;
  const find = (result, id) => result.questions.find((q) => q.id === id);
  const initial = run();
  assert.ok(initial.ask.includes('access') && initial.ask.includes('summary'));
  assert.ok(!initial.ask.includes('method'));
  assert.deepEqual(find(initial, 'method').fallback, { id: 'summary', owner, status: 'open', eligible: true });
  assert.throws(() => run(access('wrong-use')), /use-specific/);
  assert.throws(() => run(access('uncited')), /use-specific/);
  assert.throws(() => run({ ...defer, owner: '' }), /owner and revisit date/);
  assert.throws(() => run({ ...defer, until: '2026-02-30' }), /owner and revisit date/);
  const events = [observe('access', 'consent', 'eligible'), observe('access', 'restriction', 'denied'),
    resolve('format', 'format-note', 'table'), defer];
  const held = run(...events);
  assert.deepEqual(held.ask, ['access', 'summary']);
  assert.deepEqual(held.fallbackBranches, [{ blockedQuestion: 'method', question: 'summary', owner }]);
  assert.deepEqual(held.mandatoryOpen, ['access', 'method', 'interpret', 'release']);
  assert.equal(held.closeable, false);
  assert.deepEqual(find(held, 'access').observations.map((o) => [o.value, o.source.artifact]),
    [['eligible', 'consent.md'], ['denied', 'restriction.md']]);
  assert.throws(() => run(...events, method), /blocked by prerequisite/);
  assert.throws(() => run(...events, access('incomplete')), /conflict requires/);
  const denied = run(...events, access('denial', 'denied'));
  assert.equal(find(denied, 'method').status, 'blocked');
  const answered = run(...events, access('ruling'));
  assert.deepEqual(answered.ask, ['method', 'summary']);
  assert.deepEqual(answered.fallbackBranches, []);
  assert.deepEqual(find(answered, 'access').resolution.source, artifacts.find((a) => a.id === 'ruling'));
  assert.deepEqual(find(answered, 'method').fallback, find(initial, 'method').fallback);
  const branch = [...events, access('ruling'), method, resolve('interpret', 'limits', 'descriptive')];
  const earlier = run(...branch);
  const later = run(...branch, access('reissued'));
  assert.equal(find(later, 'method').status, 'reopened');
  assert.equal(find(later, 'interpret').status, 'blocked');
  for (const id of ['summary', 'format', 'release']) assert.deepEqual(find(earlier, id), find(later, id));
  assert.throws(() => run(...branch, access('reissued'), method), /fresh resolution evidence/);
  const resumed = run(...branch, access('reissued'), resolve('method', 'design-update', 'cohort'));
  assert.deepEqual(resumed.ask, ['interpret', 'summary']);
  assert.deepEqual(find(resumed, 'release').deferral, { owner, until: '2026-05-01' });
  const cyclic = questions.map((q) => q.id === 'access' ? { ...q, requires: [{ id: 'method', value: 'cohort' }] } : q);
  assert.throws(() => planIntake({ interview: { questions: cyclic, artifacts } }), /dependency graph/);
});

test('produce a capped, locator-bound brief with a scoped route override and visible exclusions', () => {
  const clarification = { route: 'lookup', outcome: 'Reader first asks for a single catalog fact.', source: ref('clarification.txt') };
  const override = { route: 'review', reason: 'Reader requests a comparison across reports instead.', source: ref('override.txt') };
  const outcome = (id, question, extra = {}) => ({ id, question, sourceClass: 'paper', literature: true,
    portion: 'abstract', access: 'supplied', source: ref(`${id}.pdf`, 'abstract sentence 1'), locatorKind: 'section',
    statement: 'Catalog groups editions.', ...extra });
  const brief = { purpose: 'Compare indexing descriptions', audience: 'reading group', candidates: ['review', 'lookup'],
    preferences: { literatureOnly: true }, allowedClasses: ['paper', 'forum', 'memo'], bannedClasses: ['forum'],
    locatorKinds: ['section'], deliverable: 'Short abstract-grounded literature brief', capWords: 6,
    questions: [{ id: 'catalog', question: 'What was indexed?' }, { id: 'evaluation', question: 'What was evaluated?' }],
    outcomes: [outcome('held', 'catalog'), outcome('full', 'catalog', { access: 'restricted', portion: 'full text' }),
      outcome('forum', 'catalog', { sourceClass: 'forum' }), outcome('memo', 'catalog', { literature: false, sourceClass: 'memo' }),
      outcome('held-eval', 'evaluation', { statement: 'They compared editions.' }),
      outcome('over-cap', 'evaluation'), outcome('pageless', 'evaluation', { locatorKind: 'unknown' })],
    unsupported: ['unreadable slide export'] };
  assert.equal(planIntake({ brief }).brief.routeStatus, 'clarification-needed');
  assert.equal(planIntake({ brief: { ...brief, candidates: [] } }).brief.routeStatus, 'no-match');
  assert.equal(planIntake({ brief: { ...brief, clarification } }).brief.route, 'lookup');
  assert.throws(() => planIntake({ brief: { ...brief, override } }), /invalid route override/);
  const supplied = { brief: { ...brief, clarification, override } };
  const original = structuredClone(supplied);
  const result = planIntake(supplied).brief;
  assert.deepEqual(supplied, original);
  assert.equal(result.route, 'review');
  assert.deepEqual(result.clarification, clarification);
  assert.deepEqual(result.override, override);
  assert.deepEqual(result.deliverable, { description: brief.deliverable, capWords: 6, words: 6,
    narrative: 'Catalog groups editions.\nThey compared editions.' });
  assert.deepEqual(result.questions.map((q) => q.links.map((l) => [l.id, l.portion, l.source.locator, l.provenance])),
    [[['held', 'abstract', 'abstract sentence 1', 'supplied']], [['held-eval', 'abstract', 'abstract sentence 1', 'supplied']]]);
  assert.deepEqual(result.questions.map((q) => q.gaps.map((g) => g.reason)), [
    ['excluded-class', 'retrieval-blocked', 'source-not-permitted', 'source-not-permitted'],
    ['excluded-class', 'outside-word-cap', 'locator-unavailable'],
  ]);
  assert.deepEqual(result.unsupported, [{ input: 'unreadable slide export', status: 'unresolved' }]);
  assert.equal(result.searchPerformed, false);
});

test('build a near-match proposal without promoting unsupported mechanism leads', () => {
  const proposed = { claim: { ...ref('idea.txt'), statement: 'A new way to group books everywhere.' },
    narrowed: { contribution: 'Compare group quality in a donated catalog.', boundary: 'One donated catalog', closestIds: ['near'] },
    rationale: 'Avoid counting duplicate editions as independent works.',
    mechanism: { input: 'Edition metadata', intermediate: 'Cleaner grouping', outcome: 'Fewer duplicate hits',
      distinguishingCheck: 'Compare genre-matched catalogs with and without edition links.', assumptionIds: ['premise'] },
    closestWork: { revision: 'matrix-r2', rows: [{ id: 'near', relation: 'near-match', overlap: 'Already groups editions', source: ref('prior-index.pdf') }] },
    assumptions: [{ id: 'premise', statement: 'Links, not genre, drive the change.', origin: ref('idea.txt', 'line 8'), check: 'Test with genre held fixed.' }],
    leads: [{ id: 'plus', assumption: 'premise', role: 'support', source: ref('link-study.pdf'), check: 'Read the comparison.' },
      { id: 'minus', assumption: 'premise', role: 'contradiction', source: ref('genre-note.pdf'), check: 'Check matching.' }] };
  const { proposal } = planIntake({ proposal: proposed });
  assert.equal(proposal.claim.status, 'open');
  assert.deepEqual(proposal.narrowed, { ...proposed.narrowed, status: 'proposed' });
  assert.deepEqual(proposal.closestWork, proposed.closestWork);
  assert.equal(proposal.mechanism.status, 'unresolved');
  assert.deepEqual(proposal.paperWorklist.map(({ id, role, status }) => [id, role, status]), [
    ['plus', 'support', 'unverified-lead'], ['minus', 'contradiction', 'unverified-lead'], ['premise', 'unresolved-assumption', 'open'],
  ]);
  assert.deepEqual(proposal.paperWorklist[2].origin, proposed.assumptions[0].origin);
  assert.throws(() => planIntake({ proposal: { ...proposed, narrowed: { ...proposed.narrowed, closestIds: ['absent'] } } }), /closest-work overlap/);
});

test('preserve mixed-source identity separately from readiness and extraction', () => {
  const source = (id, kind, identity, revision, extra = {}) => ({ id, kind, identity, revision, owner, ...extra });
  const sources = [source('pdf', 'local-pdf', 'held/catalog.pdf', 'pdf-r3'),
    source('draft', 'draft-placeholder', 'held/brief.md', 'draft-r1'),
    source('video', 'video', 'fictional-screening-video-7', 'cut-r8', { transcript: { permitted: false, source: ref('caption.txt') } }),
    source('repo', 'repository', 'toy-catalog-index', 'c9d2aac777fdf1e1eca407bbc7949fc3d886e120')];
  const { manifest } = planIntake({ manifest: { sources } });
  assert.deepEqual(manifest, sources.map(({ transcript, ...s }, i) => ({ ...s, readiness: ['held-unread', 'missing-content',
    'transcript-unresolved', 'revision-supplied-uninspected'][i], extracted: false })));
  assert.throws(() => planIntake({ manifest: { sources: [{ ...sources[3], revision: '' }] } }), /pinned identity/);
});

test('bind distinct kickoff routes and require the novice replication overlap check', () => {
  const kickoff = { goal: 'evidence-survey', question: 'Which catalog grouping methods exist?', owner,
    coverageMissing: true, searchInScope: true, query: 'catalog edition grouping', exclusions: ['forum'], sourceIds: ['catalog-r2'] };
  const run = (patch, primer) => planIntake({ kickoff: { ...kickoff, ...patch }, primer });
  const survey = run().kickoff;
  assert.equal(survey.templateId, 'survey-v1');
  assert.equal(survey.firstEligibleUnit, 'scope-inclusions');
  assert.deepEqual(survey.units.map((u) => [u.id, u.requires]), [['scope-inclusions', []],
    ['access-protocol', ['scope-inclusions']], ['screen-permitted-records', ['access-protocol']], ['coverage-brief', ['screen-permitted-records']]]);
  assert.equal(survey.units[1].status, 'held');
  assert.equal(survey.status, 'held');
  assert.deepEqual(survey.queryProposal, { text: kickoff.query, exclusions: ['forum'], after: 'access-protocol', status: 'proposed' });
  assert.equal(survey.retrievalPerformed, false);
  assert.equal(run({ searchInScope: false }).kickoff.queryProposal, null);
  assert.equal(run({ coverageMissing: false, protocolPinned: true, authorizedAccess: true }).kickoff.queryProposal, null);
  const replication = { goal: 'replication', question: 'Does this frozen indexing result reproduce?',
    target: ref('frozen-run.yml'), authorizedAccess: true, environmentPinned: true };
  const pending = run(replication, { novice: true });
  assert.equal(pending.kickoff.templateId, 'replication-v1');
  assert.deepEqual(pending.kickoff.units.map((u) => [u.id, u.requires]), [['pin-target-inputs', []],
    ['access-environment-splits', ['pin-target-inputs']], ['run-check-plan', ['access-environment-splits']], ['reproduction-review', ['run-check-plan']]]);
  assert.equal(pending.kickoff.queryProposal, null);
  assert.equal(pending.kickoff.retrievalPerformed, false);
  assert.equal(pending.kickoff.units[1].status, 'held');
  assert.match(pending.primer.explanation.splits, /training.*validation.*test/);
  assert.match(pending.primer.explanation.leakage, /held out.*fitting or selection/);
  assert.match(pending.primer.missingDecision, /unit kept together/);
  assert.equal(pending.primer.overlapCheck.status, 'unperformed');
  assert.equal(pending.primer.briefStatus, 'held');
  const splitPolicy = { groupBy: 'work-id', source: ref('split-policy.yml') };
  const partitions = { train: ['book-A'], validation: ['book-B'], test: ['book-A'] };
  const bad = run(replication, { novice: true, splitPolicy, partitions });
  assert.deepEqual(bad.primer.overlapCheck.overlaps, [{ id: 'book-A', splits: ['train', 'test'] }]);
  assert.equal(bad.kickoff.status, 'held');
  const cleanPrimer = { novice: true, splitPolicy, partitions: { ...partitions, test: ['book-C'] } };
  const good = run(replication, cleanPrimer);
  assert.equal(good.primer.overlapCheck.groupBy, 'work-id');
  assert.equal(good.primer.overlapCheck.status, 'no-overlap');
  assert.equal(good.primer.briefStatus, 'clear-for-planning');
  assert.equal(good.kickoff.status, 'proposed');
  assert.equal(good.kickoff.units[1].status, 'waiting');
  assert.equal(run({ ...replication, target: undefined }, cleanPrimer).kickoff.firstEligibleUnit, null);
});

test('profile preview reuses current confirmed fields and asks only about material access', () => {
  const field = (id, value, extra = {}) => ({ id, value, confirmed: true, source: ref('profile-note.txt'),
    scope: ['design'], materialAt: [], ...extra });
  const fields = [field('venue', 'Old Catalog', { expiresOn: '2026-03-01' }),
    field('reporting', 'Record all exclusions'), field('access', 'Individual records', { expiresOn: day, materialAt: ['design'] }),
    field('topic', 'Printing', { confirmed: false }), field('citations', null)];
  const input = { profile: { optedIn: true, stage: 'design', asOf: day, fields } };
  const before = structuredClone(input);
  const { profile } = planIntake(input);
  assert.deepEqual(profile.preview.map((f) => [f.id, f.status, f.action]), [['venue', 'stale', 'defer'],
    ['reporting', 'current-confirmed', 'reuse'], ['access', 'stale', 'refresh'], ['topic', 'unconfirmed', 'defer'], ['citations', 'unknown', 'defer']]);
  assert.deepEqual(profile.reuse, [{ id: 'reporting', value: 'Record all exclusions', source: ref('profile-note.txt') }]);
  assert.deepEqual(profile.requests, [{ id: 'access', action: 'refresh' }]);
  const missing = { ...fields[2], value: null };
  assert.deepEqual(planIntake({ profile: { ...input.profile, fields: [fields[4], missing] } }).profile.requests,
    [{ id: 'access', action: 'ask' }]);
  assert.deepEqual(planIntake({ profile: { ...input.profile, stage: 'submission' } }).profile.requests, []);
  assert.deepEqual(planIntake({ profile: { optedIn: false, fields } }).profile, { preview: [], reuse: [], requests: [], changes: [] });
  assert.deepEqual(profile.changes, []);
  assert.deepEqual(input, before);
});

test('record interview assumptions and release constraints before recommending an owned fallback', () => {
  const findings = [
    { id: 'release', topic: 'draft-release', status: 'explicit', statement: 'Draft only for internal readers.', internalOnly: true,
      effect: 'Limit first draft recipients to internal reviewers.', source: ref('release-interview.txt') },
    { id: 'adopt', topic: 'adoption', status: 'assumed', statement: 'Curators would use summaries.',
      effect: 'Use a compact synopsis as the first deliverable.', source: ref('adoption-interview.txt') },
    { id: 'time', topic: 'resources', status: 'assumed', statement: 'One afternoon for analysis.',
      effect: 'Do not schedule manual item coding.', source: ref('time-interview.txt') },
    { id: 'breadth', topic: 'breadth', status: 'disputed', statement: 'One reader wants wide coverage; another wants one catalog.',
      effect: 'Do not promise cross-catalog coverage.', sources: [ref('reader-a.txt'), ref('reader-b.txt')] },
    { id: 'coverage', topic: 'breadth', status: 'pending', statement: 'Set an initial coverage target.', effect: 'Leave target unresolved.', owner },
  ];
  const fixture = { primary: { question: 'How often do editions collide?', access: 'missing' },
    fallback: { deliverable: 'Summary brief of held aggregates', owner, access: 'held' }, findings };
  const { feasibility } = planIntake({ feasibility: fixture });
  assert.equal(feasibility.primary.blocked, true);
  assert.deepEqual(feasibility.recommendation, { deliverable: fixture.fallback.deliverable, owner, approval: 'pending' });
  assert.deepEqual(feasibility.map, { explicit: [findings[0]], assumed: findings.slice(1, 3), disputed: [findings[3]], pending: [findings[4]] });
  assert.deepEqual(feasibility.firstDeliverable, { description: fixture.fallback.deliverable, release: 'internal-only', breadth: 'unresolved',
    consequences: findings.map(({ id, effect }) => ({ id, effect })) });
  assert.equal(planIntake({ feasibility: { ...fixture, fallback: { ...fixture.fallback, access: 'restricted' } } }).feasibility.recommendation, null);
});

test('tour pinned calls and compare moved, changed, removed and unknown fixture anchors', () => {
  const symbol = (id, path, bytes, start = 1) => ({ id, path, symbol: id, bytes, start, end: start + 1, scope: 'code', inspected: true });
  const cli = symbol('cli', 'cli.mjs', 'normalize then estimate');
  const normalize = symbol('normalize', 'normalize.mjs', 'trim editions');
  const estimate = symbol('estimate', 'estimate.mjs', 'count works');
  const output = symbol('output', 'output.mjs', 'print counts');
  const legacy = symbol('legacy', 'legacy.mjs', 'print edition list');
  const renderer = { id: 'renderer', path: 'plugin.mjs', symbol: 'renderer', scope: 'plugins', inspected: false };
  const base = { revision: 'base-r1', symbols: [cli, normalize, estimate, output, legacy, renderer] };
  const target = { revision: 'target-r9', completeScopes: ['code'], symbols: [cli,
    { ...normalize, path: 'helpers/normalize.mjs', start: 3, end: 4 }, { ...estimate, bytes: 'count unique works' }, output] };
  const call = (from, to, path) => ({ from, to, source: ref(path, 'lines 1–2', base.revision) });
  const fixture = ref('catalog-fixture.json', 'frozen record 7', base.revision);
  const setup = { dependency: 'Catalog parser', source: ref('README.md', 'Setup section', base.revision), verify: 'Check the pinned parser version.' };
  const input = { base, target, fixture, setup, entryId: 'cli', calls: [call('cli', 'normalize', cli.path),
    call('normalize', 'estimate', normalize.path), call('estimate', 'output', estimate.path), call('output', 'renderer', output.path)] };
  const { orientation } = planIntake({ orientation: input });
  assert.deepEqual(orientation.ordered.map(({ id, revision, start }) => [id, revision, start]),
    ['cli', 'normalize', 'estimate', 'output'].map((id) => [id, base.revision, 1]));
  assert.deepEqual(orientation.unknown, [{ from: 'output', to: { id: 'renderer', revision: base.revision, path: 'plugin.mjs', symbol: 'renderer' }, status: 'unknown' }]);
  assert.deepEqual(orientation.links, input.calls.slice(0, 3));
  assert.deepEqual(orientation.fixture, fixture);
  assert.deepEqual(orientation.setup, { ...setup, status: 'not-run' });
  const compare = (id) => orientation.comparisons.find((c) => c.prior.id === id);
  assert.equal(compare('normalize').status, 'moved');
  assert.equal(compare('normalize').current.revision, target.revision);
  assert.equal(compare('normalize').current.path, 'helpers/normalize.mjs');
  assert.equal(compare('normalize').prior.path, 'normalize.mjs');
  assert.equal(compare('normalize').current.sha256, compare('normalize').prior.sha256);
  assert.equal(compare('estimate').status, 'changed');
  assert.equal(compare('estimate').prior.sha256, createHash('sha256').update(estimate.bytes).digest('hex'));
  assert.notEqual(compare('estimate').prior.sha256, compare('estimate').current.sha256);
  assert.equal(compare('legacy').status, 'removed');
  assert.equal(compare('renderer').status, 'unknown');
  assert.equal(planIntake({ orientation: { ...input, target: { ...target, completeScopes: [] } } }).orientation
    .comparisons.find((c) => c.prior.id === 'legacy').status, 'unknown');
});
