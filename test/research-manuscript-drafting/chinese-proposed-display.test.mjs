import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-manuscript-drafting/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-manuscript-plan.mjs', skill));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const pins = {
  claims: 'e243be0b254b493bf03c1dc528be36fca48882824faf1270f9bcb48682d9351f',
  source: '77118390c8bee8fe49ac26ef4a74882165696fa602e8ee43c8ba0f2c2e9a1066',
  resolvedSource: 'b67194e9fb5ec7c779464ea15dab38fe29a29706fe302933e9cf291d8beb8868',
  plan: 'ae36931336ad6dcb182371630743829f5edb0e568ff9f20059daad84c4cf50d8',
  resolvedPlan: '9c0df2da31d179653354bfa7a23553b81fc279a393b3ff214805c4b29c7c496b',
};
const gap = { owner: 'pagination-owner', reason: '分页功能尚未实现，未取得分页核验记录。' };
const openItems = [{ sectionId: 'pagination', claimId: 'page-split', ...gap }];
const proposedFindings = [
  { code: 'missing-evidence', sectionId: 'pagination', claimId: 'page-split' },
  { code: 'open-claim-item', sectionId: 'pagination', claimId: 'page-split' },
  { code: 'display-proposed', displayId: 'figure-pages' },
];
const approvalRequired = { code: 'current-approval-required' };
const approvalMismatch = [{ code: 'approval-revision-mismatch' }, approvalRequired];
const approval = planSha256 => ({ planSha256, reviewerId: 'fixture-placement-reviewer', decision: 'approved' });

function anchor(bytes, text) {
  const span = Buffer.from(text, 'utf8');
  const start = bytes.indexOf(span);
  assert.ok(start >= 0 && start === bytes.lastIndexOf(span), `expected one exact span for ${text}`);
  return { start, end: start + span.length, sha256: sha(span) };
}

function plans(claims, source, resolvedSource) {
  const count = anchor(source, '样卡清单：甲、乙、丙、丁；共四张。');
  const order = anchor(source, '排列顺序：甲、乙、丙、丁。');
  const baseline = {
    kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 160,
    claimFileSha256: pins.claims, sourceFileSha256: pins.source,
    sections: [
      { id: 'cards', title: '样卡与编号', words: 90, claims: [
        { id: 'card-count', anchor: anchor(claims, '清单含四张样卡。'), evidence: [count], open: null },
        { id: 'card-order', anchor: anchor(claims, '四张样卡按甲、乙、丙、丁编号。'), evidence: [order], open: null },
      ] },
      { id: 'pagination', title: '分页检查', words: 70, claims: [
        { id: 'page-split', anchor: anchor(claims, '分页器按编号顺序将四张样卡分为两页，每页两张。'), evidence: [], open: gap },
      ] },
    ],
    displays: [
      { id: 'table-cards', sectionId: 'cards', source: count, owner: 'cards-owner' },
      { id: 'figure-pages', sectionId: 'pagination', source: null, owner: gap.owner },
    ],
  };
  const resolved = structuredClone(baseline);
  const pages = anchor(resolvedSource, '分页核验记录：第 1 页为甲、乙，第 2 页为丙、丁；每页两张。');
  resolved.sourceFileSha256 = pins.resolvedSource;
  resolved.sections[1].claims[0].evidence = [pages];
  resolved.sections[1].claims[0].open = null;
  resolved.displays[1].source = pages;
  return { baseline, resolved };
}

