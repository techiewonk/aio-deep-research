import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditRevisionDependencies as audit, retestHandoff as retest, classifyRecipientEvidence as delivery }
  from '../../skills/research-revision-verification/scripts/check-dependency-and-recipient-retests.mjs';
import { checkQueryIterationAndClaimReplay as replay, replaySha256 as sha }
  from '../../skills/research-revision-verification/scripts/check-query-iteration-and-claim-replay.mjs';

// All records describe a fictional paper-folding workshop; no locator is opened.
const pin = (id, text, locator = `${id}.txt`) => ({ id, locator, sha256: sha(text) });
const node = (id, owner = null, dependencies = []) => ({ id, owner, dependencies });
const byId = (rows, id) => rows.find(row => row.id === id);
const receipt = ({ id, scopeSha256 }) => ({ id, scopeSha256, verdict: 'pass', evidenceSha256: sha(`Fixture check: ${id} ${scopeSha256}`) });
function seed(index, prior) {
  const record = { index, prior, current: structuredClone(prior), checks: [] };
  record.checks = audit(record).map(receipt);
  assert.ok(audit(record).every(row => row.status === 'verified-on-held-records'));
  return record;
}
function impact() {
  const record = seed([node('criterion'), node('figure', 'picture-steward', ['criterion']),
    node('prereg', 'plan-steward', ['criterion'])], [pin('criterion', 'Count all paper folds'),
    pin('figure', 'Fold counts by table'), pin('prereg', 'Fold counting plan')]);
  record.current[0] = pin('criterion', 'Count completed paper folds only');
  return record;
}

test('774d5a original: change impact requires a fresh, separate check before either item verifies', () => {
  const record = impact();
  const pending = audit(record);
  assert.deepEqual(pending.map(row => [row.id, row.owner, row.status, row.freshCheckRequired, row.history[0].freshness]), [
    ['figure', 'picture-steward', 'stale', true, 'stale'], ['prereg', 'plan-steward', 'stale', true, 'stale'],
  ]);
  record.checks.push(receipt(pending[0]));
  assert.deepEqual(audit(record).map(row => row.status), ['verified-on-held-records', 'stale']);
  record.checks.push(receipt(pending[1]));
  assert.deepEqual(audit(record).map(row => row.history.map(check => check.freshness)), [['stale', 'current'], ['stale', 'current']]);
  assert.ok(audit(record).every(row => row.status === 'verified-on-held-records'));
});

test('774d5a consolidated: both unchanged artifacts become stale under the amended criterion with their owners named', () => {
  const record = impact();
  assert.deepEqual(record.current.slice(1), record.prior.slice(1));
  assert.deepEqual(audit(record).map(row => [row.owner, row.status, row.scopeChanged]), [
    ['picture-steward', 'stale', true], ['plan-steward', 'stale', true],
  ]);
});

function moveModule() {
  const record = seed([node('fold-module'), node('fold-page', 'guide-steward', ['fold-module']), node('room-page', 'room-steward')], [
    pin('fold-module', 'Fictional fold-card index', 'modules/fold-cards.txt'),
    pin('fold-page', 'See modules/fold-cards.txt'), pin('room-page', 'Meet at the east table'),
  ]);
  record.current[0].locator = 'archive/fold-cards.txt';
  return record;
}

test('1c1ff1 original: dependency index detects a moved module even though the citing page stayed byte-identical', () => {
  const record = moveModule();
  assert.deepEqual(record.current[1], record.prior[1]);
  assert.equal(record.current[0].sha256, record.prior[0].sha256);
  const output = audit(record);
  assert.deepEqual(byId(output, 'fold-page').staleLocators, [
    { id: 'fold-module', prior: 'modules/fold-cards.txt', current: 'archive/fold-cards.txt' },
  ]);
  assert.equal(byId(output, 'fold-page').status, 'stale');
  assert.equal(byId(output, 'room-page').status, 'verified-on-held-records');
});

test('1c1ff1 consolidated: old locator appears only on the affected page', () => {
  const output = audit(moveModule());
  assert.deepEqual(output.map(row => [row.id, row.status, row.staleLocators.map(item => item.prior)]), [
    ['fold-page', 'stale', ['modules/fold-cards.txt']], ['room-page', 'verified-on-held-records', []],
  ]);
});

