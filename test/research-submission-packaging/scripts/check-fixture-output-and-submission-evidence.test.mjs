import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  checkHeldHtml, convertFixture, converterVersion, freeze, inspectMarkdown, makeFixturePdf, pdfPreflight,
  reconcileReplication, renderReceipt, retarget, sha, stageTemplate, venueChecks,
} from '../../../skills/research-submission-packaging/scripts/check-fixture-output-and-submission-evidence.mjs';

const codes = findings => findings.map(row => row.code);
const find = (findings, code) => findings.find(row => row.code === code);

// Run the only entry point directly against a fresh copy of the one declared fixture input.
// The absolute-path declaration in the staged manifest is never opened or handed to this entry point.
function runCleanFixture(manifest, source) {
  const spec = JSON.parse(manifest.text);
  assert.equal(spec.entry, 'count-tray-tiles-v1');
  const clean = { 'data/tiles.txt': source['data/tiles.txt'] };
  assert.ok(!Object.keys(clean).some(path => path.startsWith('results/')));
  const count = clean['data/tiles.txt'].split('\n').filter(line => line === 'tile').length;
  clean['results/table.csv'] = `tile,count\nblue,${count}\n`;
  clean['results/figure.txt'] = `Tile dots: ${'o'.repeat(count)}\n`;
  return freeze({ clean: true, entry: spec.entry, manifestSha256: manifest.sha256,
    receipts: spec.results.map(({ id, path }) => ({ id, result: 'passed', outputSha256: sha(clean[path]) })) });
}

const reportLinks = results => freeze({ cited: results.map(({ id, sha256 }) => ({ id, sha256 })) });

