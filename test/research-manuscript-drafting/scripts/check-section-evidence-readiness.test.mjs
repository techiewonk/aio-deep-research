import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-section-evidence-readiness.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const supported = 'Tray A held three tiles.';
const disputed = 'Every future tray will hold four tiles.';
const claims = Buffer.from(`Toy notes: résumé\nThe tray was labeled A.\n${supported}\n${disputed}\nA single tray was counted.\n`);
const source = Buffer.from('Toy ledger\nLabel: A\nCount: 3\nColors: red, blue, green\nTrays observed: 1\n');
const gap = { owner: 'result-owner', reason: 'Missing source for the unobserved outcome; review remains unresolved.' };
function span(bytes, text) {
  const exact = Buffer.from(text);
  const start = bytes.indexOf(exact);
  assert.ok(start >= 0);
  return { start, end: start + exact.length, sha256: sha(exact) };
}
const count = span(source, 'Count: 3');
const colors = span(source, 'Colors: red, blue, green');
const baseClaim = (id, text, evidence, open = null) => ({ id, anchor: span(claims, text), evidence, open });
const binding = (id, wording, outcomes, words, stance = 'supported') => ({ id, wording, words,
  outcomes: outcomes.map(([id, evidenceIndex]) => ({ id, evidenceIndex })), figureIds: ['figure-2'],
  review: { id: `review-${id}`, stance, adjudication: stance === 'supported' ? 'not-required' : 'pending' } });
function fixture() {
  const plan = {
    kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 800, claimFileSha256: sha(claims), sourceFileSha256: sha(source),
    sections: [
      { id: 'intro', title: 'Introduction', words: 150, claims: [baseClaim('intro', 'The tray was labeled A.', [span(source, 'Label: A')])] },
      { id: 'results', title: 'Results', words: 450, claims: [baseClaim('C1', supported, [count, colors]), baseClaim('C2', disputed, [], gap)] },
      { id: 'discussion', title: 'Discussion', words: 200, claims: [baseClaim('discussion', 'A single tray was counted.', [span(source, 'Trays observed: 1')])] },
    ],
    displays: [{ id: 'figure-2', sectionId: 'results', source: null, owner: 'figure-owner' }],
  };
  const overlay = { kind: 'section-evidence-plan', schemaVersion: 1, manuscriptPlanSha256: '', pageLimit: 8,
    allocations: [{ id: 'intro', quarterPages: 8 }, { id: 'results', quarterPages: 16 }, { id: 'discussion', quarterPages: 8 }],
    figures: [{ id: 'figure-2', render: null }],
    claims: [binding('intro', null, [['tray-label', 0]], 100), binding('C1', supported, [['tray-count', 0], ['tray-colors', 1]], 200),
      binding('C2', null, [['future-tray-count', null]], 250, 'disputed'), binding('discussion', null, [['sample-size', 0]], 150)],
  };
  return { plan, overlay };
}
const results = report => report.sections.find(row => row.id === 'results');
const c2 = report => results(report).claims.find(row => row.id === 'C2');
const item = (code, claimId = 'C2') => ({ code, sectionId: 'results', claimId });
const common = report => {
  assert.ok(report.plannedPages <= report.pageLimit);
  assert.ok(report.allocatedWords <= report.wordBudget);
  assert.ok(results(report).plannedClaimWords <= results(report).wordAllocation);
  assert.equal(c2(report).review.stance, 'disputed');
  assert.deepEqual(c2(report).outcomes, [{ id: 'future-tray-count', evidence: null }]);
  assert.deepEqual(c2(report).open, gap);
  assert.ok(c2(report).figureIds.includes('figure-2'));
  assert.partialDeepStrictEqual(report.figures[0], { id: 'figure-2', sectionId: 'results', status: 'proposed', render: null, owner: 'figure-owner' });
  assert.deepEqual(report.draftBlockers.filter(row => row.claimId === 'C2'),
    ['missing-evidence', 'open-claim-item', 'required-result-missing', 'claim-adjudication-pending'].map(code => item(code)));
  assert.ok(report.draftBlockers.some(row => row.code === 'figure-not-rendered' && row.displayId === 'figure-2'));
  assert.equal(report.draftReady, false);
};

