import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  evidencePack, directionReview, proposeNextTest, checkSignedReceipt, readingLedger, reviewRule,
  beliefUpdate, obligationChange, revisitAccessPivot, glossaryDecision, stageBrief, coauthorReview,
} from '../../../skills/research-decision-memory/scripts/check-revision-pinned-decision-records.mjs';

const access = { project: 'toy', allowedProjects: ['toy'] };
const ref = (id, revision = 'v1') => ({ id, revision });
const row = (id, revision, fields) => ({ project: 'toy', ...ref(id, revision), ...fields });
const digest = data => createHash('sha256').update(data).digest('hex');

test('an exact bounded claim pack retains failure and does not confuse proof with empirical support', () => {
  const claim = ref('claim');
  const records = [row('claim', 'v1', { kind: 'claim', links: [
    { relation: 'empirical-support', target: ref('sorting', 'v2') },
    { relation: 'discarded-idea', target: ref('shuffle') },
    { relation: 'empirical-support', target: ref('sorting') },
    { relation: 'formal-proof', target: ref('sorting', 'v2') },
    { relation: 'formal-proof', target: ref('derivation') },
  ] }), row('sorting', 'v2', { kind: 'reproduced-result' }), row('sorting', 'v3', { kind: 'reproduced-result' }),
    row('sorting', 'v1', { project: 'other', kind: 'reproduced-result' }),
    row('shuffle', 'v1', { kind: 'discarded-idea', reason: 'Unstable ordering in mixed labels' }),
    row('derivation', 'v1', { kind: 'declared-proof' })];
  const pack = evidencePack({ access, records, claim, limit: 3 });
  assert.deepEqual(pack.entries, [
    { relation: 'empirical-support', target: ref('sorting', 'v2'), status: 'type-matched' },
    { relation: 'discarded-idea', target: ref('shuffle'), status: 'type-matched', reason: 'Unstable ordering in mixed labels' },
    { relation: 'empirical-support', target: ref('sorting'), status: 'unavailable-revision' },
  ]);
  assert.equal(pack.omitted, 2);
  assert.throws(() => evidencePack({ access, records, claim, limit: 51 }), RangeError);
  const typed = evidencePack({ access, records, claim, limit: 5 });
  assert.deepEqual(typed.entries.slice(2).map(r => r.status), ['unavailable-revision', 'type-mismatch', 'type-matched']);
  assert.equal(typed.proofCorrectness, 'not-assessed');
  assert.deepEqual(evidencePack({ access: { ...access, allowedProjects: ['other'] }, records, claim, limit: 5 }).entries, []);
  assert.equal(evidencePack({ access, records: [...records, records[1]], claim, limit: 5 }).entries[0].status, 'ambiguous-revision');
});

test('direction compares old coverage criteria with speed over unchanged inputs; pivot is pending', () => {
  const prior = { input: ref('labels'), criterion: 'coverage', metric: 'missed labels' };
  const proposed = { prior, current: { input: ref('labels'), criterion: 'speed', metric: 'steps per batch' },
    alternatives: [{ id: 'manual-index', previouslyConsidered: true },
      { id: 'bucket-index', previouslyConsidered: false, rationale: 'Can group labels before sorting' }], owner: 'fictional curator' };
  const result = directionReview(proposed);
  assert.deepEqual(result.prior, prior);
  assert.equal(result.sameInputs && result.criterionChanged, true);
  assert.deepEqual(result.neglected.map(a => a.id), ['bucket-index']);
  assert.deepEqual(result.recommendation, { kind: 'review-pivot', alternative: 'bucket-index' });
  assert.equal(result.owner, proposed.owner);
  assert.equal(result.approval, 'not-granted');
});

test('the next test cites comparable runs and a valid null, not an incompatible or failed run', () => {
  const plan = ref('sort-plan');
  const evidence = { locator: 'toy-null', sha256: digest('same result') };
  const attempt = { id: 'attempt', checksPassed: true, observation: 'no-difference', evidence };
  const run = (id, fields) => row(id, 'v1', { kind: 'run', plan, checksPassed: true, outcome: 'completed', ...fields });
  const records = [run('a'), run('b'), run('different', { plan: ref('sort-plan', 'v2') }),
    run('null', { outcome: 'null', attemptId: 'attempt', evidence })];
  const input = { access, plan, records, runRefs: records.map(({ id }) => ref(id)),
    nextTest: { name: 'mixed-label batch', rationale: 'The comparable batches varied while the extra check showed no difference; isolate label mix.' },
    nullSnapshot: { project: 'toy', authorizedTotal: 1, attempts: [attempt], proposals: [] },
    artifacts: [{ project: 'toy', locator: evidence.locator, bytes: 'same result' }] };
  const review = proposeNextTest(input);
  assert.deepEqual(review.eligible.map(r => r.status), ['comparable', 'comparable', 'valid-null']);
  assert.deepEqual(review.excluded, [{ ...ref('different'), status: 'incompatible' }]);
  assert.deepEqual(review.proposal, { ...input.nextTest, evidence: ['a', 'b', 'null'].map(id => ref(id)) });
  assert.equal(review.executionAuthorized, false);
  assert.equal(proposeNextTest({ ...input, runRefs: [ref('a'), ref('a'), ref('null')] }).proposal, null);
  assert.equal(proposeNextTest({ ...input, nullSnapshot: { ...input.nullSnapshot,
    attempts: [{ ...attempt, checksPassed: false }] } }).proposal, null);
});

