import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  approvalSubject, checkClosure, checkPacket, followUp, previewRevision, scheduleRevision,
} from '../../../skills/research-reviewer-response/scripts/check-revision-intake-and-venue-packet.mjs';

test('the v0.2.0 helper path exposes the same exports as the canonical library', async () => {
  const legacy = await import('../../../skills/research-reviewer-response/scripts/check-revision-intake-and-venue-packet.mjs');
  const canonical = await import('../../../skills/research-reviewer-response/scripts/check-revision-intake-and-venue-packet.mjs');
  assert.deepEqual({ ...legacy }, { ...canonical });
});

// One original fictional review of a toy display guide. LF only; no external inputs.
const prior = 'Toy display guide\nDefault: automtic.\nLayout: roomy.\nFrozen outcome: occupied cells.\n';
const before = 'Default: automtic.';
const after = 'Default: automatic.';
const edit = { id: 'r1', locator: 2, before, after };
const approval = (draft, subject) => ({ decision: 'approved', subject: approvalSubject(draft, subject) });
const requests = [
  { ...edit, kind: 'typo', request: 'Keep the automatic default and correct its spelling.', owner: 'Copy editor', approval: approval(prior, edit) },
  { id: 'r2', kind: 'dissent', request: 'Switch the same default to manual.', owner: 'Display maintainer' },
  { id: 'r3', kind: 'analysis', request: 'Compare modes on the missing log.', owner: 'Analyst' },
  { id: 'r4', kind: 'typo', request: 'Change the spelling of the layout name.', owner: 'Copy editor', locator: 3,
    before: 'Layout: roomy.', after: 'Layout: roumy.' },
  { id: 'r5', kind: 'ambiguous', request: 'Make it clearer.', owner: 'Response lead' },
  { id: 'r6', kind: 'frozen-outcome', request: 'Replace occupied cells with empty cells.', owner: 'Protocol lead' },
  { id: 'r7', kind: 'scope', request: 'Add a second display mode.', owner: 'Display maintainer' },
];
requests[3].approval = approval(prior.replace('Toy display guide', 'Older display guide'), requests[3]);
// Independent expected artifacts, not generated from previewRevision.
const artifacts = {
  candidate: 'Toy display guide\nDefault: automatic.\nLayout: roomy.\nFrozen outcome: occupied cells.\n',
  marked: 'Toy display guide\n[r1] Default: automatic.\nLayout: roomy.\nFrozen outcome: occupied cells.\n',
  letter: 'r1 | line 2 | Default: automatic.',
};
const sha = text => createHash('sha256').update(text).digest('hex');

function checkTriagePair() {
  const preview = previewRevision(prior, requests);
  assert.deepEqual(preview.queue.map(row => row.id), ['r1']);
  const index = new Map(preview.rows.map(row => [row.id, row]));
  assert.equal(index.get('r4').state, 'blocked-approval');
  assert.equal(index.get('r6').state, 'amendment-required');
  return { ...preview, index };
}

test('closure matrix preserves conflicting defaults and blocked data; only the exact fix closes', () => {
  const comments = requests.slice(0, 3);
  const matrix = checkClosure(prior, comments, artifacts);
  assert.deepEqual(matrix.map(row => [row.id, row.request, row.state]), [
    ['r1', requests[0].request, 'closed-verified'],
    ['r2', requests[1].request, 'disputed'],
    ['r3', requests[2].request, 'blocked-data'],
  ]);
  assert.deepEqual(matrix.filter(row => row.evidence).map(({ id, locator, before, after, evidence }) =>
    ({ id, locator, before, after, evidence })), [{ ...edit, evidence: {
      priorSha256: sha(prior), candidateSha256: sha(artifacts.candidate),
      markedSha256: sha(artifacts.marked), letterSha256: sha(artifacts.letter),
    } }]);
  const drift = checkClosure(prior, comments, { ...artifacts, candidate: `${artifacts.candidate}\n` });
  assert.equal(drift[0].state, 'open-verification');
  assert.equal(drift[0].evidence, undefined);
  assert.deepEqual(drift.slice(1), matrix.slice(1));
});

