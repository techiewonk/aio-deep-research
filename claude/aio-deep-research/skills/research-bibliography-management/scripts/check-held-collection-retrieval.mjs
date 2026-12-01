import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function main(args) {
  if (args.length !== 4) {
    throw new Error('Usage: check-held-collection-retrieval.mjs SELECTED SELECTED_SHA256 EXPORT EXPORT_SHA256');
  }
  // Reuse the local key checker's exact-byte validation and item-level findings.
  const checker = fileURLToPath(new URL('./check-held-collection-keys.mjs', import.meta.url));
  const check = spawnSync(process.execPath, [checker, ...args], {
    encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024,
  });
  if (check.error || ![0, 1, 2].includes(check.status)) {
    throw new Error('Could not replay the local held collection key checker.');
  }
  if (check.status === 2) throw new Error(check.stderr.trim() || 'The held collection key checker rejected the snapshots.');

  const crosswalk = JSON.parse(check.stdout);
  const counts = { requested: crosswalk.works.length, retrieved: crosswalk.matched.length, failed: 0, omitted: 0 };
  const pending = [];
  for (const { code, itemKey } of crosswalk.findings) {
    if (code === 'stale-export-key') counts.retrieved++;
    else if (code === 'failed-item' || code === 'omitted-item') {
      const reason = code === 'failed-item' ? 'failed' : 'omitted';
      counts[reason]++;
      pending.push({ itemKey, reason });
    }
  }
  const status = pending.length && counts.retrieved > 0 ? 'partial' : check.status === 1 ? 'blocked' : 'recorded';
  console.log(JSON.stringify({ ...crosswalk, status, counts, pending }, null, 2));
  return check.status;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
