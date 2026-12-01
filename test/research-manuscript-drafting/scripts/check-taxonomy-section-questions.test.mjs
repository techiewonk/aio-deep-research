import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const checker = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/check-taxonomy-section-questions.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const claims = Buffer.from('Récord\nTiles were grouped by colour.\nTies were left unassigned.\nThe method works for every tile set.\nAn appendix covers tag names.\n');
const sources = Buffer.from('Récord\nDay 1: Sort red and blue tiles by colour; leave ties unassigned.\nDay 2: Appendix tag list.\n');
function pin(file, line) {
  const bytes = Buffer.from(line);
  const start = file.indexOf(bytes);
  assert.ok(start >= 0);
  return { start, end: start + bytes.length, sha256: sha(bytes) };
}
const procedure = pin(sources, 'Day 1: Sort red and blue tiles by colour; leave ties unassigned.');
const tags = pin(sources, 'Day 2: Appendix tag list.');
const claim = (id, line, evidence = [], open = null) => ({ id, anchor: pin(claims, line), evidence, open });
const dispute = { owner: 'synthesis-editor', reason: 'Only one set was observed; the generalization is disputed.' };
const draft = {
  kind: 'manuscript-plan', schemaVersion: 1, wordBudget: 250, claimFileSha256: sha(claims), sourceFileSha256: sha(sources),
  sections: [
    { id: 'methods', title: 'Methods', words: 100, claims: [
      claim('sort', 'Tiles were grouped by colour.', [procedure]), claim('ties', 'Ties were left unassigned.', [procedure]),
    ] },
    { id: 'synthesis', title: 'Synthesis', words: 120, claims: [
      claim('every-set', 'The method works for every tile set.', [], dispute),
    ] },
  ],
  displays: [
    { id: 'procedure-table', sectionId: 'methods', source: procedure, owner: 'methods-editor' },
    { id: 'coverage-table', sectionId: 'synthesis', source: null, owner: 'synthesis-editor' },
  ],
};
const approvalFor = bytes => ({ planSha256: sha(bytes), reviewerId: 'fixture-reviewer', decision: 'approved' });