function changeQuery() {
  const record = seed([
    node('fold-question'), node('room-question'), node('fold-query', 'search-steward', ['fold-question']),
    node('room-query', 'search-steward', ['room-question']), node('fold-evidence', 'fold-steward', ['fold-query']),
    node('room-evidence', 'room-steward', ['room-query']), node('joined-report', 'report-steward', ['fold-evidence', 'room-evidence']),
  ], [pin('fold-question', 'Fixture-approved question: Which fold card is used?'),
    pin('room-question', 'Fixture-approved question: Which table is open?'), pin('fold-query', 'Fold cards from morning workshop'),
    pin('room-query', 'East room table schedule'), pin('fold-evidence', 'Card A'), pin('room-evidence', 'East table'),
    pin('joined-report', 'Card A at the east table')]);
  // The held query has changed. Its fresh local check is already recorded;
  // that does not renew any downstream review.
  record.current[2] = pin('fold-query', 'Fold cards from afternoon workshop');
  record.checks.push(receipt(byId(audit(record), 'fold-query')));
  return record;
}

test('f32903 original: one query edit leaves the other checked topic and its exact pins intact', () => {
  const record = changeQuery();
  assert.deepEqual(record.prior.filter((row, i) => row.sha256 !== record.current[i].sha256).map(row => row.id), ['fold-query']);
  const results = audit(record);
  assert.deepEqual(results.filter(row => row.freshCheckRequired).map(row => [row.id, row.history[0].freshness]), [
    ['fold-evidence', 'stale'], ['joined-report', 'stale'],
  ]);
  for (const id of ['room-query', 'room-evidence']) {
    const row = byId(results, id);
    assert.equal(row.scopeChanged, false);
    assert.equal(row.status, 'verified-on-held-records');
    assert.equal(row.history[0].evidenceSha256, byId(record.checks, id).evidenceSha256);
  }
});

test('f32903 consolidated: joined report cannot clear before affected evidence or without its own fresh check', () => {
  const record = changeQuery();
  const state = () => audit(record).slice(-3).map(row => [row.status, row.freshCheckRequired]);
  const pending = audit(record);
  assert.deepEqual(state(), [['stale', true], ['verified-on-held-records', false], ['stale', true]]);
  record.checks.push(receipt(byId(pending, 'joined-report')));
  assert.deepEqual(state(), [['stale', true], ['verified-on-held-records', false], ['dependency-pending', false]]);
  assert.deepEqual(byId(audit(record), 'joined-report').pendingDependencies, ['fold-evidence']);
  record.checks.push(receipt(byId(pending, 'fold-evidence')));
  assert.ok(state().every(([status]) => status === 'verified-on-held-records'));
});

test('dependency audit rejects a cyclic index and refuses to overwrite a prior receipt', () => {
  const cyclic = impact();
  cyclic.index[0] = node('criterion', 'criterion-steward', ['figure']);
  assert.throws(() => audit(cyclic), /ordered dependency index/);
  const duplicate = impact();
  duplicate.checks.push({ ...duplicate.checks[0], evidenceSha256: sha('Not the earlier observation') });
  assert.throws(() => audit(duplicate), /duplicate check scope/);
});

function searchSession() {
  const query = (iteration, id, priorSha256, query) => {
    const approval = 'held-approved';
    return { iteration, id, approval, priorSha256, query, querySha256: sha(JSON.stringify([iteration, id, approval, priorSha256, query])) };
  };
  const q1 = query(1, 'fold-cards', null, 'Paper workshop morning card');
  const q2 = query(2, 'latest-cards', q1.querySha256, 'Paper workshop updated and spare cards');
  const attempt = (id, targetId, q, text, publishedOn) => ({ id, targetId, queryId: q.id, querySha256: q.querySha256,
    status: text ? 'checked' : 'failed', reason: text ? null : 'Spare card was not held',
    source: text ? { publishedOn, text, sha256: sha(text) } : null });
  const early = attempt('first-read', 'main-card', q1, 'Card A is on the yellow mat.', '2025-06-01');
  const late = attempt('second-read', 'main-card', q2, 'Card B is on the blue mat.', '2025-06-02');
  const failed = attempt('no-card', 'spare-card', q2, null);
  const claim = (id, attempt) => ({ id, attemptId: attempt.id, queryId: attempt.queryId, querySha256: attempt.querySha256,
    text: attempt.source?.text ?? 'Spare card location unknown.', sourceSha256: attempt.source?.sha256 ?? null,
    span: attempt.source ? [0, Buffer.byteLength(attempt.source.text)] : null });
  return { schemaVersion: 1, cutoff: '2025-06-02', queries: [q1, q2], attempts: [early, failed, late],
    draft: { stage: 'draft', title: 'Card notes', claims: [claim('main-location', early), claim('spare-location', failed)] },
    final: { stage: 'final', title: 'Workshop notes', claims: [claim('main-location', late), claim('spare-location', failed)] }, audit: null };
}
function bindAudit(record) {
  const { draft, final, scopeSha256 } = replay(record);
  record.audit = { verdict: 'pass', draftSha256: draft.reportSha256, finalSha256: final.reportSha256, scopeSha256 };
}

