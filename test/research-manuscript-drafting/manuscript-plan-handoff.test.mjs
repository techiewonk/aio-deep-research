import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-manuscript-plan.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const claims = Buffer.from('Toy layout résumé\nSet A contains three tiles.\nSet B contains two tiles.\nAll future sets balance.\n');
const source = Buffer.from('Toy ledger résumé\nA: red red blue\nB: lime gold\n');
function span(file, text) {
  const exact = Buffer.from(text);
  const start = file.indexOf(exact);
  assert.ok(start >= 0);
  return { start, end: start + exact.length, sha256: sha(exact) };
}
const a = span(source, 'A: red red blue');
const b = span(source, 'B: lime gold');
const complete = {
  kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 300, claimFileSha256: sha(claims), sourceFileSha256: sha(source),
  sections: [
    { id: 'inventory', title: 'Inventory', words: 180, claims: [
      { id: 'set-a', anchor: span(claims, 'Set A contains three tiles.'), evidence: [a], open: null },
    ] },
    { id: 'comparison', title: 'Comparison', words: 120, claims: [
      { id: 'set-b', anchor: span(claims, 'Set B contains two tiles.'), evidence: [b], open: null },
    ] },
  ],
  displays: [
    { id: 'figure-a', sectionId: 'inventory', source: a, owner: 'layout-owner' },
    { id: 'figure-b', sectionId: 'comparison', source: b, owner: 'layout-owner' },
  ],
};
const open = { owner: 'evidence-owner', reason: 'Reviewer disputes generalization; future sets were not observed.' };
const gapClaim = { id: 'future-sets', anchor: span(claims, 'All future sets balance.'), evidence: [], open };
const declaration = (plan, decision = 'approved') => ({ planSha256: sha(plan), reviewerId: 'fixture-reviewer', decision });
const review = (...decisions) => json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions });

