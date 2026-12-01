import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  revisionOf, reviewVisualSequence, reviewTerminology, reviewFormat, planLanguageEdit,
  reviewFrontMatter, previewSourceAlignment, planReconstruction,
} from '../../../skills/research-thesis-assembly/scripts/check-versioned-thesis-assembly-review-packet.mjs';

// Invoke only the fixed checkout verifier on fixed fictional bytes in an isolated folder.
function verifyLanguageEdit(t, source, { candidate, worklist }) {
  const folder = mkdtempSync(join(tmpdir(), 'thesis-assembly-closeout-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const files = ['chapter.md', 'preview.md', 'worklist.json'].map(name => join(folder, name));
  const verifier = fileURLToPath(new URL('../../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
  [source, candidate, JSON.stringify(worklist)].forEach((content, i) => writeFileSync(files[i], content));
  const run = spawnSync(process.execPath, [verifier, ...files], { encoding: 'utf8', timeout: 15_000, windowsHide: true });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stderr || run.stdout);
  assert.equal(JSON.parse(run.stdout).status, 'declared-copyedits-match');
  assert.equal(readFileSync(files[0], 'utf8'), source);
}

test('R40 thesis assembly: one review packet of fictional redirection, preview and discrepancy records', t => {
  const passages = [
    { chapter: 'ch1.md', locator: '#background/p1', text: 'The index lists the paper tiles.' },
    { chapter: 'ch1.md', locator: '#method/p2', text: 'The index also describes the tile order.' },
    { chapter: 'ch2.md', locator: '#results/p4', text: 'The tally is given by group.' },
  ];
  const placements = passages.map(({ chapter, locator, text }, i) => ({
    visual: `tile-${i + 1}`, chapter, locator, role: i < 2 ? 'explain index order' : 'summarize grouped tally', passageRevision: revisionOf(text),
  }));
  const sequence = reviewVisualSequence(passages, placements);
  assert.deepEqual(sequence.mappings.map(({ visual, chapter, locator, status }) => [visual, chapter, locator, status]), [
    ['tile-1', 'ch1.md', '#background/p1', 'current-placement-record'],
    ['tile-2', 'ch1.md', '#method/p2', 'current-placement-record'],
    ['tile-3', 'ch2.md', '#results/p4', 'current-placement-record'],
  ]);
  assert.deepEqual(sequence.duplicatedRoles, [{ role: 'explain index order', visuals: ['tile-1', 'tile-2'] }]);
  const changed = passages.map((row, i) => i === 1 ? { ...row, text: 'A separate register describes tile order.' } : row);
  const revised = reviewVisualSequence(changed, placements);
  assert.deepEqual(revised.mappings.map(row => row.status), ['current-placement-record', 'reopened', 'current-placement-record']);
  assert.equal(revised.mappings[1].mappedRevision, revisionOf(passages[1].text));
  assert.equal(revised.mappings[1].currentRevision, revisionOf(changed[1].text));
  assert.equal(revised.renderReview, 'not-performed');

  const tableRevision = revisionOf('old tally | Tally Guild');
  const prose = [
    { artifact: 'ch1.md', locator: '#p1/s1', text: 'The old tally is listed @tiles.' },
    { artifact: 'ch1.md', locator: '#p1/s2', text: 'Tally Guild supplied the folder.' },
  ];
  const terms = {
    glossaryRevision: 'glossary-v2', glossary: [
      { construct: 'count', canonical: 'tile count', aliases: ['tally'], obsolete: ['old tally'] },
      { construct: 'ordering', canonical: 'tile rank', aliases: ['tally'], obsolete: [] },
    ], cells: [
      { artifact: 'tables.md', locator: '#table1/r1/c1', revision: tableRevision, construct: 'count', term: 'old tally' },
      { artifact: 'tables.md', locator: '#table1/r1/c2', revision: tableRevision, construct: 'count', term: 'Tally Guild' },
    ], exceptions: [{ artifact: 'tables.md', locator: '#table1/r1/c2', term: 'Tally Guild', revision: tableRevision, reason: 'Fictional organization name' }],
    before: prose,
    after: [{ ...prose[0], text: 'The tile count is listed.' }, { ...prose[1], text: 'Tally Guild supplied the folder @tiles.' }],
  };
  const terminology = reviewTerminology(terms);
  assert.deepEqual(terminology.collisions, [{ term: 'tally', constructs: ['count', 'ordering'] }]);
  assert.deepEqual(terminology.cellFindings.map(({ locator, status, term }) => [locator, status, term]), [
    ['#table1/r1/c1', 'obsolete-term', 'old tally'], ['#table1/r1/c2', 'named-entity-exception', 'Tally Guild'],
  ]);
  assert.equal(terminology.cellFindings[0].canonical, 'tile count');
  assert.equal(terminology.citationGate, 'reject-citation-placement');
  assert.deepEqual(terminology.citationChanges.map(row => [row.locator, row.before, row.after]), [
    ['#p1/s1', ['@tiles'], []], ['#p1/s2', [], ['@tiles']],
  ]);
  assert.equal(reviewTerminology({ ...terms, after: [{ ...prose[0], text: 'The tile count is listed @tiles.' }, prose[1]] }).citationGate, 'sentence-citations-preserved');

  const format = reviewFormat({ format: 'compilation', draftRevision: revisionOf('#body/papers'), sections: ['#body/papers'], rules: [
    { id: 'integrative-synthesis', revision: 'format-r4', location: '#body/standalone-synthesis', appliesTo: 'compilation', decision: 'selected' },
    { id: 'adapted-work-index', revision: 'back-r2', location: '#back/adapted-work-index', appliesTo: 'all', decision: 'selected' },
    { id: 'monograph-overview', revision: 'format-r4', location: '#front/monograph-overview', appliesTo: 'monograph', decision: 'selected' },
    { id: 'unconfirmed-index', revision: 'draft-r1', location: '#back/unconfirmed', appliesTo: 'all', decision: 'pending' },
  ] });
  assert.deepEqual(format.rows.map(row => [row.status, row.location, row.revision]), [
    ['missing', '#body/standalone-synthesis', 'format-r4'], ['missing', '#back/adapted-work-index', 'back-r2'],
    ['not-applicable', '#front/monograph-overview', 'format-r4'], ['open-rule-record', '#back/unconfirmed', 'draft-r1'],
  ]);
  assert.equal(format.institutionalConformance, 'not-assessed');

  const opening = '本章先列出纸片。本章接着描述顺序。\n记录可能反映顺序。 $n=x+y$ \\cite{tiles}\n';
  const span = (before, after, scope, id) => ({ id, before, after, scope, start: Buffer.byteLength(opening.slice(0, opening.indexOf(before))) });
  const language = planLanguageEdit(opening, [
    span('本章接着描述顺序。', '随后描述顺序。', 'wording-only', 'transition'),
    span('记录可能反映顺序。', '记录必然证明顺序。', 'substantive', 'certainty'),
  ]);
  assert.equal(language.candidate, '本章先列出纸片。随后描述顺序。\n记录可能反映顺序。 $n=x+y$ \\cite{tiles}\n');
  assert.deepEqual(language.worklist.edits.map(edit => edit.decision), ['approved', 'declined']);
  assert.equal(language.semanticReview, 'not-assessed');
  verifyLanguageEdit(t, opening, language);

  const body = { artifact: 'ch2.md', locator: '#results/p4', revision: revisionOf('17 tiles'), sampleCount: 17 };
  const frontInput = { body, abstracts: [
    { locale: 'zh', artifact: 'abstract-zh.tex', locator: '#sample', revision: revisionOf('17 张'), sampleCount: 17 },
    { locale: 'en', artifact: 'abstract-en.tex', locator: '#sample', revision: revisionOf('15 tiles'), sampleCount: 15 },
  ], ancillary: { artifact: 'front.tex', locator: '#ancillary', revision: revisionOf('Title only'), values: { title: 'Paper tile catalog' } },
  fieldsRequired: [{ field: 'programTrack', locator: '#ancillary/program-track', ruleRevision: 'front-r2' }] };
  const frontBefore = structuredClone(frontInput);
  const front = reviewFrontMatter(frontInput);
  assert.deepEqual(front.reference, { artifact: 'ch2.md', locator: '#results/p4', revision: body.revision });
  assert.deepEqual(front.abstracts.map(row => [row.locale, row.observed, row.expected, row.status]), [
    ['zh', 17, 17, 'match'], ['en', 15, 17, 'sample-count-mismatch'],
  ]);
  assert.deepEqual(front.missingFields, [{ artifact: 'front.tex', revision: frontInput.ancillary.revision,
    field: 'programTrack', locator: '#ancillary/program-track', ruleRevision: 'front-r2' }]);
  assert.equal(front.writeback, 'not-performed');
  assert.deepEqual(frontInput, frontBefore);

  const tex = { artifact: 'methods.tex', locator: '#p2', text: 'Compare the tally $n=x+y$ \\cite{tiles-r1}.' };
  const markdown = { artifact: 'methods.md', locator: '#p2', text: 'Compare the tally $n=x+y$ \\cite{tiles-r2}.' };
  const alignInput = { tex, markdown, citation: {
    decision: 'recorded-mechanical-preview', before: '\\cite{tiles-r1}', after: '\\cite{tiles-r2}',
    texArtifact: tex.artifact, markdownArtifact: markdown.artifact,
    texLocator: tex.locator, markdownLocator: markdown.locator, texRevision: revisionOf(tex.text), markdownRevision: revisionOf(markdown.text),
  }, conceptual: [{ locator: '#p3', description: 'Replace an ordering description with a distance claim.' }], symbols: [
    { symbol: 'n', chapter: 'ch1.md', locator: '#method/p2', meaning: 'tile count', revision: revisionOf('ch1 snapshot') },
    { symbol: 'n', chapter: 'ch2.md', locator: '#results/p4', meaning: 'folder count', revision: revisionOf('ch2 snapshot') },
  ] };
  const preview = previewSourceAlignment(alignInput);
  assert.equal(preview.preview.text, 'Compare the tally $n=x+y$ \\cite{tiles-r2}.');
  assert.deepEqual(preview.conflicts, [{ symbol: 'n', occurrences: alignInput.symbols }]);
  assert.equal(preview.held[0].locator, '#p3');
  assert.equal(preview.held[0].status, 'return-to-markdown-review');
  assert.equal(preview.writeback, 'blocked');
  assert.equal(preview.authorization, 'not-assessed');
  assert.equal(tex.text, 'Compare the tally $n=x+y$ \\cite{tiles-r1}.');
  assert.equal(previewSourceAlignment({ ...alignInput, tex: { ...tex, text: `Revised: ${tex.text}` } }).preview, null);

  const makeSource = (id, source, locator, revision, role, content, extras = {}) => ({
    id, source, locator, revision, role, content, question: 'Q1: How is the tile inventory arranged?', intent: 'reuse', ...extras,
  });
  const reconstructionInput = { sources: [
    makeSource('background-a', 'paper-a.md', '#intro/p1', 'r1', 'background', 'folder-overview'),
    makeSource('background-b', 'paper-b.md', '#intro/p2', 'r2', 'background', 'folder-overview'),
    makeSource('paper-v1', 'paper-a.md', '#draft', 'r1', 'paper', 'inventory-paper'),
    makeSource('paper-v2', 'paper-a.md', '#draft', 'r2', 'paper', 'inventory-paper'),
    makeSource('figure-v1', 'paper-a.md', '#fig1', 'r1', 'figure', 'layout-figure', { superseded: true }),
    makeSource('figure-v2', 'paper-a.md', '#fig2', 'r2', 'figure', 'layout-figure'),
    makeSource('methods', 'paper-b.md', '#method/p4', 'r2', 'method', 'sorting', { detail: 'Sort the tiles by corner mark before counting.' }),
  ], backgroundDestinations: [{ content: 'folder-overview', destination: 'ch1.md#background' }],
  bridges: [{ from: 'ch1.md', to: 'ch2.md', locator: 'ch1.md#closing-bridge', question: 'Q1' }],
  method: { sourceId: 'methods', destination: 'ch2.md', locator: '#method/p2', draft: 'Count the tiles in the folder.', references: ['n', 'old-rank'], notationRevision: 'notation-r2' },
  notation: { revision: 'notation-r2', references: ['n'] } };
  const plan = planReconstruction(reconstructionInput);
  const background = plan.plans.filter(row => row.role === 'background');
  assert.equal(background.length, 1);
  assert.equal(background[0].destination, 'ch1.md#background');
  assert.match(background[0].rationale, /duplicate background/);
  assert.deepEqual(background[0].sources.map(row => [row.source, row.locator, row.revision]), [
    ['paper-a.md', '#intro/p1', 'r1'], ['paper-b.md', '#intro/p2', 'r2'],
  ]);
  const conflicts = plan.plans.filter(row => row.status === 'hold-version-conflict-and-rewrite');
  assert.deepEqual(conflicts.map(row => [row.role, row.sources.map(item => [item.id, item.locator, item.revision])]), [
    ['paper', [['paper-v1', '#draft', 'r1'], ['paper-v2', '#draft', 'r2']]],
    ['figure', [['figure-v1', '#fig1', 'r1'], ['figure-v2', '#fig2', 'r2']]],
  ]);
  assert.equal(conflicts[1].sources[0].superseded, true);
  assert.deepEqual(plan.dependencies.map(row => [row.from, row.to, row.locator, row.status]), [
    ['ch1.md', 'ch2.md', 'ch1.md#closing-bridge', 'missing-bridge'],
  ]);
  assert.deepEqual([plan.method.source.locator, plan.method.locator, plan.method.reuseLabel, plan.method.proposedDetail], [
    '#method/p4', '#method/p2', 'reuse', 'Sort the tiles by corner mark before counting.',
  ]);
  assert.equal(plan.method.notationRevision, 'notation-r2');
  assert.deepEqual(plan.method.checkedReferences, [{ id: 'n', status: 'listed-at-notation-revision' }, { id: 'old-rank', status: 'open-notation-reference' }]);
  assert.equal(plan.writeback, 'not-performed');
});
