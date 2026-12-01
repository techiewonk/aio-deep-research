import assert from 'node:assert/strict';
import test from 'node:test';
import { branchCoverage, localReadiness, manuscriptIntegrity, recommendRoute }
  from '../../skills/research-workflow-routing/scripts/check-local-routing-and-manuscript-readiness.mjs';
import { digest, manuscriptStage }
  from '../../skills/research-workflow-routing/scripts/check-provisional-routing-and-stewardship-handoffs.mjs';

const pin = (locator, bytes = locator) => ({ locator, sha256: digest(bytes) });
const frozen = value => {
  if (value && typeof value === 'object') { Object.freeze(value); Object.values(value).forEach(frozen); }
  return value;
};

test('localized headings, including an empty section, suggest a stage without advancing it', () => {
  const manuscript = '# 摘要\nFictional outline.\n## 方法：\nFictional method.\n## 结果\n';
  const reviews = frozen([{ locator: 'old-review:1', manuscriptSha256: digest('earlier draft') }]);
  const result = manuscriptStage({ manuscript, locator: 'draft', reviews });
  assert.deepEqual(result.candidates.map(({ stage, locator }) => [stage, locator]),
    [['draft', 'draft:1'], ['methods-review', 'draft:3'], ['results-review', 'draft:5']]);
  assert.deepEqual(result.reviews, [{ ...reviews[0], state: 'stale' }]);
  assert.equal(result.proposal, 'results-review');
  assert.equal(result.ready, false);
  assert.equal(result.question, 'Can you confirm the intended stage and review revision?');
  assert.equal(result.sha256, digest(manuscript));
});

const reviewed = (id, bytes) => {
  const latest = { id: `review-${id}`, locator: `reviews:${id}`, inputSha256: digest(bytes), outcome: 'pass' };
  return { id, bytes, state: 'complete', after: [], reviews: [latest],
    completion: { reviewId: latest.id, inputSha256: latest.inputSha256, locator: `completion:${id}` } };
};
const current = reviewed('checked', 'fictional appendix');
const stale = reviewed('table', 'fictional table v2');
stale.reviews.push({ id: 'latest-table', locator: 'reviews:latest-table', inputSha256: digest('fictional table v1'), outcome: 'hold' });
const successor = { id: 'comparison', state: 'pending', after: ['table'] };
const independent = { id: 'outline', state: 'pending', after: [] };

test('four-unit and three-unit rollups keep every stale review reason and propose only independent work', () => {
  const units = frozen([stale, successor, independent, current]);
  const result = localReadiness({ units, providers: [{ id: 'fixture-provider', configured: true, priorSuccess: true }] });
  assert.deepEqual(result.items.map(({ id, state }) => [id, state]), [
    ['table', 'stale-completion'], ['comparison', 'blocked'], ['outline', 'eligible'], ['checked', 'verified'],
  ]);
  assert.deepEqual(result.items[0].reasons.map(({ code }) => code), ['latest-review-revision-mismatch',
    'completion-does-not-bind-latest-review', 'latest-review-not-passing']);
  assert.deepEqual(result.items[0].evidence, { completion: 'completion:table', latestReview: 'reviews:latest-table' });
  assert.deepEqual(result.items[1].reasons, [{ code: 'predecessor-not-verified', id: 'table', state: 'stale-completion' }]);
  assert.equal(result.next, 'outline');
  assert.equal(independent.state, 'pending');
  assert.deepEqual(result.providers, [{ id: 'fixture-provider', configured: true, reachability: 'unknown' }]);
  const three = localReadiness({ units: units.slice(0, 3) });
  assert.deepEqual(three.items, result.items.slice(0, 3));
  assert.equal(three.next, 'outline');
});

