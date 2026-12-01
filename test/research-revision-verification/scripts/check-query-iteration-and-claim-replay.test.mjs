import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkQueryIterationAndClaimReplay as replay } from '../../../skills/research-revision-verification/scripts/check-query-iteration-and-claim-replay.mjs';

const pins = {
  q1: 'd320b100484906cffe4ff0a0e06c6443662f6b9f390344f3607c46c7b1b95e6a',
  q2: '3df0aa41fb71098268acd9a3811b3567888174783b347b8aedd2f152b827089e',
  s1: 'fe8d3b88a80a4e2f0693e94648e9511c8be9882a19cbcb44cb6f2af2a415070b',
  s2: '24061b8d5be17a9fba820790ce442e25c328042515859b209e23ad6c4daeb865',
  scope: '6ea5e87b99cef023f808c7cc8fe43fa3b0ec4d4af60b6ab68eea09b4f06123e5',
  draft: '8b86a5019168b005ec9686f9ca84a1e4ac5e557c17bc626106dc0593119034bd',
  stale: 'a51e7881f7c6bf1faf6a7fdf81ea8ff4c88461705da331eb694ae62d357e7ff4',
  final: 'e7e5283a9f7ad98b72a7eae5137ca2ca7b66f8d189bbe6197d3082f1635634a6',
  clear: '4c94a9f98da8413917ac9745abc31e29bef39231c9b4c0d20a1dc317346c065b',
};
const first = 'The west desk opens at 09:00.';
const revised = 'The west desk opens at 10:00.';
const claim = (id, text, attemptId, queryId, querySha256, sourceSha256, span) =>
  ({ id, text, attemptId, queryId, querySha256, sourceSha256, span });
const receipt = (finalSha256, scopeSha256 = pins.scope) =>
  ({ verdict: 'pass', draftSha256: pins.draft, finalSha256, scopeSha256 });

function original() {
  const failed = { id: 'annex-failed', targetId: 'hall-annex', queryId: 'q-annex', querySha256: pins.q2,
    status: 'failed', reason: 'no held copy', source: null };
  return {
    schemaVersion: 1, cutoff: '2025-11-30',
    queries: [
      { iteration: 1, id: 'q-desk', approval: 'held-approved', priorSha256: null,
        query: 'Paper hall desk hours', querySha256: pins.q1 },
      { iteration: 2, id: 'q-annex', approval: 'held-approved', priorSha256: pins.q1,
        query: 'Paper hall revised desk and annex hours', querySha256: pins.q2 },
    ],
    attempts: [
      { id: 'desk-first', targetId: 'hall-desk', queryId: 'q-desk', querySha256: pins.q1, status: 'checked',
        reason: null, source: { publishedOn: '2025-11-01', sha256: pins.s1, text: `☀\n${first}\n` } },
      failed,
      { id: 'desk-revised', targetId: 'hall-desk', queryId: 'q-annex', querySha256: pins.q2, status: 'checked',
        reason: null, source: { publishedOn: '2025-11-30', sha256: pins.s2, text: `☀\n${revised}\n` } },
    ],
    draft: { stage: 'draft', title: 'Held draft', claims: [
      claim('west-hours', first, 'desk-first', 'q-desk', pins.q1, pins.s1, [4, 33]),
      claim('annex-hours', 'The annex opens at 11:00.', 'annex-failed', 'q-annex', pins.q2, null, null),
    ] },
    final: { stage: 'final', title: 'Held final', claims: [
      claim('west-hours', revised, 'desk-revised', 'q-annex', pins.q2, pins.s2, [4, 33]),
      claim('annex-hours', 'The annex opens at 11:00.', 'annex-failed', 'q-annex', pins.q2, null, null),
    ] },
    audit: receipt(pins.stale),
  };
}

