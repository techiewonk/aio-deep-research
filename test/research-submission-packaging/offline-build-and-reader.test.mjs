import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkIntegrity, checkPageAndReview, checkReaderCandidate, checkTex, exportReader, sha }
  from '../../skills/research-submission-packaging/scripts/check-offline-build-and-reader.mjs';

const json = value => `${JSON.stringify(value, null, 2)}\n`;
const record = (kind, fields) => json({ schemaVersion: 1, kind, ...fields });
const preflight = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));

test('shared fictional packaging replay keeps source, artifact, record checks and unrun observations separate', () => {
  const root = mkdtempSync(join(tmpdir(), 'submission-packet-'));
  try {
    const save = (name, bytes) => { const path = join(root, name); writeFileSync(path, bytes); return path; };
    const files = [['template', 'toy.cls', 'Fictional template'], ['section', 'paper.tex', 'Toy draft'],
      ['bibliography', 'toy.bib', 'Toy bibliography'], ['asset', 'figure.tex', 'Toy figure v1']];
    for (const [, name, bytes] of files) save(name, bytes);
    const manifest = record('manuscript-build-inputs', { files: files.map(([role, name, bytes]) => ({ role, name, sha256: sha(bytes) })) });
    const requirements = record('manuscript-build-requirements', { venueId: 'toy-venue', engine: 'toy-tex-1', bibliography: 'toy-bib-2', maxPages: 7 });
    const output = 'Opaque fixture stand-in, not a PDF';
    const old = { manifestSha256: sha(manifest), outputSha256: sha(output) };
    const log = `recorded-manuscript-log v1\nmanifest-sha256 ${old.manifestSha256}\nengine toy-tex-1\nbibliography toy-bib-2\nexit 0\noutput ${old.outputSha256} 7\n`;
    const review = record('manuscript-build-review', { ...old, requirementsSha256: sha(requirements), logSha256: sha(log), warningDecisions: [] });
    const args = [root, save('manifest.json', manifest), save('requirements.json', requirements), save('recorded.log', log),
      save('output.pdf', output), save('review.json', review), sha(review)];
    function run(expectedStatus) {
      const env = { ...process.env };
      delete env.NODE_OPTIONS;
      delete env.NODE_PATH;
      const run = spawnSync(process.execPath, [preflight, ...args], { encoding: 'utf8', shell: false, env, timeout: 10_000 });
      assert.equal(run.status, expectedStatus, run.stderr || String(run.error ?? ''));
      return JSON.parse(run.stdout);
    }
    assert.equal(run(0).output.status, 'matches-recorded-build');
    const changed = 'Toy figure v2';
    save('figure.tex', changed);
    const stale = run(1);
    assert.equal(stale.output.status, 'stale-output');
    assert.equal(stale.engine, 'toy-tex-1');
    assert.equal(stale.bibliography, 'toy-bib-2');
    assert.deepEqual(stale.blockers.find(row => row.code === 'changed-input'), { code: 'changed-input', name: 'figure.tex' });
    const pages = [...Array(6).fill('main'), 'appendix'];
    const scope = { ...old, pages, maxMain: 5, appendixExempt: true };
    const inputs = [{ name: 'figure.tex', expectedSha256: sha(files[3][2]), current: changed }];
    const blocked = checkPageAndReview({ baseline: old, current: old, scope, inputs });
    assert.deepEqual(blocked.blockers, ['changed-input', 'stale-output', 'recorded-main-overage']);
    assert.deepEqual(blocked.inputDrift, ['figure.tex']);
    assert.equal(blocked.countedPages, 6);
    assert.equal(blocked.totalPages, 7);
    assert.deepEqual(checkPageAndReview({ baseline: old, current: old, scope: { ...scope, maxMain: 6 }, inputs }).blockers,
      ['changed-input', 'stale-output']);
    assert.deepEqual(checkPageAndReview({ baseline: old, current: old, scope }).blockers, ['recorded-main-overage']);
    const nextManifest = record('manuscript-build-inputs', { files: files.map(([role, name, bytes]) =>
      ({ role, name, sha256: sha(name === 'figure.tex' ? changed : bytes) })) });
    const nextManifestPin = sha(nextManifest);
    assert.ok(checkPageAndReview({ baseline: old, current: { ...old, manifestSha256: nextManifestPin }, scope }).blockers.includes('stale-output'));
    const next = { manifestSha256: nextManifestPin, outputSha256: sha('Opaque rebuilt fixture') };
    const inspections = [{ ...next, page: 2, kind: 'clipping', locator: 'Table 1, right edge' },
      { ...next, page: 4, kind: 'substituted-math-font', locator: 'Equation 2' }];
    const recheck = checkPageAndReview({ baseline: old, current: next, scope: { ...scope, ...next }, inspections });
    assert.deepEqual(recheck.findings.map(r => [r.page, r.kind, r.binding, r.closure]), [
      [2, 'clipping', 'current', 'reinspection-required'], [4, 'substituted-math-font', 'current', 'reinspection-required']]);
    assert.equal(recheck.renderInspection, 'not-run');
    assert.equal(recheck.promotion, 'withheld');
  } finally { rmSync(root, { recursive: true, force: true }); }

  const tex = String.raw`\documentclass{toy}
\title{Toy Index}\author{Fixture Author}
\begin{abstract}An index fixture.\end{abstract}
\textbf{Keywords:} index
\begin{equation}a+b\leq c\label{eq:toy}\end{equation}
\begin{equation}x-y\geq z\label{eq:toy}\end{equation}
See \eqref{eq:other}.
\begin{figure}\includegraphics{plot.png}\caption{Toy plot \cite{toy-ref}}\end{figure}
\appendix\section{Toy appendix}\label{app:toy}
\bibliographystyle{toy-bib-2}\bibliography{toy}
`;
  const original = '# Toy Index\nFixture Author\nAn index fixture.\nKeywords: index\n$a+b\\leq c$\nToy plot [toy-ref]\n## Toy appendix {#app:toy}\n';
  const template = { name: 'toy.cls', expectedSha256: sha('Fictional class bytes') };
  const options = { sourceName: 'paper.tex', source: tex, template, engine: 'toy-tex-1', bibliography: 'toy-bib-2',
    files: { 'toy.cls': 'Fictional class bytes', 'toy.bib': '@misc{different, title={Toy}}\n' },
    origin: { name: 'draft.md', source: original, retainedSha256: sha(original) },
    crosswalk: [
      { id: 'title', originLiteral: '# Toy Index', literal: '\\title{Toy Index}' },
      { id: 'author', originLiteral: 'Fixture Author', literal: '\\author{Fixture Author}' },
      { id: 'abstract', originLiteral: 'An index fixture.', literal: '\\begin{abstract}An index fixture.' },
      { id: 'keywords', originLiteral: 'Keywords: index', literal: '\\textbf{Keywords:} index' },
      { id: 'equation', originLiteral: '$a+b\\leq c$', literal: String.raw`a+b\leq c` },
      { id: 'caption', originLiteral: 'Toy plot [toy-ref]', literal: '\\caption{Toy plot \\cite{toy-ref}}' },
      { id: 'appendix', originLiteral: '## Toy appendix {#app:toy}', literal: '\\appendix\\section{Toy appendix}\\label{app:toy}' },
    ] };
  const t = checkTex(options);
  assert.deepEqual(t.findings.map(r => [r.code, r.key, r.locator]), [
    ['duplicate-label', 'eq:toy', 'paper.tex:6'], ['undefined-reference', 'eq:other', 'paper.tex:7'],
    ['missing-image', 'plot.png', 'paper.tex:8'], ['missing-citekey', 'toy-ref', 'paper.tex:8']]);
  assert.equal(t.findings[0].firstLocator, 'paper.tex:5');
  assert.deepEqual(t.preservation.find(r => r.id === 'caption'), { id: 'caption', literal: '\\caption{Toy plot \\cite{toy-ref}}',
    originLocator: 'draft.md:6', locator: 'paper.tex:8' });
  assert.equal(t.template.observedSha256, template.expectedSha256);
  assert.equal(t.build, 'not-run');
  assert.equal(t.renderInspection, 'not-run');
  const gone = checkTex({ ...options, files: { 'toy.bib': options.files['toy.bib'] } });
  assert.ok(gone.findings.some(r => r.code === 'missing-class' && r.locator === 'paper.tex:1'));
  assert.ok(gone.findings.some(r => r.code === 'missing-citekey'));
  assert.equal(gone.template.observedSha256, null);
  const changedTemplate = checkTex({ ...options, files: { ...options.files, 'toy.cls': 'changed' } });
  assert.ok(changedTemplate.findings.some(r => r.code === 'template-pin-mismatch'));
  const fixed = checkTex({ ...options, source: tex.replace(String.raw`x-y\geq z\label{eq:toy}`, String.raw`x-y\geq z\label{eq:other}`),
    files: { ...options.files, 'toy.bib': '@misc{toy-ref, title={Toy}}\n', 'plot.png': 'Opaque image marker' } });
  assert.deepEqual(fixed.findings, []);
  assert.equal(fixed.preservation.find(r => r.id === 'equation').literal, String.raw`a+b\leq c`);
  assert.equal(fixed.renderInspection, 'not-run');

  const markdown = '## Summary {#summary}\nAt most 3 items.[^limit]\n## Detail {#detail}\nFigure 2: ![A toy dot](dot.png)\n[^limit]: A fixture bound.\n';
  const results = json({ results: [{ label: 'Missing count', value: null, unit: 'items', locator: 'toy.csv#row=3' },
    { label: 'Toy count', value: 3, unit: 'items', locator: 'toy.csv#row=4' }] });
  const out = exportReader(markdown, results);
  assert.deepEqual(out.receipt.failures, []);
  assert.equal(out.receipt.sourceSha256, sha(markdown));
  assert.equal(out.receipt.resultsSha256, sha(results));
  assert.equal(out.receipt.outputSha256, sha(out.html));
  assert.equal(out.receipt.printPreview, 'not-run');
  assert.match(out.html, /href="#s-summary".*href="#s-detail"/);
  assert.match(out.html, /At most 3 items\.<sup><a href="#f-limit">/);
  assert.match(out.html, /<li id="f-limit">A fixture bound\./);
  assert.match(out.html, /Missing items — toy\.csv#row=3/);
  assert.match(out.html, /3 items — toy\.csv#row=4/);
  assert.match(out.html, /src="data:image\/png;base64,/);
  assert.match(out.html, /@media print/);
  const badExport = exportReader(markdown.replace('dot.png', 'https://example.invalid/image.png').replace('[^limit]', '[^gone]'), results);
  assert.deepEqual(badExport.receipt.failures.map(r => r.code), ['unresolved-footnote', 'remote-asset']);
  assert.doesNotMatch(badExport.html, /example\.invalid/);
  assert.equal(exportReader(markdown.replace('dot.png', 'absent.png'), results).receipt.failures[0].code, 'missing-local-asset');
  const canonical = '% exhibit: 2\n\\section{Summary}\n\\section{Detail}\n';
  const compare = { canonical, retainedSourceSha256: sha(canonical), retainedReportSha256: sha(markdown), retainedResultsSha256: sha(results),
    report: markdown, results, candidate: out.html };
  assert.equal(checkReaderCandidate(compare).fidelity, 'exact-generated-bytes');
  const tampered = out.html.replace('data-exhibit="2"', 'data-exhibit="7"').replace('id="s-detail"', 'id="broken"')
    .replace('</body>', '<a download href="https://example.invalid/toy.csv">Toy CSV</a></body>');
  assert.deepEqual(checkReaderCandidate({ ...compare, candidate: tampered }).findings, [
    'exhibit-number-drift', 'broken-section-anchor', 'disallowed-remote-asset', 'disallowed-download', 'candidate-byte-drift']);
  assert.ok(checkReaderCandidate({ ...compare, canonical: canonical + '% changed' }).findings.includes('stale-source'));

  const originalFinding = { id: 'count-disagreement', locator: 'Table 1, row 2', note: 'Toy text says 3; toy fixture table says 2.' };
  const v1 = sha('Table says 2; manuscript says 3.');
  const retained = json({ reports: [{ candidateSha256: v1, findings: [originalFinding] }] });
  const candidate = 'Table and manuscript both say 2.';
  const report = json({ candidateSha256: sha(candidate), findings: [] });
  const ledger = { retained, retainedSha256: sha(retained), candidate, report };
  const missing = checkIntegrity(ledger);
  assert.equal(missing.status, 'blocked');
  assert.deepEqual(missing.obligations[0], { original: { ...originalFinding, candidateSha256: v1 }, state: 'open' });
  const close = fields => {
    const evidence = json({ findingId: originalFinding.id, locator: originalFinding.locator, candidateSha256: sha(candidate),
      reportSha256: sha(report), result: 'recorded-pass', ...fields });
    return [{ id: originalFinding.id, evidence, evidenceSha256: sha(evidence) }];
  };
  assert.equal(checkIntegrity({ ...ledger, closures: close({ candidateSha256: v1 }) }).status, 'blocked');
  assert.equal(checkIntegrity({ ...ledger, closures: close({ findingId: 'other-finding' }) }).status, 'blocked');
  assert.equal(checkIntegrity({ ...ledger, closures: close({ reportSha256: sha('different report') }) }).status, 'blocked');
  const closed = checkIntegrity({ ...ledger, closures: close() });
  assert.equal(closed.status, 'recorded-obligations-reconciled');
  assert.deepEqual(closed.obligations[0].original, missing.obligations[0].original);
  assert.equal(closed.independentReview, 'not-run');
  assert.equal(closed.promotion, 'withheld');
  assert.throws(() => checkIntegrity({ ...ledger, retained: json({ reports: [] }) }), /Invalid integrity inputs/);
});
