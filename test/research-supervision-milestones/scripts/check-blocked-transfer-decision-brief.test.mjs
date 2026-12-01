import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { replayBlockedTransfer } from '../../../skills/research-supervision-milestones/scripts/check-blocked-transfer-decision-brief.mjs';

const asset = new URL('../../../skills/research-supervision-milestones/assets/blocked-transfer-decision-brief.md', import.meta.url);
const markdown = readFileSync(asset, 'utf8').replace(/\r\n/g, '\n');
const blocks = [...markdown.matchAll(/^```json\n([\s\S]+?)^```$/gm)];
assert.equal(blocks.length, 1, 'expected one documented fixture');
const evidence = Buffer.from(blocks[0][1], 'utf8');

// Both matched acceptance cases have identical criteria and use this same replay.
test('blocks the exact revision and requests a dated planning decision on two unapproved alternatives', () => {
  const { labDraft } = replayBlockedTransfer(evidence);
  assert.equal(labDraft.status, 'unsent-draft');
  assert.deepEqual(labDraft.transfer, {
    status: 'blocked', reason: 'recipient-outside-recorded-scope', revision: 'export-r3',
    recipient: 'recipient-b', use: 'workflow-check', steward: 'data-steward',
  });
  assert.deepEqual(labDraft.alternatives.map(({ id, status }) => [id, status]), [
    ['synthetic-rehearsal', 'proposed'], ['in-place-review', 'proposed'],
  ]);
  const [rehearsal, inPlace] = labDraft.alternatives;
  assert.match(rehearsal.benefit, /on schedule/);
  assert.match(rehearsal.limitation, /does not validate/i);
  assert.match(rehearsal.condition, /invented rows only/);
  assert.match(inPlace.benefit, /actual study data without moving it/);
  assert.match(inPlace.limitation, /may delay/);
  assert.match(inPlace.condition, /existing staff access; keep any results inside/);
  assert.deepEqual(labDraft.request, {
    owner: 'project-supervisor', replyBy: '2030-05-17',
    question: 'Which option should we plan for, or should we defer both?',
    scope: 'planning-only', noReply: 'keep-hold-and-tentative-date',
  });
  assert.equal(labDraft.decision, 'not-made');
});

test('the unsent sponsor draft retains the same tentative milestone and no restricted details', () => {
  const { labDraft, sponsorDraft } = replayBlockedTransfer(evidence);
  assert.deepEqual(labDraft.milestone, { id: 'M-07', date: '2030-05-24', status: 'tentative' });
  assert.deepEqual(sponsorDraft, { status: 'unsent-draft', milestone: labDraft.milestone });
});

test('rejects altered evidence, including a recipient change, without producing drafts', () => {
  const revised = Buffer.from(evidence.toString('utf8').replace('recipient-b', 'recipient-a'));
  assert.throws(() => replayBlockedTransfer(revised), /pin mismatch/);
  assert.throws(() => replayBlockedTransfer(evidence.subarray(0, -1)), /pin mismatch/);
});

test('rejects oversized evidence and non-buffer input', () => {
  assert.throws(() => replayBlockedTransfer(Buffer.alloc(2049)), /at most 2048 bytes/);
  assert.throws(() => replayBlockedTransfer(evidence.toString('utf8')), /evidence buffer/);
});