test('blocked predecessor, active work, stale completion and current completion retain distinct evidence states', () => {
  const units = frozen([{ id: 'prerequisite', state: 'blocked', after: [], blocker: 'missing source' },
    { id: 'current-work', state: 'active', after: [] }, stale, current]);
  const decisions = frozen([{ locator: 'decisions:1', value: 'Keep the example short.' }]);
  const observations = frozen([{ value: 'Possible duplicate label.' }]);
  const checkpoints = frozen([{ locator: 'checkpoint:1', bytes: 'new', inputSha256: digest('old') }]);
  const result = localReadiness({ units, decisions, checkpoints, observations });
  assert.deepEqual(result.items.map(row => row.state), ['blocked', 'active-unverified', 'stale-completion', 'verified']);
  assert.deepEqual(result.items[0].reasons, [{ code: 'explicit-blocker', detail: 'missing source' }]);
  assert.equal(result.items[1].evidence.completion, null);
  assert.deepEqual(result.items[3].evidence, { completion: 'completion:checked', latestReview: 'reviews:checked' });
  assert.equal(result.next, null);
  assert.deepEqual(result.context, { durable: decisions, checkpoints: [{ locator: 'checkpoint:1', state: 'stale' }], unsaved: observations });
  assert.ok(!Object.hasOwn(result, 'hostTokens'));
});

const paperId = 'fictional-paper-alpha';
const artifacts = frozen({ draft: 'draft A', bibliography: 'bibliography A', data: 'data A', sourceTable: 'table A',
  tableSection: 'dependent text', independentSection: 'independent text', figure: 'figure A' });
const finalRoles = Object.keys(artifacts);
const rolesByCheck = { 'pre-bibliography': ['bibliography'], 'pre-data': ['data', 'sourceTable'],
  'table-claims': ['tableSection', 'data', 'sourceTable'], 'independent-claims': ['independentSection'],
  figure: ['figure', 'data'], build: finalRoles, 'final-citations': finalRoles, 'final-data': finalRoles, 'final-review': finalRoles };
const receipt = (check, inputs = artifacts) => ({ paperId, title: 'An Example Study', check,
  locator: `${check}:record`, outcome: 'pass', pins: Object.fromEntries(rolesByCheck[check].map(role => [role, digest(inputs[role])])) });
const receipts = frozen(Object.keys(rolesByCheck).map(check => receipt(check)));
const statuses = result => Object.fromEntries(result.checks.map(({ check, state }) => [check, state]));

test('similar title does not let another paper bind its figure into the process record', () => {
  const foreign = frozen({ ...receipt('figure'), paperId: 'fictional-paper-beta', title: 'The Example Study', locator: 'other:figure' });
  const result = manuscriptIntegrity({ paperId, artifacts, receipts: [...receipts.filter(row => row.check !== 'figure'), foreign] });
  assert.deepEqual(result.rejected, [{ locator: 'other:figure', reason: 'different-paper' }]);
  assert.equal(result.history.some(row => row.paperId !== paperId), false);
  assert.equal(statuses(result).figure, 'missing-receipt');
  assert.equal(statuses(result).build, 'blocked');
  assert.equal(result.final.state, 'hold');
});

test('pre-review requires bibliography, and bibliography or data changes reopen final integrity', () => {
  const missingBib = manuscriptIntegrity({ paperId, artifacts, receipts: [receipt('pre-data')] });
  assert.deepEqual(missingBib.preReview, { state: 'hold', waitingOn: ['pre-bibliography'] });
  const prePassed = manuscriptIntegrity({ paperId, artifacts, receipts: receipts.slice(0, 2) });
  assert.equal(prePassed.preReview.state, 'recorded-checks-current');
  assert.equal(prePassed.final.state, 'hold');
  assert.equal(manuscriptIntegrity({ paperId, artifacts, receipts }).final.state, 'recorded-checks-current');
  for (const [role, value] of [['bibliography', 'bibliography B'], ['data', 'data B']]) {
    const changed = { ...artifacts, [role]: value };
    const reopened = manuscriptIntegrity({ paperId, artifacts: changed, receipts });
    assert.equal(reopened.final.state, 'hold');
    for (const check of ['final-citations', 'final-data', 'final-review']) assert.equal(statuses(reopened)[check], 'stale');
    const renewed = [...receipts, ...Object.keys(rolesByCheck).filter(check => check !== 'final-data').map(check => receipt(check, changed))];
    const partial = manuscriptIntegrity({ paperId, artifacts: changed, receipts: renewed });
    assert.equal(statuses(partial)['final-citations'], 'current-record');
    assert.deepEqual(partial.checks.find(row => row.check === 'final-review').waitingOn, ['final-data']);
    assert.equal(partial.final.state, 'hold');
    assert.equal(manuscriptIntegrity({ paperId, artifacts: changed,
      receipts: [...renewed, receipt('final-data', changed)] }).final.state, 'recorded-checks-current');
  }
});

