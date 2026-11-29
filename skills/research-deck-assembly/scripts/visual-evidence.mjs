import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value);
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const basename = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/u.test(value) &&
  !value.endsWith('.') && !/^(?:con|aux|prn|nul|com[0-9]|lpt[0-9])(?:\.|$)/iu.test(value);
const shape = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const numeric = value => typeof value === 'string' && /^[+-]?\d{1,16}(?:\.\d{1,16})?%?$/u.test(value);

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function snapshot(path, limit) {
  const before = lstatSync(path);
  requireThat(before.isFile() && before.size > 0 && before.size <= limit, 'Expected a bounded regular input file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const start = fstatSync(fd);
    requireThat(start.isFile() && start.dev === before.dev && start.ino === before.ino && start.size === before.size,
      'Input changed before reading.');
    const bytes = Buffer.alloc(start.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    const end = fstatSync(fd);
    requireThat(length === start.size && end.size === start.size && end.mtimeMs === start.mtimeMs && end.ctimeMs === start.ctimeMs,
      'Input changed while reading.');
    return bytes.subarray(0, length);
  } finally { closeSync(fd); }
}

function parseReview(bytes) {
  let source, review;
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    review = JSON.parse(source);
  } catch { throw new Error('Invalid review JSON.'); }
  // Syntax is already checked. Each colon outside a string follows a key token.
  const scopes = [];
  let previous;
  for (const [token] of source.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gsu)) {
    if (token === '{') scopes.push(new Set());
    else if (token === '[') scopes.push(null);
    else if (token === ']' || token === '}') scopes.pop();
    else if (token === ':') {
      const key = JSON.parse(previous);
      const scope = scopes.at(-1);
      requireThat(!scope.has(key), 'Duplicate review JSON key.');
      scope.add(key);
    }
    requireThat(scopes.length <= 12, 'Review JSON nesting exceeds the limit.');
    previous = token;
  }
  return review;
}

function numericHold(finding) {
  if (!shape(finding, ['status', 'ocrText', 'reviewedText']) ||
      !['match', 'conflict', 'unknown'].includes(finding.status)) return 'invalid-numeric-finding';
  if (finding.status === 'unknown') return 'numeric-unknown';
  if (!numeric(finding.ocrText) || !numeric(finding.reviewedText)) return 'invalid-numeric-text';
  const same = finding.ocrText === finding.reviewedText;
  if (same !== (finding.status === 'match')) return 'contradictory-numeric-finding';
  if (!same) return 'numeric-conflict';
  return null;
}

function evaluate(review, pin, expected, numericSlide) {
  requireThat(shape(review, ['schemaVersion', 'kind', 'deckSha256', 'findings']) &&
    review.schemaVersion === 1 && review.kind === 'human-declared-deck-visual-review' && hex(review.deckSha256) &&
    Array.isArray(review.findings) && review.findings.length <= 48, 'Invalid visual review envelope.');
  const bySlide = new Map(expected.map(slide => [slide, []]));
  let unassigned = false;
  for (const finding of review.findings) {
    const slot = bySlide.get(finding?.slideId);
    if (slot) slot.push(finding);
    else unassigned = true;
  }
  return expected.map(slideId => {
    const reasons = [];
    if (review.deckSha256 !== pin) reasons.push('stale-review');
    if (unassigned) reasons.push('unexpected-finding-slide');
    const slot = bySlide.get(slideId);
    if (slot.length !== 1) reasons.push(slot.length ? 'duplicate-slide-finding' : 'missing-slide-finding');
    else {
      const [finding] = slot;
      if (!shape(finding, ['slideId', 'legend', 'numeric'])) reasons.push('invalid-slide-finding');
      else {
        if (!['clear', 'clipped', 'unknown'].includes(finding.legend)) reasons.push('invalid-legend-finding');
        else if (finding.legend !== 'clear') reasons.push(`legend-${finding.legend}`);
        const hold = slideId === numericSlide ? numericHold(finding.numeric)
          : finding.numeric === null ? null : 'unexpected-numeric-finding';
        if (hold) reasons.push(hold);
      }
    }
    return { slideId, status: reasons.length ? 'held' : 'declared-checks-clear', reasons };
  });
}

try {
  const [workspace, deckName, reviewName, pin, numericSlide, ...expected] = process.argv.slice(2);
  requireThat(workspace && basename(deckName) && /\.html$/iu.test(deckName) && basename(reviewName) && /\.json$/iu.test(reviewName) &&
    hex(pin) && id(numericSlide) && expected.length >= 1 && expected.length <= 24 && expected.every(id) &&
    new Set(expected).size === expected.length && expected.includes(numericSlide),
  'Usage: visual-evidence.mjs WORKSPACE DECK.html REVIEW.json SHA256 NUMERIC_SLIDE_ID EXPECTED_SLIDE_ID [EXPECTED_SLIDE_ID ...]');
  const root = realpathSync(workspace);
  requireThat(lstatSync(root).isDirectory(), 'Expected a local workspace directory.');
  const deck = snapshot(join(root, deckName), 2 * 1024 * 1024);
  requireThat(createHash('sha256').update(deck).digest('hex') === pin, 'Pinned deck bytes differ.');
  const review = parseReview(snapshot(join(root, reviewName), 64 * 1024));
  const slides = evaluate(review, pin, expected, numericSlide);
  const held = slides.some(slide => slide.status === 'held');
  console.log(JSON.stringify({ schemaVersion: 1, deckSha256: pin, numericSlideId: numericSlide,
    basis: 'human-declarations-only', status: held ? 'held' : 'declared-checks-clear', slides }, null, 2));
  if (held) process.exitCode = 2;
} catch (error) {
  console.error(error.code ? 'Could not read the local deck review inputs.' : error.message);
  process.exitCode = 1;
}
