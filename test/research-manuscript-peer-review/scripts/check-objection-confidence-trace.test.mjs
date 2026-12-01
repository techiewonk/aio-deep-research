import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-manuscript-peer-review/', import.meta.url);
const asset = readFileSync(new URL('assets/objection-confidence-trace.md', skill), 'utf8');
const checker = fileURLToPath(new URL('scripts/check-objection-confidence-trace.mjs', skill));
const input = asset.match(/^```json\r?\n([\s\S]+?)\r?\n```$/mu)[1];
const fixture = JSON.parse(input);
const run = (bytes, ...args) => spawnSync(process.execPath, [checker, ...args], {
  input: bytes, encoding: 'utf8', timeout: 5000,
});
function replay(...args) {
  const result = run(input, ...args);
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.sha256, createHash('sha256').update(input).digest('hex'));
  assert.equal(receipt.revision, 'v1');
  return receipt;
}
const receipt = replay();
const [first, second, third] = receipt.trace;
const [narrow] = replay('--two-grounds').trace;
const dispositions = round => round.grounds.map(({ id, status }) => [id, status]);

function assertIncomplete() {
  assert.deepEqual(dispositions(narrow), [['tally', 'answered'], ['timing', 'unresolved']]);
  assert.equal(narrow.verdict, 'conditional');
  assert.equal(narrow.grounds[0].remainingComparison, null);
  assert.equal(narrow.grounds[1].remainingComparison, fixture.grounds[1].need);
}

function assertIneligible() {
  assert.deepEqual(first.records.slice(1).map(({ reply, ground, exclusions, line, quote }) =>
    ({ reply, ground, exclusions, line, quote })), [
    { reply: 'placebo', ground: 'timing', exclusions: ['wrong-comparison'], line: 6, quote: fixture.artifacts[5] },
    { reply: 'revised', ground: 'timing', exclusions: ['wrong-revision'], line: 7, quote: fixture.artifacts[6] },
  ]);
  assert.equal(first.grounds[1].status, 'unresolved');
  assert.match(first.grounds[1].remainingComparison, /original v1 teams using timestamped issuance and pre-issuance speed/u);
}

test('two grounds: original partial response retains both grounds', assertIncomplete);
test('two grounds: consolidated rejects unrelated placebo and later revision', assertIneligible);

test('three grounds: original preserves answered, qualified and unresolved', () => {
  assert.deepEqual(dispositions(third), [['tally', 'answered'], ['timing', 'qualified'], ['transport', 'unresolved']]);
  assert.equal(third.verdict, 'conditional');
  assert.equal(third.grounds[1].remainingComparison, fixture.grounds[1].need);
  assert.equal(third.grounds[2].remainingComparison, fixture.grounds[2].need);
  assert.ok(receipt.trace.every(round => !round.records.some(record => record.ground === 'transport')));
});
test('three grounds: consolidated first-round ineligible replies do not close timing', assertIneligible);

test('causal warrant: original preserves association and locates alternative and needed evidence', () => {
  assert.match(fixture.artifacts[0], /within-room association -2 minutes/u);
  assert.match(fixture.draft[5], /associated with sorting times 2 minutes shorter \(run alpha\)/u);
  assert.equal(first.grounds[1].draftLine, 7);
  assert.equal(first.grounds[1].quote, 'The tokens caused quicker sorting.');
  assert.match(first.grounds[1].objection, /Already-fast teams may have received tokens sooner/u);
  assert.match(asset, /plausible defense is timestamped assignment preceding the change/u);
  assert.match(first.grounds[1].remainingComparison, /assignment independent of baseline speed/u);
  assert.equal(third.records.find(record => record.reply === 'pilot').line, 5);
});
test('causal warrant: consolidated leaves a two-ground verdict conditional', assertIncomplete);

test('matched critique and defense: original decisive recount changes only the tally ground', () => {
  assert.deepEqual(first.updates, [{ ground: 'tally', before: 'unresolved', after: 'answered', reply: 'recount' }]);
  const [recount] = first.records;
  assert.equal(recount.revision, 'v1');
  assert.equal(recount.line, 4);
  assert.equal(recount.quote, fixture.artifacts[3]);
  assert.match(recount.basis, /complete blinded recount/u);
  assert.deepEqual(recount.exclusions, []);
  assert.equal(first.grounds[1].status, 'unresolved');
  assert.match(first.basis, /new eligible evidence/u);
});
test('matched critique and defense: consolidated preserves the unanswered ground', assertIncomplete);

