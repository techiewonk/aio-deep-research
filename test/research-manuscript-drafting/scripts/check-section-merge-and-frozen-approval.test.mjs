import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-section-merge-and-frozen-approval.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const binding = (needId, sourceId, tier = 'full') => ({ needId, sourceId, tier });
const claim = (id, needIds, bindings = [], kind = 'single') => ({ id, kind, needIds, bindings });
const h3 = (id, needs, claims, focus = `Check ${id}`) => ({ id, focus, needs, claims });
const need = (id, request) => ({ id, request });
function fixture() {
  const chapter = (id, subsections) => ({ id, synthesis: `Relate the recorded obligations for ${id}.`,
    lead: { obligation: `Name the boundaries in ${id} before presenting the records.`, subsectionIds: subsections.map(row => row.id) }, subsections });
  const chapters = [chapter('H2-1', [
    h3('H3-1', [need('N1', 'Locate the first dated register.')], [claim('C1', ['N1'], [binding('N1', 'Register')])]),
    h3('H3-2', [need('N2', 'Locate a dated count with its unit.')], [claim('C2', ['N2'], [binding('N2', 'Count')])]),
    h3('H3-3', [need('N3', 'Locate the dated filing note.')], [claim('C3', ['N3'], [binding('N3', 'Filing')])]),
  ]), chapter('H2-2', [
    h3('H3-4', [need('N4', 'Locate the dated index.')], [claim('C4', ['N4'], [binding('N4', 'Index')])]),
  ]), chapter('H2-3', [
    h3('H3-5', [need('N5', 'Locate the dated inventory.')], [claim('C5', ['N5'], [binding('N5', 'Inventory')])]),
  ])];
  return { kind: 'section-merge-plan', schemaVersion: 1, taxonomy: chapters.map((row, i) => ({ chapterId: row.id, label: `Group ${i + 1}` })),
    chapters, sourceIds: ['Register', 'Count', 'Filing', 'Index', 'Inventory', 'Repeat'] };
}

function run(t, base, proposal = base, options = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'section-merge-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  function write(name, value) {
    const path = join(folder, name);
    const bytes = Buffer.from(typeof value === 'string' ? value : JSON.stringify(value) + '\n');
    writeFileSync(path, bytes, { flag: 'wx' });
    return { path, bytes, pin: sha(bytes) };
  }
  const a = write('frozen.json', base);
  const b = write('proposal.json', proposal);
  const r = write('review.json', { kind: 'section-merge-review', schemaVersion: 1,
    planSha256: options.reviewFor ?? a.pin, reviewerId: 'reviewer-1', decision: options.decision ?? 'accepted' });
  const out = spawnSync(process.execPath, [checker, a.path, a.pin, b.path, options.proposalPin ?? b.pin, r.path, r.pin, ...(options.pair ?? [])],
    { encoding: 'utf8', timeout: 10000 });
  assert.ifError(out.error);
  assert.deepEqual(readdirSync(folder).sort(), ['frozen.json', 'proposal.json', 'review.json']);
  for (const { path, bytes } of [a, b, r]) assert.deepEqual(readFileSync(path), bytes);
  if (out.status === 2) {
    assert.equal(out.stdout, '');
    return { code: out.status, error: out.stderr.trim() };
  }
  assert.equal(out.stderr, '');
  const report = JSON.parse(out.stdout);
  assert.deepEqual([report.baseSha256, report.proposalSha256, report.reviewSha256], [a.pin, b.pin, r.pin]);
  assert.equal(report.draftReady, false);
  return { code: out.status, report };
}

const pair = ['H3-1', 'H3-2', 'H3-M'];
function sparseMerge() {
  const base = fixture();
  base.chapters[0].subsections[0].claims[0].bindings = [];
  base.chapters[0].subsections[1].claims[0].bindings[0].tier = 'title';
  const proposal = structuredClone(base);
  const chapter = proposal.chapters[0];
  const [left, right, retained] = chapter.subsections;
  chapter.subsections = [h3('H3-M', [left.needs[0], right.needs[0]], [left.claims[0], right.claims[0]], 'Record both retrieval obligations'), retained];
  chapter.lead.subsectionIds = ['H3-M', 'H3-3'];
  return [base, proposal];
}

test('outline budgeting: merge two sparse adjacent H3s, keep both retrieval needs, and mark the old map stale', t => {
  const [base, proposal] = sparseMerge();
  const before = run(t, base).report.chapters[0].subsections;
  assert.deepEqual(before.slice(0, 2).map(row => [row.id, row.missingEvidence.map(need => need.id)]),
    [['H3-1', ['N1']], ['H3-2', ['N2']]]);
  const { code, report } = run(t, base, proposal, { pair });
  assert.equal(code, 1);
  assert.equal(report.merge.previousMapStatus, 'stale');
  assert.deepEqual(report.merge.idMap.slice(0, 2).map(({ from, to }) => [from, to]), [['H3-1', 'H3-M'], ['H3-2', 'H3-M']]);
  const merged = report.chapters[0].subsections.find(row => row.id === 'H3-M');
  assert.deepEqual(merged.missingEvidence, before.slice(0, 2).flatMap(row => row.missingEvidence));
});

