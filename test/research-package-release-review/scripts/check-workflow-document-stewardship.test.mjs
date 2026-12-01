import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkWorkflowDocumentStewardship as check } from '../../../skills/research-package-release-review/scripts/check-workflow-document-stewardship.mjs';

const asset = readFileSync(new URL('../../../skills/research-package-release-review/assets/workflow-document-stewardship.md', import.meta.url), 'utf8');
const usageSha256 = '15a8da298621805c6074eb5f1852693bf0a9338c50f0105e538f7595e6710077';
const routeSha256 = '9f3a9bb9d0b355736ba5bab1abb8a11e2f5726b4531d24c2f751a1b6d633501c';
const stale = 'phases/lantern-old.md#setup';
const current = 'phases/lantern-calibration.md#setup';
const accountableRole = 'Protocol routing maintainer';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function block(language) {
  const match = new RegExp(`^\`\`\`${language}\n([\\s\\S]+?\n)\`\`\`$`, 'm').exec(asset);
  assert.ok(match, `missing ${language} fixture`);
  return Buffer.from(language === 'markdown' ? match[1].replace('{{OPEN}}', '(') : match[1]);
}

function fixture() {
  return { usageBytes: block('markdown'), usageSha256, routeBytes: block('json'), routeSha256 };
}

function withUsage(f, bytes) {
  const usageBytes = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return { ...f, usageBytes, usageSha256: sha(usageBytes) };
}

function withRoute(f, record) {
  const routeBytes = Buffer.from(JSON.stringify(record) + '\n');
  return { ...f, routeBytes, routeSha256: sha(routeBytes) };
}

test('pinned routing page retains stale link and missing owner with pending proposals and no mutation', () => {
  const f = fixture();
  assert.ok(asset.includes(`\`usage.md\` · SHA-256 \`${usageSha256}\``));
  assert.ok(asset.includes(`\`route.json\` · SHA-256 \`${routeSha256}\``));
  assert.deepEqual(check(f), {
    route: 'lantern-calibration',
    evidence: { usageSha256, routeSha256 },
    phaseLink: { line: 4, observedLocator: stale, state: 'stale', proposedReplacementLocator: current },
    ownership: { state: 'missing', observedOwner: null, proposedAccountableRole: accountableRole },
    reviewStatus: 'pending-review',
    documentChanged: false,
    archived: false,
  });
  assert.equal(sha(f.usageBytes), usageSha256);
  assert.equal(sha(f.routeBytes), routeSha256);
});

test('link freshness and recorded ownership are evaluated independently', () => {
  const f = fixture();
  const usage = f.usageBytes.toString();
  const owned = usage.replace('\n\n', '\nOwner: Lantern editor\n\n');
  const staleOwned = check(withUsage(f, owned));
  assert.deepEqual(staleOwned.phaseLink, { line: 5, observedLocator: stale, state: 'stale', proposedReplacementLocator: current });
  assert.deepEqual(staleOwned.ownership, { state: 'recorded', observedOwner: 'Lantern editor', proposedAccountableRole: null });
  assert.equal(staleOwned.reviewStatus, 'pending-review');

  const currentUnowned = check(withUsage(f, usage.replace(stale, current)));
  assert.equal(currentUnowned.phaseLink.state, 'current');
  assert.equal(currentUnowned.phaseLink.proposedReplacementLocator, null);
  assert.equal(currentUnowned.ownership.state, 'missing');
  assert.equal(currentUnowned.reviewStatus, 'pending-review');

  const clean = check(withUsage(f, owned.replace(stale, current)));
  assert.equal(clean.reviewStatus, 'no-findings-in-scope');
  assert.equal(clean.documentChanged, false);
  assert.equal(clean.archived, false);
});

test('rejects byte drift on either input before deriving findings', () => {
  const f = fixture();
  const crlf = Buffer.from(f.usageBytes.toString().replaceAll('\n', '\r\n'));
  assert.throws(() => check({ ...f, usageBytes: crlf }), /usage document: SHA-256 pin mismatch/);
  assert.throws(() => check({ ...f, routeBytes: Buffer.concat([f.routeBytes, Buffer.from(' ')]) }), /route record: SHA-256 pin mismatch/);
});

test('rejects unsupported scope or incomplete proposals even with matching pins', () => {
  const f = fixture();
  const usage = f.usageBytes.toString();
  const record = JSON.parse(f.routeBytes.toString());
  assert.throws(() => check(withUsage(f, Buffer.alloc(4097, 'x'))), /4096 bytes/);
  assert.throws(() => check(withUsage(f, usage + '[Phase instructions](phases/extra.md#setup)\n')), /expected one synthetic route/);
  for (const patch of [{ route: 'other-route' }, { accountableRole: '' }, { currentLocator: '../other.md#setup' }]) {
    assert.throws(() => check(withRoute(f, { ...record, ...patch })), /expected matching route, local current locator, and accountable role/);
  }
});
