import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { reviewBuildScope, reviewFormatMatrix, reviewRetarget } from
  '../../../skills/research-submission-packaging/scripts/check-retarget-format-receipts-and-build-scope.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const toy = value => Buffer.from(`${value}\n`);

test('submission packaging: frozen retarget, independent format receipts, and build scope', async t => {
  await t.test('stage only the retarget layout and hold the letter and blind candidate', () => {
    const prior = {
      schemaVersion: 1,
      title: 'A toy shelf index',
      results: '2 of 3 sample cards are labeled',
      bibliography: 'Fictional Shelf Notes, example appendix',
      acknowledgment: 'Thanks to the Fictional Violet Shelf Team.',
      sections: [
        { id: 'intro', label: 'sec-intro', body: 'See Section 2.', numberedRefs: [{ target: 'method', number: 2 }] },
        { id: 'method', label: 'sec-method', body: 'Count the labeled sample cards.', numberedRefs: [] },
      ],
    };
    const retainedBytes = encode(prior);
    const retainedSha256 = sha(retainedBytes);
    const plan = {
      title: 'A worked shelf-index count', sectionOrder: ['method', 'intro'], blind: true, maxPages: 5,
      identifyingMarker: 'Fictional Violet Shelf Team', priorConcerns: ['Clarify the toy example denominator.'],
      approvalOwner: 'fixture-owner', editorRole: 'Methods Notes Editor', venue: 'Shelf Practice Notes',
      fit: 'The worked examples section asks for small countable tables.',
      contribution: 'Shows a checkable count from three synthetic cards (Table 1).', pendingDeclaration: 'conflict disclosure',
    };
    const intended = { ...prior, title: plan.title, sections: [prior.sections[1], prior.sections[0]] };
    const proposalBytes = encode(intended);
    const result = reviewRetarget({ retainedBytes, retainedSha256, proposalBytes, plan });
    assert.deepEqual(result.stagedBytes, proposalBytes);
    assert.equal(result.stagedSha256, sha(proposalBytes));
    assert.equal(result.retainedSha256, retainedSha256);
    assert.deepEqual(retainedBytes, encode(prior));
    assert.deepEqual(JSON.parse(result.stagedBytes).sections.map(s => s.label), ['sec-method', 'sec-intro']);
    assert.deepEqual(result.blockers, ['identifying-acknowledgment-in-source', 'hard-coded-section-number']);
    assert.deepEqual(result.staleReferences, [{ section: 'intro', label: 'sec-intro', target: 'method', number: 2, expected: 1 }]);
    assert.deepEqual(result.priorConcerns, plan.priorConcerns);
    assert.deepEqual(result.approval, { owner: 'fixture-owner', status: 'pending' });
    assert.equal(result.disposition, 'withheld');
    assert.equal(result.maxPages, 5);
    assert.equal(result.pageLimitCheck, 'not-run');
    assert.equal(result.candidateAnonymityCheck, 'not-run');
    assert.equal(result.letterInputs.stagedSha256, result.stagedSha256);
    assert.match(result.letter, /^\[FICTIONAL LOCAL DRAFT — HELD; DO NOT SEND\]$/m);
    assert.match(result.letter, /^To: Methods Notes Editor, Shelf Practice Notes \(fictional\)$/m);
    assert.ok(result.letter.includes(`Contribution: ${plan.contribution}`));
    assert.ok(result.letter.includes(`Venue fit: ${plan.fit}`));
    assert.match(result.letter, /^Coauthor declaration — conflict disclosure: PENDING \(not confirmed\)\.$/m);
    assert.doesNotMatch(result.letter, /approved|sent|submitted|Violet Shelf Team/i);

    const mutation = encode({ ...intended, results: '3 of 3 sample cards are labeled', bibliography: 'Substituted entry' });
    const blocked = reviewRetarget({ retainedBytes, retainedSha256, proposalBytes: mutation, plan });
    assert.ok(blocked.blockers.includes('results-changed'));
    assert.ok(blocked.blockers.includes('bibliography-changed'));
    assert.ok(blocked.blockers.includes('outside-title-and-section-order-scope'));
    assert.deepEqual(blocked.stagedBytes, proposalBytes);
    const labelEdit = structuredClone(intended);
    labelEdit.sections[0].label = 'changed-label';
    assert.ok(reviewRetarget({ retainedBytes, retainedSha256, proposalBytes: encode(labelEdit), plan })
      .blockers.includes('outside-title-and-section-order-scope'));
    assert.throws(() => reviewRetarget({ retainedBytes: mutation, retainedSha256, proposalBytes, plan }), /retained pin/);
    assert.throws(() => reviewRetarget({ retainedBytes, retainedSha256, proposalBytes,
      plan: { ...plan, sectionOrder: ['intro', 'intro'] } }), /retarget plan/);
  });

  await t.test('model per-format failures without claiming any build or visual inspection', () => {
    const sourceBytes = toy('Fictional bilingual shelf note / Полка');
    const sourceSha256 = sha(sourceBytes);
    const attempt = (format, findings = []) => {
      const outputBytes = toy(`Opaque ${format} placeholder; not a render`);
      return { format, outputBytes, renderer: 'Fictional renderer 1.0 (not run)',
        receipt: { sourceSha256, outputSha256: sha(outputBytes), findings } };
    };
    const html = attempt('html');
    const pdf = attempt('pdf');
    const docx = attempt('docx', [{ kind: 'missing-reference', locator: 'Table 1 caption' }]);
    const matrix = attempts => reviewFormatMatrix({ sourceBytes, sourceSha256,
      requiredFormats: ['html', 'pdf', 'docx'], attempts });
    const result = matrix([html, pdf, docx]);
    assert.deepEqual(result.map(row => row.status), ['no-recorded-findings', 'no-recorded-findings', 'recorded-failure']);
    assert.equal(new Set(result.map(row => row.outputSha256)).size, 3);
    assert.ok(result.every(row => !row.observed));
    assert.deepEqual(result[2].findings, docx.receipt.findings);
    assert.equal(result[2].reinspectionRequired, true);
    assert.equal(matrix([html, pdf])[2].status, 'not-run');
    assert.throws(() => matrix([html, html]), /matrix/);

    const findings = [{ kind: 'clipped-table', locator: 'page 1, Table 1' },
      { kind: 'substituted-math-font', locator: 'page 2, Equation 1' },
      { kind: 'missing-glyph', locator: 'page 2, paragraph 1' },
      { kind: 'unresolved-citation', locator: 'page 3, paragraph 2' }];
    const rebuilt = { ...pdf, outputBytes: toy('Rebuilt PDF placeholder, not a render') };
    rebuilt.receipt = { sourceSha256, outputSha256: sha(rebuilt.outputBytes), findings };
    const stale = matrix([html, { ...rebuilt, outputBytes: pdf.outputBytes }, docx])[1];
    assert.equal(stale.status, 'stale');
    assert.deepEqual(stale.findings, []);
    assert.equal(stale.reinspectionRequired, true);
    const current = matrix([html, rebuilt, docx])[1];
    assert.deepEqual(current.findings, findings);
    assert.equal(current.status, 'recorded-failure');
    assert.equal(current.reinspectionRequired, true);
    assert.equal(current.observed, false);
  });

  await t.test('check stale includes, declared page ranges, and a declared thesis profile independently', () => {
    const currentIncludeBytes = toy('A|toy; B|toy; C|toy');
    const builds = [
      { id: 'paper', includeSha256: sha(currentIncludeBytes), outputSha256: sha(toy('paper receipt')) },
      { id: 'slides', includeSha256: sha(toy('A|toy; B|toy')), outputSha256: sha(toy('slide receipt')) },
    ];
    const input = { currentIncludeBytes, builds, maxPages: 5, totalPages: 9, exempt: ['appendix', 'bibliography'],
      segments: [{ first: 1, last: 6, kind: 'main' }, { first: 7, last: 8, kind: 'appendix' },
        { first: 9, last: 9, kind: 'bibliography' }],
      profile: { classId: 'fictional-thesis', frontMatterNumbering: 'roman', chapterNumbering: 'arabic',
        bibliographyMode: 'gbt-7714-numeric', requiredFrontMatter: ['abstract'] },
      thesis: { classId: 'fictional-thesis', frontMatterNumbering: 'roman', chapterNumbering: 'roman',
        bibliographyMode: 'author-year', frontMatter: [],
        labels: [{ id: 'sec-bench', locator: 'chapter-one.tex:5' }, { id: 'sec-bench', locator: 'chapter-two.tex:2' }],
        references: [{ id: 'sec-absent', locator: 'chapter-one.tex:7' }] },
    };
    const report = reviewBuildScope(input);
    assert.equal(report.eligiblePages, 6);
    assert.equal(report.excludedPages, 3);
    assert.equal(report.overLimit, true);
    assert.deepEqual(report.buildChecks.map(row => row.result), ['recorded-include-current', 'stale-include']);
    assert.equal(report.buildChecks[1].outputSha256, builds[1].outputSha256);
    assert.deepEqual(report.findings, [
      { kind: 'chapter-numbering', locator: 'chapter 1' }, { kind: 'bibliography-mode', locator: 'preamble' },
      { kind: 'missing-front-matter', locator: 'abstract' }, { kind: 'duplicate-label', locator: 'chapter-two.tex:2' },
      { kind: 'unresolved-reference', locator: 'chapter-one.tex:7' },
    ]);
    assert.equal(report.observed, false);
    assert.equal(report.disposition, 'withheld');
    assert.equal(reviewBuildScope({ ...input, maxPages: 6 }).buildChecks[1].result, 'stale-include');
    assert.equal(reviewBuildScope({ ...input, builds: [builds[0]] }).overLimit, true);
    assert.throws(() => reviewBuildScope({ ...input, totalPages: 10 }), /coverage/);
    assert.throws(() => reviewBuildScope({ ...input, exempt: ['main'] }), /scope/);
  });
});