test('consolidated acceptance: exact complete ID and need maps; old approval does not transfer', t => {
  const [base, proposal] = sparseMerge();
  const { code, report } = run(t, base, proposal, { pair });
  assert.equal(code, 1);
  assert.equal(report.merge.previousMapStatus, 'stale');
  assert.deepEqual(report.merge.idMap.map(row => [row.chapterId, row.from, row.to]), [
    ['H2-1', 'H3-1', 'H3-M'], ['H2-1', 'H3-2', 'H3-M'], ['H2-1', 'H3-3', 'H3-3'],
    ['H2-2', 'H3-4', 'H3-4'], ['H2-3', 'H3-5', 'H3-5'],
  ]);
  // Join by unique need ID on each input independently of the declared pair.
  function owners(plan) {
    return Object.fromEntries(plan.chapters.flatMap(chapter => chapter.subsections.flatMap(section =>
      section.needs.map(({ id, request }) => [id, { section: section.id, request }]))));
  }
  const old = owners(base), next = owners(proposal);
  assert.deepEqual(Object.keys(next).sort(), Object.keys(old).sort());
  assert.deepEqual(report.merge.needMap, Object.entries(old).map(([needId, { section: from, request }]) => {
    assert.equal(next[needId].request, request);
    return { needId, from, to: next[needId].section };
  }));
  assert.deepEqual(report.chapters[0].subsections[0].missingEvidence, [base.chapters[0].subsections[0].needs[0], base.chapters[0].subsections[1].needs[0]]);
  assert.deepEqual(report.chapters[0].lead.subsectionIds, ['H3-M', 'H3-3']);
  assert.deepEqual(report.approval, { status: 'stale', requiresNewReview: true, baseDecision: 'accepted', reviewerId: 'reviewer-1',
    taxonomyChanged: false, skeletonChanged: true, sourceMappingChanged: true });
});

test('merge rejects nonadjacency, dropped or rewritten needs, and retiering or out-of-scope changes', t => {
  const [base, proposal] = sparseMerge();
  for (const ids of [['H3-1', 'H3-3', 'H3-M'], ['H3-3', 'H3-4', 'H3-M'], ['H3-2', 'H3-1', 'H3-M']]) {
    assert.match(run(t, base, proposal, { pair: ids }).error, /adjacent/);
  }
  for (const corrupt of [
    p => { p.chapters[0].subsections[0].claims.pop(); p.chapters[0].subsections[0].needs.pop(); },
    p => { p.chapters[0].subsections[0].needs[1].request = 'Different request'; },
    p => { p.chapters[0].subsections[0].claims[1].bindings[0].tier = 'full'; },
    p => { p.chapters[2].subsections[0].focus = 'Different topic'; },
  ]) {
    const revised = structuredClone(proposal);
    corrupt(revised);
    assert.match(run(t, base, revised, { pair }).error, /preserve ordered needs/);
  }
});

test('H2 briefs retain the ordered three-H3 synthesis and lead obligation; incomplete or changed card is not cleared', t => {
  const base = fixture();
  const current = run(t, base);
  assert.equal(current.code, 0);
  const card = current.report.chapters[0];
  assert.equal(card.id, 'H2-1');
  assert.equal(card.synthesis, base.chapters[0].synthesis);
  assert.deepEqual(card.lead, { obligation: base.chapters[0].lead.obligation, subsectionIds: ['H3-1', 'H3-2', 'H3-3'] });
  assert.equal(card.h2CardComplete, true);
  assert.equal(current.report.approval.status, 'current');
  const incomplete = structuredClone(base);
  incomplete.chapters[0].lead = null;
  assert.equal(run(t, incomplete).report.chapters[0].h2CardComplete, false);
  const changed = structuredClone(base);
  changed.chapters[0].lead.obligation = 'Name the time bounds first.';
  assert.equal(run(t, base, changed).report.approval.status, 'stale');
  changed.chapters[0].lead.subsectionIds.reverse();
  assert.match(run(t, base, changed).error, /chapter order/);
});

test('taxonomy-only change stales the reviewed skeleton without editing the frozen files', t => {
  const base = fixture(), revised = structuredClone(base);
  revised.taxonomy[0].label = 'Revised group';
  const { code, report } = run(t, base, revised);
  assert.equal(code, 1);
  assert.equal(report.approval.status, 'stale');
  assert.equal(report.approval.taxonomyChanged, true);
  assert.equal(report.approval.skeletonChanged, false);
  assert.equal(report.approval.sourceMappingChanged, false);
  assert.equal(run(t, revised, revised, { decision: 'pending' }).report.approval.status, 'not-approved');
  assert.equal(run(t, revised).report.approval.status, 'current');
});