test('taxonomy-to-section handoff across a declared scope reduction', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'aio-taxonomy-sections-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const paths = ['taxonomy.json', 'base.json', 'revised.json', 'claims.txt', 'sources.txt', 'review.json'].map(name => join(dir, name));
  async function run(expected, { freshApproval = false, changeRevised = () => {}, changeTaxonomy = () => {},
    sourceBytes = sources, serializeTaxonomy = json, baseContents = json } = {}) {
    const revised = structuredClone(draft);
    const base = { ...structuredClone(draft), wordBudget: 300 };
    base.sections.push({ id: 'appendix', title: 'Tag appendix', words: 50, claims: [claim('tags', 'An appendix covers tag names.', [tags])] });
    changeRevised(revised);
    const baseBytes = json(base);
    const revisedBytes = json(revised);
    const taxonomy = {
      kind: 'taxonomy-section-questions', schemaVersion: 1,
      revision: { basePlanSha256: sha(baseBytes), revisedPlanSha256: sha(revisedBytes), reason: 'Remove the tag appendix from the draft scope.',
        removedSectionIds: ['appendix'], reviewedSectionIds: ['methods', 'synthesis'] },
      sections: [
        { sectionId: 'methods', category: 'methods', focus: 'tile sorting' },
        { sectionId: 'synthesis', category: 'synthesis', focus: 'coverage across tile sets' },
      ],
      displayDecisions: [
        { displayId: 'procedure-table', claimIds: ['sort', 'ties'] },
        { displayId: 'coverage-table', claimIds: ['every-set'] },
      ],
    };
    changeTaxonomy(taxonomy);
    const decisions = [approvalFor(baseBytes), ...(freshApproval ? [approvalFor(revisedBytes)] : [])];
    const input = [serializeTaxonomy(taxonomy), baseContents(base), revisedBytes, claims, sourceBytes,
      json({ kind: 'manuscript-plan-review', schemaVersion: 1, decisions })];
    await Promise.all(paths.map((path, index) => writeFile(path, input[index])));
    const { error, status, stderr, stdout } = spawnSync(process.execPath, [checker, ...paths], { encoding: 'utf8', timeout: 30000 });
    assert.ifError(error);
    assert.equal(status, expected, stderr || stdout);
    if (expected === 2) {
      assert.equal(stdout, '');
      return stderr;
    }
    assert.equal(stderr, '');
    return { report: JSON.parse(stdout), taxonomy, baseBytes, revisedBytes };
  }

  await t.test('derives questions and distinct evidence requirements, preserves reviewed sections and rejects stale approval', async () => {
    const { report, taxonomy, baseBytes } = await run(1);
    assert.equal(report.status, 'not-ready');
    assert.deepEqual(report.revision, taxonomy.revision);
    assert.equal(report.taxonomySha256, sha(json(taxonomy)));
    assert.deepEqual(report.preservedReviewedSectionIds, ['methods', 'synthesis']);
    assert.deepEqual(report.baseApproval, approvalFor(baseBytes));
    assert.equal(report.approval, null);
    assert.ok(report.findings.some(row => row.code === 'approval-revision-mismatch'));
    assert.ok(report.findings.some(row => row.code === 'current-approval-required'));
    assert.equal(report.claimFileSha256, sha(claims));
    assert.equal(report.sourceFileSha256, sha(sources));
    const [methods, synthesis] = report.sectionBriefs;
    assert.deepEqual(report.sectionBriefs.map(row => row.sectionId), ['methods', 'synthesis']);
    assert.deepEqual(methods.readerQuestions, ['How was tile sorting performed?', 'What inputs and decision rules were used?']);
    assert.match(methods.evidenceRequirements[0], /dated procedure record for tile sorting/);
    assert.match(methods.passConditions[0], /reconstruct the procedure/);
    assert.equal(methods.hasSupportingSource, true);
    assert.deepEqual(synthesis.readerQuestions, ['What do the records show about coverage across tile sets?', 'Where does the evidence stop or disagree?']);
    assert.match(synthesis.evidenceRequirements[0], /comparison records for coverage across tile sets/);
    assert.match(synthesis.passConditions[0], /stays within the observed cases/);
    assert.equal(synthesis.hasSupportingSource, false);
    assert.deepEqual(synthesis.claimCoverage, [{ claimId: 'every-set', currentSource: false }]);
    assert.deepEqual(report.findings.filter(row => row.code === 'section-without-supporting-source'), [
      { code: 'section-without-supporting-source', sectionId: 'synthesis' },
    ]);
  });

  await t.test('places two displays for three seeded claims and blocks an unsupported dispute independently of approval or budget', async () => {
    const { report, revisedBytes } = await run(1, { freshApproval: true });
    assert.equal(report.status, 'not-ready');
    assert.deepEqual(report.approval, approvalFor(revisedBytes));
    assert.deepEqual([report.allocatedWords, report.wordBudget], [220, 250]);
    assert.deepEqual(report.openItems, [{ sectionId: 'synthesis', claimId: 'every-set', ...dispute }]);
    assert.deepEqual(report.displayDecisions, [
      { displayId: 'procedure-table', claimIds: ['sort', 'ties'], ...draft.displays[0], fulfilled: true },
      { displayId: 'coverage-table', claimIds: ['every-set'], ...draft.displays[1], fulfilled: false },
    ]);
    assert.deepEqual(report.findings, [
      { code: 'missing-evidence', sectionId: 'synthesis', claimId: 'every-set' },
      { code: 'open-claim-item', sectionId: 'synthesis', claimId: 'every-set' },
      { code: 'display-proposed', displayId: 'coverage-table' },
      { code: 'section-without-supporting-source', sectionId: 'synthesis' },
    ]);
  });

  await t.test('rejects a changed reviewed section despite a precise pin and fresh approval', async () => {
    const { report } = await run(1, { freshApproval: true, changeRevised: plan => { plan.sections[0].words++; } });
    assert.deepEqual(report.preservedReviewedSectionIds, ['synthesis']);
    assert.ok(report.findings.some(row => row.code === 'reviewed-section-changed' && row.sectionId === 'methods'));
  });

  await t.test('rejects unmatched pins, undeclared scope, ambiguity, and misassigned displays', async () => {
    assert.match(await run(2, { baseContents: plan => json(plan).trimEnd() }), /plan pins do not match/);
    assert.match(await run(2, { sourceBytes: Buffer.concat([sources, Buffer.from('\n')]) }), /same pinned claim and source files/);
    assert.match(await run(2, { changeTaxonomy: record => { record.revision.removedSectionIds = ['methods']; } }), /declared scope removal/);
    assert.match(await run(2, { serializeTaxonomy: record => json(record).replace('"schemaVersion": 1', '"schemaVersion": 0, "schemaVersion": 1') }), /Duplicate taxonomy key/);
    assert.match(await run(2, { changeTaxonomy: record => { record.displayDecisions[0].claimIds = ['every-set']; } }), /claims from the owning section/);
  });
});