test('submission-packaging-3: grouped held-candidate closeout', async t => {
  await t.test('replication: missing receipt, old output, unlogged change and nonrelocatable input remain separate', () => {
    const current = {
      'data/tiles.txt': 'tile\ntile\ntile\n', 'results/table.csv': 'tile,count\nblue,3\n', 'results/figure.txt': 'Tile dots: ooo\n',
    };
    const staleFigure = { ...current, 'results/figure.txt': 'Tile dots: oo\n', 'results/extra.csv': 'count\n4\n' };
    const resultSpec = (files) => [{ id: 'table', path: 'results/table.csv' }, { id: 'figure', path: 'results/figure.txt' }]
      .map(row => ({ ...row, sha256: sha(files[row.path]) }));
    const plannedDigest = sha('tile,count\nblue,2\n');
    const plan = freeze({ criteria: [{ id: 'tile-criterion', resultId: 'table', expectedSha256: plannedDigest }] });
    const deviations = freeze({ planSha256: plan.sha256, entries: [] });
    const manifestFor = (files, inputs = ['data/tiles.txt']) => freeze({ entry: 'count-tray-tiles-v1', inputs, results: resultSpec(files) });
    const results = resultSpec(staleFigure);
    const manifest = manifestFor(staleFigure, ['data/tiles.txt', 'C:\\fictional\\tray.txt']);
    const rerun = runCleanFixture(manifest, staleFigure);
    const oldReport = reportLinks([{ ...results[0], sha256: plannedDigest }, results[1], { id: 'unmapped-table', sha256: sha(staleFigure['results/extra.csv']) }]);
    const failed = reconcileReplication({ report: oldReport, manifest, plan, deviations, rerun, files: staleFigure });
    assert.equal(failed.status, 'blocked');
    assert.deepEqual(find(failed.findings, 'report-package-mismatch').locations, ['report#table', 'package#/results/table', 'results/table.csv']);
    assert.deepEqual(find(failed.findings, 'missing-deviation').locations,
      ['report#table', 'package#/results/table', 'plan#/criteria/tile-criterion', 'deviations#/entries/tile-criterion']);
    assert.deepEqual(find(failed.findings, 'output-not-reproduced').locations,
      ['report#figure', 'package#/results/figure', 'results/figure.txt', 'rerun#/receipts/figure']);
    assert.ok(!failed.findings.some(row => row.code === 'output-not-reproduced' && row.locations.includes('report#table')));
    for (const code of ['missing-crosswalk', 'unmapped-delivered-result', 'nonrelocatable-input']) assert.ok(codes(failed.findings).includes(code));
    assert.equal(failed.reportSha256, oldReport.sha256);
    assert.equal(failed.planSha256, plan.sha256);

    const goodManifest = manifestFor(current);
    const goodReport = reportLinks(resultSpec(current));
    const currentDeviations = freeze({ planSha256: plan.sha256,
      entries: [{ id: 'tile-criterion', outputSha256: sha(current['results/table.csv']), reason: 'Fixture scope expanded to the third trial tile.' }] });
    const complete = runCleanFixture(goodManifest, current);
    const partial = JSON.parse(complete.text);
    partial.receipts.pop();
    const data = { report: goodReport, manifest: goodManifest, plan, deviations: currentDeviations, files: current };
    const blocked = reconcileReplication({ ...data, rerun: freeze(partial) });
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual(codes(blocked.findings), ['missing-output-receipt']);
    assert.deepEqual(blocked.findings[0].locations, ['report#figure', 'package#/results/figure', 'results/figure.txt', 'rerun#/receipts/figure']);
    assert.equal(reconcileReplication({ ...data, rerun: complete }).status, 'recorded-evidence-current');
    assert.ok(codes(reconcileReplication({ ...data, rerun }).findings).includes('rerun-not-current'));
  });

  await t.test('dated policy, new figure and new disclosure terms reopen distinct checks', () => {
    const terms = { dated: '2031-01-04', preregisterDesign: 'prospective-primary', disclosureFields: ['use'] };
    const policy = freeze(terms);
    const revisedPolicy = freeze({ ...terms, dated: '2031-07-03', disclosureFields: ['use', 'extent'] });
    const replication = freeze({ revision: 'r2', members: ['table', 'figure'] });
    const staleReplication = freeze({ revision: 'r1', members: ['table', 'figure'] });
    const oldFigure = sha('two paper tiles');
    const newFigure = sha('three paper tiles');
    const owner = 'Fictional tray owner';
    const paper = { revision: 'r2', design: 'prospective-primary', owner, planSha256: sha('plan'),
      replicationSha256: replication.sha256, artifacts: [{ id: 'figure', sha256: oldFigure }] };
    const registration = freeze({ design: paper.design, planSha256: paper.planSha256 });
    const declarations = freeze({ entries: [{ id: 'figure', owner, artifactSha256: oldFigure,
      policySha256: policy.sha256, decision: 'prior-scope-only', use: 'Synthetic drafting aid' }] });
    const work = { policy, candidate: freeze(paper), replication, declarations };
    const noPlan = venueChecks({ ...work, replication: staleReplication });
    assert.equal(noPlan.registrationRequired, true);
    assert.equal(noPlan.policyDate, terms.dated);
    assert.deepEqual(codes(noPlan.findings), ['stale-replication-manifest', 'preregistration-evidence-missing']);
    const otherDesign = venueChecks({ ...work, replication: staleReplication, candidate: freeze({ ...paper, design: 'secondary-only' }) });
    assert.equal(otherDesign.registrationRequired, false);
    assert.deepEqual(codes(otherDesign.findings), ['stale-replication-manifest']);
    assert.equal(venueChecks({ ...work, registration }).status, 'pending-owner-review');
    const revisedCandidate = freeze({ ...paper, artifacts: [{ id: 'figure', sha256: newFigure }] });
    for (const [overrides, expected] of [
      [{ candidate: revisedCandidate }, ['disclosure-artifact-stale']],
      [{ policy: revisedPolicy }, ['disclosure-policy-check-open']],
      [{ policy: revisedPolicy, candidate: revisedCandidate }, ['disclosure-artifact-stale', 'disclosure-policy-check-open']],
    ]) {
      const reopened = venueChecks({ ...work, registration, ...overrides });
      assert.equal(reopened.status, 'blocked');
      assert.deepEqual(codes(reopened.findings), expected);
      assert.deepEqual(reopened.inventory[0].priorDecision, { owner, artifactSha256: oldFigure, policySha256: policy.sha256, decision: 'prior-scope-only' });
      assert.equal(reopened.ownerAction, 'not-performed');
    }
  });

  await t.test('retargeting keeps the desk-rejected candidate untouched and maps the new desk rules', () => {
    const fields = { coverParagraph: 'Previous venue scope.', theorem: 'Tray definition.', result: 'Count is three.', bibliography: 'Index cards.' };
    const prior = freeze({ title: 'Counting tiles', fields, state: 'fictional-desk-rejection' });
    const previousText = prior.text;
    const policy = freeze({ venue: 'Fictional Tile Index', blind: true, identifyingPhrase: 'Copper Tray Group', maxWords: 4,
      disclosureFields: ['assistance'], protectedFiles: ['results/tray.csv', 'refs.bib'] });
    const priorFiles = Object.freeze({ 'results/tray.csv': 'tray,3\n', 'refs.bib': 'Index cards.\n' });
    const next = { title: 'Tray tile audit', body: 'A small inventory of sample tiles', fields: { ...fields, coverParagraph: 'New desk scope.' },
      acknowledgment: 'Thanks to Copper Tray Group.', disclosures: {} };
    const proposal = freeze(next);
    const changedResult = retarget({ prior, proposal, policy, priorFiles, proposedFiles: { ...priorFiles, 'results/tray.csv': 'tray,4\n' } });
    assert.equal(changedResult.status, 'blocked');
    assert.deepEqual(changedResult.changes, [
      { code: 'reopen-artifact-review', locations: ['results/tray.csv'] },
      { code: 'identifying-acknowledgment', locations: ['proposal#/acknowledgment', 'policy#/identifyingPhrase'] },
    ]);
    assert.deepEqual(codes(changedResult.actions), ['shorten-body', 'record-new-disclosure']);
    assert.match(changedResult.letter, /Held draft only\nTo Fictional Tile Index: Please consider Tray tile audit\. Editorial review and outcome are undetermined\./);
    assert.equal(changedResult.priorSha256, sha(previousText));
    assert.equal(prior.text, previousText);
    assert.equal(priorFiles['results/tray.csv'], 'tray,3\n');
    const clean = retarget({ prior, proposal: freeze({ ...next, body: 'An inventory of tiles', acknowledgment: '', disclosures: { assistance: 'None recorded' } }),
      policy, priorFiles, proposedFiles: { ...priorFiles } });
    assert.equal(clean.status, 'pending-owner-review');
    assert.deepEqual(clean.actions, []);
    const changedBibliography = retarget({ prior, proposal: freeze({ ...next, fields: { ...next.fields, bibliography: 'Another index' } }),
      policy, priorFiles, proposedFiles: { ...priorFiles } });
    assert.ok(codes(changedBibliography.changes).includes('reopen-substantive-review'));
  });

  await t.test('format-specific receipts come from emitted HTML and PDF bytes, not declared findings', () => {
    const source = '# Tray audit\nCount in [tile reference](#tile-reference) [@tray].\n## Tile reference\nSee [first figure](#figure-one) and [second figure](#figure-two).\n## Figure one\n## Figure two\n';
    const bibliography = freeze({ tray: 7 });
    const expected = (format) => [{ id: 'citation', token: '[7]', sourceLine: 2 },
      ...['tile-reference', 'figure-one', 'figure-two'].map((id, i) => ({ id, token: format === 'html' ? `href="#${id}"` : `[${id}]`, sourceLine: i ? 4 : 2 }))];
    const html = convertFixture(source, bibliography, 'html');
    const pdf = convertFixture(source, bibliography, 'pdf');
    const htmlArgs = { source, bibliography, format: 'html', expected: expected('html') };
    const pdfArgs = { source, bibliography, format: 'pdf', expected: expected('pdf') };
    const htmlOk = renderReceipt({ ...htmlArgs, output: html });
    const pdfOk = renderReceipt({ ...pdfArgs, output: pdf });
    for (const [receipt, output] of [[htmlOk, html], [pdfOk, pdf]]) {
      assert.deepEqual(receipt.findings, []);
      assert.equal(receipt.outputSha256, sha(output));
      assert.equal(receipt.converterVersion, converterVersion);
      assert.equal(receipt.bibliographySha256, bibliography.sha256);
      assert.equal(receipt.visualReview, 'not-run');
    }
    assert.notEqual(htmlOk.outputSha256, pdfOk.outputSha256);
    const badHtml = html.replace('href="#figure-two"', 'href="#figure-absent"');
    const htmlFinding = renderReceipt({ ...htmlArgs, output: badHtml });
    assert.deepEqual(htmlFinding.findings, [
      { code: 'unresolved-html-fragment', locations: ['html:6', '#figure-absent'] },
      { code: 'reference-not-in-output', locations: ['html#figure-two', 'source.md:4'] },
    ]);
    assert.equal(htmlFinding.outputSha256, sha(badHtml));
    const dropped = html.replace('<a href="#figure-two">second figure</a>', 'second figure');
    assert.deepEqual(renderReceipt({ ...htmlArgs, output: dropped }).findings,
      [{ code: 'reference-not-in-output', locations: ['html#figure-two', 'source.md:4'] }]);

    const changedBib = freeze({ different: 8 });
    const stale = renderReceipt({ ...pdfArgs, bibliography: changedBib, output: pdf, previous: pdfOk });
    assert.deepEqual(codes(stale.findings), ['render-input-stale']);
    const rebuilt = convertFixture(source, changedBib, 'pdf');
    const rebuiltReceipt = renderReceipt({ ...pdfArgs, bibliography: changedBib, output: rebuilt, previous: pdfOk });
    assert.deepEqual(find(rebuiltReceipt.findings, 'unresolved-numeric-reference').locations, ['pdf:page-1/text-2']);
    assert.notEqual(rebuiltReceipt.outputSha256, pdfOk.outputSha256);

    const broken = '# Tray audit\n### Figures\n[Look](#wrong)\n![](tiles.png)\n';
    assert.deepEqual(inspectMarkdown(broken), [
      { code: 'skipped-heading-level', locations: ['source.md:2'] },
      { code: 'broken-local-fragment', locations: ['source.md:3', '#wrong'] },
      { code: 'blank-alt-text', locations: ['source.md:4'] },
    ]);
    const fixed = broken.replace('###', '##').replace('#wrong', '#figures').replace('![]', '![Tray tiles]');
    assert.deepEqual(inspectMarkdown(fixed), []);
    const fixedHtml = convertFixture(fixed, bibliography, 'html');
    assert.match(fixedHtml, /<h2 id="figures">Figures<\/h2>/);
    assert.match(fixedHtml, /<a href="#figures">Look<\/a>/);
    assert.match(fixedHtml, /<img alt="Tray tiles" src="tiles.png">/);
  });

  await t.test('inspect candidate bytes, exact title, attachment directory and independent preflight findings', () => {
    const template = freeze({ name: 'tile-template-v1', date: '2031-01-05' });
    const policy = freeze({ kind: 'paper', maxPages: 1, exemptReferenceText: 'Tray references.', blind: true,
      templateSha256: template.sha256, minLeftPt: 30, edition: '2031.1' });
    const output = makeFixturePdf([['Tray notes page one.'], ['Tray notes page two.'], ['Tray references.']], {
      title: 'Wrong tray title', author: 'Fixture Author', x: 9, attachment: true,
    });
    const preflight = pdfPreflight(output, { policy, template, expectedTitle: 'Tray audit' });
    assert.deepEqual(preflight.findings, ['page-limit', 'unembedded-font', 'author-metadata', 'title-mismatch', 'embedded-attachment-present',
      'left-margin:page-1', 'left-margin:page-2', 'left-margin:page-3']);
    assert.equal(preflight.measuredPages, 3);
    assert.equal(preflight.countedPages, 2);
    assert.equal(preflight.policySha256, policy.sha256);
    assert.equal(preflight.templateSha256, template.sha256);
    assert.equal(preflight.candidateSha256, sha(output));
    assert.equal(preflight.title, 'Wrong tray title');
    assert.equal(preflight.attachmentPresent, true);
    assert.equal(preflight.attachmentsOpened, false);
    assert.equal(preflight.visualReview, 'not-run');
    const improved = makeFixturePdf([['Tray notes.'], ['Tray references.']]);
    const second = pdfPreflight(improved, { policy, template, expectedTitle: 'Tray audit' });
    assert.deepEqual(second.findings, ['unembedded-font']);
    assert.equal(second.countedPages, 1);
  });

  await t.test('held HTML and template staging failures keep their exact paths', subtest => {
    const pagePlan = freeze({ figure: 'figures/tray.svg', formula: '3 + 1 = 4', privateMarker: 'C:/fictional/held/' });
    const suspect = '<!doctype html>\n<img alt="Tray tiles" src="figures/tray.svg">\n<span id="formula">3 + = 4</span>\n<p>C:/fictional/held/tray.txt</p>\n';
    const failed = checkHeldHtml(suspect, pagePlan, {});
    assert.deepEqual(failed.findings, [
      { code: 'missing-figure', locations: ['candidate.html:2', 'figures/tray.svg'] },
      { code: 'formula-text-mismatch', locations: ['candidate.html:3'] },
      { code: 'private-fixture-path', locations: ['candidate.html:4'] },
    ]);
    assert.equal(failed.status, 'blocked');
    assert.equal(failed.candidateSha256, sha(suspect));
    const corrected = suspect.replace('3 + = 4', '3 + 1 = 4').replace('<p>C:/fictional/held/tray.txt</p>\n', '');
    assert.equal(checkHeldHtml(corrected, pagePlan, { 'figures/tray.svg': '<svg/>' }).status, 'visual-review-required');

    const root = mkdtempSync(join(tmpdir(), 'held-tray-template-'));
    subtest.after(() => rmSync(root, { recursive: true, force: true }));
    const files = { 'tray.cls': '\\ProvidesClass{tray}\n', 'images/tray.svg': '<svg/>\n' };
    const names = Object.keys(files);
    const sourcePins = Object.entries(files).map(([name, content]) => ({ name, sha256: sha(content) }));
    const manifest = freeze({ files: sourcePins });
    for (const name of names) {
      const sourcePath = join(root, 'source', name);
      mkdirSync(dirname(sourcePath), { recursive: true });
      writeFileSync(sourcePath, files[name]);
      for (const stage of ['complete', 'missing']) {
        if (stage === 'missing' && name === 'images/tray.svg') continue;
        const dest = join(root, stage, name);
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(sourcePath, dest);
      }
    }
    const readStage = stage => Object.fromEntries(names.flatMap(name => {
      try { return [[name, readFileSync(join(root, stage, name))]]; }
      catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    }));
    assert.deepEqual(stageTemplate(manifest, readStage('source'), readStage('complete')).findings, []);
    const checked = stageTemplate(manifest, readStage('source'), readStage('missing'));
    assert.deepEqual(checked.findings, [{ code: 'missing-staged-dependency', locations: ['images/tray.svg'] }]);
    assert.equal(checked.compile, 'not-run');
    const sourceAfter = readStage('source');
    for (const { name, sha256 } of sourcePins) assert.equal(sha(sourceAfter[name]), sha256);
  });
});
