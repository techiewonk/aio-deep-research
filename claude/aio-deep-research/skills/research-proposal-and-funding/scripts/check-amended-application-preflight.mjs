import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';

const maxAssetBytes = 8 * 1024;
const fence = '```jsonl amended-application-preflight';
const pins = {
  originalCall: 'fcc4d7b7877a79065a7e4861bbddcc56cab936571b0891f097575e511e2ac1d9',
  amendedCall: 'e3fa4c792bd159c7fc5fff8ba5d219171989235d2a7cc0e299513aa9913335d2',
  draft: '5bff417b3ca56a861376d1411990b3a805138aab83acc1b011b783a5c8d8341f',
  previousCheck: '9d8013e55efe7d363f50a3f7fcbe5e9d9bbecfd6e2a5e7130fddb79a1ed0fe47',
};

function pinnedRecords(asset) {
  if (!Buffer.isBuffer(asset) || asset.length > maxAssetBytes) {
    throw new Error('Expected a UTF-8 packet asset of at most 8 KiB');
  }
  const lines = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(asset).split(/\r?\n/);
  const start = lines.indexOf(fence);
  if (start < 0 || lines.lastIndexOf(fence) !== start) throw new Error('Expected one packet block');
  const end = lines.indexOf('```', start + 1);
  const entries = Object.entries(pins);
  if (end !== start + entries.length + 1) throw new Error('Expected four packet records');
  const records = entries.map(([label, expected], index) => {
    const record = lines[start + index + 1];
    if (createHash('sha256').update(record, 'utf8').digest('hex') !== expected) {
      throw new Error(`SHA-256 pin mismatch: ${label}`);
    }
    return record;
  });
  return records.map(record => JSON.parse(record));
}

const identity = ({ id, revision }, sha256) => ({ id, revision, sha256 });

// This exercise reviews one known fictional packet, not arbitrary funding calls.
export function reviewAmendedApplication(asset) {
  const [original, amended, draft, previous] = pinnedRecords(asset);
  if (amended.id !== original.id || amended.amendsSha256 !== pins.originalCall ||
      previous.callSha256 !== pins.originalCall || previous.draftSha256 !== pins.draft ||
      draft.status !== 'unsent') {
    throw new Error('Packet does not link the amendment and historical check to the original snapshots');
  }

  const changes = [];
  if (original.pageCap.pages !== amended.pageCap.pages) {
    const excessPages = Math.max(0, draft.narrativePages - amended.pageCap.pages);
    changes.push({
      code: 'page-cap-changed',
      before: original.pageCap,
      after: amended.pageCap,
      observed: { narrativePages: draft.narrativePages, excessPages },
      blocksDraft: excessPages > 0,
    });
  }
  if (original.declaration === null && amended.declaration !== null) {
    changes.push({
      code: 'declaration-added',
      before: original.declaration,
      after: amended.declaration,
      observed: { declaration: draft.declaration },
      blocksDraft: draft.declaration === null,
    });
  }

  return {
    status: 'blocked',
    originalCall: identity(original, pins.originalCall),
    amendedCall: identity(amended, pins.amendedCall),
    previousCheck: {
      ...identity(previous, pins.previousCheck),
      recordedResult: previous.result,
      status: 'stale',
      reason: 'call-pin-superseded',
      callSha256: previous.callSha256,
      draftSha256: previous.draftSha256,
    },
    draft: { ...identity(draft, pins.draft), status: draft.status },
    changes,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 2) throw new Error('This checker uses only its bundled packet');
    const asset = new URL('../assets/amended-application-preflight.md', import.meta.url);
    const chunks = [];
    // The inclusive range reads at most one byte beyond the size limit to detect overflow.
    for await (const chunk of createReadStream(asset, { end: maxAssetBytes })) chunks.push(chunk);
    console.log(JSON.stringify(reviewAmendedApplication(Buffer.concat(chunks)), null, 2));
    process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