test('a synthetic receipt requires a valid signature under the pinned key and an exact policy pin', () => {
  const trust = generateKeyPairSync('ed25519');
  const other = generateKeyPairSync('ed25519');
  const expectedPolicy = ref('toy-paper-handling', 'v4');
  const bytes = Buffer.from(JSON.stringify({ action: 'sort numbered cards', policy: expectedPolicy }));
  const signature = sign(null, bytes, trust.privateKey);
  const input = { bytes, signature, publicKey: trust.publicKey, expectedPolicy,
    pinnedKeySha256: digest(trust.publicKey.export({ type: 'spki', format: 'der' })) };
  assert.deepEqual(checkSignedReceipt(input), { signatureValid: true, policyMatches: true, accepted: true,
    keyOwnership: 'not-assessed', authorization: 'not-assessed' });
  for (const mutation of [{ bytes: Buffer.concat([bytes, Buffer.from(' ')]) },
    { signature: sign(null, bytes, other.privateKey) }, { publicKey: other.publicKey, signature: sign(null, bytes, other.privateKey) }]) {
    assert.equal(checkSignedReceipt({ ...input, ...mutation }).signatureValid, false);
  }
  const wrongPolicy = checkSignedReceipt({ ...input, expectedPolicy: ref('toy-paper-handling', 'v3') });
  assert.equal(wrongPolicy.signatureValid, true);
  assert.equal(wrongPolicy.accepted, false);
});

test('two dated shortlists reconcile report and note revisions without turning reading tier into appraisal', () => {
  const item = { doi: 'doi:10.0000/example', note: ref('note', 'v2'), readingTier: 'skim', appraisal: 'uncertain' };
  const records = [row('note', 'v2', { kind: 'note', doi: '10.0000/EXAMPLE' }),
    row('note', 'v3', { kind: 'note', doi: '10.0000/example' }),
    row('r', 'v1', { kind: 'shortlist', date: '2026-01-10', items: [item] }),
    row('r', 'v2', { kind: 'shortlist', date: '2026-01-11', items: [
      { ...item, doi: 'https://doi.org/10.0000/Example', readingTier: 'read' },
      { ...item, doi: '10.0000/other', note: ref('note', 'v0') },
    ] })];
  const { rows } = readingLedger({ access, records, reports: [ref('r', 'v2'), ref('r')] });
  assert.deepEqual(rows.slice(0, 2).map(r => [r.report, r.note, r.repeated, r.readingTier, r.appraisal]), [
    [ref('r'), ref('note', 'v2'), false, 'skim', 'uncertain'],
    [ref('r', 'v2'), ref('note', 'v2'), true, 'read', 'uncertain'],
  ]);
  assert.equal(rows[2].note, null);
  assert.equal(readingLedger({ access, records, reports: [ref('r', 'v3')] }).status, 'unavailable');
});

test('mock review cites only the current engineering rule; predecessor remains historical', () => {
  const records = [row('rule-card', 'v1', { kind: 'rule', scope: 'cards', status: 'superseded' }),
    row('rule-card', 'v2', { kind: 'rule', scope: 'cards', status: 'current', supersedes: ref('rule-card') })];
  const input = { access, records, scope: 'cards', candidate: ref('rule-card', 'v2') };
  assert.deepEqual(reviewRule(input), { status: 'report-only', cites: ref('rule-card', 'v2'), historical: ref('rule-card') });
  assert.equal(reviewRule({ ...input, candidate: ref('rule-card') }).status, 'open');
});

test('binary belief update stays below threshold and names a test without allowing execution', () => {
  const inputs = { prior: 0.2, likelihoodRatio: 3, threshold: 0.6, nextTest: 'try a second card batch' };
  const outcome = beliefUpdate(inputs);
  assert.ok(Math.abs(outcome.posterior - 3 / 7) < 1e-12);
  assert.equal(outcome.meetsThreshold, false);
  assert.equal(outcome.nextTest, inputs.nextTest);
  assert.equal(outcome.executionAuthorized, false);
  assert.equal(beliefUpdate({ ...inputs, threshold: 0.3 }).executionAuthorized, false);
  assert.throws(() => beliefUpdate({ ...inputs, likelihoodRatio: 0 }), TypeError);
});

