import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 8 * 1024;
const FIXTURE_SHA256 = '5970c64c81a38c57fd9c431db04d6163fab320b2a6c101cac0cece646313bb5a';

export function checkRepositoryMiningUnits(bytes) {
  if (bytes.byteLength > MAX_BYTES) throw new Error('Fixture exceeds 8 KiB');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes).replace(/\r\n/g, '\n');
  const sha256 = createHash('sha256').update(text).digest('hex');
  // Only the reviewed toy fixture is accepted; this is not a general history parser.
  if (sha256 !== FIXTURE_SHA256) throw new Error('Replay fixture digest mismatch');
  const [, block] = /^```json repository-mining-units-v1\n([\s\S]*?)\n```$/m.exec(text);
  const { window, repositories, observations } = JSON.parse(block);
  const eligible = repositories.filter(repo => repo.forkOf === null);
  const retained = new Map();
  const excludedRows = [];
  for (const { id, forkOf, ref, tip } of repositories) {
    for (const observation of observations.filter(row => row.repo === id)) {
      const { row, at, commit } = observation;
      // The pinned timestamps all use the same fixed-width UTC representation.
      const reason = forkOf !== null ? 'fork'
        : observation.ref !== ref ? 'ref-mismatch'
        : observation.tip !== tip ? 'tip-mismatch'
        : at < window.startInclusive || at >= window.endExclusive ? 'outside-window'
        : retained.has(commit) ? 'duplicate-commit' : null;
      if (reason) {
        excludedRows.push({ row, reason, ...(reason === 'duplicate-commit' && { duplicateOf: retained.get(commit).row }) });
      } else {
        retained.set(commit, { commit, repo: id, row });
      }
    }
  }
  return {
    fixtureSha256: sha256,
    window,
    repositoryCount: { unit: 'repository', candidates: repositories.length, eligible: eligible.length },
    eligibleRefs: eligible.map(({ id, ref, tip }) => ({ repo: id, ref, tip })),
    excludedRepositories: repositories.filter(repo => repo.forkOf !== null).map(({ id, forkOf }) => ({ repo: id, forkOf })),
    commitCount: { unit: 'unique commit ID', value: retained.size },
    retainedCommits: [...retained.values()],
    excludedRows,
    interpretation: 'descriptive history only; not a measure of productivity or evidence of a causal effect',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 2) throw new Error('Pass the bundled replay fixture on stdin, with no arguments');
    const chunks = [];
    let size = 0;
    for await (const chunk of process.stdin) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('Fixture exceeds 8 KiB');
      chunks.push(chunk);
    }
    console.log(JSON.stringify(checkRepositoryMiningUnits(Buffer.concat(chunks, size)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
