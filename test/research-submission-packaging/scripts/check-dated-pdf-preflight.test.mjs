import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as canonical from '../../../skills/research-submission-packaging/scripts/check-dated-pdf-preflight.mjs';
import * as legacy from '../../../skills/research-submission-packaging/scripts/check-dated-pdf-preflight.mjs';

const { assess, brokenInputs, date, nativeSelected, nativeVars, preflightSource, replayNative, select, sha, templates } = canonical;

const review = select('paper', 'review', date);
// Declared test doubles for the rule evaluator. These are not PDF observations.
const modeled = {
  candidateSha256: sha('modeled-observations'), templateSha256: sha(templates[date]), kind: 'paper',
  pages: ['Anonymous fixture.'], author: 'Fixture Author', fonts: [{ name: 'Helvetica', embedded: false }], supplementPresent: false,
};

test('both dated-PDF entry points preserve the 0.2.0 exports, portable report, and native path guard', () => {
  assert.deepEqual(Object.keys(canonical), [
    'assess', 'brokenInputs', 'date', 'nativeSelected', 'nativeVars', 'preflightSource', 'replayNative', 'select', 'sha', 'templates',
  ]);
  assert.deepEqual(legacy, canonical);
  const cwd = fileURLToPath(new URL('../../../skills/research-submission-packaging/', import.meta.url));
  const portableEnv = { ...process.env, ...Object.fromEntries(nativeVars.map(key => [key, ''])) };
  const invalidNativeEnv = { ...process.env, ...Object.fromEntries(nativeVars.map(key => [key, 'relative-path'])) };
  for (const name of ['check-dated-pdf-preflight.mjs', 'check-dated-pdf-preflight.mjs']) {
    const portable = spawnSync(process.execPath, [`scripts/${name}`], { cwd, env: portableEnv });
    assert.ifError(portable.error);
    assert.equal(portable.status, 0);
    assert.equal(portable.stderr.length, 0);
    assert.equal(sha(portable.stdout), 'e4c2997753fde2af1f11118aa20560d9704dada3522a9cd67cd62249a871f875');
    const invalid = spawnSync(process.execPath, [`scripts/${name}`], { cwd, env: invalidNativeEnv, encoding: 'utf8' });
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, /^Error: Expected absolute local paths\r?$/m);
  }
});

test('local policy pins the older template bytes, not a claim of policy currency', () => {
  assert.deepEqual(Object.keys(templates), ['2031-01-15', '2031-05-20']);
  assert.equal(review.release, '2031-01-15');
  assert.equal(review.policyDate, '2031-02-01');
  assert.equal(review.policyCurrency, 'not-verified');
  assert.equal(review.templateSha256, sha(templates['2031-01-15']));
  assert.notEqual(review.templateSha256, sha(templates['2031-05-20']));
  assert.throws(() => select('paper', 'review', '2031-05-20'), /No matching frozen local profile/);
});

test('literal source preflight preserves input bytes and distinguishes missing assets, links and environment balance', () => {
  const before = Object.fromEntries(Object.entries(brokenInputs).map(([name, bytes]) => [name, sha(bytes)]));
  const result = preflightSource(brokenInputs);
  assert.deepEqual(result, { status: 'blocked-before-compile', compile: 'not-run', outputSha256: null,
    inputs: { ...before, 'plot.tex': null }, findings: [
      'undefined-label:ghost-label', 'missing-bib-key:ghost-key', 'missing-asset:plot.tex', 'unclosed-environment:quote',
    ] });
  assert.deepEqual(Object.fromEntries(Object.entries(brokenInputs).map(([name, bytes]) => [name, sha(bytes)])), before);
  const corrected = { ...brokenInputs, 'paper.tex': brokenInputs['paper.tex']
    .replace('\\ref{ghost-label}', '\\label{ghost-label}\\ref{ghost-label}')
    .replace('\\cite{ghost-key}', '\\cite{held-key}').replace('Unclosed text.', 'Closed text.\\end{quote}'), 'plot.tex': 'A plot stand-in.' };
  assert.deepEqual(preflightSource(corrected).findings, []);
  assert.equal(preflightSource(corrected).compile, 'not-run');
});

