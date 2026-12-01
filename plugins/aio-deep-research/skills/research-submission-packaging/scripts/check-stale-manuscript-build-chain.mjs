import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const checks = ['outline', 'packaging', 'claim', 'citation'];
const requireThat = (test, message) => { if (!test) throw new Error(message); };

function read(path) {
  requireThat(lstatSync(path).isFile(), 'Expected a regular chain file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    const { size } = stat;
    requireThat(stat.isFile() && size > 0 && size <= 65_536, 'Invalid chain file type or size.');
    const bytes = Buffer.alloc(size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    requireThat(offset === size, 'Chain file size changed during read.');
    return bytes.subarray(0, offset);
  } finally { closeSync(fd); }
}

function decode(bytes, kind) {
  const text = utf8.decode(bytes);
  const record = JSON.parse(text);
  requireThat(record?.schemaVersion === 1 && record.kind === kind && text === `${JSON.stringify(record, null, 2)}\n`,
    `Invalid ${kind}: expected generated JSON without duplicate keys.`);
  return record;
}

function check(script, args, input) {
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  delete env.NODE_PATH;
  const run = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    input, env, encoding: 'utf8', shell: false, timeout: 10_000, maxBuffer: 1024 * 1024,
  });
  if (run.error) throw run.error;
  requireThat((run.status === 0 || run.status === 1) && run.stdout, `${script} rejected the supplied evidence.`);
  return { status: run.status, receipt: JSON.parse(run.stdout) };
}

function verify(args) {
  const [root, pin] = args;
  requireThat(args.length === 2 && digest(pin), 'Usage: check-stale-manuscript-build-chain.mjs CANDIDATE_DIR RETAINED_CHAIN_SHA256');
  requireThat(lstatSync(root).isDirectory(), 'Candidate directory must be a real directory.');
  const path = name => join(realRoot, name);
  const realRoot = realpathSync(root);
  const inputDir = path('inputs');
  requireThat(lstatSync(inputDir).isDirectory(), 'Input directory must be a real directory.');
  function pinned(name, expected) {
    requireThat(digest(expected), `${name}: missing or invalid digest pin.`);
    const bytes = read(path(name));
    requireThat(sha(bytes) === expected, `${name}: digest mismatch.`);
    return bytes;
  }

  const chain = decode(pinned('chain.json', pin), 'stale-manuscript-build-chain');
  const candidate = decode(pinned('candidate.json', chain.candidateSha256), 'manuscript-chain-candidate');
  const manifest = decode(pinned('manifest.json', candidate.manifestSha256), 'manuscript-build-inputs');
  pinned('requirements.json', candidate.requirementsSha256);
  pinned('checklist.json', chain.checklistSha256);
  pinned('recorded.log', chain.logSha256);
  pinned('build-review.json', chain.reviewSha256);
  requireThat(Array.isArray(manifest.files) && manifest.files.length <= 64, 'Invalid build input manifest.');
  const branches = [
    ['literature', 'bibliography', 'references.tex', candidate.literatureSha256],
    ['figures', 'asset', 'figure.tex', candidate.figuresSha256],
  ].map(([id, role, name, branchPin]) => {
    const branch = decode(pinned(`${id}.json`, branchPin), 'manuscript-chain-branch');
    requireThat(branch.id === id && branch.name === name && digest(branch.sourceSha256) &&
      manifest.files.some(row => row?.role === role && row.name === name && row.sha256 === branch.sourceSha256),
    `${id}: branch does not match the candidate build inputs.`);
    return { id, name, sourceSha256: branch.sourceSha256 };
  });

  const worklistBytes = pinned('worklist.json', chain.worklistSha256);
  const worklist = decode(worklistBytes, 'submission-review-worklist');
  requireThat(worklist.candidateSha256 === chain.candidateSha256 && worklist.checklistSha256 === chain.checklistSha256 &&
    Array.isArray(worklist.required) && worklist.required.length === checks.length && checks.every(id => worklist.required.includes(id)),
  'Worklist must bind the exact candidate, checklist, and four required checks.');
  const review = check('check-submission-receipts.mjs', [], worklistBytes);
  const build = check('check-manuscript-build.mjs', [inputDir, path('manifest.json'), path('requirements.json'),
    path('recorded.log'), path('manuscript.pdf'), path('build-review.json'), chain.reviewSha256]);
  requireThat(review.receipt.inputSha256 === chain.worklistSha256 &&
    build.receipt.manifestSha256 === candidate.manifestSha256 && build.receipt.requirementsSha256 === candidate.requirementsSha256 &&
    build.receipt.logSha256 === chain.logSha256 && build.receipt.reviewSha256 === chain.reviewSha256,
  'Child checker receipt bindings did not match the retained chain.');

  // If a branch file drifts without a new candidate, its retained pass does not survive.
  const reviewChecks = review.receipt.checks.map(row => {
    const dependencies = { outline: branches, packaging: branches, claim: branches.slice(0, 1), citation: branches.slice(0, 1) };
    const changedInputs = dependencies[row.id].filter(({ name }) => build.receipt.blockers.some(blocker =>
      blocker.name === name && ['changed-input', 'missing-input', 'unreadable-input'].includes(blocker.code))).map(({ name }) => name);
    const reopen = changedInputs.length > 0 || row.status !== 'recorded-pass';
    return { ...row, status: changedInputs.length ? 'stale' : row.status, reopen, changedInputs };
  });
  return { schemaVersion: 1, kind: 'checked-manuscript-build-chain',
    status: review.status !== 0 || build.status !== 0 ? 'blocked' : 'recorded-chain-checks-current',
    chainSha256: pin, candidateSha256: chain.candidateSha256, checklistSha256: chain.checklistSha256,
    branches, reviewChecks, build: build.receipt,
    limits: 'Read-only verification of local records. Does not compile, approve, promote a manifest, or submit.' };
}

try {
  const result = verify(process.argv.slice(2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.status === 'blocked' ? 1 : 0;
} catch (error) {
  console.error(`Invalid manuscript build chain: ${error.message}`);
  process.exitCode = 2;
}
