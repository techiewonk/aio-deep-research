import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { inspectSelectedInputs } from '../../../skills/research-intake/scripts/check-selected-intake-inputs.mjs';

const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const local = (id, bytes, kind = 'note') => ({ id, access: 'local', kind, sha256: pin(bytes) });

function tracedLookup(entries) {
  const held = new Map(entries);
  const requests = [];
  return {
    requests,
    async read(id) {
      requests.push(id);
      const value = held.get(id);
      if (value instanceof Error) throw value;
      return value;
    },
  };
}

// F-c9a5ddff6379a496 / S-5aa8c3a9711a9e93 / d2fdefc…
// F-fe9a2d3ce4577328 / S-92212832fcb4be1f / 4d54dc3…
test('bounded intake records actual anchors and distinguishes unavailable, unsupported, and blocked inputs', async () => {
  const note = Buffer.from('\r\n  \r\nÉchantillon: blue tile\r\n');
  const missing = Buffer.from('Frozen note that is now unreadable\n');
  const misleading = Buffer.from('%PDF-1.7\nNot a plain-text note\n');
  const before = Buffer.from('Version intended by the manifest\n');
  const later = Buffer.from('A different version\n');
  const manifest = [
    local('tile-note-txt', note),
    local('missing-note', missing),
    local('misleading-txt', misleading),
    { id: 'remote-note', access: 'remote', kind: 'note' },
    local('changed-note', before),
  ];
  const lookup = tracedLookup([
    ['tile-note-txt', note],
    ['missing-note', new Error('fixture lookup failure for an unavailable item')],
    ['misleading-txt', misleading],
    ['changed-note', later],
    ['unlisted-sibling', Buffer.from('Held but outside the manifest\n')],
  ]);

  const rows = await inspectSelectedInputs(manifest, lookup.read);
  assert.deepEqual(lookup.requests, ['tile-note-txt', 'missing-note', 'misleading-txt', 'changed-note']);
  assert.deepEqual(rows, [
    { id: 'tile-note-txt', kind: 'note', sha256: manifest[0].sha256, grounded: true,
      disposition: 'supported', locator: `tile-note-txt@${manifest[0].sha256}#L3` },
    { id: 'missing-note', kind: 'note', sha256: manifest[1].sha256, grounded: false,
      disposition: 'unknown', reason: 'unreadable' },
    { id: 'misleading-txt', kind: 'note', sha256: manifest[2].sha256, grounded: false,
      disposition: 'unsupported', reason: 'not-plain-text' },
    { id: 'remote-note', kind: 'note', grounded: false,
      disposition: 'blocked', reason: 'remote-out-of-scope' },
    { id: 'changed-note', kind: 'note', sha256: manifest[4].sha256, grounded: false,
      disposition: 'blocked', reason: 'pin-mismatch' },
  ]);
});

// F-804f8710b42b73ab / S-5dab2ae40a15badc / c1c87d9…
test('selected session import anchors each message without verifying a reported success', async () => {
  const selected = Buffer.from('user: Summarize the tile counts.\n'
    + 'tool-report: The spare-tile tally succeeded.\n'
    + 'assistant: The tally was reported complete.\n');
  const lookup = tracedLookup([
    ['selected-session', selected],
    ['unlisted-session', Buffer.from('user: This other session was not selected.\n')],
  ]);
  const descriptor = local('selected-session', selected, 'session');
  const anchor = `selected-session@${descriptor.sha256}#L`;

  const rows = await inspectSelectedInputs([descriptor], lookup.read);
  assert.deepEqual(lookup.requests, ['selected-session']);
  assert.deepEqual(rows, [{
    id: 'selected-session', kind: 'session', sha256: descriptor.sha256,
    grounded: true, disposition: 'supported', locator: `${anchor}1`,
    turns: [
      { locator: `${anchor}1`, role: 'user', text: 'Summarize the tile counts.', status: 'attributed-only' },
      { locator: `${anchor}2`, role: 'tool-report', text: 'The spare-tile tally succeeded.', status: 'reported-unverified' },
      { locator: `${anchor}3`, role: 'assistant', text: 'The tally was reported complete.', status: 'attributed-only' },
    ],
  }]);
});

// Open criteria (hash prefixes identify the exact mappings returned with this file).
// 35ae6e3, 6dabe47, 791c920, 1746b16, 2075a63: no executable pinned code trace or
// bounded moved/changed/removed comparison with unknown renderer. Also missing,
// respectively: CSV-to-table trace with excluded preprocessor; CLI/schema/estimate
// itinerary; held-table provenance without plugin ownership inference; learner-led
// filter-first reorder and pause; anchored input contract with unknown historical
// normalization and no severity. 95b0483: no manifest-backed entry disambiguation,
// input and environment pinning, or untested setup disposition.
// 7cbea22, 94bfaa8: no issue receipt sanitizing and routing an initial report, or
// duplicate join preserving provenance and separate unsuccessful reproduction.
// a9e1224: byte inventory is exercised above, but does not classify capabilities
// as implementation/fixture-backed, documentation-only unsupported, or planned.
// 37236e9, 3878875, 51ce78e: no executable context preview with scoped freshness,
// provisional interests, material-only refresh, independent access confirmation,
// or permission-gated persistence.
// 2bf4403, a2b70dc, ae8bb64, f5bd062, 2aa467a, ada4b41: no executable queue to link
// duplicates, rank eligible work, and record dated deferrals or blocked reconsideration.
// Distinct gaps also include conflicting deadlines without selection (2bf4403),
// capacity/displacement alternatives and dated authorization (f5bd062), and
// ownerless exclusion (2aa467a).
// 69735c1, 7a6164b, 93530a0: no interview state machine for one-question resume
// and spec-only stop, glossary revisions and access-conflict/fallback handling, or
// selective invalidation of export answers on schema change.
// 1e4b269: no affected-group objection hold distinguishing follow-up and authority.
// a87f26d: downstream pilot receipts do not produce the pre-pilot synthetic output,
// expose skipped checks, or resume it on separately confirmed access.
// dde59ce: no versioned criterion-linked query planning with an access blocker
// distinct from retrieval state and zero results.
// c7055fe: no pinned-manifest comparison for stale setup commands, untested
// replacements, and newcomer-only filtering.
