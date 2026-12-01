import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = 'techiewonk/aio-deep-research';
const registry = 'https://registry.npmjs.org';
const api = `https://api.github.com/repos/${repo}`;
const assetsOrigin = 'https://github.com/techiewonk/aio-deep-research/releases/download';
const hash = (bytes, algorithm, format = 'hex') => createHash(algorithm).update(bytes).digest(format);

const tagPattern = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-beta\.(0|[1-9]\d*))?$/u;

export function validateCandidate(candidate) {
  assert.match(`v${candidate.version}`, tagPattern, 'Expected a stable or beta release version');
  assert.match(candidate.commit, /^[a-f0-9]{40}$/u, 'Expected a resolved Git commit');
  assert.match(candidate.sha256, /^[a-f0-9]{64}$/u, 'Expected an archive digest');
}

export async function discoverRelease(tag, get = request, resolve = resolveTag) {
  if (tag !== undefined) assert.match(tag, tagPattern, 'Expected a versioned stable or beta tag');
  const release = await get(`${api}/releases/${tag ? `tags/${tag}` : 'latest'}`, { json: true });
  const resolved = release.tag_name;
  assert.match(resolved, tagPattern, 'Unexpected public release tag');
  assert((tag ? resolved === tag : !resolved.includes('-')) && release.draft === false, 'Expected public release not found');
  const version = resolved.slice(1);
  const asset = release.assets.find(item => item.name === `aio-deep-research-${version}.tgz`);
  assert.match(asset?.digest ?? '', /^sha256:[a-f0-9]{64}$/u, 'Public archive metadata has no SHA-256');
  const candidate = { version, sha256: asset.digest.slice(7), commit: await resolve(resolved) };
  validateCandidate(candidate);
  return candidate;
}

function checkGitHubBytes(bytes, checksum, asset, candidate) {
  const digest = hash(bytes, 'sha256');
  assert.equal(digest, candidate.sha256, 'GitHub archive differs from pinned digest');
  assert.equal(asset.digest, `sha256:${digest}`, 'GitHub asset metadata digest differs');
  assert.equal(checksum.trimEnd(), `${digest}  ${asset.name}`, 'Published checksum sidecar differs');
}

export function checkNpmBytes(bytes, integrity, candidate) {
  assert.equal(integrity, `sha512-${hash(bytes, 'sha512', 'base64')}`, 'npm SHA-512 integrity differs');
  assert.equal(hash(bytes, 'sha256'), candidate.sha256, 'npm and pinned GitHub bytes differ');
}