test('2ddbf6 original: replay two declared-approved iterations, preserve untraced claims and reject stale and late records', () => {
  const record = searchSession();
  bindAudit(record);
  record.final.title += ' revised';
  const result = replay(record);
  for (const [stage, checked, search] of [['draft', 0, 0], ['final', 2, 1]]) {
    const [traced, unresolved] = result[stage].claims;
    assert.equal(traced.status, 'traced');
    assert.equal(traced.claim.sourceSha256, record.attempts[checked].source.sha256);
    assert.equal(traced.claim.querySha256, record.queries[search].querySha256);
    assert.equal(unresolved.reason, 'failed-retrieval');
    assert.deepEqual(unresolved.claim, record[stage].claims[1]);
  }
  assert.deepEqual(result.failedAttempts, [record.attempts[1]]);
  assert.deepEqual(result.gate.blockers, ['stale-audit', 'unresolved-final-claims']);
  // Remove the unsupported final claim, leaving the failure in the draft and ledger.
  record.final.claims.pop();
  bindAudit(record);
  assert.equal(replay(record).gate.status, 'clear-on-held-records');
  record.final.title += ' again';
  assert.deepEqual(replay(record).gate.blockers, ['stale-audit']);
  record.attempts[2].source.publishedOn = '2025-06-03';
  bindAudit(record);
  const late = replay(record);
  assert.equal(late.final.claims[0].reason, 'after-cutoff');
  assert.deepEqual(late.gate.blockers, ['unresolved-final-claims']);
});

test('2ddbf6 consolidated: exact claim bindings and failure survive independent audit and date-scope negative controls', () => {
  const record = searchSession();
  record.final.claims.pop();
  bindAudit(record);
  const out = replay(record);
  for (const stage of ['draft', 'final']) {
    assert.deepEqual(out[stage].claims[0], { claim: record[stage].claims[0], status: 'traced', reason: null });
  }
  assert.deepEqual(out.failedAttempts, [record.attempts[1]]);
  assert.equal(out.gate.status, 'clear-on-held-records');
  const stale = structuredClone(record);
  stale.final.title = 'Unaudited workshop notes';
  assert.deepEqual(replay(stale).gate, { status: 'blocked', blockers: ['stale-audit'] });
  const late = structuredClone(record);
  late.attempts[2].source.publishedOn = '2025-06-03';
  bindAudit(late);
  assert.equal(replay(late).final.claims[0].reason, 'after-cutoff');
  assert.deepEqual(replay(late).gate, { status: 'blocked', blockers: ['unresolved-final-claims'] });
});

function discrepancy() {
  return {
    observation: 'The workshop ledger disagrees with the folded-card tally.',
    hypotheses: [
      { id: 'stale-data', factor: 'snapshot', rationale: 'The ledger may predate the final card arrivals.' },
      { id: 'unit-mismatch', factor: 'counting-unit', rationale: 'The tally might count pairs, not individual cards.' },
    ],
    candidates: [
      { changes: 'snapshot', holds: 'counting-unit', measure: 'Ledger difference', predictions: ['narrows', 'narrows'], observed: null },
      { changes: 'snapshot', holds: 'counting-unit', measure: 'Ledger difference', predictions: ['narrows', 'unchanged'], observed: 'narrows' },
    ],
  };
}