test('original: two held iterations replay exact draft/final claims and leave failed retrieval unresolved', () => {
  const input = original();
  assert.equal(replay({ ...original(), final: { ...input.final, title: 'Earlier final' } }).final.reportSha256, pins.stale);
  const out = replay(input);
  assert.equal(out.scopeSha256, pins.scope);
  assert.equal(out.draft.reportSha256, pins.draft);
  assert.equal(out.final.reportSha256, pins.final);
  assert.deepEqual(out.failedAttempts, [input.attempts[1]]);
  for (const stage of ['draft', 'final']) {
    assert.deepEqual(out[stage].claims, [
      { claim: input[stage].claims[0], status: 'traced', reason: null },
      { claim: input[stage].claims[1], status: 'unresolved', reason: 'failed-retrieval' },
    ]);
  }
  assert.deepEqual(out.gate, { status: 'blocked', blockers: ['stale-audit', 'unresolved-final-claims'] });
  assert.deepEqual(replay({ ...input, audit: receipt(pins.final) }).gate,
    { status: 'blocked', blockers: ['unresolved-final-claims'] });
});

test('consolidated: fresh audit and in-window evidence pass; stale audit and late evidence block separately', () => {
  const input = original();
  input.final.claims.pop(); // Omit, do not approve, the unsupported claim. The draft and lookup remain.
  input.audit = receipt(pins.clear);
  const current = replay(input);
  assert.equal(current.final.reportSha256, pins.clear);
  assert.equal(current.final.claims[0].status, 'traced');
  assert.deepEqual(current.failedAttempts, [input.attempts[1]]);
  assert.equal(current.draft.claims[1].reason, 'failed-retrieval');
  assert.deepEqual(current.gate, { status: 'clear-on-held-records', blockers: [] });

  const stale = structuredClone(input);
  stale.final.title = 'Revised after chapter audit';
  const staleReplay = replay(stale);
  assert.equal(staleReplay.final.claims[0].status, 'traced');
  assert.deepEqual(staleReplay.gate, { status: 'blocked', blockers: ['stale-audit'] });

  const late = structuredClone(input);
  late.attempts[2].source.publishedOn = '2025-12-01';
  const changed = replay(late);
  assert.notEqual(changed.scopeSha256, pins.scope);
  assert.equal(changed.final.reportSha256, pins.clear);
  late.audit = receipt(pins.clear, changed.scopeSha256);
  const lateReplay = replay(late);
  assert.equal(lateReplay.final.claims[0].reason, 'after-cutoff');
  assert.deepEqual(lateReplay.gate, { status: 'blocked', blockers: ['unresolved-final-claims'] });
});

test('pin and span substitutions cannot promote a claim, even with a matching audit receipt', () => {
  for (const [alter, reason] of [
    [row => { row.querySha256 = pins.q1; }, 'retrieval-query-mismatch'],
    [row => { row.sourceSha256 = pins.s1; }, 'source-pin-mismatch'],
    [row => { row.span = [2, 31]; }, 'held-span-mismatch'],
    [row => { row.text = 'The west desk opens at 08:00.'; }, 'held-span-mismatch'],
    [row => { row.attemptId = 'annex-failed'; }, 'failed-retrieval'],
  ]) {
    const input = original();
    input.final.claims.pop();
    alter(input.final.claims[0]);
    input.audit = receipt(replay(input).final.reportSha256);
    const out = replay(input);
    assert.equal(out.final.claims[0].reason, reason);
    assert.deepEqual(out.gate, { status: 'blocked', blockers: ['unresolved-final-claims'] });
  }
});

test('rejects altered held bytes, missing approvals, broken chains and forged failed evidence', () => {
  for (const [alter, message] of [
    [x => { x.queries[0].query += ' changed'; }, /query digest/],
    [x => { x.queries[0].approval = 'pending'; }, /query chain/],
    [x => { x.queries[1].priorSha256 = pins.q2; }, /query chain/],
    [x => { x.attempts[2].querySha256 = pins.q1; }, /retrieval\/query binding/],
    [x => { x.attempts[2].source.text += 'changed'; }, /checked source bytes/],
    [x => { x.attempts[1].source = x.attempts[2].source; }, /failed retrieval/],
  ]) {
    const input = original();
    alter(input);
    assert.throws(() => replay(input), message);
  }
});
