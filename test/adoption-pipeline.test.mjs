import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkArchiveEntries, checkNpmBytes, discoverRelease, validateCandidate } from '../scripts/verify-public-release.mjs';
import { makeDigest, makeDraft, recommendation, technicalStatus } from '../scripts/adoption-report.mjs';

const now = Date.parse('2026-11-29T12:00:00Z');
const bytes = Buffer.from('synthetic package bytes');
const candidate = { version: '0.1.0', commit: 'a'.repeat(40), sha256: createHash('sha256').update(bytes).digest('hex') };
const artifacts = ['run.json', 'results.json', 'table.csv', 'plot.svg', 'claim.json'];
const receipt = () => ({ ...candidate, schemaVersion: 1, tag: 'v0.1.0', checkedAt: '2026-11-29T09:00:00Z', platform: 'linux', node: 'v22.0.0', paths:
  Object.fromEntries(['github', 'npm'].map(path => [path, { status: 'pass', artifactDigests: Object.fromEntries(artifacts.map(name => [name, 'a'.repeat(64)])) }])) });
const tally = { starters: 4, unaidedSuccesses: 3, medianMinutes: 4, reviewerPassed: true, blockers: 0, publicFirstRuns: null, actionableObservations: 0, repeatUses: null, maintainerHours: 2 };

test('requires a stable or beta version and exact commit and checksum', () => {
  assert.doesNotThrow(() => validateCandidate(candidate));
  assert.doesNotThrow(() => validateCandidate({ ...candidate, version: '2.3.10-beta.2' }));
  assert.throws(() => validateCandidate({ ...candidate, version: '../latest' }), /release version/);
  assert.throws(() => validateCandidate({ ...candidate, sha256: 'b'.repeat(63) }), /archive digest/);
});

test('discovers future stable and explicit beta releases from public metadata', async () => {
  const get = async url => {
    const version = url.endsWith('/latest') ? '7.8.9' : '8.0.0-beta.2';
    return { tag_name: `v${version}`, draft: false, assets: [{ name: `aio-deep-research-${version}.tgz`, digest: `sha256:${candidate.sha256}` }] };
  };
  const resolve = async () => candidate.commit;
  assert.deepEqual(await discoverRelease(undefined, get, resolve), { ...candidate, version: '7.8.9' });
  assert.deepEqual(await discoverRelease('v8.0.0-beta.2', get, resolve), { ...candidate, version: '8.0.0-beta.2' });
  await assert.rejects(discoverRelease('v1.2.3', get, resolve), /release not found/);
  await assert.rejects(discoverRelease('latest', get, resolve), /versioned/);
});

test('npm bytes must match both npm integrity and the pinned GitHub digest', () => {
  const sri = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  assert.doesNotThrow(() => checkNpmBytes(bytes, sri, candidate));
  assert.throws(() => checkNpmBytes(bytes, 'sha512-invalid', candidate), /integrity differs/);
  assert.throws(() => checkNpmBytes(bytes, sri, { sha256: 'b'.repeat(64) }), /pinned GitHub bytes differ/);
});

test('archive entries reject traversal, links and case-insensitive duplicates', () => {
  const paths = ['package/package.json', 'package/bin/aio-deep-research.mjs', 'package/examples/synthetic-experiment/pilot.mjs'];
  assert.doesNotThrow(() => checkArchiveEntries(paths, ['-', '-', '-']));
  assert.throws(() => checkArchiveEntries([...paths, 'package/../outside'], ['-', '-', '-', '-']), /Unsafe/);
  assert.throws(() => checkArchiveEntries(paths, ['-', 'l', '-']), /link/);
  assert.throws(() => checkArchiveEntries([...paths, 'package/PACKAGE.JSON'], ['-', '-', '-', '-']), /duplicate/);
});

test('draft hides both install links when either gate is missing, failed or stale', () => {
  const valid = receipt();
  assert.match(makeDraft(valid, candidate, now), /https:\/\/www\.npmjs\.com/);
  for (const bad of [
    { ...valid, commit: 'b'.repeat(40) },
    { ...valid, checkedAt: '2026-11-20T09:00:00Z' },
    { ...valid, paths: { github: valid.paths.github } },
    { ...valid, paths: { ...valid.paths, npm: { status: 'fail' } } },
    { ...valid, paths: { ...valid.paths, npm: { status: 'pass', artifactDigests: {} } } },
  ]) {
    assert.match(technicalStatus(bad, candidate, now), /^hold:/);
    assert.doesNotMatch(makeDraft(bad, candidate, now), /https:/);
  }
});

test('digest does not mistake technical gates or public metrics for opt-in beta evidence', () => {
  const valid = receipt();
  assert.match(recommendation(valid, candidate, null, now), /^insufficient evidence:/);
  assert.match(recommendation(valid, candidate, { ...tally, maintainerHours: 5 }, now), /^hold:/);
  assert.match(recommendation(valid, candidate, { ...tally, blockers: 1 }, now), /^hold:/);
  assert.match(recommendation(valid, candidate, { ...tally, reviewerPassed: false }, now), /^hold:/);
  assert.match(recommendation(valid, candidate, tally, now), /no permission to post implied/);
  assert.throws(() => recommendation(valid, candidate, { ...tally, email: 'unexpected' }, now), /aggregate tally fields/);
  const digest = makeDigest(valid, candidate, { stars: 3 }, tally, now);
  assert.match(digest, /GitHub stars \(snapshot\) \| 3/);
  assert.match(digest, /Actionable observations \(opt-in tally\) \| 0/);
  assert.match(digest, /Credible repeat uses \(opt-in tally\) \| unknown/);
});