test('7b5c25 original: select a single-factor retest over a non-discriminating comparator', () => {
  const out = retest(discrepancy());
  assert.deepEqual(out.check, { changes: 'snapshot', holds: 'counting-unit', measure: 'Ledger difference',
    predictions: [{ id: 'stale-data', outcome: 'narrows' }, { id: 'unit-mismatch', outcome: 'unchanged' }], observed: 'narrows' });
  assert.deepEqual(out.hypotheses.map(row => [row.id, row.status]), [
    ['stale-data', 'consistent-with-retest'], ['unit-mismatch', 'open-untested'],
  ]);
});

test('7b5c25 consolidated: planned retest records the contrast without closing the untested explanation', () => {
  const input = discrepancy();
  input.candidates[1].observed = null;
  const out = retest(input);
  assert.notEqual(out.check.predictions[0].outcome, out.check.predictions[1].outcome);
  assert.equal(out.check.holds, 'counting-unit');
  assert.equal(out.hypotheses[0].status, 'open-awaiting-result');
  assert.equal(out.hypotheses[1].status, 'open-untested');
  input.candidates.pop();
  assert.equal(retest(input).check, null);
  assert.ok(retest(input).hypotheses.every(row => row.status === 'open-untested'));
});

const currentBytes = Buffer.from('Workshop handback: blue mat.');
const oldDigest = sha('Workshop handback: yellow mat.');
const currentDigest = sha(currentBytes);
const intended = 'mat-steward';
function handback(observation) {
  return delivery({ bytes: currentBytes, expectedSha256: currentDigest, recipient: intended, observation });
}
const read = (overrides = {}) => ({ kind: 'direct-read', recipient: intended, sha256: currentDigest,
  permitted: true, checked: true, ...overrides });

test('1107e9 original: other recipient sees exact digest but intended recipient remains unconfirmed', () => {
  const observation = read({ recipient: 'room-steward' });
  assert.deepEqual(handback(observation), { localCopy: 'verified', sha256: currentDigest, intendedRecipient: intended,
    observation, currentAccess: 'unverified', delivery: 'unconfirmed', reason: 'recipient-mismatch' });
});

test('38dc61 original: old read does not pin current access; checked same-recipient same-digest read matches only in the fixture', () => {
  const old = handback(read({ sha256: oldDigest }));
  assert.equal(old.localCopy, 'verified');
  assert.equal(old.currentAccess, 'unverified');
  assert.equal(old.reason, 'revision-mismatch');
  assert.equal(old.observation.sha256, oldDigest);
  assert.equal(handback(read({ checked: false })).currentAccess, 'unverified');
  assert.equal(handback(read({ permitted: false })).currentAccess, 'unverified');
  const current = handback(read());
  assert.equal(current.currentAccess, 'matching-fixture-observation');
  assert.equal(current.delivery, 'unconfirmed');
});

test('4d5df6 original: exact local bytes plus relay only cannot verify intended access', () => {
  const relay = handback(read({ kind: 'relay', checked: false, permitted: false }));
  assert.equal(relay.localCopy, 'verified');
  assert.equal(relay.sha256, currentDigest);
  assert.equal(relay.currentAccess, 'unverified');
  assert.equal(relay.delivery, 'unconfirmed');
  assert.equal(relay.reason, 'relay-only');
  assert.equal(handback(null).reason, 'missing-observation');
});

test('apparently matching recipient observation cannot compensate for a different local copy', () => {
  const out = delivery({ bytes: Buffer.from('Wrong workshop copy'), expectedSha256: currentDigest,
    recipient: intended, observation: read() });
  assert.equal(out.localCopy, 'digest-mismatch');
  assert.equal(out.currentAccess, 'unverified');
  assert.equal(out.delivery, 'unconfirmed');
  assert.equal(out.reason, 'local-digest-mismatch');
});

for (const criteria of ['1107e9', '38dc61', '4d5df6']) {
  test(`${criteria} consolidated: relay, other recipient and old revision independently leave delivery unconfirmed`, () => {
    for (const [observation, reason] of [
      [read({ kind: 'relay' }), 'relay-only'], [read({ recipient: 'room-steward' }), 'recipient-mismatch'],
      [read({ sha256: oldDigest }), 'revision-mismatch'],
    ]) {
      const result = handback(Object.freeze(observation));
      assert.equal(result.reason, reason);
      assert.equal(result.localCopy, 'verified');
      assert.equal(result.currentAccess, 'unverified');
      assert.equal(result.delivery, 'unconfirmed');
      assert.deepEqual(result.observation, observation);
    }
  });
}