const cases = [
  ['per-claim binding, not just a separately placed figure', ({ plan, overlay }) => {
    plan.displays.push({ id: 'figure-1', sectionId: 'intro', source: null, owner: 'intro-owner' });
    overlay.figures.push({ id: 'figure-1', render: null });
    overlay.claims[0].figureIds = ['figure-1'];
  }, report => {
    for (const section of report.sections) for (const claim of section.claims) {
      assert.ok(claim.outcomes.every(outcome => outcome.id.length > 0));
      assert.deepEqual(claim.figureIds, [claim.id === 'intro' ? 'figure-1' : 'figure-2']);
    }
    assert.equal(report.figures.find(row => row.id === 'figure-1').sectionId, 'intro');
    assert.deepEqual(results(report).claims[0].outcomes,
      [{ id: 'tray-count', evidence: count }, { id: 'tray-colors', evidence: colors }]);
    assert.equal(report.figures[0].source, null);
    assert.ok(report.draftBlockers.some(row => row.code === 'display-proposed' && row.displayId === 'figure-2'));
  }],
  ['eight pages allocated with Figure 2 placed in Results', ({ overlay }) => {
    [overlay.allocations[0].quarterPages, overlay.allocations[1].quarterPages, overlay.allocations[2].quarterPages] = [6, 20, 6];
  }, report => {
    assert.equal(report.pageLimit, 8);
    assert.equal(report.plannedPages, 8);
    assert.deepEqual(report.sections.map(({ id, quarterPages }) => [id, quarterPages]), [['intro', 6], ['results', 20], ['discussion', 6]]);
    assert.equal(report.renderedPages, null);
    assert.equal(results(report).title, 'Results');
    assert.equal(report.figures[0].sectionId, results(report).id);
    assert.deepEqual(report.draftBlockers.find(row => row.code === 'missing-evidence'), item('missing-evidence'));
  }],
  ['pending adjudication at the owning section’s exact word cap', ({ plan, overlay }) => {
    plan.sections[1].words = 350;
    overlay.claims[2].words = 150;
  }, report => {
    assert.equal(results(report).wordAllocation, 350);
    assert.equal(results(report).plannedClaimWords, 350);
    assert.equal(c2(report).words, 150);
    assert.equal(c2(report).review.adjudication, 'pending');
    assert.deepEqual(c2(report).figureIds, [report.figures[0].id]);
    assert.deepEqual(report.draftBlockers.find(row => row.code === 'claim-adjudication-pending'), item('claim-adjudication-pending'));
  }],
  ['three sections with required C1 outcomes, empty C2 evidence and source-backed figure without render', ({ plan }) => {
    plan.displays[0].source = colors;
  }, report => {
    assert.deepEqual(report.sections.map(row => row.id), ['intro', 'results', 'discussion']);
    assert.deepEqual(results(report).claims[0].outcomes,
      [{ id: 'tray-count', evidence: count }, { id: 'tray-colors', evidence: colors }]);
    assert.deepEqual(c2(report).outcomes, [{ id: 'future-tray-count', evidence: null }]);
    assert.deepEqual(report.figures[0], { id: 'figure-2', sectionId: 'results', owner: 'figure-owner', source: colors, status: 'proposed', render: null });
  }],
  ['acceptance of reviewed planning with all declared locators current and owned gaps', () => {}, report => {
    assert.equal(report.locatorsCurrent, true);
    assert.deepEqual(report.review, { reviewerId: 'fixture-reviewer', decision: 'accepted' });
    assert.deepEqual(c2(report).anchor, span(claims, disputed));
    assert.equal(c2(report).open.owner, 'result-owner');
    assert.equal(report.figures[0].owner, 'figure-owner');
    assert.equal(report.figures[0].source, null);
    assert.deepEqual(report.planningBlockers, []);
    assert.equal(report.planningStatus, 'recorded-review-accepted');
    assert.equal(report.draftReady, false);
  }],
  ['reviewed wording includes C1 results; C2 links to disposition only', ({ overlay }) => {
    overlay.claims[2].review.id = 'revision-two-dissent';
    overlay.claims[2].wording = disputed;
  }, report => {
    assert.deepEqual(results(report).claims[0].outcomes,
      [{ id: 'tray-count', evidence: count }, { id: 'tray-colors', evidence: colors }]);
    assert.deepEqual(c2(report).review, { id: 'revision-two-dissent', stance: 'disputed', adjudication: 'pending' });
    assert.deepEqual(report.reviewedWording, [{ sectionId: 'results', claimId: 'C1', wording: supported }]);
    assert.ok(!JSON.stringify(report).includes(disputed));
  }],
];

