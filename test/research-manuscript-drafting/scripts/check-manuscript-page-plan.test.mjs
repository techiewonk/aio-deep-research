import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-manuscript-page-plan.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const codes = report => report.findings.map(({ code }) => code);
const gapCodes = ['missing-evidence', 'open-claim-item'];

function span(file, line) {
  const needle = Buffer.from(line);
  const start = file.indexOf(needle);
  assert.ok(start >= 0);
  return { start, end: start + needle.length, sha256: sha(needle) };
}

function fixture(claimLines, evidenceLines, open, quarters) {
  const claims = Buffer.from(`Synthetic résumé\n${claimLines.join('\n')}\n`);
  const source = Buffer.from(`Synthetic observations\n${evidenceLines.join('\n')}\n`);
  const evidence = evidenceLines.map(line => span(source, line));
  const plan = {
    kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 1100,
    claimFileSha256: sha(claims), sourceFileSha256: sha(source),
    sections: ['methods', 'results', 'discussion'].map((id, i) => ({
      id, title: id, words: [250, 500, 350][i], claims: [{
        id: ['setup', 'bounded-observation', 'scaling'][i], anchor: span(claims, claimLines[i]),
        evidence: i === 2 ? [] : [evidence[i]], open: i === 2 ? open : null,
      }],
    })),
    displays: ['methods', 'results'].map((sectionId, i) => ({
      id: `figure-${i + 1}`, sectionId, source: evidence[i], owner: 'figure-owner',
    })),
  };
  const page = {
    kind: 'manuscript-page-plan', schemaVersion: 1, manuscriptPlanSha256: sha(json(plan)),
    sections: ['abstract', 'introduction', 'methods', 'results', 'discussion', 'references', 'appendix']
      .map((sectionId, i) => ({ sectionId, quarterPages: quarters[i] })),
  };
  return { plan, page, claims, source, open };
}

const systems = fixture(
  ['The simulator used a single queue.', 'The toy run drained eight tasks.', 'Drain time stays flat as the queue grows.'],
  ['Config: one queue', 'Run: eight tasks drained'],
  { owner: 'benchmark-owner', reason: 'Missing experiment: repeat the benchmark at increasing queue depths and measure drain time.' },
  [1, 3, 4, 8, 4, 2, 2],
);
const outline = fixture(
  ['The demo uses two workers.', 'The fixed run processed twelve tiles.', 'Tile throughput grows linearly with worker count.'],
  ['Setup: two workers', 'Fixed run: twelve tiles processed'],
  { owner: 'analysis-owner', reason: 'Missing analysis: estimate the throughput slope across worker counts; no sweep has been analyzed.' },
  [2, 2, 4, 7, 4, 2, 3],
);
const approval = (pageBytes, decision = 'approved') => ({
  kind: 'manuscript-page-plan-review', schemaVersion: 1, pagePlanSha256: sha(pageBytes), reviewerId: 'fixture-reviewer', decision,
});

async function harness(t, data) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-manuscript-page-plan-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const paths = ['pages.json', 'plan.json', 'claims.txt', 'source.txt', 'review.json'].map(file => join(dir, file));
  return async function run(exit, { page = json(data.page), plan = json(data.plan), source = data.source, review } = {}) {
    const entries = [page, plan, data.claims, source, review];
    await Promise.all(entries.map((bytes, i) => bytes === undefined ? null : writeFile(paths[i], bytes)));
    const args = review === undefined ? paths.slice(0, 4) : paths;
    const result = spawnSync(process.execPath, [checker, ...args], { encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    assert.equal(result.status, exit, result.stderr || result.stdout);
    if (exit === 2) {
      assert.equal(result.stdout, '');
      return result.stderr;
    }
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout);
    assert.equal(report.status, exit ? 'not-ready' : 'recorded-review-ready');
    return report;
  };
}

for (const [label, data] of [['systems paper', systems], ['paper outline', outline]]) {
  test(`${label}: reconcile six planned pages, place two figures, and withhold drafting for the owned scaling gap`, async t => {
    const run = await harness(t, data);
    const pageBytes = json(data.page);
    const beforeReview = await run(1);
    assert.equal(beforeReview.approval, null);
    assert.deepEqual(codes(beforeReview), [...gapCodes, 'current-approval-required']);
    const declared = approval(pageBytes);
    const reviewed = await run(1, { review: json(declared) });
    assert.deepEqual(reviewed.approval, declared);
    assert.deepEqual(codes(reviewed), gapCodes);
    for (const report of [beforeReview, reviewed]) {
      assert.equal(report.pageBudget, 6);
      assert.equal(report.plannedPages, 6);
      assert.equal(report.renderedPages, null);
      assert.deepEqual(report.allocations, data.page.sections);
      assert.equal(report.planSha256, data.page.manuscriptPlanSha256);
      assert.equal(report.pagePlanSha256, sha(pageBytes));
      const seeded = report.sections.flatMap(section => section.claims);
      assert.deepEqual(seeded.map(claim => claim.id), ['setup', 'bounded-observation', 'scaling']);
      assert.deepEqual(report.displays, data.plan.displays);
      assert.deepEqual(report.displays.map(display => display.source), [seeded[0].evidence[0], seeded[1].evidence[0]]);
      assert.deepEqual(seeded[2].evidence, []);
      assert.deepEqual(report.openItems, [{ sectionId: 'discussion', claimId: 'scaling', ...data.open }]);
    }
  });
}