async function request(url, { json = false } = {}) {
  const allowedHosts = new Set(['api.github.com', 'github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'registry.npmjs.org']);
  for (let i = 0; i < 4; i++) {
    const parsed = new URL(url);
    assert(parsed.protocol === 'https:' && allowedHosts.has(parsed.host) && !parsed.username && !parsed.password, 'Unexpected download host');
    const response = await fetch(parsed, { redirect: 'manual', signal: AbortSignal.timeout(30_000), headers: { 'User-Agent': 'aio-deep-research-public-smoke' } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      await response.body?.cancel();
      assert(location, 'Redirect did not specify a destination');
      url = new URL(location, parsed).href;
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`${parsed.host} returned HTTP ${response.status}`);
    }
    const maxBytes = 8 * 1024 * 1024;
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      assert(size <= maxBytes, 'Download exceeded size limit');
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks, size);
    return json ? JSON.parse(bytes.toString('utf8')) : bytes;
  }
  throw new Error('Too many download redirects');
}

async function resolveTag(tag) {
  let object = (await request(`${api}/git/ref/tags/${tag}`, { json: true })).object;
  for (let depth = 0; object.type === 'tag' && depth < 5; depth++) {
    assert.match(object.sha, /^[a-f0-9]{40}$/u, 'Invalid annotated tag object');
    object = (await request(`${api}/git/tags/${object.sha}`, { json: true })).object;
  }
  assert.equal(object.type, 'commit', 'Public tag did not resolve to a commit');
  return object.sha;
}

function run(command, args, options) {
  const result = spawnSync(command, args, { ...options, encoding: 'utf8', timeout: 60_000, windowsHide: true });
  if (result.error) throw new Error(`Consumer command failed to run (${result.error.code ?? 'unknown'})`);
  return result;
}

function requireSuccess(command, args, options, message) {
  const result = run(command, args, options);
  assert.equal(result.status, 0, message);
  return result.stdout;
}

export function checkArchiveEntries(paths, types) {
  const names = new Set();
  assert.equal(paths.length, types.length, 'Archive listing counts differ');
  for (const [index, entry] of paths.entries()) {
    assert.match(entry, /^package\/[A-Za-z0-9._/-]+$/u, 'Unexpected package path');
    assert(entry.split('/').every((part, i, parts) => (part !== '' && part !== '..' && part !== '.') || (i === parts.length - 1 && part === '')), 'Unsafe package path');
    assert(['-', 'd'].includes(types[index][0]), 'Archive contains a link or special file');
    assert(!names.has(entry.toLowerCase().replace(/\/$/u, '')), 'Archive contains duplicate paths');
    names.add(entry.toLowerCase().replace(/\/$/u, ''));
  }
  for (const expected of ['package/package.json', 'package/bin/aio-deep-research.mjs', 'package/examples/synthetic-experiment/pilot.mjs']) {
    assert(paths.includes(expected), 'Expected file is missing from package');
  }
}

async function smoke(root, bytes, candidate) {
  await mkdir(root);
  const archive = join(root, 'archive.tgz');
  await writeFile(archive, bytes);
  const options = { cwd: root };
  // Relative archive names work with both GNU tar and Windows bsdtar; GNU tar treats a drive colon as a remote host separator.
  const listing = requireSuccess('tar', ['-tzf', 'archive.tgz'], options, 'Could not list archive paths');
  const types = requireSuccess('tar', ['-tvzf', 'archive.tgz'], options, 'Could not list archive entry types');
  checkArchiveEntries(listing.trimEnd().split(/\r?\n/u), types.trimEnd().split(/\r?\n/u));

  // Windows bundles npm's JS entrypoint next to node.exe; avoid shell command interpolation.
  const npm = process.platform === 'win32' ? process.execPath : 'npm';
  const prefix = process.platform === 'win32' ? [join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')] : [];
  requireSuccess(npm, [...prefix, 'install', archive, '--prefix', root, '--cache', join(root, 'cache'), '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--no-save', '--package-lock=false'], options, 'Offline clean package installation failed');
  const installed = join(root, 'node_modules', 'aio-deep-research');
  const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert(manifest.name === 'aio-deep-research' && manifest.version === candidate.version, 'Installed package identity differs');
  const cli = join(installed, 'bin', 'aio-deep-research.mjs');
  const pilot = join(installed, 'examples', 'synthetic-experiment', 'pilot.mjs');
  const output = join(root, 'synthetic-output');
  const packs = requireSuccess(process.execPath, [cli, 'list', '--packs'], options, 'Installed CLI failed to list packs');
  assert(packs.includes('starter') && packs.includes('research-engineering'), 'Expected packs not listed');
  requireSuccess(process.execPath, [cli, 'validate'], options, 'Installed package validation failed');
  requireSuccess(process.execPath, [pilot, 'run', output], options, 'Installed synthetic experiment failed');
  const artifacts = ['run.json', 'results.json', 'table.csv', 'plot.svg', 'claim.json'];
  const artifactDigests = {};
  for (const name of artifacts) artifactDigests[name] = hash(await readFile(join(output, name)), 'sha256');
  requireSuccess(process.execPath, [pilot, 'verify', output], options, 'Clean replay failed');
  await appendFile(join(output, 'table.csv'), '\n');
  const negative = run(process.execPath, [pilot, 'verify', output], options);
  assert(negative.status === 1 && /Reproduction differs: table\.csv/u.test(negative.stderr + negative.stdout), 'Tampered table did not produce the expected verification failure');
  return artifactDigests;
}

function failureReason(error) {
  // Keep receipts suitable for a public Actions artifact.
  return error.code === 'ERR_ASSERTION' || /^([a-z.]+ returned HTTP|Consumer command failed|Too many download redirects)/u.test(error.message) ? error.message : 'Request or consumer smoke test failed unexpectedly';
}

export async function verifyPublicRelease(candidate, { requireLatest = false } = {}) {
  validateCandidate(candidate);
  const { version, commit, sha256 } = candidate;
  const tag = `v${version}`;
  const archive = `aio-deep-research-${version}.tgz`;
  const paths = { github: { status: 'not checked' }, npm: { status: 'not checked' } };
  const receipt = { schemaVersion: 1, checkedAt: new Date().toISOString(), version, tag, commit, sha256, platform: process.platform, node: process.version, paths };
  const root = await mkdtemp(join(tmpdir(), 'aio-public-smoke-'));
  async function check(path, fn) {
    try {
      paths[path] = { status: 'pass', ...await fn() };
    } catch (error) {
      paths[path] = { status: 'fail', reason: failureReason(error) };
    }
  }
  try {
    await check('github', async () => {
      assert.equal(await resolveTag(tag), commit, 'Public tag differs from pinned commit');
      const release = await request(`${api}/releases/tags/${tag}`, { json: true });
      assert(release.tag_name === tag && release.draft === false && release.prerelease === version.includes('-'), 'Expected public GitHub release not found');
      const base = `${assetsOrigin}/${tag}`;
      const asset = release.assets.find(item => item.name === archive);
      const sidecar = release.assets.find(item => item.name === `${archive}.sha256`);
      assert(asset?.browser_download_url === `${base}/${archive}` && sidecar?.browser_download_url === `${base}/${archive}.sha256`, 'Expected release assets not found');
      const [bytes, checksum] = await Promise.all([request(asset.browser_download_url), request(sidecar.browser_download_url)]);
      checkGitHubBytes(bytes, checksum.toString('utf8'), asset, candidate);
      return { url: release.html_url, artifactDigests: await smoke(join(root, 'github'), bytes, candidate) };
    });
    await check('npm', async () => {
      const [release, tags] = await Promise.all([
        request(`${registry}/aio-deep-research/${version}`, { json: true }),
        request(`${registry}/-/package/aio-deep-research/dist-tags`, { json: true }),
      ]);
      const expected = `${registry}/aio-deep-research/-/${archive}`;
      assert(release.name === 'aio-deep-research' && release.version === version && release.dist.tarball === expected, 'Expected pinned npm release not found');
      if (requireLatest) assert.equal(tags.latest, version, 'npm latest differs from the discovered stable GitHub release');
      const bytes = await request(expected);
      checkNpmBytes(bytes, release.dist.integrity, candidate);
      return { url: `https://www.npmjs.com/package/aio-deep-research/v/${version}`, artifactDigests: await smoke(join(root, 'npm'), bytes, candidate) };
    });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, ...extra] = process.argv.slice(2);
  let receipt;
  try {
    assert.equal(extra.length, 0, 'Usage: verify-public-release.mjs [vX.Y.Z[-beta.N]]');
    receipt = await verifyPublicRelease(await discoverRelease(tag), { requireLatest: tag === undefined });
  } catch (error) {
    receipt = { schemaVersion: 1, checkedAt: new Date().toISOString(), discovery: { status: 'fail', reason: failureReason(error) }, paths: { github: { status: 'not checked' }, npm: { status: 'not checked' } } };
  }
  console.log(JSON.stringify(receipt, null, 2));
  if (Object.values(receipt.paths).some(path => path.status !== 'pass')) process.exitCode = 1;
}
