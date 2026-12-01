import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const evidence = new URL('../assets/bilingual-bibliography-preview.md', import.meta.url);
const evidenceSha256 = '3c42e0d42add15331e9d535e44b03a0d8fac9da3c2fb9450704caaace999b488';
const maxBytes = 16 * 1024;

function readEvidence() {
  if (!lstatSync(evidence).isFile()) throw new Error('Expected the regular local preview fixture.');
  const fd = openSync(evidence, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    if (!fstatSync(fd).isFile()) throw new Error('Expected the regular local preview fixture.');
    const bytes = Buffer.alloc(maxBytes + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    return bytes.subarray(0, size);
  } finally {
    closeSync(fd);
  }
}

export function previewPinnedFixture(bytes) {
  if (bytes.length > maxBytes) throw new Error('Preview fixture exceeds 16 KiB.');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (sha256 !== evidenceSha256) throw new Error('Preview fixture SHA-256 does not match its pin.');

  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const blocks = [...text.matchAll(/^```json\n([\s\S]*?)\n```$/gm)];
  if (blocks.length !== 1) throw new Error('Expected one JSON fixture block.');
  const { schemaVersion, kind, records, proposedOverwrite } = JSON.parse(blocks[0][1]);
  if (schemaVersion !== 1 || kind !== 'synthetic-cnki-style-bilingual-import' || records.length !== 3) {
    throw new Error('Expected the version 1 three-record synthetic fixture.');
  }

  // Use exact fixture IDs for lookup; neither display form is an identity key.
  const byId = new Map(records.map(row => [row.recordId, row]));
  const target = byId.get(proposedOverwrite.targetRecordId);
  const incoming = byId.get(proposedOverwrite.incomingRecordId);
  if (byId.size !== records.length || !target?.identity || !incoming?.identity) {
    throw new Error('Expected unique record IDs and two known proposal endpoints.');
  }
  const conflicting = target.identity !== incoming.identity;

  const byTransliteration = new Map();
  for (const { recordId, identity, authors } of records) {
    for (const { original, transliteration } of authors) {
      const occurrences = byTransliteration.get(transliteration) ?? [];
      occurrences.push({ recordId, identity, original });
      byTransliteration.set(transliteration, occurrences);
    }
  }
  const transliterationCollisions = [...byTransliteration]
    .filter(([, occurrences]) => new Set(occurrences.map(row => row.original)).size > 1 &&
      new Set(occurrences.map(row => row.identity)).size > 1)
    .map(([transliteration, occurrences]) => ({ transliteration, occurrences }));

  return {
    schemaVersion,
    fixtureKind: kind,
    evidenceSha256: sha256,
    reviewedRecords: records,
    transliterationCollisions,
    overwritePreview: {
      targetRecordId: target.recordId,
      targetIdentity: target.identity,
      incomingRecordId: incoming.recordId,
      incomingIdentity: incoming.identity,
      status: conflicting ? 'blocked' : 'review-required',
      reason: conflicting ? 'exact-identity-conflict' : 'preview-only',
      applied: false,
    },
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw new Error('Usage: check-bilingual-bibliography-preview.mjs (no arguments)');
    console.log(JSON.stringify(previewPinnedFixture(readEvidence()), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