test('replacing a source table reopens dependent claims, build and review but keeps section evidence and history', () => {
  const result = manuscriptIntegrity({ paperId, artifacts: { ...artifacts, sourceTable: 'table B' }, receipts });
  const state = statuses(result);
  for (const check of ['table-claims', 'build', 'final-review']) assert.equal(state[check], 'stale');
  assert.equal(state['independent-claims'], 'current-record');
  assert.deepEqual(result.history, receipts);
  assert.equal(result.history.find(row => row.check === 'table-claims').pins.sourceTable, digest('table A'));
});

const branch = (id, state, inputs = []) => ({ id, state, outputType: 'note', inputs: inputs.map(from => ({ from, type: 'note' })),
  ...(state === 'recorded' ? { result: { bytes: `fictional note ${id}`, sha256: digest(`fictional note ${id}`) } } : {}) });

test('one completed and one timed-out slot never impute the join or dependent inference', () => {
  const units = frozen([branch('a', 'recorded'), branch('b', 'timeout'), branch('join', 'pending', ['a', 'b'])]);
  const result = branchCoverage({ cap: 2, units, questions: [{ question: 'Do both observations agree?', requires: ['a', 'b'] }] });
  assert.deepEqual(result.proposedSlots, ['a', 'b']);
  assert.deepEqual(result.coverage, [{ id: 'a', state: 'complete', waitingOn: [] }, { id: 'b', state: 'timeout', waitingOn: [] },
    { id: 'join', state: 'blocked', waitingOn: ['b'] }]);
  assert.deepEqual(result.synthesisInputs, [{ id: 'a', sha256: units[0].result.sha256, inputs: {} }]);
  assert.deepEqual(result.questions, [{ question: 'Do both observations agree?', missing: ['b'], state: 'pending' }]);
});

test('two completed slots and an unavailable branch yield only pinned partial coverage', () => {
  const units = frozen([branch('a', 'recorded'), branch('b', 'recorded'), branch('c', 'unavailable')]);
  const questions = [{ question: 'Does the third record differ?', requires: ['a', 'b', 'c'] }];
  const result = branchCoverage({ cap: 2, units, questions });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.proposedSlots, ['a', 'b']);
  assert.deepEqual(result.coverage.map(({ state }) => state), ['complete', 'complete', 'unavailable']);
  assert.deepEqual(result.synthesisInputs.map(({ id, sha256 }) => [id, sha256]),
    units.slice(0, 2).map(unit => [unit.id, unit.result.sha256]));
  assert.deepEqual(result.questions, [{ question: questions[0].question, missing: ['c'], state: 'pending' }]);
  const excess = branchCoverage({ cap: 2, units: [...units.slice(0, 2), branch('c', 'recorded')], questions });
  assert.ok(excess.errors.some(({ problem }) => problem === 'over-cap'));
  assert.deepEqual(excess.synthesisInputs, []);
  const corrupt = branchCoverage({ cap: 2, units: [{ ...units[0], result: { ...units[0].result, bytes: 'changed' } }, ...units.slice(1)], questions });
  assert.deepEqual(corrupt.synthesisInputs.map(({ id }) => id), ['b']);
});

