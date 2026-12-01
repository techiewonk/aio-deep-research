import { createHash } from 'node:crypto';
import { closeSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const asset = new URL('../assets/local-recovery-waiver-evidence.md', import.meta.url);
const maxBytes = 4096;
const fixtureSha256 = 'bb42eb15336e2fe924f72f2da50ce7347a2176c6691591320452b5da0b8bb4eb';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function readBundledAsset() {
  const descriptor = openSync(asset, 'r');
  try {
    const bytes = Buffer.alloc(maxBytes + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(descriptor, bytes, size, bytes.length - size, null);
      if (count === 0) break;
      size += count;
    }
    return bytes.subarray(0, size);
  } finally {
    closeSync(descriptor);
  }
}

export function checkLocalRecoveryWaiverEvidence(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > maxBytes) throw new Error('Evidence must be at most 4096 bytes.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const blocks = [...text.matchAll(/^```json\n([\s\S]*?\n)```$/gm)];
  if (blocks.length !== 1 || hash(blocks[0][1]) !== fixtureSha256) throw new Error('Pinned JSON block did not match.');
  const { candidate, prior, recoveryStep, waiver, migration, correctiveVersion, retrospective } = JSON.parse(blocks[0][1]);
  for (const artifact of [candidate, prior]) {
    if (hash(artifact.artifact) !== artifact.sha256) throw new Error('Pinned toy artifact did not match.');
  }

  if (recoveryStep.owner !== null || waiver.stepId !== recoveryStep.id || waiver.status !== 'proposed' || waiver.approver !== null ||
      migration.reversible !== false || migration.applied !== false || correctiveVersion.status !== 'proposed' || retrospective.status !== 'not-run') {
    throw new Error('Unexpected state in the held toy scenario.');
  }

  return {
    kind: 'synthetic-recovery-waiver-evidence',
    fixtureSha256,
    candidate: { version: candidate.version, sha256: candidate.sha256 },
    readiness: 'held',
    blockers: ['unowned-recovery-step', 'proposed-waiver-without-approver'],
    recoveryStep,
    waiver: { ...waiver, clearsRecoveryStep: false },
    retrospective,
    recovery: {
      priorArtifact: { version: prior.version, sha256: prior.sha256, status: 'selectable-before-migration-only', restored: false },
      migration: { ...migration, status: 'blocked' },
      correctiveVersion: { ...correctiveVersion, condition: 'prior-artifact-unusable-after-irreversible-change', executed: false },
    },
    realOperationsPerformed: false,
    releaseAuthorization: 'none',
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (process.argv.length !== 2) throw new Error('This check takes no arguments.');
    console.log(JSON.stringify(checkLocalRecoveryWaiverEvidence(readBundledAsset()), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