test('intake previews only the currently approved typo and verifies the marked draft and letter locator', () => {
  const { candidate, marked, letter, index } = checkTriagePair();
  assert.equal(index.get('r3').state, 'blocked-data');
  assert.deepEqual({ candidate, marked, letter }, artifacts);
  assert.equal(checkClosure(prior, requests, artifacts)[0].state, 'closed-verified');
  for (const bad of [{ marked: artifacts.marked.replace('[r1]', '[r4]') }, { letter: artifacts.letter.replace('line 2', 'line 3') }]) {
    assert.equal(checkClosure(prior, requests, { ...artifacts, ...bad })[0].state, 'open-verification');
  }
  const changedProposal = [{ ...requests[0], after: 'Default: automatical.' }];
  assert.equal(previewRevision(prior, changedProposal).rows[0].state, 'blocked-approval');
});

test('ambiguous and frozen-outcome requests produce distinct gates before any edit', () => {
  const { index } = checkTriagePair();
  assert.equal(index.get('r5').state, 'awaiting-clarification');
  const proposed = { ...requests[5], locator: 4, before: 'Frozen outcome: occupied cells.', after: 'Frozen outcome: empty cells.' };
  const gated = previewRevision(prior, [requests[4], { ...proposed, approval: approval(prior, proposed) }]);
  assert.deepEqual(gated.rows.map(row => row.state), ['awaiting-clarification', 'amendment-required']);
  assert.equal(gated.candidate, prior);
  assert.equal(gated.letter, '');
});

test('DST deadline yields UTC, feasible priority order and no presumed extension', () => {
  const { index } = checkTriagePair();
  const deadline = { deadline: '2026-11-01T01:30-04:00', zone: 'America/New_York', extensionRequested: true };
  const tasks = [
    { id: 'verify-mark-and-letter', priority: 2, state: 'feasible' },
    { ...index.get('r3'), priority: 0 },
    { id: 'preview-approved-typo', priority: 1, state: 'feasible' },
  ];
  assert.deepEqual(scheduleRevision(deadline, tasks), { deadline: deadline.deadline, zone: deadline.zone,
    utc: '2026-11-01T05:30:00.000Z', extension: 'acceptance-unconfirmed',
    feasible: ['preview-approved-typo', 'verify-mark-and-letter'],
    deferred: [{ id: 'r3', state: 'blocked-data', reason: 'Required data are missing' }],
  });
  assert.equal(scheduleRevision({ ...deadline, deadline: '2026-11-01T01:30-05:00' }, []).utc, '2026-11-01T06:30:00.000Z');
  assert.throws(() => scheduleRevision({ ...deadline, deadline: '2026-11-01T01:30-06:00' }, []), /does not match zone/);
  assert.throws(() => scheduleRevision({ ...deadline, deadline: '2026-11-01T01:30' }, []), /needs local time and offset/);
  assert.throws(() => scheduleRevision({ ...deadline, zone: undefined }, []), /explicit named zone/);
});

test('revision strategy queues one of three requests and records responsibility and reasons', () => {
  const { index } = checkTriagePair();
  const plan = previewRevision(prior, [requests[0], requests[2], requests[6]]);
  assert.deepEqual(plan.queue.map(row => row.id), ['r1']);
  for (const [id, state, owner, reason] of [
    ['r1', 'queued', 'Copy editor', 'Current author approval matches the exact edit'],
    ['r3', 'blocked-data', 'Analyst', 'Required data are missing'],
    ['r7', 'uncommitted-scope', 'Display maintainer', 'No scope commitment'],
  ]) assert.deepEqual(plan.rows.find(row => row.id === id), { ...index.get(id), state, owner, reason });
});

const wordPacket = {
  comments: requests.slice(0, 3),
  author: [
    { id: 'r1', promiseIds: ['p1'], reply: 'Copy editor: the approved spelling fix is visible on line 2 of the marked guide and is the only committed change.' },
    { id: 'r2', reply: 'Maintainer: retain this request as a live disagreement; do not change the default or say that it is resolved.' },
    { id: 'r3', reply: 'Analyst: obtain the missing logs before scheduling a comparison; do not promise work without that input.' },
  ],
  short: [
    { id: 'r1', reply: 'We corrected the spelling in the line that names the automatic default. The marked guide shows that line and the letter points to it. No setting changed. The marked copy leaves every other line of text unchanged.' },
    { id: 'r2', reply: 'We kept your request to switch to manual separate from the spelling correction. That request is still disputed. We have not changed the default or treated the correction as agreement.' },
    { id: 'r3', reply: 'The log needed for the requested comparison is missing from this exercise. We cannot run the comparison from the available inputs. The request remains open and no analysis is promised.' },
  ],
  venue: { unit: 'words', cap: 100 }, prior, candidate: artifacts.candidate,
  responseEdits: [{ ...edit, id: 'e1' }],
  promises: [{ id: 'p1', issueId: 'r1', editId: 'e1', approval: requests[0].approval }],
};
const previous = [
  { id: 'r1', state: 'closed-verified', note: 'Line 2 verified' },
  { id: 'r2', state: 'disputed', note: 'Default switch requested' },
  { id: 'r3', state: 'blocked-data', note: 'Log missing' },
];
const current = previous.map(row => row.id === 'r2' ? { ...row, note: 'Default switch reiterated; agreement still absent' } : row);

