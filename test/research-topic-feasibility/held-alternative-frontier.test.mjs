import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dominanceLedger, feasibilityFrontier } from '../../skills/research-topic-feasibility/scripts/check-held-alternative-frontier.mjs';

const proposal = ([id, cost, coverage]) => ({ id, revision: 'fictional-v1', cost, coverage });
const pair = (ledger, left, right) => ledger.pairs.find(p => p.left === left && p.right === right);
const proposals = [['a', 2, 5], ['b', 3, 5], ['c', 3, 5], ['d', 2, null]].map(proposal);

test('ledger original: four proposals yield a strict witness, a retained tie and missing coverage', () => {
  const ledger = dominanceLedger(proposals);
  assert.equal(ledger.pairs.length, 6);
  const ab = pair(ledger, 'a', 'b');
  assert.equal(ab.status, 'dominates');
  assert.equal(ab.dominator, 'a');
  assert.deepEqual(ab.strictWitness, [{ objective: 'cost', direction: 'min', left: 2, right: 3, better: 'left' }]);
  assert.equal(pair(ledger, 'b', 'c').status, 'tie');
  assert.equal(pair(ledger, 'a', 'd').status, 'unresolved');
  assert.deepEqual(pair(ledger, 'a', 'd').missing, ['coverage']);
});

test('ledger consolidated: one distinct known dominator; ties and unknowns have no strict witness', () => {
  const ledger = dominanceLedger(proposals);
  const witnessed = ledger.pairs.filter(p => p.status === 'dominates');
  assert.deepEqual(witnessed.map(p => [p.left, p.right, p.dominator, p.strictWitness.map(w => w.objective)]),
    [['a', 'b', 'a', ['cost']], ['a', 'c', 'a', ['cost']]]);
  assert.deepEqual(ledger.pairs.filter(p => p.status === 'tie').map(p => [p.left, p.right]), [['b', 'c']]);
  const tie = pair(ledger, 'b', 'c'), unknown = pair(ledger, 'a', 'd');
  assert.deepEqual(tie.evidence.map(e => e.better), ['tie', 'tie']);
  assert.deepEqual(unknown.evidence.map(e => e.better), ['tie', 'unknown']);
  for (const p of [tie, unknown]) {
    assert.equal(p.dominator, null);
    assert.deepEqual(p.strictWitness, []);
  }
  const zero = dominanceLedger(proposals.map(p => p.id === 'd' ? { ...p, coverage: 0 } : p));
  assert.deepEqual(pair(zero, 'a', 'd').strictWitness,
    [{ objective: 'coverage', direction: 'max', left: 5, right: 0, better: 'left' }]);
  const reversed = dominanceLedger([proposals[1], proposals[0]]);
  assert.equal(reversed.pairs[0].strictWitness[0].better, 'right');
});

test('ledger rejects invalid vectors instead of coercing or dropping entries', () => {
  assert.throws(() => dominanceLedger([...proposals, proposals[0]]), /Duplicate/);
  for (const coverage of [undefined, NaN, Infinity, -1, '5']) {
    assert.throws(() => dominanceLedger([{ ...proposals[0], coverage }]), /Invalid coverage/);
  }
  assert.throws(() => dominanceLedger([{ id: 'a', cost: 2 }]), /Invalid coverage/);
  assert.throws(() => dominanceLedger([null]), /Invalid identifier/);
  assert.throws(() => dominanceLedger(Array(1)), /Invalid identifier/);
  assert.throws(() => dominanceLedger([{ ...proposals[0], id: 'a\n' }]), /Invalid identifier/);
  assert.throws(() => dominanceLedger(null), /Expected 1–5/);
  assert.throws(() => dominanceLedger([]), /Expected 1–5/);
  assert.throws(() => dominanceLedger(Array(6).fill(proposals[0])), /Expected 1–5/);
});

const plans = [['a', 2, 5], ['b', 3, 5], ['c', 3, null], ['d', 4, 8], ['e', 1, 9]].map(proposal);
const handoffPath = fileURLToPath(new URL('../../skills/research-topic-feasibility/scripts/check-handoff.mjs', import.meta.url));

