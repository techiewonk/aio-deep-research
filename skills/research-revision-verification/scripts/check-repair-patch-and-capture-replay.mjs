import { checkSkillChange, digest } from './check-tutorial-and-reading-view-retests.mjs';
import { reviewFindingAnchor, reviewManuscriptPatch } from './check-delivery-and-manuscript-review.mjs';

const pin = value => digest(JSON.stringify(value));
const unique = (rows, key) => new Set(rows.map(key)).size === rows.length;
const requireThat = (condition, message) => { if (!condition) throw new TypeError(message); };

// Selection and check results describe held fixture records; no edits or checks are executed here.
export function skillLedger({ before, candidate, oldFiles, newFiles, moves, changes, selectedIds, checks }) {
  requireThat(changes.length <= 32 && unique(changes, row => row.id) &&
    new Set(selectedIds).size === selectedIds.length && selectedIds.every(id => changes.some(row => row.id === id)), 'Invalid selection');
  const obligations = checkSkillChange(before, candidate, oldFiles, newFiles, moves);
  const beforeSha256 = digest(before), candidateSha256 = digest(candidate);
  const entries = changes.map(row => {
    const alternatives = changes.filter(other => other.target === row.target && other.id !== row.id);
    const selected = selectedIds.includes(row.id);
    const selectionCollision = alternatives.some(other => selectedIds.includes(other.id));
    const subject = pin([beforeSha256, candidateSha256, row.id, row.target, row.preimage, row.fixture ?? null]);
    const current = checks.filter(check => check.subject === subject && check.fixture === row.fixture);
    const status = !selected ? 'unselected' : selectionCollision ? 'collision' :
      !row.fixture || current.length !== 1 ? 'missing-check' : current[0].passed === true ? 'verified-on-fixture' : 'failed';
    return { ...row, subject, alternatives: alternatives.map(other => other.id), status };
  });
  return { beforeSha256, candidateSha256, obligations, entries,
    status: obligations.status === 'accepted' && entries.length &&
      entries.every(row => row.status === 'verified-on-fixture' ||
        (row.status === 'unselected' && entries.some(other => other.target === row.target && other.status === 'verified-on-fixture')))
      ? 'verified-on-fixture' : 'blocked' };
}

// Logical file keys only. Compare complete, supplied snapshots, including created/deleted keys.
const keyOK = key => typeof key === 'string' && key.length <= 120 &&
  key.split('/').every(segment => /^[a-z0-9][a-z0-9._-]*$/.test(segment));
function snapshotPin(files) {
  requireThat(files instanceof Map && files.size <= 32 && [...files].every(([key, bytes]) =>
    keyOK(key) && Buffer.isBuffer(bytes) && bytes.length <= 64 * 1024), 'Invalid held snapshot');
  return pin([...files.keys()].sort().map(key => [key, digest(files.get(key))]));
}

export function repairReplay({ baseline, allowed, required, cap, attempts }) {
  requireThat(Number.isInteger(cap) && cap >= 1 && cap <= 8 && attempts.length <= cap &&
    allowed.every(keyOK) && required.length > 0 && new Set(required).size === required.length, 'Invalid repair plan');
  let accepted = baseline;
  let candidateSha256 = snapshotPin(baseline);
  let open = [...required];
  const history = [];
  for (const [index, attempt] of attempts.entries()) {
    const attemptedSha256 = snapshotPin(attempt.files);
    const changed = [...new Set([...accepted.keys(), ...attempt.files.keys()])].sort().filter(key =>
      !accepted.has(key) || !attempt.files.has(key) || !accepted.get(key).equals(attempt.files.get(key)));
    const outside = changed.filter(key => !allowed.includes(key));
    const current = attempt.priorSha256 === candidateSha256 && outside.length === 0;
    const findings = required.map(id => {
      const observations = attempt.checks.filter(row => row.id === id && row.candidateSha256 === attemptedSha256);
      return { id, status: current && observations.length === 1 && observations[0].passed === true ? 'cleared' : 'open' };
    });
    history.push({ round: index + 1, attemptedSha256, outside, findings, checks: attempt.checks.map(row => ({ ...row })),
      status: outside.length ? 'scope-rejected' : current ? 'recorded' : 'stale-preimage' });
    if (!current) continue;
    accepted = attempt.files;
    candidateSha256 = attemptedSha256;
    open = findings.filter(row => row.status === 'open').map(row => row.id);
    if (!open.length) break;
  }
  return { baselineSha256: snapshotPin(baseline), candidateSha256, open, history,
    stop: !open.length ? 'fixture-checks-clear' : history.length === cap ? 'budget-exhausted' : 'pending' };
}

