import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-review-outline-evidence.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const claims = Buffer.from('Café tile review\nTray A held two blue tiles.\nOnly one tray record was supplied.\nTray B held three red tiles.\nThe tray record has no date.\n');
const source = Buffer.from('Toy archive résumé\nTray A: blue blue\nInventory of submitted records: Tray A only\nTray A record date: missing\n');
const span = (file, text) => {
  const bytes = Buffer.from(text);
  const start = file.indexOf(bytes);
  assert.ok(start >= 0);
  return { start, end: start + bytes.length, sha256: sha(bytes) };
};
const a = span(source, 'Tray A: blue blue');
const inventory = span(source, 'Inventory of submitted records: Tray A only');
const owner = { owner: 'archive-reviewer', reason: 'No primary record for Tray B was supplied.' };
const claim = (id, wording, evidence, open = null) => ({ id, anchor: span(claims, wording), evidence, open });
const seeded = {
  kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 300, claimFileSha256: sha(claims), sourceFileSha256: sha(source),
  sections: [
    { id: 'theme-tray-a', title: 'Tray A', words: 120, claims: [claim('tray-a', 'Tray A held two blue tiles.', [a])] },
    { id: 'theme-tray-b', title: 'Tray B', words: 100, claims: [claim('tray-b', 'Tray B held three red tiles.', [], owner)] },
    { id: 'limitations', title: 'Limitations', words: 40, claims: [claim('coverage', 'Only one tray record was supplied.', [inventory])] },
  ],
  displays: [
    { id: 'tray-a-table', sectionId: 'theme-tray-a', source: a, owner: 'layout-owner' },
    { id: 'record-coverage-table', sectionId: 'limitations', source: inventory, owner: 'layout-owner' },
  ],
};
const appraisal = { id: 'appraisal', title: 'Appraisal', words: 30, claims: [
  claim('record-date', 'The tray record has no date.', [span(source, 'Tray A record date: missing')]),
] };
const codes = report => report.findings.map(({ code }) => code);
const baseRoute = ['review-evidence', 'no-proposed-data-collection'];

async function run(t, expectedExit, { plan = seeded, approval = false, route = baseRoute, sourceBytes = source } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-review-outline-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const paths = ['plan.json', 'claims.txt', 'source.txt'].map(name => join(dir, name));
  const planBytes = json(plan);
  const values = [planBytes, claims, sourceBytes];
  if (approval) {
    paths.push(join(dir, 'review.json'));
    values.push(json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions: [
      { planSha256: sha(planBytes), reviewerId: 'fixture-reviewer', decision: 'approved' },
    ] }));
  }
  await Promise.all(paths.map((path, i) => writeFile(path, values[i])));
  const result = spawnSync(process.execPath, [checker, ...route, ...paths], { encoding: 'utf8', timeout: 20000 });
  assert.ifError(result.error);
  assert.equal(result.status, expectedExit, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('review routing flags missing appraisal and excludes even a title-disguised proposal-only slot', async t => {
  const plan = structuredClone(seeded);
  plan.sections.push({ ...appraisal, id: 'data-collection', title: 'Appraisal' });
  plan.displays.push({ ...plan.displays[0], id: 'proposal-table', sectionId: 'data-collection' });
  const report = await run(t, 1, { plan });
  assert.equal(report.route, 'review');
  assert.equal(report.status, 'not-ready');
  assert.ok(codes(report).includes('missing-appraisal-section'));
  assert.deepEqual(report.excludedSectionIds, ['data-collection']);
  assert.ok(!report.sections.some(({ id }) => id === 'data-collection'));
  assert.deepEqual(report.displays, seeded.displays);
  assert.equal(report.submittedWords, 290);
  assert.equal(report.allocatedWords, 260);

  for (const route of [['review-evidence', 'proposed-data-collection'], ['other-evidence', 'no-proposed-data-collection']]) {
    const nonReview = await run(t, 1, { route });
    assert.equal(nonReview.route, null);
    assert.deepEqual(codes(nonReview), ['review-route-not-applicable']);
  }
});

test('before approval, preserves a blocked theme allocation and a separate limitations slot', async t => {
  const report = await run(t, 1);
  assert.equal(report.approval, null);
  assert.deepEqual(report.sections.map(({ id, words, disposition }) => [id, words, disposition]), [
    ['theme-tray-a', 120, 'no-recorded-theme-blocker'], ['theme-tray-b', 100, 'blocked'], ['limitations', 40, undefined],
  ]);
  assert.equal(report.allocatedWords, 260);
  assert.ok(codes(report).includes('current-approval-required'));
  assert.ok(report.findings.some(row => row.code === 'missing-primary-evidence' && row.sectionId === 'theme-tray-b' && row.claimId === 'tray-b'));

  const plan = { ...seeded, sections: seeded.sections.filter(({ id }) => id !== 'limitations'), displays: [seeded.displays[0]] };
  assert.ok(codes(await run(t, 1, { plan })).includes('missing-limitations-section'));
});

test('places two displays for three seeded claims and leaves the unsupported claim with its owner', async t => {
  const report = await run(t, 1, { approval: true });
  assert.equal(report.status, 'not-ready');
  assert.equal(report.approval.decision, 'approved');
  assert.equal(report.planSha256, sha(json(seeded)));
  assert.equal(report.claimFileSha256, sha(claims));
  assert.equal(report.sourceFileSha256, sha(source));
  assert.deepEqual(report.displays, seeded.displays);
  assert.deepEqual(report.sections.flatMap(section => section.claims.map(row => row.id)), ['tray-a', 'tray-b', 'coverage']);
  assert.deepEqual(report.sections[1].claims[0].evidence, []);
  assert.deepEqual(report.openItems, [{ sectionId: 'theme-tray-b', claimId: 'tray-b', ...owner }]);
  assert.deepEqual(codes(report), ['missing-evidence', 'open-claim-item', 'missing-primary-evidence', 'missing-appraisal-section']);
});

test('with appraisal and exact approval, the owned gap alone still blocks; clean control passes', async t => {
  const plan = { ...seeded, sections: [appraisal, ...seeded.sections] };
  const blocked = await run(t, 1, { plan, approval: true });
  assert.deepEqual(codes(blocked), ['missing-evidence', 'open-claim-item', 'missing-primary-evidence']);
  plan.sections = plan.sections.filter(({ id }) => id !== 'theme-tray-b');
  const ready = await run(t, 0, { plan, approval: true });
  assert.equal(ready.status, 'recorded-review-ready');
  assert.deepEqual(ready.findings, []);
  const noAppraisal = { ...plan, sections: plan.sections.filter(({ id }) => id !== 'appraisal') };
  assert.deepEqual(codes(await run(t, 1, { plan: noAppraisal, approval: true })), ['missing-appraisal-section']);
  const stale = await run(t, 1, { plan, approval: true, sourceBytes: Buffer.concat([source, Buffer.from('\n')]) });
  assert.ok(codes(stale).includes('source-file-changed'));
  assert.ok(codes(stale).includes('display-source-not-current'));
  assert.equal(stale.sections.find(({ id }) => id === 'theme-tray-a').disposition, 'blocked');
});
