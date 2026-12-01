import { normalizeCaptions } from './check-held-office-caption-and-formula-derivatives.mjs';
import { verifyBrightPixel } from './check-held-study-snapshot-and-media-receipts.mjs';

const token = x => typeof x === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(x);
const list = x => Array.isArray(x) && x.length <= 32;
function need(ok, message) { if (!ok) throw new Error(message); }

// Bounded handoff for fictional local records. No media retrieval, review or timing inference.
export function timedEvidenceBrief({ transcript, media, durationMs, notes = [], quoteCue, frameArtifact, visual = [] }) {
  need(token(media?.id) && token(media?.revision) && Number.isSafeInteger(durationMs) && durationMs > 0 &&
    list(notes) && list(visual) && (quoteCue === undefined || Number.isSafeInteger(quoteCue)), 'Invalid brief input');
  // Keep the normalizer's terminal trimming from changing the final cue's quoted text.
  need(Buffer.isBuffer(transcript?.bytes) && transcript.bytes.length <= 65536 &&
    /[^\s](?:\r?\n)*$/u.test(transcript.bytes.toString('utf8')), 'Invalid transcript ending');
  const { source, cues, overlaps } = normalizeCaptions(transcript);
  need(cues.length <= 32 && overlaps.length === 0 && cues.at(-1).endMs <= durationMs, 'Invalid transcript timeline');
  const recap = [], critique = [], firstCaption = new Map(), locators = new Map();
  let cursor = 0;
  function addGap(endMs) {
    if (cursor < endMs) recap.push({ locator: { ...source, startMs: cursor, endMs },
      state: 'unresolved', reason: 'missing-caption' });
  }
  let quote = null;
  for (const { cue, startMs, endMs, text } of cues) {
    addGap(startMs);
    const locator = { ...source, cue, startMs, endMs };
    const key = text.trim().replace(/\s+/gu, ' ');
    const inaudible = key === '[inaudible]';
    const earlier = firstCaption.get(key);
    const state = inaudible || earlier ? 'unresolved' : 'located';
    const reason = inaudible ? 'inaudible' : earlier ? 'duplicate-caption' : null;
    recap.push({ locator, state, reason });
    locators.set(cue, { locator, state });
    if (!inaudible) {
      if (earlier) critique.push({ kind: 'duplicate-caption', earlier, locator });
      else firstCaption.set(key, locator);
    }
    if (cue === quoteCue && state === 'located') quote = { locator, text };
    cursor = endMs;
  }
  addGap(durationMs);
  need(quoteCue === undefined || quote, 'Quote cue is missing or unresolved');
  for (const { cue, kind, text } of notes) {
    const found = locators.get(cue);
    need(found && ['recap', 'critique'].includes(kind) && typeof text === 'string' && text.trim() && text.length <= 256,
      'Invalid segment note');
    if (kind === 'recap') {
      need(found.state === 'located', 'Cannot fill an unresolved segment');
      recap.find(row => row.locator === found.locator).summary = text;
    } else critique.push({ kind: 'interpretation', locator: found.locator, text });
  }
  const visualClaims = visual.map(({ kind, atMs, x, y }) => {
    need(['bright-pixel', 'visual-cut'].includes(kind) && Number.isSafeInteger(atMs) && atMs >= 0 && atMs < durationMs,
      'Invalid visual claim');
    if (!frameArtifact) return { kind, atMs, state: 'unsupported', reason: 'no-frame-evidence' };
    // The fixture verifier checks one pixel, never a transition between frames.
    if (kind !== 'bright-pixel') return { kind, atMs, state: 'unsupported', reason: 'claim-outside-frame-check' };
    const frame = verifyBrightPixel(frameArtifact, { atMs, x, y });
    if (!frame.locator) return { kind, atMs, state: 'unsupported', reason: 'no-frame-at-time' };
    need(frame.locator.sourceId === media.id && frame.locator.revision === media.revision, 'Frame edition mismatch');
    return { kind, atMs, state: frame.status,
      locator: { ...frame.locator, startMs: atMs, endMs: atMs + 1 } };
  });
  return { transcript: source, media: { id: media.id, revision: media.revision }, recap, critique, quote, visualClaims };
}