// Only previews in memory. A recorded approval never proves actual authorization.
export function patchPreview({ path, source, edits, decisions }) {
  requireThat(edits.length <= 32 && unique(edits, row => row.id), 'Invalid edit inventory');
  const sourceSha256 = digest(source);
  const snapshot = new Map([[path, source]]);
  let ambiguous = false;
  const entries = edits.map(edit => {
    const { id, origin, line, before, after } = edit;
    const subject = pin([path, sourceSha256, id, origin, line, before, after]);
    const anchor = reviewFindingAnchor(snapshot, { path, sha256: sourceSha256, line, quote: before }).status;
    const matches = decisions.filter(row => row.id === id && row.subject === subject);
    if (matches.length > 1) ambiguous = true;
    const record = matches.length === 1 ? matches[0] : null;
    return { ...edit, subject, anchor, recordedDecision: matches.length > 1 ? 'ambiguous' : record?.decision ?? 'unrecorded', rationale: record?.rationale ?? null };
  });
  const approved = entries.filter(row => row.recordedDecision === 'approved');
  const base = { sourceSha256, entries, actualAuthorization: 'not-verified', projected: Buffer.from(source), diff: [] };
  if (ambiguous || approved.length !== 1 || approved[0].anchor !== 'matched') return { ...base, status: 'held' };
  const { id, line, before, after } = approved[0];
  const approval = { path, sourceSha256, decision: 'approved', line, before, after };
  const lines = source.toString('utf8').split('\n');
  lines[line - 1] = after;
  const projected = Buffer.from(lines.join('\n'));
  const gate = reviewManuscriptPatch({ path, source, proposed: projected, approval, findingIds: entries.map(row => row.id) });
  return gate.reason === 'matched' ? { ...base, projected, diff: [{ id, line, before, after }], status: 'admitted-for-fixture-review' } :
    { ...base, status: 'held' };
}

// Compare tightly packed grayscale capture bytes, not a browser or renderer. Reject rescaling before comparing bytes.
export function compareCaptures(reference, current, regions) {
  const fields = ['width', 'height', 'scale', 'fonts', 'renderer'];
  const valid = row => Number.isInteger(row.width) && row.width > 0 && row.width <= 2048 &&
    Number.isInteger(row.height) && row.height > 0 && row.height <= 2048 && Number.isFinite(row.scale) && row.scale > 0 &&
    typeof row.fonts === 'string' && row.fonts.length > 0 && typeof row.renderer === 'string' && row.renderer.length > 0 &&
    Buffer.isBuffer(row.pixels) && row.pixels.length === row.width * row.height && digest(row.pixels) === row.pixelSha256;
  if (!valid(reference) || !valid(current) || reference.role !== 'reference' ||
    fields.some(key => reference[key] !== current[key])) return { status: 'unmatched', changedPixels: null, bounds: null, regions: [] };
  const { width, height } = current;
  requireThat(regions.length <= 32 && unique(regions, row => row.id) && regions.every(({ box }) =>
    Array.isArray(box) && box.length === 4 && box.every(Number.isInteger) &&
    box[0] >= 0 && box[0] < box[2] && box[2] <= width && box[1] >= 0 && box[1] < box[3] && box[3] <= height), 'Invalid capture regions');
  let left = width, top = height, right = 0, bottom = 0, changedPixels = 0;
  const touched = new Set();
  for (let i = 0; i < current.pixels.length; i++) {
    if (reference.pixels[i] === current.pixels[i]) continue;
    const x = i % width, y = Math.floor(i / width);
    left = Math.min(left, x); top = Math.min(top, y);
    right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    changedPixels++;
    for (const { id, box: [x1, y1, x2, y2] } of regions) if (x >= x1 && x < x2 && y >= y1 && y < y2) touched.add(id);
  }
  return { status: changedPixels ? 'changed' : 'unchanged', changedPixels,
    bounds: changedPixels ? [left, top, right, bottom] : null, regions: [...touched] };
}
