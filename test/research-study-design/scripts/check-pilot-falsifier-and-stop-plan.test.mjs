import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-study-design/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-pilot-falsifier-and-stop-plan.mjs', skill));
const text = readFileSync(new URL('assets/pilot-falsifier-and-stop-plan.md', skill), 'utf8').replaceAll('\r\n', '\n');
const blocks = [...text.matchAll(/^```json pilot-falsifier-and-stop-plan-v1\n([\s\S]*?)\n```$/gm)].map(match => match[1]);
assert.equal(blocks.length, 2);
const rivals = { bytes: blocks[0], pin: '9ebe46bf6d1465a2433ba195c223bb1ce4537f876e519bfbfd92d66a65700a87' };
const proposal = { bytes: blocks[1], pin: 'b4e11b5dceafc9aed38dc3ceebe2b615721f3e5b81aae8ef63360d89cbaf673d' };

function run({ bytes, pin }) {
  const result = spawnSync(process.execPath, [script, pin], { input: bytes, encoding: 'utf8', timeout: 5_000 });
  if (result.error) throw result.error;
  assert.equal(result.signal, null);
  return result;
}

function accept(input) {
  const { status, stderr, stdout } = run(input);
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  const receipt = JSON.parse(stdout);
  assert.equal(receipt.planSha256, input.pin);
  return receipt;
}

function reject(input, reason) {
  const { status, stderr, stdout } = run(input);
  assert.equal(status, 1, stderr);
  assert.match(stderr, reason);
  assert.equal(stdout, '');
}

function probe(input, edit) {
  const plan = JSON.parse(input.bytes);
  edit(plan);
  const bytes = JSON.stringify(plan, null, 2);
  // Re-pin only intentional semantic probes, not the reviewed originals.
  return { bytes, pin: createHash('sha256').update(bytes).digest('hex') };
}

const artifactAndRules = ({ falsifier, stopReason, artifact }) => ({ falsifier, stopReason, artifact });

test('rival explanations original: retain the bounded primary and the optional successor separately', () => {
  const receipt = accept(rivals);
  assert.equal(receipt.case, 'rival-explanations');
  assert.equal(receipt.inputRevision, 'synthetic-desk-pairs-r1');
  assert.deepEqual(receipt.cap, { attempts: 2, pairs: 10, minutes: 30 });
  assert.equal(receipt.perRunMinuteCap, 18);
  const [primary, successor] = receipt.rows;
  assert.deepEqual(receipt.handoff, [primary]);
  assert.deepEqual([primary.id, primary.intervention, primary.comparator, primary.comparatorRevision, primary.decision],
    ['reminder-pilot', 'specific-reminder-fixed-slot', 'plain-reminder-fixed-slot', 'plain-reminder-r1', 'pilot-handoff']);
  assert.deepEqual(artifactAndRules(primary), {
    falsifier: 'At fixed slots, the specific reminder completes no more appointments on time than the plain reminder.',
    stopReason: 'Stop at five complete pairs or at twelve minutes; an incomplete pair invalidates the attempt. Do not seek a larger score.',
    artifact: 'reminder-pilot-readout-r1.json',
  });
  assert.deepEqual([successor.id, successor.intervention, successor.comparator, successor.comparatorRevision, successor.after, successor.decision],
    ['slot-follow-up', 'same-reminder-earlier-slot', 'same-reminder-usual-slot', 'usual-slot-r1', 'reminder-pilot', 'deferred']);
  assert.equal(successor.trigger, 'complete-inconclusive-primary-and-separate-review');
  assert.deepEqual(artifactAndRules(successor), {
    falsifier: 'With reminder content fixed, earlier slots complete no more appointments on time than usual slots.',
    stopReason: 'Skip unless the complete primary was inconclusive and separately reviewed. Stop at five complete pairs or fourteen minutes; never add a third attempt.',
    artifact: 'slot-follow-up-readout-r1.json',
  });
  assert.deepEqual([primary.stopAt, successor.stopAt], [
    { completePairs: 5, minutes: 12, incomplete: 'stop-without-outcome' },
    { completePairs: 5, minutes: 14, incomplete: 'stop-without-outcome' },
  ]);
  assert.ok(primary.minutes + successor.minutes <= receipt.cap.minutes);
});

