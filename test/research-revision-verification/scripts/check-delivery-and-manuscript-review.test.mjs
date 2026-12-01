import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  reviewRecipientDelivery, reviewFindingAnchor, reviewManuscriptPatch,
} from '../../../skills/research-revision-verification/scripts/check-delivery-and-manuscript-review.mjs';

const buf = text => Buffer.from(text);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const oldNote = buf('Blue trays on the upper shelf.\n');
const newNote = buf('Blue trays on the lower shelf.\n');
const request = { recipient: 'toy-reader', sha256: sha(newNote) };
const approval = { decision: 'approved', sha256: sha(oldNote) };
const direct = { ...request, origin: 'direct-record', state: 'granted', date: '2026-04-08' };
const relay = { ...direct, origin: 'relay' };

function expectUnconfirmed(observation, access) {
  const result = reviewRecipientDelivery(newNote, request, approval, observation);
  assert.equal(result.access, access);
  assert.equal(result.delivery, 'unconfirmed');
  assert.equal(result.completed, false);
  assert.deepEqual(result.observation, observation);
}

const quote = 'The blue tray is empty.';
const source = buf(`Shelf notes.\n${quote}\n`);
const other = buf(`${quote}\nBack room.\n`);
const finding = { id: 'tray-note', path: 'shelf.txt', line: 2, quote, sha256: sha(source) };
const snapshot = new Map([['shelf.txt', source], ['room.txt', other]]);
const anchor = (row, files = snapshot) => reviewFindingAnchor(files, row).status;

// Each unit has separate original and consolidated observations.
test('relay unit: original retains approval A and relay B, without verifying delivery B', () => {
  const result = reviewRecipientDelivery(newNote, request, approval, relay);
  assert.deepEqual(result, { request, approval, observation: relay, artifactMatches: true,
    access: 'relay-only', delivery: 'unconfirmed', completed: false });
  assert.notEqual(result.approval.sha256, result.request.sha256);
});

test('relay unit: consolidated does not promote relay, wrong recipient or old access', () => {
  expectUnconfirmed(relay, 'relay-only');
  expectUnconfirmed({ ...direct, recipient: 'other-reader' }, 'wrong-recipient');
  expectUnconfirmed({ ...direct, sha256: sha(oldNote) }, 'wrong-revision');
});

test('denial unit: original retains dated recipient denial despite matching artifact', () => {
  const denial = { ...direct, state: 'denied' };
  assert.deepEqual(reviewRecipientDelivery(newNote, request, null, denial), {
    request, approval: null, observation: denial, artifactMatches: true,
    access: 'failed-access', delivery: 'failed-access', completed: false,
  });
});

test('denial unit: consolidated cannot import access denials for another recipient or revision', () => {
  expectUnconfirmed({ ...direct, state: 'denied', origin: 'relay' }, 'relay-only');
  expectUnconfirmed({ ...direct, state: 'denied', recipient: 'other-reader' }, 'wrong-recipient');
  expectUnconfirmed({ ...direct, state: 'denied', sha256: sha(oldNote) }, 'wrong-revision');
});

test('duplicate quote unit: original checks exact location and separates stale bytes from wrong quote', () => {
  assert.equal(anchor(finding), 'matched');
  assert.equal(anchor({ ...finding, path: 'room.txt', sha256: sha(other) }), 'quote-mismatch');
  assert.equal(anchor({ ...finding, quote: 'Wrong quote.' }), 'quote-mismatch');
  const revised = new Map(snapshot).set('shelf.txt', buf(`Edited notes.\n${quote}\n`));
  assert.equal(anchor(finding, revised), 'stale-bytes');
});

function expectExactAndReadable(row, files) {
  assert.equal(anchor(row, files), 'matched');
  assert.equal(anchor({ ...row, line: 99 }, files), 'invalid-location');
  assert.equal(anchor(row, new Map(files).set(row.path, null)), 'unreadable-source');
}

test('duplicate quote unit: consolidated distinguishes invalid locator from unreadable source', () => {
  expectExactAndReadable(finding, snapshot);
  assert.equal(anchor({ ...finding, line: 1 }), 'quote-mismatch');
});

const diff = buf('--- a/shelf.txt\n+++ b/shelf.txt\n@@ -1 +1 @@\n-Empty tray.\n+Full tray.\n');
const frozenDiff = new Map([['fixture.diff', diff]]);
const diffFinding = { id: 'diff-note', path: 'fixture.diff', line: 5, quote: '+Full tray.', sha256: sha(diff) };

test('frozen diff unit: original rejects a wrong line with matching outer digest', () => {
  assert.equal(anchor(diffFinding, frozenDiff), 'matched');
  assert.equal(anchor({ ...diffFinding, line: 4 }, frozenDiff), 'quote-mismatch');
});

test('frozen diff unit: consolidated distinguishes invalid locator from unreadable source', () => {
  expectExactAndReadable(diffFinding, frozenDiff);
  assert.equal(anchor({ ...diffFinding, path: 'elsewhere.diff' }, frozenDiff), 'unmatched-path');
});

test('renamed path unit: original retains the unmatched finding rather than relocating it', () => {
  const missing = { ...finding, id: 'old-path-note', path: 'old-shelf.txt' };
  const files = new Map(snapshot).set('renamed-shelf.txt', source);
  assert.deepEqual([finding, missing].map(row => reviewFindingAnchor(files, row)), [
    { finding, status: 'matched' }, { finding: missing, status: 'unmatched-path' },
  ]);
});