test('modeled observations apply camera-ready rules independently of review anonymity', () => {
  const camera = select('paper', 'camera-ready', date);
  assert.deepEqual(assess(camera, modeled).findings, ['unembedded-font', 'missing-supplement']);
  assert.deepEqual(assess(camera, { ...modeled, supplementPresent: true }).findings, ['unembedded-font']);
  assert.deepEqual(assess(review, { ...modeled, author: '', pages: ['Anonymous fixture.\n\n1 Fixture Author'] }).findings,
    ['unembedded-font', 'author-text:page-1']);
});

test('modeled appendix exemption, metadata, and poster rule scope are separate', () => {
  const pages = [...modeled.pages, 'Appendix note.\n'];
  const result = assess(review, { ...modeled, pages });
  assert.equal(result.measuredPages, 2);
  assert.equal(result.countedPages, 1);
  assert.equal(result.visual, 'not-run');
  assert.deepEqual(result.findings, ['unembedded-font', 'author-metadata']);
  assert.notEqual(select('poster', 'review', date).appendixExempt, review.appendixExempt);
  assert.ok(assess(review, { ...modeled, kind: 'poster' }).findings.includes('rule-scope-mismatch'));
});

test('modeled overage, checksum, font and author failures remain independent', () => {
  const pages = [...modeled.pages, 'Another body page.'];
  assert.deepEqual(assess(review, { ...modeled, pages }).findings, ['page-limit', 'unembedded-font', 'author-metadata']);
  const candidateSha256 = sha('changed template case, modeled candidate');
  const result = assess(review, { ...modeled, candidateSha256, templateSha256: sha(templates[date] + '% change\n'), pages });
  assert.equal(result.candidateSha256, candidateSha256);
  assert.equal(result.countedPages - review.maxPages, 1);
  assert.deepEqual(result.findings, ['template-checksum', 'page-limit', 'unembedded-font', 'author-metadata']);
});

test('native local builds and PDF observations on the fixed fixture family', {
  skip: !nativeSelected() && 'no complete opt-in for trusted local tools and disposable offline scratch',
}, () => {
  const r = replayNative();
  assert.equal(r.native, 'observed');
  for (const candidate of [r.camera, r.footnote, r.posterWrongPolicy, r.appendix, r.consolidated, r.checksum]) {
    assert.equal(candidate.compileExit, 0);
    assert.match(candidate.candidateSha256, /^[0-9a-f]{64}$/);
    assert.equal(candidate.visual, 'not-run');
  }
  assert.deepEqual(r.camera.findings, ['unembedded-font', 'missing-supplement']);
  assert.ok(r.footnote.findings.includes('author-text:page-1'));
  assert.ok(!r.footnote.findings.includes('author-metadata'));
  assert.ok(r.posterWrongPolicy.findings.includes('rule-scope-mismatch'));
  assert.equal(r.posterWrongPolicy.exactInputs['Lantern.cls'], review.templateSha256);
  assert.equal(r.appendix.measuredPages, 2);
  assert.equal(r.appendix.countedPages, 1);
  assert.deepEqual(r.appendix.findings, ['unembedded-font', 'author-metadata']);
  assert.equal(r.appendix.exactInputs['Lantern.cls'], review.templateSha256);
  assert.equal(r.appendix.policyCurrency, 'not-verified');
  assert.deepEqual(r.consolidated.findings, ['page-limit', 'unembedded-font', 'author-metadata']);
  assert.equal(r.checksum.countedPages - review.maxPages, 1);
  assert.ok(r.checksum.findings.includes('template-checksum') && r.checksum.findings.includes('page-limit'));
  assert.notEqual(r.checksum.exactInputs['Lantern.cls'], review.templateSha256);
  assert.equal(r.failed.status, 'failed');
  assert.notEqual(r.failed.compileExit, 0);
  assert.equal(r.failed.outputSha256, null);
  const source = preflightSource(brokenInputs);
  assert.deepEqual(r.failed.inputs, source.inputs);
  assert.deepEqual(r.failed.findings, source.findings);
  assert.ok(Object.values(r.failed.compilerFindings).every(Boolean));
});