const target = frozen({ id: paperId, confirmed: true });
const evidence = frozen(Object.fromEntries(['figure', 'results', 'protocol', 'extraction', 'studyBrief', 'notes', 'table', 'claim']
  .map(role => [role, pin(`${role}:1`)])));
const route = (goal, rest = {}) => recommendRoute({ goal, target, evidence, ...rest });

test('figure, screening and synthesis route differently while blended intent and unclear review ask once', () => {
  for (const [goal, skill] of [['Check a revised figure', 'figure-audit'], ['Screen studies', 'study-screening'],
    ['Write an evidence synthesis', 'evidence-synthesis']]) {
    const result = route(goal);
    assert.equal(result.proposal, `research-${skill}`);
    assert.equal(result.question, null);
    assert.equal(result.dispatched, false);
  }
  for (const result of [route('Blend screening and writing'), route('review and fix this', { evidence: {} })]) {
    assert.equal(result.state, 'clarify');
    assert.match(result.question, /^[^?]+\?$/);
    assert.equal(result.proposal, null);
    assert.equal(result.dispatched, false);
  }
  const booking = route('Book a room');
  assert.equal(booking.state, 'no-fit');
  assert.deepEqual(booking.candidates, []);
  assert.equal(booking.dispatched, false);
});

test('table route ranks verification and claim audit and explains missing exact prerequisites', () => {
  const goal = 'Check a revised table against results';
  const result = route(goal);
  assert.deepEqual(result.candidates.map(row => row.skill), ['research-revision-verification', 'research-claim-audit']);
  assert.deepEqual(result.candidates[0].requirements, [{ role: 'table', pin: evidence.table }, { role: 'results', pin: evidence.results }]);
  assert.deepEqual(result.candidates[1].requirements.at(-1), { role: 'claim', pin: evidence.claim });
  const one = route(goal, { evidence: { table: evidence.table, results: evidence.results, claim: { locator: 'unversioned' } } });
  assert.equal(one.proposal, 'research-revision-verification');
  assert.deepEqual(one.candidates[1].blockers, ['missing-exact-claim']);
  const unconfirmed = route(goal, { target: { id: paperId, confirmed: false } });
  assert.equal(unconfirmed.state, 'missing-context');
  assert.equal(unconfirmed.proposal, null);
  assert.equal(unconfirmed.dispatched, false);
  const ambiguous = route(`${goal} and screen studies`);
  assert.equal(ambiguous.state, 'clarify');
  assert.equal(ambiguous.dispatched, false);
});

test('interview planning routes to design; only modeled allowed notes expose pinned findings and a negative case', () => {
  assert.equal(route('Plan interviews').proposal, 'research-instrument-design');
  const findings = frozen([{ kind: 'finding', locator: 'notes:2', inputSha256: evidence.notes.sha256, summary: 'Label A was clear.' },
    { kind: 'negative-case', locator: 'notes:5', inputSha256: evidence.notes.sha256, summary: 'Label A was unclear in another example.' },
    { kind: 'finding', locator: 'retired:1', inputSha256: digest('other notes'), summary: 'Not linked.' }]);
  const blocked = route('Analyze interview notes', { findings });
  assert.equal(blocked.state, 'blocked');
  assert.deepEqual(blocked.candidates[0].blockers, ['notes-permission-unconfirmed']);
  assert.equal(blocked.handoff, null);
  assert.equal(blocked.dispatched, false);
  const notesPermission = { decision: 'recorded-allowed', locator: 'permissions:1', inputSha256: evidence.notes.sha256, targetId: target.id };
  const wrongRevision = route('Analyze interview notes', { notesPermission: { ...notesPermission, inputSha256: digest('old notes') }, findings });
  assert.equal(wrongRevision.handoff, null);
  const allowed = route('Analyze interview notes', { notesPermission, findings });
  assert.equal(allowed.proposal, 'research-qualitative-analysis');
  assert.deepEqual(allowed.handoff, { notes: evidence.notes, findings: findings.slice(0, 2), pending: [] });
  assert.equal(allowed.dispatched, false);
});
