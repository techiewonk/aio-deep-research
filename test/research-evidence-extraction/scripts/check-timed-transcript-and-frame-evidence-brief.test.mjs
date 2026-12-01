import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { timedEvidenceBrief } from '../../../skills/research-evidence-extraction/scripts/check-timed-transcript-and-frame-evidence-brief.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function pin(id, revision, body) {
  const bytes = Buffer.from(body, 'utf8');
  return { id, revision, bytes, sha256: digest(bytes) };
}
const opening = 'The green card is ready.';
const transcript = pin('sample-transcript', 'edition-2', [
  'WEBVTT',
  `00:00:00.000 --> 00:00:01.000\n${opening}`,
  `00:00:01.000 --> 00:00:02.000\n${opening.replace('green card', 'green  card')}`,
  '00:00:03.000 --> 00:00:04.000\n[inaudible]',
].join('\n\n') + '\n');
const media = { id: 'sample-media', revision: 'take-1' };
const frameArtifact = pin(media.id, media.revision, JSON.stringify({
  ...media, cues: [{ startMs: 0, endMs: 4000, text: 'Fixture range marker' }],
  frames: [{ atMs: 1250, pixels: '00ff0000' }],
}));
const input = { transcript, media, durationMs: 4000, notes: [
  { cue: 1, kind: 'recap', text: 'The speaker says the card is prepared.' },
  { cue: 2, kind: 'critique', text: 'Repetition does not establish a second event.' },
] };
const pixel = { kind: 'bright-pixel', atMs: 1250, x: 1, y: 0 };

test('replays the shared timed evidence handoff without treating missing captions as silence', () => {
  const report = timedEvidenceBrief({ ...input, visual: [{ kind: 'visual-cut', atMs: 1250 }] });
  const { bytes: _, ...transcriptPin } = transcript;
  assert.deepEqual(report.transcript, transcriptPin);
  assert.deepEqual(report.recap.map(({ locator, state, reason }) => [locator.startMs, locator.endMs, state, reason]), [
    [0, 1000, 'located', null], [1000, 2000, 'unresolved', 'duplicate-caption'],
    [2000, 3000, 'unresolved', 'missing-caption'], [3000, 4000, 'unresolved', 'inaudible'],
  ]);
  assert.equal(report.recap[0].summary, input.notes[0].text);
  assert.deepEqual(report.critique, [
    { kind: 'duplicate-caption', earlier: report.recap[0].locator, locator: report.recap[1].locator },
    { kind: 'interpretation', locator: report.recap[1].locator, text: input.notes[1].text },
  ]);
  assert.ok(report.recap.slice(1).every(row => !Object.hasOwn(row, 'summary')));
  assert.equal(report.quote, null);
  assert.ok(!JSON.stringify(report).includes(opening));
  assert.ok(!JSON.stringify(report).includes('[inaudible]'));
  assert.deepEqual(report.visualClaims, [
    { kind: 'visual-cut', atMs: 1250, state: 'unsupported', reason: 'no-frame-evidence' },
  ]);
  assert.deepEqual(timedEvidenceBrief({ ...input, quoteCue: 1 }).quote, {
    locator: { ...transcriptPin, cue: 1, startMs: 0, endMs: 1000 }, text: opening,
  });
  for (const cue of [2, 3, 4]) assert.throws(() => timedEvidenceBrief({ ...input, quoteCue: cue }), /missing or unresolved/);
  assert.throws(() => timedEvidenceBrief({ ...input, transcript: { ...transcript, bytes: Buffer.from('changed') } }), /digest mismatch/);
  assert.throws(() => timedEvidenceBrief({ ...input, notes: [{ cue: 3, kind: 'recap', text: 'Filled.' }] }), /unresolved segment/);
});

test('checks supplied frame bytes separately and preserves exact frame provenance', () => {
  const { visualClaims } = timedEvidenceBrief({ ...input, frameArtifact, visual: [
    pixel, { ...pixel, x: 0 }, { ...pixel, atMs: 1251 }, { kind: 'visual-cut', atMs: 1250 },
  ] });
  assert.deepEqual(visualClaims[0], {
    kind: 'bright-pixel', atMs: 1250, state: 'verified-bright-pixel',
    locator: { sourceId: media.id, revision: media.revision, sha256: frameArtifact.sha256,
      startMs: 1250, endMs: 1251, atMs: 1250, x: 1, y: 0, frameSha256: digest(Buffer.from('00ff0000', 'hex')) },
  });
  assert.equal(visualClaims[1].state, 'not-supported-by-frame');
  assert.equal(visualClaims[2].reason, 'no-frame-at-time');
  assert.equal(visualClaims[3].reason, 'claim-outside-frame-check');
  assert.throws(() => timedEvidenceBrief({ ...input, media: { ...media, revision: 'take-2' }, frameArtifact, visual: [pixel] }), /edition mismatch/);
});