test('section evidence readiness', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'aio-section-evidence-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  async function run({ mutate = () => {}, receipt = row => json(row), exit = 0, sourceBytes = source, serialize = json } = {}) {
    const input = fixture();
    mutate(input);
    const planBytes = json(input.plan);
    input.overlay.manuscriptPlanSha256 ||= sha(planBytes);
    const overlayBytes = serialize(input.overlay);
    const reviewBytes = receipt({ kind: 'section-evidence-plan-review', schemaVersion: 1,
      evidencePlanSha256: sha(overlayBytes), reviewerId: 'fixture-reviewer', decision: 'accepted' });
    const paths = ['overlay.json', 'plan.json', 'claims.txt', 'source.txt', 'review.json'].map(name => join(dir, name));
    await Promise.all([overlayBytes, planBytes, claims, sourceBytes, reviewBytes].map((bytes, i) => bytes === null ? null : writeFile(paths[i], bytes)));
    const args = reviewBytes === null ? paths.slice(0, 4) : paths;
    const { status, stdout, stderr, error } = spawnSync(process.execPath, [checker, ...args], { encoding: 'utf8', timeout: 12000 });
    assert.ifError(error);
    assert.equal(status, exit, stderr || stdout);
    if (exit === 2) {
      assert.equal(stdout, '');
      return stderr;
    }
    assert.equal(stderr, '');
    const report = JSON.parse(stdout);
    assert.equal(report.manuscriptPlanSha256, sha(planBytes));
    assert.equal(report.evidencePlanSha256, sha(overlayBytes));
    assert.equal(report.claimFileSha256, sha(claims));
    assert.equal(report.sourceFileSha256, sha(sourceBytes));
    if (report.review) assert.equal(report.reviewSha256, sha(reviewBytes));
    else assert.equal(report.reviewSha256, null);
    return report;
  }
  for (const [name, mutate, verify] of cases) {
    await t.test(name, async caseTest => {
      const report = await run({ mutate });
      await caseTest.test('original criterion', () => verify(report));
      await caseTest.test('consolidated criterion', () => common(report));
    });
  }

  await t.test('a current C2 locator does not substitute for adjudication', async () => {
    const report = await run({ mutate: ({ plan, overlay }) => {
      plan.sections[1].claims[1].evidence = [count];
      overlay.claims[2].outcomes = [{ id: 'observed-tray-count', evidenceIndex: 0 }];
      overlay.claims[2].wording = disputed;
    } });
    assert.equal(report.locatorsCurrent, true);
    assert.deepEqual(c2(report).outcomes, [{ id: 'observed-tray-count', evidence: count }]);
    assert.deepEqual(report.draftBlockers.filter(row => row.claimId === 'C2'),
      ['open-claim-item', 'claim-adjudication-pending'].map(code => item(code)));
    assert.deepEqual(report.reviewedWording.map(row => row.claimId), ['C1']);
    assert.ok(!JSON.stringify(report).includes(disputed));
  });

  const controls = [
    ['missing source without owner', { mutate: ({ plan }) => { plan.sections[1].claims[1].open = null; } }, 'missing-source-unassigned'],
    ['proposed figure without placement', { mutate: ({ plan }) => { plan.displays[0].sectionId = null; } }, 'display-unplaced'],
    ['no review', { receipt: () => null }, 'current-planning-review-required'],
    ['review of different bytes', { receipt: row => json({ ...row, evidencePlanSha256: sha('previous') }) }, 'review-revision-mismatch'],
    ['source file changed', { sourceBytes: Buffer.concat([source, Buffer.from('x')]) }, 'source-file-changed'],
    ['provided locator is stale despite an otherwise current source', { mutate: ({ plan }) => { plan.sections[1].claims[0].evidence[0] = { ...count, end: count.end - 1 }; } }, 'evidence-anchor-not-current'],
    ['page overflow despite fitting words', { mutate: ({ overlay }) => { overlay.allocations[1].quarterPages++; } }, 'page-budget-exceeded'],
    ['section overflow despite fitting pages', { mutate: ({ overlay }) => { overlay.claims[2].words++; } }, 'section-word-budget-exceeded'],
  ];
  for (const [name, options, reason] of controls) {
    await t.test(name, async () => {
      const report = await run({ ...options, exit: 1 });
      assert.equal(report.planningStatus, 'not-accepted');
      assert.equal(report.draftReady, false);
      assert.ok(report.planningBlockers.some(row => row.code === reason));
      assert.equal(report.locatorsCurrent, !['source-file-changed', 'evidence-anchor-not-current'].includes(reason));
      assert.deepEqual(report.reviewedWording, []);
    });
  }
  const malformed = [
    ['unknown figure', ({ overlay }) => { overlay.claims[1].figureIds = ['figure-9']; }, /known, distinct figure IDs/],
    ['no result IDs', ({ overlay }) => { overlay.claims[2].outcomes = []; }, /required result IDs/],
    ['result references a nonexistent span', ({ overlay }) => { overlay.claims[2].outcomes[0].evidenceIndex = 0; }, /distinct evidence span/],
    ['an assigned span is not bound to a result', ({ overlay }) => { overlay.claims[1].outcomes.pop(); }, /Every claim evidence span/],
    ['missing figure owner', ({ plan }) => { delete plan.displays[0].owner; }, /Invalid fields for display/],
    ['missing render declaration', ({ overlay }) => { delete overlay.figures[0].render; }, /Invalid figure declaration fields/],
    ['unbound wording', ({ overlay }) => { overlay.claims[1].wording += ' Extra.'; }, /match its pinned anchor/],
    ['overlay pins different plan bytes', ({ overlay }) => { overlay.manuscriptPlanSha256 = sha('previous'); }, /revision does not match/],
  ];
  for (const [name, mutate, message] of malformed) {
    await t.test(name, async () => assert.match(await run({ mutate, exit: 2 }), message));
  }
  await t.test('reject duplicate fields and oversized records', async () => {
    assert.match(await run({ exit: 2, serialize: row => json(row).replace('"pageLimit": 8', '"pageLimit": 7, "page\\u004cimit": 8') }), /Duplicate JSON object key/);
    assert.match(await run({ exit: 2, serialize: row => json(row) + ' '.repeat(64 * 1024) }), /64 KiB/);
  });
});
