import { createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';

const idPattern = /^[A-Za-z0-9_-]{1,64}(?![\s\S])/u;
const pinPattern = /^[a-f0-9]{64}(?![\s\S])/u;
const limit = 16 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function inspect({ id, kind, sha256 }, raw) {
  const base = { id, kind, sha256, grounded: false };
  if (!(raw instanceof Uint8Array)) return { ...base, disposition: 'unknown', reason: 'unreadable' };
  if (raw.byteLength > limit) return { ...base, disposition: 'unsupported', reason: 'byte-limit' };
  const bytes = Buffer.from(raw);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    return { ...base, disposition: 'blocked', reason: 'pin-mismatch' };
  }
  let text;
  try {
    text = decoder.decode(bytes);
  } catch {
    return { ...base, disposition: 'unsupported', reason: 'invalid-utf8' };
  }
  if (text.startsWith('%PDF-') || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f﻿]/u.test(text)) {
    return { ...base, disposition: 'unsupported', reason: 'not-plain-text' };
  }
  const lines = text.split(/\r\n|\r|\n/u);
  const first = lines.findIndex(line => line.trim() !== '');
  if (first < 0) return { ...base, disposition: 'unsupported', reason: 'no-content' };
  const locator = line => `${id}@${sha256}#L${line}`;
  if (kind === 'note') {
    return { ...base, disposition: 'supported', grounded: true, locator: locator(first + 1) };
  }
  // Session exports use an inert line format; no command or tool payload is interpreted.
  const turns = [];
  for (let index = 0; index < lines.length; index++) {
    if (index === lines.length - 1 && lines[index] === '') continue;
    const match = /^(user|assistant|tool-report): (\S.*)$/u.exec(lines[index]);
    if (!match || turns.length === 64) {
      return { ...base, disposition: 'unsupported', reason: 'invalid-session-format' };
    }
    turns.push({ locator: locator(index + 1), role: match[1], text: match[2],
      status: match[1] === 'tool-report' ? 'reported-unverified' : 'attributed-only' });
  }
  return { ...base, disposition: 'supported', grounded: true, locator: turns[0].locator, turns };
}

// Only manifest IDs are handed to the caller's local, read-only byte lookup.
// This module cannot enforce what the supplied lookup does internally.
export async function inspectSelectedInputs(manifest, readLocal) {
  if (!Array.isArray(manifest) || manifest.length < 1 || manifest.length > 32 || typeof readLocal !== 'function') {
    throw new TypeError('Expected 1–32 selected entries and a local byte lookup');
  }
  const seen = new Set();
  const entries = [];
  for (const row of manifest) {
    if (!row || typeof row.id !== 'string' || !idPattern.test(row.id) || seen.has(row.id) ||
        !['local', 'remote'].includes(row.access) || !['note', 'session'].includes(row.kind) ||
        (row.access === 'local' && (typeof row.sha256 !== 'string' || !pinPattern.test(row.sha256)))) {
      throw new TypeError('Invalid selected entry');
    }
    const { id, access, kind, sha256 } = row;
    seen.add(id);
    entries.push({ id, access, kind, sha256 });
  }
  const results = [];
  for (const entry of entries) {
    if (entry.access === 'remote') {
      results.push({ id: entry.id, kind: entry.kind, disposition: 'blocked', reason: 'remote-out-of-scope', grounded: false });
      continue;
    }
    let raw;
    try {
      raw = await readLocal(entry.id);
    } catch {
      // Keep the selected ID, not a raw exception that may disclose unapproved paths.
      raw = null;
    }
    results.push(inspect(entry, raw));
  }
  return results;
}