function localHandoff(days = 1) {
  const ranked = [plans[4], ...plans.slice(0, 4)];
  const input = JSON.stringify({
    kind: 'r03-feasibility-declaration', schemaVersion: 1,
    shortlistRevision: 'fictional-shortlist-v1', decisionOwner: 'fictional owner', criteria: 'fixture-only ranks',
    limits: { days, budgetUnits: 10, availableSkills: [] },
    options: ranked.map(({ id, revision, cost }, i) => ({
      id, revision, rank: i + 1, rankRationale: 'fictional rank only', days: id === 'e' ? 2 : 1,
      budgetUnits: cost, requiredSkills: [], requirements: [], r04Review: 'fictional review only',
    })),
  });
  const sha = createHash('sha256').update(input).digest('hex');
  const run = spawnSync(process.execPath, [handoffPath, sha], { input, encoding: 'utf8', timeout: 5000 });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stderr);
  const receipt = JSON.parse(run.stdout);
  assert.equal(receipt.inputSha256, sha);
  return receipt;
}

test('frontier original: five plans yield only the provably nondominated eligible plan', () => {
  const handoff = localHandoff();
  const frontier = feasibilityFrontier(handoff, plans);
  assert.deepEqual(frontier.confirmed, ['a']);
  assert.deepEqual(frontier.dispositions.map(x => [x.id, x.status]),
    [['a', 'confirmed'], ['b', 'dominated'], ['c', 'unresolved'], ['d', 'unresolved']]);
  const ac = pair(frontier.ledger, 'a', 'c');
  assert.equal(ac.status, 'unresolved');
  assert.deepEqual(ac.possibleDominators, ['a']);
  const cd = pair(frontier.ledger, 'c', 'd');
  assert.equal(cd.status, 'unresolved');
  assert.deepEqual(cd.missing, ['coverage']);
  assert.deepEqual(cd.possibleDominators, ['c']);
  assert.equal(frontier.authorization, 'not-verified-or-granted');
});

test('frontier consolidated: filter before comparing, retain blockers and withhold incomplete membership', () => {
  const handoff = localHandoff();
  const before = structuredClone(handoff);
  const frontier = feasibilityFrontier(handoff, plans);
  assert.deepEqual(frontier.excluded, [{ id: 'e', blockers: [{ kind: 'time', required: 2, available: 1 }] }]);
  assert.equal(frontier.ledger.pairs.length, 6);
  assert.ok(frontier.ledger.pairs.every(p => p.left !== 'e' && p.right !== 'e'));
  assert.deepEqual(frontier.dispositions.find(p => p.id === 'b').dominatedBy, ['a']);
  assert.equal(pair(frontier.ledger, 'a', 'b').strictWitness[0].objective, 'cost');
  assert.deepEqual(frontier.dispositions.find(p => p.id === 'd').unresolvedWith, ['c']);
  assert.ok(!frontier.confirmed.includes('d'));
  const measured = feasibilityFrontier(handoff, plans.map(p => p.id === 'c' ? { ...p, coverage: 4 } : p));
  assert.equal(pair(measured.ledger, 'a', 'd').status, 'tradeoff');
  assert.deepEqual(measured.confirmed, ['a', 'd']);
  assert.equal(frontier.inputSha256, handoff.inputSha256);
  assert.deepEqual(handoff, before);
  const blocked = feasibilityFrontier(localHandoff(0), plans);
  assert.deepEqual(blocked.confirmed, []);
  assert.deepEqual(blocked.ledger.pairs, []);
  assert.equal(blocked.excluded.length, plans.length);
});

test('frontier rejects identity mismatches and inconsistent receipt states', () => {
  const handoff = localHandoff();
  assert.throws(() => feasibilityFrontier(handoff, plans.slice(1)), /matching declaration-only/);
  for (const changed of [{ revision: 'wrong' }, { id: 'wrong' }]) {
    assert.throws(() => feasibilityFrontier(handoff, plans.map(p => p.id === 'c' ? { ...p, ...changed } : p)), /ID or revision/);
  }
  for (const invalid of [null, { ...handoff, inputSha256: `${'a'.repeat(64)}\n` }, { ...handoff, authorization: 'granted' }]) {
    assert.throws(() => feasibilityFrontier(invalid, plans), /matching declaration-only/);
  }
  const rankedOptions = handoff.rankedOptions.map(p => p.id === 'e' ? { ...p, blockers: [] } : p);
  assert.throws(() => feasibilityFrontier({ ...handoff, rankedOptions }, plans), /Inconsistent handoff eligibility/);
});