test('R32 checks an ordered evidence-linked manuscript plan without drafting or filling gaps', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'aio-manuscript-plan-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const planPath = join(dir, 'plan.json');
  const claimPath = join(dir, 'claims.txt');
  const sourcePath = join(dir, 'source.txt');
  const reviewPath = join(dir, 'review.json');
  async function run(exit, { plan = json(complete), reviewBytes, claimBytes = claims, sourceBytes = source, sourceFile = sourcePath } = {}) {
    await Promise.all([writeFile(planPath, plan), writeFile(claimPath, claimBytes), writeFile(sourcePath, sourceBytes)]);
    const args = [checker, planPath, claimPath, sourceFile];
    if (reviewBytes !== undefined) {
      await writeFile(reviewPath, reviewBytes);
      args.push(reviewPath);
    }
    const { stdout, stderr, status, error } = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 10000 });
    assert.ifError(error);
    assert.equal(status, exit, stderr || stdout);
    if (exit === 2) {
      assert.equal(stdout, '');
      return stderr;
    }
    assert.equal(stderr, '');
    const result = JSON.parse(stdout);
    assert.equal(result.status, exit ? 'not-ready' : 'recorded-review-ready');
    return result;
  }
  const plan = json(complete);
  const approved = review(declaration(plan));
  const codes = report => report.findings.map(row => row.code);

  await t.test('current declaration: preserves section order, budget and exact pins', async () => {
    const report = await run(0, { reviewBytes: approved });
    assert.equal(report.planSha256, sha(plan));
    assert.equal(report.claimFileSha256, sha(claims));
    assert.equal(report.sourceFileSha256, sha(source));
    assert.equal(report.allocatedWords, report.wordBudget);
    assert.deepEqual(report.sections, complete.sections);
    assert.deepEqual(report.displays, complete.displays);
    assert.deepEqual(report.approval, declaration(plan));
    assert.deepEqual(report.openItems, []);
  });

  await t.test('current approval cannot override a disputed gap, even with two placed displays and a fitting budget', async () => {
    const blocked = structuredClone(complete);
    blocked.sections[1].claims.push(gapClaim);
    const bytes = json(blocked);
    const report = await run(1, { plan: bytes, reviewBytes: review(declaration(bytes)) });
    assert.deepEqual(codes(report), ['missing-evidence', 'open-claim-item']);
    assert.deepEqual(report.openItems, [{ sectionId: 'comparison', claimId: 'future-sets', ...open }]);
    assert.deepEqual(report.sections[1].claims[1].evidence, []);
    assert.deepEqual(report.displays, complete.displays);
    assert.equal(report.allocatedWords, report.wordBudget);
    blocked.sections[1].claims[1] = { ...gapClaim, open: null };
    const noOwner = json(blocked);
    assert.deepEqual(codes(await run(1, { plan: noOwner, reviewBytes: review(declaration(noOwner)) })),
      ['missing-evidence', 'open-item-owner-and-reason-required']);
  });

  await t.test('keeps unplaced and unfulfilled display and its owner visible', async () => {
    const blocked = structuredClone(complete);
    blocked.sections[1].claims = [{ ...gapClaim, id: 'C2' }];
    blocked.displays[1].id = 'figure-3';
    blocked.displays[1].sectionId = null;
    blocked.displays[1].source = null;
    const bytes = json(blocked);
    const report = await run(1, { plan: bytes, reviewBytes: review(declaration(bytes)) });
    assert.deepEqual(codes(report), ['missing-evidence', 'open-claim-item', 'display-unplaced', 'display-proposed']);
    assert.deepEqual(report.displays[1], blocked.displays[1]);
    assert.deepEqual(report.openItems, [{ sectionId: 'comparison', claimId: 'C2', ...open }]);
    assert.equal(report.allocatedWords, report.wordBudget);
  });

  await t.test('approval does not carry over to reordered, reserialized, or otherwise changed plans', async () => {
    const changed = structuredClone(complete);
    changed.sections.reverse();
    for (const bytes of [json(changed), plan.trimEnd()]) {
      const report = await run(1, { plan: bytes, reviewBytes: approved });
      assert.equal(report.approval, null);
      assert.deepEqual(codes(report), ['approval-revision-mismatch', 'current-approval-required']);
    }
    assert.deepEqual(codes(await run(1)), ['current-approval-required']);
    for (const value of ['pending', 'declined']) {
      const report = await run(1, { reviewBytes: review(declaration(plan, value)) });
      assert.equal(report.approval.decision, value);
      assert.deepEqual(codes(report), ['current-approval-required']);
    }
  });

  await t.test('fails budget, stale input revisions, and incorrect byte anchors independently of approval', async () => {
    const tooLong = json({ ...complete, wordBudget: 299 });
    assert.deepEqual(codes(await run(1, { plan: tooLong, reviewBytes: review(declaration(tooLong)) })), ['word-budget-exceeded']);
    const stale = await run(1, { reviewBytes: approved, claimBytes: Buffer.concat([claims, Buffer.from('x')]),
      sourceBytes: Buffer.concat([source, Buffer.from('y')]) });
    for (const code of ['claim-file-changed', 'source-file-changed', 'claim-anchor-not-current', 'evidence-anchor-not-current', 'display-source-not-current']) {
      assert.ok(codes(stale).includes(code));
    }
    const shifted = structuredClone(complete);
    shifted.sections[0].claims[0].anchor.start++;
    shifted.sections[0].claims[0].evidence[0].end--;
    shifted.displays[0].source.start++;
    const bytes = json(shifted);
    assert.deepEqual(codes(await run(1, { plan: bytes, reviewBytes: review(declaration(bytes)) })),
      ['claim-anchor-not-current', 'evidence-anchor-not-current', 'display-source-not-current']);
  });

  await t.test('rejects duplicate decision keys, escaped duplicate JSON keys, and repeated claims', async () => {
    assert.match(await run(2, { reviewBytes: review(declaration(plan), { ...declaration(plan, 'declined'), reviewerId: 'other' }) }), /Duplicate review decision key/);
    const duplicate = approved.replace('"decision": "approved"', '"decision": "declined", "decisi\\u006fn": "approved"');
    assert.match(await run(2, { reviewBytes: duplicate }), /Duplicate JSON object key/);
    const ambiguous = structuredClone(complete);
    ambiguous.sections[1].claims[0].id = 'set-a';
    assert.match(await run(2, { plan: json(ambiguous) }), /duplicate claim ID/);
  });

  await t.test('rejects oversized, nonregular, and invalid UTF-8 input', async () => {
    assert.match(await run(2, { sourceBytes: Buffer.alloc(256 * 1024 + 1) }), /256 KiB/);
    assert.match(await run(2, { sourceFile: dir }), /regular local files/);
    assert.match(await run(2, { claimBytes: Buffer.from([0xff]) }), /UTF-8/i);
  });
});