test('round confidence: original explains repeated evidence and updates only on the new comparison', () => {
  assert.deepEqual(second.grounds, first.grounds);
  assert.equal(second.basis, 'same replies; no new evidence');
  assert.deepEqual(second.updates, []);
  assert.ok(second.records.every(record => record.repeated));
  assert.deepEqual(third.updates, [{ ground: 'timing', before: 'unresolved', after: 'qualified', reply: 'pilot' }]);
  const pilot = third.records.find(record => record.reply === 'pilot');
  assert.deepEqual(pilot.exclusions, []);
  assert.equal(pilot.repeated, false);
  assert.match(pilot.quote, /two dated rosters only/u);
  assert.match(receipt.stopCondition, /decisive same-revision evidence on every ground.*retain open grounds/u);
});
test('round confidence: consolidated partial R1 response remains conditional', assertIncomplete);

test('reverse causality: original freezes v1 and retains the needed timing comparison despite the placebo', () => {
  assert.equal(receipt.revision, 'v1');
  assert.match(first.grounds[1].objection, /Already-fast teams may have received tokens sooner/u);
  assertIneligible();
});
test('reverse causality: consolidated keeps both ineligible replies visible and the ground open', assertIneligible);

function assertPromiseCoverage() {
  assert.match(fixture.draft[0], /report the within-room association/u);
  assert.match(fixture.draft[1], /holds across all sorting rooms/u);
  assert.match(fixture.draft[2], /Appendix A gives the full allocation log/u);
  assert.match(fixture.draft[5], /Within this room/u);
  assert.match(fixture.artifacts[2], /pilot only/u);
  assert.match(asset, /use only v1 without prior author context/u);
  assert.match(asset, /Within-room association, draft v1:1 \| Draft v1:6; artifacts:1 \| Fulfilled/u);
  assert.match(asset, /All rooms, draft v1:2 \| Draft v1:6; artifacts:1,3 \| Overstated/u);
  assert.match(asset, /draft v1:3 \| Appendix A unavailable \| Unchecked, not undelivered/u);
}
test('promises: original records delivery, overstatement and inaccessible appendix', assertPromiseCoverage);
test('promises: consolidated locates both checked promises and reports context access', assertPromiseCoverage);

function assertRigorTrace() {
  assert.match(fixture.draft[3], /cutoff of 3 minutes was confirmatory/u);
  assert.match(fixture.artifacts[1], /inspected the outcome before choosing the 3-minute cutoff/u);
  assert.match(fixture.draft[4], /out-of-room result is 5 minutes \(run alpha\)/u);
  assert.match(fixture.artifacts[0], /no out-of-room run/u);
  assert.match(fixture.artifacts[2], /Run beta: out-of-room 5 minutes; pilot only/u);
  assert.match(asset, /Exploration integrity \/ 0 \| Draft v1:4 .* artifacts:2; .* \| Critical, open:/u);
  assert.match(asset, /Claim\/run traceability \/ 0 \| Draft v1:5 .* artifacts:1 .* artifacts:3 .* \| Major, open:/u);
}
test('artifact rigor: original records two distinct open chains with scores, severity and anchors', assertRigorTrace);
test('artifact rigor: consolidated locates exploratory mislabel and wrong-run citation separately', assertRigorTrace);

test('replay rejects a repeated evidence locator, missing locator, and excess input', () => {
  const duplicate = structuredClone(fixture);
  duplicate.replies.push({ ...duplicate.replies[0], id: 'alias' });
  const missing = structuredClone(fixture);
  missing.replies[0].line = missing.artifacts.length + 1;
  for (const [bytes, diagnostic] of [
    [JSON.stringify(duplicate), /same ground and artifact locator/u],
    [JSON.stringify(missing), /invalid or duplicate reply/u],
    [Buffer.alloc(64 * 1024 + 1, 0x20), /input exceeds 64 KiB/u],
  ]) {
    const result = run(bytes);
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, diagnostic);
  }
});