test('one fictional study receives an open obligations entry, with two exact clauses and both dates', () => {
  const records = [row('clause-q', 'v1', { kind: 'clause', excerpt: 'Use the regular envelope for labels.' }),
    row('clause-q', 'v2', { kind: 'clause', supersedes: ref('clause-q'), excerpt: 'Use a marked envelope for pilot labels.',
      owner: 'fictional records steward', study: ref('pilot'), effectiveDate: '2026-02-01', internalDate: '2026-01-31' }),
    row('pilot', 'v1', { kind: 'study' }), row('other-pilot', 'v1', { kind: 'study' })];
  const input = { access, records, amendment: ref('clause-q', 'v2') };
  assert.deepEqual(obligationChange(input), { status: 'open', applicability: 'requires-institutional-review',
    study: ref('pilot'), prior: { ...ref('clause-q'), text: records[0].excerpt },
    amendment: { ...ref('clause-q', 'v2'), text: records[1].excerpt }, owner: records[1].owner,
    effectiveDate: '2026-02-01', internalDate: '2026-01-31' });
  assert.equal(obligationChange({ ...input, records: records.slice(1) }).issue, 'missing-pinned-input');
});

test('an expired pivot separates the broken measure from an untested claim and keeps the parked test', () => {
  const trigger = ref('toy-expanded-card-access', 'v2');
  const decision = { objective: 'measure retrieval across batches', parkedTest: 'compare repeated batches',
    scope: 'one drawer', expiresOn: '2026-01-10', requiredAccessTrigger: trigger };
  const input = { decision, asOf: '2026-01-10', scope: 'two drawers', check: { measurement: 'defective',
    replacementTest: 'compare a two-drawer tray index with the old one-drawer index using manual counts' } };
  assert.deepEqual(revisitAccessPivot(input), { originalObjective: decision.objective, parkedTest: decision.parkedTest,
    priorScope: 'one drawer', currentScope: 'two drawers', scopeChanged: true, diagnosis: { blocker: 'measurement-defect',
      causalPremise: 'untested', proposedReplacementTest: input.check.replacementTest }, status: 'parked', executionAuthorized: false });
  const accessRecord = { ...trigger, scope: input.scope, status: 'synthetic-recorded-grant' };
  assert.equal(revisitAccessPivot({ ...input, trigger, accessRecord: { ...accessRecord, revision: 'v1' } }).status, 'parked');
  assert.equal(revisitAccessPivot({ ...input, trigger, accessRecord: { ...accessRecord, scope: 'one drawer' } }).status, 'parked');
  assert.equal(revisitAccessPivot({ ...input, trigger, accessRecord, asOf: '2026-01-09' }).status, 'not-expired');
  const reopened = revisitAccessPivot({ ...input, trigger, accessRecord });
  assert.equal(reopened.status, 'fixture-reopened-for-review');
  assert.equal(reopened.executionAuthorized, false);
});

test('glossary scope reconciles participant vs record to the exact schema and prior scoped decision', () => {
  const fields = { scope: 'toy-card-count', unit: 'record' };
  const records = [row('schema', 'v2', { ...fields, kind: 'schema', term: 'counting unit' }),
    row('decision', 'v1', { ...fields, kind: 'decision' })];
  const args = { access, records, schema: ref('schema', 'v2'), prior: ref('decision'), scope: fields.scope,
    terms: [{ name: 'counting unit', candidates: ['participant', 'record'] },
      { name: 'session', candidates: ['collection', 'visit'] }] };
  assert.deepEqual(glossaryDecision(args).terms, [{ name: 'counting unit', status: 'recorded-definition', definition: 'record',
    evidence: [args.schema, args.prior] }, { name: 'session', status: 'open' }]);
  assert.equal(glossaryDecision({ ...args, scope: 'alternate scope' }).terms[0].status, 'open');
});

test('a stage revision changes exactly one block and keeps the old decision in history', () => {
  const stages = [ref('capture'), ref('sort')];
  const history = [{ stage: 'sort', artifact: ref('sort'), disposition: 'accepted' }];
  const previous = stageBrief({ stages, history });
  const brief = stageBrief({ stages: [ref('capture'), ref('sort', 'v2')], history });
  assert.equal(previous.blocks[1].status, 'recorded');
  assert.deepEqual(brief.blocks[0], previous.blocks[0]);
  assert.deepEqual(brief.blocks[1], { stage: 'sort', artifact: ref('sort', 'v2'), decision: null, status: 'undecided' });
  assert.deepEqual(brief.history, previous.history);
});

test('coauthor dissent and ownership remain visible after changing the scope of an accepted claim', () => {
  const prior = { ...ref('claim'), claimScope: 'one tray', acceptance: { status: 'accepted', target: ref('claim') } };
  const candidate = { ...ref('claim', 'v2'), claimScope: 'all trays' };
  const proposals = [{ author: 'fictional counter', scope: 'all trays', rationale: 'simpler label' },
    { author: 'fictional checker', scope: 'one tray', dissent: 'only one tray is represented' }];
  const owner = 'fictional editor';
  const result = coauthorReview({ prior, candidate, proposals, owner });
  assert.equal(result.owner, owner);
  assert.deepEqual(result.proposals, proposals);
  assert.equal(result.materialChange, true);
  assert.equal(result.previousAcceptance.applicable, false);
  assert.equal(result.disposition, 'undecided');
  assert.equal(coauthorReview({ prior, candidate: prior, proposals, owner }).previousAcceptance.applicable, true);
});