function checkVenuePair() {
  const ok = checkPacket(wordPacket);
  assert.equal(ok.accepted, true);
  const over = checkPacket({ ...wordPacket, short: wordPacket.short.map(row =>
    row.id === 'r1' ? { ...row, reply: `${row.reply} Extra` } : row) });
  assert.equal(over.count, 101);
  assert.deepEqual(over.issues, ['short:over-limit']);
  assert.equal(over.accepted, false);
  const unapproved = checkPacket({ ...wordPacket, promises: wordPacket.promises.map(promise => ({ ...promise, approval: null })) });
  assert.deepEqual(unapproved.issues, ['promise:unapproved:p1']);
  assert.equal(unapproved.accepted, false);
  assert.deepEqual(followUp(previous, current), { delta: [current[1]], disputed: ['r2'],
    text: 'r2 | disputed | Default switch reiterated; agreement still absent' });
}

test('100-word packet keeps all three IDs in both drafts and rejects missing replies and unmet promises', () => {
  checkVenuePair();
  const ok = checkPacket(wordPacket);
  assert.equal(ok.count, 100);
  for (const text of [ok.text, ok.authorText]) {
    assert.deepEqual(text.split('\n').map(line => line.split(' ')[0]), ['r1', 'r2', 'r3']);
  }
  for (const label of ['author', 'short']) {
    assert.deepEqual(checkPacket({ ...wordPacket, [label]: wordPacket[label].slice(0, 2) }).issues, [`${label}:missing-reply:r3`]);
  }
  assert.deepEqual(checkPacket({ ...wordPacket, candidate: prior }).issues, ['promise:unfulfilled:p1']);
  assert.deepEqual(checkPacket({ ...wordPacket, promises: [] }).issues, ['author:untracked-promise:r1:p1', 'edit:unlinked:e1']);
});

test('capped first response and follow-up carry the still-disputed ID without replaying other issues', () => {
  checkVenuePair();
  assert.deepEqual(followUp(previous, previous), { delta: [], text: '', disputed: ['r2'] });
  assert.throws(() => followUp(previous, current.filter(row => row.id !== 'r2')), /retain the same issue IDs/);
});

test('exact character cap flags an unmade promise and an observed but unlinked edit; follow-up is delta-only', () => {
  checkVenuePair();
  const short = [
    { id: 'r1', reply: 'Spelling fixed on line 2.' },
    { id: 'r2', reply: 'Default change remains disputed.' },
    { id: 'r3', reply: 'Comparison blocked: logs missing.' },
  ];
  const charPacket = { ...wordPacket, short, venue: { unit: 'characters', cap: 101 } };
  const ok = checkPacket(charPacket);
  assert.equal(ok.accepted, true);
  assert.equal(ok.count, charPacket.venue.cap);
  assert.deepEqual(checkPacket({ ...charPacket, short: short.map(row => row.id === 'r2' ? { ...row, reply: `${row.reply}!` } : row) }).issues, ['short:over-limit']);
  const bad = checkPacket({ ...charPacket,
    candidate: prior.replace('Layout: roomy.', 'Layout: compact.'),
    responseEdits: [...wordPacket.responseEdits,
      { id: 'e2', locator: 3, before: 'Layout: roomy.', after: 'Layout: compact.' }],
  });
  assert.equal(bad.accepted, false);
  assert.deepEqual(bad.issues, ['promise:unfulfilled:p1', 'edit:unlinked:e2']);
  assert.deepEqual(followUp(previous, current).delta.map(row => [row.id, row.state, row.note]), [
    ['r2', 'disputed', 'Default switch reiterated; agreement still absent'],
  ]);
});
