import { createHash } from 'node:crypto';

const maxBytes = 64 * 1024;
const idPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;
const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const bad = reason => { throw new Error(reason); };

function outlineFromBytes(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > maxBytes) bad('invalid-outline-bytes');
  const outline = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  // Require a generated representation: duplicate members, BOM, and noncanonical bytes fail.
  if (!encode(outline).equals(bytes) || outline?.schemaVersion !== 1 || !Array.isArray(outline.items) || outline.items.length > 128) {
    bad('invalid-outline');
  }
  const ids = new Set();
  for (const item of outline.items) {
    if (!validItem(item) || ids.has(item.id)) bad('invalid-outline-item');
    ids.add(item.id);
  }
  return { outline, ids };
}

function validItem(item) {
  return item && typeof item.id === 'string' && idPattern.test(item.id) &&
    typeof item.label === 'string' && item.label.trim().length > 0 && item.label.length <= 256;
}

export function previewOutlineAmendment(baseBytes, proposals) {
  const { ids } = outlineFromBytes(baseBytes);
  if (!Array.isArray(proposals) || proposals.length > 64) bad('invalid-proposals');
  const additions = new Map();
  for (const proposal of proposals) {
    if (!validItem(proposal) || !['user', 'discovered'].includes(proposal.origin)) bad('invalid-proposal');
    const { id, label, origin } = proposal;
    if (ids.has(id)) bad('existing-item');
    const entry = additions.get(id) ?? { id, label, origins: [] };
    if (entry.label !== label) bad('conflicting-proposal-labels');
    if (!entry.origins.includes(origin)) entry.origins.push(origin);
    additions.set(id, entry);
  }
  return {
    schemaVersion: 1,
    baseSha256: pin(baseBytes),
    additions: [...additions.values()].map(entry => ({ ...entry, status: 'provisional' })),
  };
}

export function outlinePreviewDigest(preview) {
  return pin(encode(preview));
}

// Return a separate candidate only. The caller decides whether/where to save it.
export function applyOutlineAmendment(baseBytes, proposals, approval) {
  if (!approval || approval.decision !== 'accepted') bad('confirmation-required');
  if (!Buffer.isBuffer(baseBytes) || baseBytes.length > maxBytes) bad('invalid-outline-bytes');
  if (pin(baseBytes) !== approval.baseSha256) bad('stale-base');
  const preview = previewOutlineAmendment(baseBytes, proposals);
  if (outlinePreviewDigest(preview) !== approval.previewSha256) bad('stale-preview');
  const { selectedIds } = approval;
  if (!Array.isArray(selectedIds) || selectedIds.length === 0 || selectedIds.length > preview.additions.length) bad('invalid-selection');
  const byId = new Map(preview.additions.map(entry => [entry.id, entry]));
  const selected = new Set(selectedIds);
  if (selected.size !== selectedIds.length || selectedIds.some(id => !byId.has(id))) bad('invalid-selection');
  const { outline } = outlineFromBytes(baseBytes);
  for (const { id, label } of preview.additions) {
    if (selected.has(id)) outline.items.push({ id, label });
  }
  const candidate = encode(outline);
  outlineFromBytes(candidate);
  return candidate;
}