test('title-only H3-2 keeps its ID and exact evidence needed, without upgrading title metadata', t => {
  const base = fixture();
  base.chapters[0].subsections[1].claims[0].bindings[0].tier = 'title';
  const { code, report } = run(t, base);
  assert.equal(code, 1);
  assert.equal(report.approval.status, 'current');
  const row = report.chapters[0].subsections.find(section => section.id === 'H3-2');
  assert.deepEqual(row.claims, [{ id: 'C2', status: 'limited', missingEvidence: [{ id: 'N2', request: 'Locate a dated count with its unit.' }] }]);
  assert.deepEqual(row.sources, ['Count']);
  assert.deepEqual(row.missingEvidence, row.claims[0].missingEvidence);
});

test('refinement identifies exactly eight distinct claims using one source and one unsupported comparison', t => {
  const base = fixture(), revised = structuredClone(base);
  const h = revised.chapters[0].subsections[0];
  h.needs.push(need('N6', 'Locate the corresponding second register.'));
  h.claims = Array.from({ length: 7 }, (_, i) => claim(`R${i + 1}`, ['N1'], [binding('N1', 'Repeat')]));
  h.claims.push(claim('R8', ['N1', 'N6'], [binding('N1', 'Repeat'), binding('N6', 'Repeat', 'title')], 'comparison'));
  const { code, report } = run(t, base, revised);
  assert.equal(code, 1);
  assert.equal(h.claims.flatMap(c => c.bindings.filter(b => b.sourceId === 'Repeat')).length, 9);
  const uses = h.claims.filter(c => c.bindings.some(b => b.sourceId === 'Repeat')).map(c => c.id);
  assert.deepEqual(report.reusedSources, [{ sourceId: 'Repeat', distinctClaims: 8, claimIds: uses }]);
  assert.deepEqual(report.unsupportedComparisons, [{ chapterId: 'H2-1', subsectionId: 'H3-1', claimId: 'R8', needIds: ['N6'] }]);
  assert.equal(report.approval.requiresNewReview, true);
});

test('sparse bindings block decomposition for only the chapter with an unfilled need', t => {
  const base = fixture();
  base.chapters[1].subsections[0].claims[0].bindings = [];
  const { code, report } = run(t, base);
  assert.equal(code, 1);
  assert.deepEqual(report.chapters.map(({ id, retrievalRequired, decomposition }) => [id, retrievalRequired, decomposition]), [
    ['H2-1', false, 'no-declared-retrieval-gap'], ['H2-2', true, 'hold-for-retrieval'], ['H2-3', false, 'no-declared-retrieval-gap'],
  ]);
  assert.deepEqual(report.chapters[1].subsections[0].missingEvidence, [{ id: 'N4', request: 'Locate the dated index.' }]);
});

test('identical H3 source clusters flag overlap and suggest only nonshared requests; remapping requires new review', t => {
  const base = fixture();
  const [left, right] = base.chapters[0].subsections;
  right.claims[0].bindings[0].sourceId = 'Register';
  left.needs.push(need('N6', 'Shared request.'));
  right.needs.push(need('N7', 'Shared request.'));
  left.claims.push(claim('C6', ['N6'], [binding('N6', 'Register')]));
  right.claims.push(claim('C7', ['N7'], [binding('N7', 'Register')]));
  const beforeRun = run(t, base);
  assert.equal(beforeRun.code, 1);
  const before = beforeRun.report;
  assert.equal(before.chapters[0].retrievalRequired, false);
  assert.deepEqual(before.overlaps, [{ chapterId: 'H2-1', subsectionIds: ['H3-1', 'H3-2'], sourceIds: ['Register'], distinction: [
    { subsectionId: 'H3-1', confineTo: [left.needs[0]] }, { subsectionId: 'H3-2', confineTo: [right.needs[0]] },
  ] }]);
  const sameRequests = structuredClone(base);
  sameRequests.chapters[0].subsections[1].needs[0].request = left.needs[0].request;
  assert.equal(run(t, sameRequests).report.overlaps[0].distinction, null);
  const revised = structuredClone(base);
  for (const claim of revised.chapters[0].subsections[1].claims) claim.bindings[0].sourceId = 'Count';
  const after = run(t, base, revised).report;
  assert.deepEqual(after.overlaps, []);
  assert.equal(after.approval.sourceMappingChanged, true);
  assert.equal(after.approval.skeletonChanged, false);
  assert.equal(after.approval.requiresNewReview, true);
});

test('fails closed on bad pins, mismatched review targets, and ambiguous records; byte-only changes also stale', t => {
  const base = fixture();
  assert.match(run(t, base, base, { proposalPin: '0'.repeat(64) }).error, /pin mismatch/);
  assert.match(run(t, base, base, { reviewFor: '0'.repeat(64) }).error, /exact base/);
  assert.match(run(t, base, JSON.stringify(base).replace('"schemaVersion":1', '"schemaVersion":1,"schema\\u0056ersion":1')).error, /Duplicate JSON member/);
  const bytesChanged = run(t, base, JSON.stringify(base, null, 1)).report;
  assert.equal(bytesChanged.approval.status, 'stale');
  assert.equal(bytesChanged.approval.taxonomyChanged, false);
  assert.equal(bytesChanged.approval.skeletonChanged, false);
  assert.equal(bytesChanged.approval.sourceMappingChanged, false);
});
