import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, parse, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';

const OPT_IN = 'AIO_NATIVE_RESTORE_OBSERVATION';
const SCRATCH = 'AIO_NATIVE_RESTORE_SCRATCH';
const checkpointScript = fileURLToPath(new URL('../../../memory/checkpoint.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const local = path => isAbsolute(path) && !/^[\\/]{2}/.test(path) &&
  (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path));
const maxArtifactBytes = 4096;
const maxDataAgeMs = 300_000;
const normalRecoveryLimitMs = 15_000;
const expected = new Map([
  ['notes.txt', Buffer.from('Synthetic checkpoint notes.\n')],
  ['results.json', Buffer.from('{"syntheticCount":2}\n')],
]);
const extra = ['unlisted.txt', Buffer.from('Synthetic extra, not approved for restore.\n')];
const trials = [
  ['complete', 1_000, ['notes.txt', 'results.json'], false, normalRecoveryLimitMs],
  ['missing-and-extra', 1_000, ['notes.txt'], true, normalRecoveryLimitMs],
  ['extra-only', 1_000, ['notes.txt', 'results.json'], true, normalRecoveryLimitMs],
  ['older', 86_400_000, ['notes.txt', 'results.json'], false, normalRecoveryLimitMs],
  ['recovery-limit', 1_000, ['notes.txt', 'results.json'], false, 0],
];

function need(condition, message) {
  if (!condition) throw new Error(message);
}

function readBounded(path) {
  const stat = lstatSync(path);
  need(stat.isFile() && stat.size <= maxArtifactBytes, 'Expected a bounded generated regular file.');
  const bytes = readFileSync(path);
  need(bytes.length === stat.size, 'Generated file changed during read.');
  return bytes;
}

function writeNew(path, bytes) {
  writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
}

function observeTrial(root, node, [name, ageOffset, archivedNames, includeExtra, maxRecoveryMs]) {
  const caseRoot = join(root, name);
  const source = join(caseRoot, 'source');
  const restored = join(caseRoot, 'restored');
  const checkpointPath = join(caseRoot, 'checkpoint.json');
  const worklistPath = join(caseRoot, 'worklist.json');
  const archivePath = join(caseRoot, 'snapshot.json.gz');
  mkdirSync(caseRoot, { mode: 0o700 });
  mkdirSync(source, { mode: 0o700 });
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(SystemRoot|WINDIR)$/i.test(key))),
    TEMP: caseRoot, TMP: caseRoot, TMPDIR: caseRoot,
  };
  function checkpoint(cwd, args) {
    const result = spawnSync(node, [checkpointScript, ...args], {
      cwd, env, shell: false, windowsHide: true, encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'], timeout: 5_000, maxBuffer: 16_384,
    });
    if (result.error) throw result.error;
    need(result.signal === null && [0, 1].includes(result.status) && result.stderr === '',
      `Checkpoint checker failed to return a receipt: ${result.stderr}`);
    return { exitCode: result.status, bytes: result.stdout, receipt: JSON.parse(result.stdout) };
  }

  // Freeze the required manifest from the complete source, independently of the archive member list.
  for (const [member, bytes] of expected) writeNew(join(source, member), bytes);
  const recorded = checkpoint(source, ['record', source, ...expected.keys()]);
  const required = new Map([...expected].map(([member, bytes]) => [member, sha(bytes)]));
  need(recorded.exitCode === 0 && JSON.stringify(recorded.receipt.files) === JSON.stringify(
    [...required].map(([name, sha256]) => ({ name, sha256 }))), 'Unexpected required checkpoint manifest.');
  writeNew(checkpointPath, recorded.bytes);
  const checkpointSha256 = sha(recorded.bytes);
  writeNew(worklistPath, JSON.stringify({ schemaVersion: 1, kind: 'research-resume-worklist', checkpointSha256,
    tasks: [{ id: 'synthetic-resume', phase: 'R01', owner: 'fixture-owner', deliverable: 'fixture-review',
      state: 'pending', dependencies: recorded.receipt.files }] }));

  const staged = archivedNames.map(member => [member, readBounded(join(source, member))]);
  if (includeExtra) staged.push(extra);
  // Fixed relative fixture ages; only elapsed recovery time and age at the gate are observations.
  const capturedAtMs = Date.now() - ageOffset;
  const archive = gzipSync(JSON.stringify({ kind: 'synthetic-restore-v1', capturedAtMs,
    members: staged.map(([member, bytes]) => ({ member, hex: bytes.toString('hex') })) }));
  const archiveSha256 = sha(archive); // Pin the first-party bytes before staging the archive file.
  writeNew(archivePath, archive);

  const start = performance.now();
  mkdirSync(restored, { mode: 0o700 });
  const initialMembers = readdirSync(restored);
  need(initialMembers.length === 0, 'Restore destination must start empty.');
  const saved = readBounded(archivePath);
  need(sha(saved) === archiveSha256 && sha(readBounded(checkpointPath)) === checkpointSha256,
    'Generated archive or checkpoint no longer matches the fixture pin.');
  const snapshot = JSON.parse(gunzipSync(saved, { maxOutputLength: maxArtifactBytes }).toString('utf8'));
  need(snapshot.kind === 'synthetic-restore-v1' && snapshot.capturedAtMs === capturedAtMs &&
    Array.isArray(snapshot.members) && snapshot.members.length <= expected.size + 1, 'Unexpected synthetic archive metadata.');
  const knownFixtureBytes = new Map([...expected, extra]);
  const inventory = new Map();
  for (const { member, hex } of snapshot.members) {
    const known = knownFixtureBytes.get(member);
    need(known && !inventory.has(member) && hex === known.toString('hex'), 'Unexpected member name or bytes.');
    inventory.set(member, Buffer.from(hex, 'hex'));
  }
  const missing = [...required.keys()].filter(member => !inventory.has(member));
  const unauthorizedExtra = [...inventory.keys()].filter(member => !required.has(member));
  for (const [member, bytes] of inventory) {
    if (!required.has(member)) continue;
    need(sha(bytes) === required.get(member), 'Archived member does not match the required digest.');
    writeNew(join(restored, member), bytes);
  }
  const restoredDigests = Object.fromEntries(readdirSync(restored).sort().map(member => {
    need(required.has(member) && inventory.has(member), 'Unexpected materialized file.');
    return [member, sha(readBounded(join(restored, member)))];
  }));
  const checked = checkpoint(restored, ['check', restored, checkpointPath]);
  const digestsPassed = checked.exitCode === 0 && checked.receipt.status === 'unchanged';
  function observation() {
    const recoveryMs = Math.ceil(performance.now() - start);
    const observedAtMs = Date.now();
    const dataAgeMs = observedAtMs - snapshot.capturedAtMs;
    const failed = [
      ...(missing.length ? ['missing-required'] : []),
      ...(unauthorizedExtra.length ? ['unauthorized-extra'] : []),
      ...(!digestsPassed ? ['checkpoint-integrity'] : []),
      ...(dataAgeMs < 0 || dataAgeMs > maxDataAgeMs ? ['data-age'] : []),
      ...(recoveryMs > maxRecoveryMs ? ['recovery-time'] : []),
    ];
    return { recoveryMs, observedAtMs, dataAgeMs, failed };
  }
  let handoff = null;
  let measured = observation();
  if (measured.failed.length === 0) {
    handoff = checkpoint(restored, ['resume', restored, checkpointPath, worklistPath]);
    // Count the time to obtain the handoff receipt for a candidate that passed the initial checks.
    measured = observation();
    if (handoff.exitCode !== 0 || handoff.receipt.status !== 'resume-worklist-checked' || !handoff.receipt.next) {
      measured.failed.push('checkpoint-handoff');
    }
  }
  const next = measured.failed.length ? null : handoff.receipt.next;
  return { name, initialMembers, archiveSha256, checkpointSha256, archiveMembers: [...inventory.keys()],
    capturedAtMs, maxDataAgeMs, maxRecoveryMs, ...measured, missing, unauthorizedExtra, restoredDigests,
    checkpoint: checked.receipt, checkpointExitCode: checked.exitCode, digestsPassed, handoffChecked: handoff !== null,
    status: next ? 'eligible-for-review' : 'blocked', next };
}

export function observeSyntheticRestores() {
  need(process.env[OPT_IN] === '1', `Set ${OPT_IN}=1 to approve this fixed synthetic drill only.`);
  const supplied = process.env[SCRATCH] ?? '';
  need(local(supplied), `${SCRATCH} must select an existing trusted absolute local scratch directory.`);
  const scratch = realpathSync(supplied);
  need(local(scratch) && scratch !== parse(scratch).root && lstatSync(scratch).isDirectory(), 'Invalid scratch directory.');
  need(local(process.execPath), 'Expected an explicitly selected local Node executable.');
  const node = realpathSync(process.execPath);
  need(local(node) && lstatSync(node).isFile(), 'Invalid Node executable.');
  const root = mkdtempSync(join(scratch, 'observed-restore-'));
  try {
    return trials.map(trial => observeTrial(root, node, trial));
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  need(process.argv.length === 2, 'This drill accepts no positional arguments or user archives.');
  console.log(JSON.stringify(observeSyntheticRestores(), null, 2));
}
