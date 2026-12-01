import { createHash } from 'node:crypto';

const limit = 64;
const itemId = /^[A-Z0-9]{8}$/;
const attachmentName = '[a-z][a-z0-9-]{0,31}\\.txt';
const incomingPath = new RegExp(`^incoming/${attachmentName}$`);
const archivePath = new RegExp(`^archive/${attachmentName}$`);
const notePath = /^notes\/[A-Z0-9]{8}\.md$/;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const safeString = (pattern, value) => typeof value === 'string' && !/[\r\n]/.test(value) && pattern.test(value);
const decoder = new TextDecoder('utf-8', { fatal: true });

// Pure preview over a held synthetic snapshot. Paths are labels, never opened.
export function previewLibrary(items, snapshot) {
  if (!Array.isArray(items) || items.length > limit || !(snapshot instanceof Map) || snapshot.size > limit * 3) {
    throw new Error('Expected a bounded item list and file snapshot.');
  }
  for (const [path, bytes] of snapshot) {
    if (![notePath, incomingPath, archivePath].some(pattern => safeString(pattern, path)) ||
        !(bytes instanceof Uint8Array) || bytes.length > 16384) {
      throw new Error('Unsupported path or bytes in file snapshot.');
    }
  }

  const unique = new Map();
  const owners = new Map();
  const findings = [];
  for (const { id, sourceLink, path, destination } of items) {
    if (!safeString(itemId, id) || sourceLink !== `zotero://select/library/items/${id}` ||
        !safeString(archivePath, destination) || !(path === destination ||
          (safeString(incomingPath, path) && path.slice('incoming/'.length) === destination.slice('archive/'.length)))) {
      throw new Error('Unsupported item ID, source link, or attachment path.');
    }
    const prior = unique.get(id);
    if (prior) {
      if (prior.path !== path || prior.destination !== destination) throw new Error('Conflicting duplicate item ID.');
      if (!prior.repeated) findings.push({ code: 'duplicate-item-id', id });
      prior.repeated = true;
      continue;
    }
    for (const label of new Set([path, destination])) {
      if (owners.has(label)) throw new Error('Attachment label assigned to multiple items.');
      owners.set(label, id);
    }
    unique.set(id, { sourceLink, path, destination, repeated: false });
  }

  const operations = [];
  const undo = [];
  for (const [id, { sourceLink, path, destination }] of unique) {
    const existing = snapshot.has(`notes/${id}.md`);
    const bytes = snapshot.get(path);
    if (!bytes) {
      findings.push({ code: 'unresolved-attachment', id, path });
      continue;
    }
    if (path !== destination && snapshot.has(destination)) {
      findings.push({ code: 'occupied-destination', id, path: destination });
      continue;
    }
    if (path === destination && existing) continue;

    let excerpt;
    try {
      excerpt = decoder.decode(bytes).trim();
      if (!excerpt) throw new Error('Empty extraction.');
    } catch {
      findings.push({ code: 'extraction-failed', id, path });
    }

    // Relocation copies exact bytes; extraction failure only blocks note generation.
    if (path !== destination) {
      const hash = sha256(bytes);
      operations.push({ kind: 'move-attachment', id, from: path, to: destination, sha256: hash });
      undo.unshift({ kind: 'move-attachment', id, from: destination, to: path, sha256: hash });
    }
    if (!existing && excerpt) {
      const note = `notes/${id}.md`;
      const body = `# ${id}\n\nSource: ${sourceLink}\n\n${excerpt}\n`;
      operations.push({ kind: 'create-note', id, path: note, body });
      undo.unshift({ kind: 'remove-created-note', id, path: note, sha256: sha256(body) });
    }
  }
  return { schemaVersion: 1, mode: 'dry-run', operations, undo, findings };
}