test('independent revision pins and six-page reconciliation fail closed', async t => {
  const run = await harness(t, systems);
  const pageBytes = json(systems.page);
  const approved = json(approval(pageBytes));
  const stale = await run(1, { page: pageBytes.trimEnd(), review: approved });
  assert.equal(stale.approval, null);
  assert.deepEqual(codes(stale), [...gapCodes, 'approval-revision-mismatch', 'current-approval-required']);
  assert.deepEqual(codes(await run(1, { plan: json(systems.plan).trimEnd(), review: approved })),
    [...gapCodes, 'manuscript-plan-revision-mismatch']);
  const staleEvidence = await run(1, { source: Buffer.concat([systems.source, Buffer.from('changed\n')]), review: approved });
  for (const code of ['source-file-changed', 'evidence-anchor-not-current', 'display-source-not-current']) {
    assert.ok(codes(staleEvidence).includes(code));
  }
  for (const delta of [-1, 1]) {
    const page = structuredClone(systems.page);
    page.sections[1].quarterPages += delta;
    const bytes = json(page);
    const report = await run(1, { page: bytes, review: json(approval(bytes)) });
    assert.equal(report.plannedPages, 6 + delta / 4);
    assert.deepEqual(codes(report), [...gapCodes, 'six-page-budget-mismatch']);
  }
  const misplaced = structuredClone(systems.page);
  [misplaced.sections[2].sectionId, misplaced.sections[3].sectionId] = ['results', 'methods'];
  misplaced.sections[0].sectionId = 'preface';
  misplaced.sections.at(-1).sectionId = 'supplement';
  const wrongOrder = json(misplaced);
  assert.deepEqual(codes(await run(1, { page: wrongOrder, review: json(approval(wrongOrder)) })),
    [...gapCodes, 'abstract-to-appendix-required', 'claim-section-allocation-mismatch']);
});

test('readiness requires both placed figures and exact approval even when the unsupported claim is excluded', async t => {
  const run = await harness(t, systems);
  const scoped = structuredClone(systems.plan);
  scoped.sections.pop(); // Narrow scope; do not invent results for the missing experiment.
  const runPlan = ({ plan = scoped, decision } = {}, exit = 0) => {
    const planBytes = json(plan);
    const page = json({ ...systems.page, manuscriptPlanSha256: sha(planBytes) });
    return run(exit, { page, plan: planBytes, review: json(approval(page, decision)) });
  };
  assert.deepEqual(codes(await runPlan()), []);
  assert.deepEqual(codes(await runPlan({ decision: 'pending' }, 1)), ['current-approval-required']);
  const missing = structuredClone(scoped);
  missing.displays.pop();
  assert.deepEqual(codes(await runPlan({ plan: missing }, 1)), ['two-displays-required']);
  const unplaced = structuredClone(scoped);
  unplaced.displays[1].sectionId = null;
  assert.deepEqual(codes(await runPlan({ plan: unplaced }, 1)), ['display-unplaced']);
});

test('strict local control records reject ambiguous, oversized, and invalid input', async t => {
  const run = await harness(t, systems);
  const pageBytes = json(systems.page);
  const duplicate = pageBytes.replace('"quarterPages": 1', '"quarterPages": 2, "quarter\\u0050ages": 1');
  assert.match(await run(2, { page: duplicate }), /Duplicate JSON object key/);
  const review = json(approval(pageBytes)).replace('"decision": "approved"', '"decision": "declined", "decisi\\u006fn": "approved"');
  assert.match(await run(2, { review }), /Duplicate JSON object key/);
  assert.match(await run(2, { page: Buffer.alloc(32 * 1024 + 1) }), /32 KiB/);
  assert.match(await run(2, { page: Buffer.from([0xff]) }), /UTF-8/i);
  assert.match(await run(2, { page: json({ ...systems.page, renderedPages: 6 }) }), /Invalid fields/);
  const allocation = structuredClone(systems.page);
  allocation.sections[0].quarterPages = 0.5;
  assert.match(await run(2, { page: json(allocation) }), /whole quarter-pages/);
  allocation.sections[0] = allocation.sections[1];
  assert.match(await run(2, { page: json(allocation) }), /duplicate page section ID/);
});