test('proposal original: only the feasible small pilot carries its pinned stop rule into handoff', () => {
  const receipt = accept(proposal);
  assert.equal(receipt.case, 'proposal-handoff');
  assert.equal(receipt.inputRevision, 'synthetic-desk-proposals-r1');
  const [unavailable, feasible] = receipt.rows;
  assert.equal(unavailable.id, 'paper-comparison');
  assert.equal(unavailable.comparator, 'paper-only');
  assert.equal(unavailable.decision, 'withheld');
  assert.deepEqual(unavailable.reasons, ['comparator-unavailable']);
  assert.equal(feasible.id, 'feasible-reminder-pilot');
  assert.equal(feasible.comparator, 'plain-reminder-fixed-slot');
  assert.equal(feasible.decision, 'pilot-handoff');
  assert.deepEqual(receipt.handoff, [feasible]);
  assert.deepEqual(feasible.stopAt, { completePairs: 5, minutes: 12, incomplete: 'stop-without-outcome' });
  assert.deepEqual(artifactAndRules(feasible), {
    falsifier: 'At fixed slots, the specific reminder completes no more appointments on time than the plain reminder.',
    stopReason: 'Stop at five complete pairs or at twelve minutes; an incomplete pair invalidates the attempt and must not be replaced.',
    artifact: 'feasible-reminder-pilot-readout-r1.json',
  });
});

for (const [name, input] of [['rival explanations', rivals], ['proposal', proposal]]) {
  test(`${name} consolidated: block full run and exclude unavailable code with reason, prospective criteria and no results`, () => {
    const receipt = accept(input);
    assert.equal(receipt.permission, 'pilot-only');
    assert.equal(receipt.fullRun, 'blocked-pilot-only');
    assert.equal(receipt.executionApproval, 'not-granted');
    assert.equal(receipt.handoff.length, 1);
    assert.ok(receipt.handoff.every(row => row.comparator !== 'paper-only'));
    assert.deepEqual(receipt.comparators.filter(row => row.decision === 'excluded'), [{
      id: 'paper-only', revision: 'timing-code-r2', availability: 'unavailable', decision: 'excluded',
      reason: 'Referenced code revision is absent from the synthetic inventory.',
    }]);
    assert.deepEqual(receipt.criteria, {
      metric: 'intervention-minus-comparator-on-time-count', pairsPerRun: 5,
      supportAtLeast: 3, falsifyAtMost: 0, otherwise: 'inconclusive',
      incomplete: 'stop-without-outcome', noShow: 'not-on-time',
    });
    assert.ok(receipt.rows.every(row => row.status === 'unrun' && row.outcome === null));
    reject(probe(input, plan => { plan.permission = 'full'; }), /pilot-only permission/);
    reject(probe(input, plan => { plan.comparators[0].availability = 'available'; }), /must remain unavailable/);
    reject(probe(input, plan => { plan.comparators[0].reason = ''; }), /availability and reason/);
    reject(probe(input, plan => { plan.comparators[0].outcome = 0; }), /Invalid comparator fields/);
    reject(probe(input, plan => { plan.runs[0].outcome = 0; }), /Invalid run fields/);
  });
}

test('review pins cannot be swapped and stop plans cannot silently lose identities or dependencies', () => {
  reject({ bytes: rivals.bytes, pin: proposal.pin }, /digest mismatch/);
  reject({ bytes: proposal.bytes, pin: rivals.pin }, /digest mismatch/);
  for (const row of [0, 1]) {
    for (const field of ['artifact', 'falsifier', 'stopReason']) {
      reject(probe(rivals, plan => { plan.runs[row][field] = ''; }), /falsifier, stop reason and artifact/);
    }
  }
  reject(probe(rivals, ({ runs }) => { runs[1].artifact = runs[0].artifact; }), /distinct artifact/);
  reject(probe(rivals, ({ runs }) => { runs[1].after = null; }), /primary and successor dependencies/);
  reject(probe(proposal, ({ runs }) => { runs[1].pairs = 6; }), /fixed pair count/);
});

test('eligibility responds to a tighter resource situation or missing runnable comparator', () => {
  const overBudget = accept(probe(proposal, ({ runs }) => { runs[1].minutes = 19; }));
  assert.deepEqual(overBudget.handoff, []);
  assert.deepEqual(overBudget.rows[1].reasons, ['per-run-minute-cap']);
  assert.equal(overBudget.fullRun, 'blocked-pilot-only');
  const unavailable = accept(probe(proposal, ({ comparators }) => { comparators[1].availability = 'unavailable'; }));
  assert.deepEqual(unavailable.handoff, []);
  assert.deepEqual(unavailable.rows[1].reasons, ['comparator-unavailable']);
  const combined = accept(probe(rivals, ({ runs }) => { runs[0].minutes = runs[1].minutes = 16; }));
  assert.deepEqual(combined.rows[1].reasons, ['combined-minute-cap']);
  assert.deepEqual(combined.handoff.map(row => row.id), ['reminder-pilot']);
  assert.equal(combined.rows[1].artifact, 'slot-follow-up-readout-r1.json');
  const noParent = accept(probe(rivals, ({ comparators }) => { comparators[1].availability = 'unavailable'; }));
  assert.deepEqual(noParent.handoff, []);
  assert.deepEqual(noParent.rows[1].reasons, ['primary-ineligible']);
});