test('renamed path unit: consolidated does not transfer identical bytes across exact paths', () => {
  const files = new Map([['renamed-shelf.txt', source], ['shelf.txt', null], ['room.txt', other]]);
  assert.equal(anchor(finding, files), 'unreadable-source');
  assert.equal(anchor({ ...finding, path: 'renamed-shelf.txt', line: 0 }, files), 'invalid-location');
  assert.equal(anchor({ ...finding, path: 'renamed-shelf.txt', line: 1 }, files), 'quote-mismatch');
  assert.equal(anchor({ ...finding, path: 'renamed-shelf.txt' }, files), 'matched');
});

const malformed = Buffer.from([0xc3, 0x28]);
const malformedFinding = { ...finding, id: 'malformed-note', path: 'broken.txt', sha256: sha(malformed) };
const malformedSnapshot = new Map(snapshot).set('broken.txt', malformed);

test('malformed file unit: original keeps the valid, invalid-locator and unreadable rows', () => {
  const badLine = { ...finding, id: 'bad-line-note', line: 9 };
  const reviews = [finding, badLine, malformedFinding].map(row => reviewFindingAnchor(malformedSnapshot, row));
  assert.deepEqual(reviews, [
    { finding, status: 'matched' }, { finding: badLine, status: 'invalid-location' },
    { finding: malformedFinding, status: 'unreadable-source' },
  ]);
});

test('malformed file unit: consolidated requires the exact cited line in readable pinned bytes', () => {
  const row = { ...finding, path: 'room.txt', sha256: sha(other) };
  assert.equal(anchor(row, malformedSnapshot), 'quote-mismatch');
  assert.equal(anchor({ ...row, line: 1 }, malformedSnapshot), 'matched');
  assert.equal(anchor({ ...row, line: 3 }, malformedSnapshot), 'invalid-location');
  assert.equal(anchor({ ...malformedFinding, line: 1 }, malformedSnapshot), 'unreadable-source');
});

const manuscript = [
  '## Trays {#sec-tray}', '', quote, '', 'See @sec-tray and [@mock:shelf].', '',
  quote, '', 'See @sec-tray again.', '', '{{< embed trays.qmd#sec-tray >}}', '',
];
const path = 'trays.qmd';
const base = buf(manuscript.join('\n'));
const draftApproval = { decision: 'approved', path, sourceSha256: sha(base), line: 7,
  before: quote, after: 'The blue tray held no cards.' };
const findingIds = ['tray-edit', 'tray-reference'];
function candidate(line, text, extra = []) {
  const lines = [...manuscript];
  lines[line - 1] = text;
  for (const [i, replacement] of extra) lines[i - 1] = replacement;
  return buf(lines.join('\n'));
}
const good = candidate(7, draftApproval.after);
const alteredEvidence = candidate(7, draftApproval.after, [[5, 'See @sec-tray and [@mock:room].']]);
const changedBase = candidate(1, '## Changed trays {#sec-tray}');
const patch = (proposed, approval = draftApproval, source = base) =>
  reviewManuscriptPatch({ path, source, proposed, approval, findingIds });
const outcome = (decision, reason) => ({ decision, reason,
  checks: { claims: 'not-run', format: 'not-run' }, openFindings: findingIds });

test('stale and unrelated edit unit: original rejects both with findings open and checks not run', () => {
  assert.deepEqual(patch(good, draftApproval, changedBase), outcome('rejected', 'stale-source'));
  assert.deepEqual(patch(alteredEvidence), outcome('rejected', 'out-of-scope'));
});

test('stale and unrelated edit unit: consolidated selects only the currently approved duplicate', () => {
  assert.equal(patch(good).decision, 'admitted-for-review');
  assert.equal(patch(candidate(3, draftApproval.after)).reason, 'out-of-scope');
  assert.equal(patch(good, { ...draftApproval, sourceSha256: sha(changedBase) }).reason, 'stale-source');
  assert.equal(patch(alteredEvidence).reason, 'out-of-scope');
});

test('Quarto ID unit: original rejects deletion and admits only a separately approved edit preserving links', () => {
  const proposedWording = { ...draftApproval, after: 'No cards were in the blue tray.' };
  const withDeletedId = candidate(7, proposedWording.after, [[1, '## Trays']]);
  assert.deepEqual(patch(withDeletedId, proposedWording), outcome('rejected', 'out-of-scope'));
  const separate = { ...draftApproval, after: 'No cards remained in the blue tray.' };
  const preserved = candidate(7, separate.after);
  assert.equal(patch(preserved, proposedWording).reason, 'out-of-scope');
  assert.deepEqual(patch(preserved, null), outcome('rejected', 'no-matching-approval'));
  assert.deepEqual(patch(preserved, separate), outcome('admitted-for-review', 'matched'));
  const lines = preserved.toString().split('\n');
  for (const i of [0, 4, 8, 10]) assert.equal(lines[i], manuscript[i]);
  assert.equal(lines.filter(line => line.includes('@sec-tray')).length, 2);
});

test('Quarto ID unit: consolidated rejects wrong duplicate, stale draft and unrelated citekey change', () => {
  const current = { ...draftApproval, line: 3 };
  assert.equal(patch(candidate(3, current.after), current).decision, 'admitted-for-review');
  assert.equal(patch(good, current).reason, 'out-of-scope');
  assert.equal(patch(candidate(3, current.after), current, changedBase).reason, 'stale-source');
  assert.equal(patch(candidate(3, current.after, [[5, 'See @sec-tray and [@mock:room].']]), current).reason, 'out-of-scope');
});