test('Chinese plan with two display placements and one owned implementation gap', async t => {
  const doc = (await readFile(new URL('assets/chinese-proposed-display.md', skill), 'utf8')).replace(/\r\n/g, '\n');
  const blocks = [...doc.matchAll(/^```text\n([\s\S]*?)^```$/gm)].map(([, text]) => Buffer.from(text, 'utf8'));
  assert.deepEqual(blocks.map(sha), [pins.claims, pins.source, pins.resolvedSource]);
  const [claims, source, resolvedSource] = blocks;
  const { baseline, resolved } = plans(claims, source, resolvedSource);
  assert.deepEqual([sha(json(baseline)), sha(json(resolved))], [pins.plan, pins.resolvedPlan]);

  const dir = await mkdtemp(join(tmpdir(), 'aio-chinese-display-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = ['plan.json', 'claims.txt', 'source.txt', 'review.json'].map(name => join(dir, name));
  await writeFile(files[1], claims);

  async function replay(plan, snapshot, decision, { findings, open, current }) {
    const args = files.slice(0, 3);
    if (decision) {
      await writeFile(files[3], json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions: [decision] }));
      args.push(files[3]);
    }
    await Promise.all([writeFile(files[0], json(plan)), writeFile(files[2], snapshot)]);
    const { status, stdout, stderr, error } = spawnSync(process.execPath, [checker, ...args], { encoding: 'utf8', timeout: 10000 });
    assert.ifError(error);
    assert.equal(status, findings.length ? 1 : 0, stderr || stdout);
    assert.equal(stderr, '');
    const report = JSON.parse(stdout);
    assert.equal(report.status, findings.length ? 'not-ready' : 'recorded-review-ready');
    assert.equal(report.planSha256, sha(json(plan)));
    assert.equal(report.claimFileSha256, pins.claims);
    assert.equal(report.sourceFileSha256, sha(snapshot));
    assert.deepEqual(report.sections, plan.sections);
    assert.deepEqual(report.displays, plan.displays);
    assert.deepEqual(report.approval, current);
    assert.deepEqual(report.openItems, open);
    assert.deepEqual(report.findings, findings);
    return report;
  }

  await t.test('without approval, withhold dependent drafting and keep the proposed figure visible', async () => {
    await replay(baseline, source, null, { findings: [...proposedFindings, approvalRequired], open: openItems, current: null });
  });

  await t.test('even current placement approval cannot substitute for missing implementation evidence', async () => {
    const reviewed = approval(pins.plan);
    const report = await replay(baseline, source, reviewed, { findings: proposedFindings, open: openItems, current: reviewed });
    assert.deepEqual(report.sections.map(({ title, claims }) => [title, ...claims.map(({ id, evidence }) => [id, evidence.length])]), [
      ['样卡与编号', ['card-count', 1], ['card-order', 1]], ['分页检查', ['page-split', 0]],
    ]);
    assert.deepEqual(report.displays.map(({ id, sectionId, source }) => [id, sectionId, source === null]), [
      ['table-cards', 'cards', false], ['figure-pages', 'pagination', true],
    ]);
  });

  for (const [index, id, destination] of [[0, 'table-cards', 'pagination'], [1, 'figure-pages', 'cards']]) {
    await t.test(`move only ${id}: old approval no longer covers the placement`, async () => {
      const moved = structuredClone(baseline);
      moved.displays[index].sectionId = destination;
      const report = await replay(moved, source, approval(pins.plan), {
        findings: [...proposedFindings, ...approvalMismatch], open: openItems, current: null,
      });
      assert.notEqual(report.planSha256, pins.plan);
      assert.equal(report.displays[index].id, id);
      assert.deepEqual(report.displays[1 - index], baseline.displays[1 - index]);
    });
  }

  await t.test('counterfactual evidence alone cannot carry forward the old approval', async () => {
    await replay(resolved, resolvedSource, approval(pins.plan), { findings: approvalMismatch, open: [], current: null });
  });

  await t.test('current approval and evidence together allow only the counterfactual handoff', async () => {
    const reviewed = approval(pins.resolvedPlan);
    await replay(resolved, resolvedSource, reviewed, { findings: [], open: [], current: reviewed });
  });

  await t.test('even byte-only evidence drift blocks the handoff despite current approval', async () => {
    const reviewed = approval(pins.resolvedPlan);
    const changed = Buffer.concat([resolvedSource, Buffer.from('\n')]);
    const findings = [
      { code: 'source-file-changed' },
      ...resolved.sections.flatMap(({ id: sectionId, claims }) => claims.map(({ id: claimId, evidence: [span] }) =>
        ({ code: 'evidence-anchor-not-current', sectionId, claimId, span }))),
      ...resolved.displays.map(({ id: displayId }) => ({ code: 'display-source-not-current', displayId })),
    ];
    await replay(resolved, changed, reviewed, { findings, open: [], current: reviewed });
  });
});
