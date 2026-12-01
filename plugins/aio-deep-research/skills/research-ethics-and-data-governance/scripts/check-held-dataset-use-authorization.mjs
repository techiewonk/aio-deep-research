import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const fixture = new URL('../assets/held-dataset-use-authorization.md', import.meta.url);
const fixtureSha256 = 'a6dbf1b13637921aca6b69a628cae8bc7aefe108859dac51ce8d4fa1b3a99f48';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pinFields = ['datasetId', 'revision', 'sha256', 'ownerId', 'scopeId'];

export function matchesDatasetPin(expected, declared) {
  return pinFields.every(key => typeof expected?.[key] === 'string' &&
    expected[key].length > 0 && expected[key] === declared?.[key]);
}

// Only the original bundled toy fixture is supported; no caller-supplied digests.
export function checkHeldDatasetUse(markdown, snapshot = 'held') {
  if (!Buffer.isBuffer(markdown) || markdown.length > 8192) throw new Error('Expected a fixture of at most 8 KiB');
  const start = '\n```json\n';
  const marker = markdown.indexOf(start);
  const from = marker + start.length;
  const end = markdown.indexOf('\n```\n', from);
  if (marker < 0 || end < 0 || markdown.indexOf(start, from) !== -1) throw new Error('Expected one JSON fixture block');
  const bytes = markdown.subarray(from, end + 1);
  const manifestSha256 = sha256(bytes);
  if (manifestSha256 !== fixtureSha256) throw new Error('Fixture SHA-256 mismatch');

  const { datasets, decisions, snapshots, runs } = JSON.parse(bytes.toString('utf8'));
  if (!Object.hasOwn(snapshots, snapshot)) throw new Error('Expected snapshot held, cleared, or revoked');
  const verifiedDatasets = datasets.map(({ csv, ...dataset }) => {
    if (sha256(csv) !== dataset.sha256) throw new Error('Toy dataset SHA-256 mismatch');
    return dataset;
  });
  const datasetById = new Map(verifiedDatasets.map(dataset => [dataset.datasetId, dataset]));
  const selected = new Set(snapshots[snapshot]);
  const receiptRuns = runs.map(({ runId, scopeId, datasets: required, claims }) => {
    const blockers = required.flatMap(datasetId => {
      const dataset = datasetById.get(datasetId);
      if (!dataset) throw new Error('Unknown toy dataset in run');
      const expected = { ...dataset, scopeId };
      const matches = decisions.filter(record => selected.has(record.decisionId) && matchesDatasetPin(expected, record));
      const record = matches.length === 1 ? matches[0] : undefined;
      if (record?.license === 'permitted') return [];
      return [{ ...expected, decisionId: record?.decisionId ?? null,
        reason: record ? `license-${record.license}` : 'no-unique-exact-disposition' }];
    });
    const status = blockers.length ? 'blocked' : 'declared-scope-match';
    return { runId, scopeId, status, blockers, claims: claims.map(claimId => ({ claimId, status })) };
  });
  const status = receiptRuns.some(run => run.status === 'blocked') ? 'blocked' : 'declared-scope-match';
  return { snapshot, manifestSha256, verifiedDatasets, status, runs: receiptRuns };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [snapshot, ...extra] = process.argv.slice(2);
    if (extra.length) throw new Error('Expected at most one snapshot argument');
    const receipt = checkHeldDatasetUse(readFileSync(fixture), snapshot);
    console.log(JSON.stringify(receipt, null, 2));
    process.exitCode = receipt.status === 'blocked' ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
