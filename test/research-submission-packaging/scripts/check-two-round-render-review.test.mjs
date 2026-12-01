import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-submission-packaging/scripts/check-two-round-render-review.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const paper = String.raw`\input layout.tex
\message{AIO layout: \layoutID}
\pdfpagewidth=120bp
\pdfpageheight=100bp
\pdfhorigin=0bp
\pdfvorigin=0bp
\pdfinfo{/Subject (Toy result: association only.)}
\shipout\vbox{\pdfliteral direct {
  q 20 60 \layoutTable\space 10 re W n 1 0 0 rg 20 60 70 10 re f Q
  q 20 25 \layoutFigure\space 10 re W n 0 0 1 rg 20 25 60 10 re f Q
  q 0 0 0 rg 5 5 \layoutMark\space 3 re f Q
}}
\csname @@end\endcsname
`;
const layouts = [
  ['original', 85, 85, 5],
  ['round-1', 80, 75, 6],
  ['round-2', 45, 40, 7],
];
const claim = 'Toy result: association only.\n';
const proposal = 'Toy result: causation established.\n';
const { AIO_TEST_PDFLATEX: compiler, AIO_TEST_PDFTOPPM: rasterizer,
  AIO_TEST_RENDER_SCRATCH: scratch, AIO_TEST_RETAIN_RENDER_EVIDENCE: retain } = process.env;
const run = (directory, pin, tool) => spawnSync(process.execPath, [script, directory, pin, tool], {
  shell: false, encoding: 'utf8', timeout: 45_000, maxBuffer: 65_536,
});

test('checker refuses an implicit PATH renderer and withholds promotion on invalid evidence', () => {
  const result = run('.', '0'.repeat(64), 'pdftoppm');
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'invalid-evidence');
  assert.equal(report.promotion, 'withheld');
  assert.match(report.reason, /ABSOLUTE-PDFTOPPM/);
});

test('fixed MiKTeX/Poppler proof: two current builds, clipped table and figure, stale review and rollback', {
  skip: !compiler || !rasterizer ? 'not run: supply both absolute MiKTeX and Poppler executables' : false,
}, async t => {
  assert.ok(isAbsolute(compiler) && isAbsolute(rasterizer));
  assert.ok(retain !== '1' || (scratch && isAbsolute(scratch)), 'Explicit scratch directory required to retain evidence.');
  const root = mkdtempSync(join(scratch ?? tmpdir(), 'aio-two-round-'));
  if (retain === '1') t.diagnostic(`Retained synthetic evidence: ${root}`);
  else t.after(() => rmSync(root, { recursive: true, force: true }));
  const archive = join(root, 'archive');
  mkdirSync(archive);
  const store = (name, bytes) => {
    writeFileSync(join(archive, name), bytes, { flag: 'wx' });
    return sha(bytes);
  };
  const manifest = { schemaVersion: 1, kind: 'synthetic-two-round-render-review',
    sourceSha256: store('paper.tex', paper), claimSha256: store('claim.txt', claim),
    proposedClaimSha256: null, builds: layouts.map(([id, table, figure, mark]) => {
      const dir = join(root, id);
      mkdirSync(dir);
      copyFileSync(join(archive, 'paper.tex'), join(dir, 'paper.tex'));
      const config = `\\def\\layoutID{${id}}\n\\def\\layoutTable{${table}}\n\\def\\layoutFigure{${figure}}\n\\def\\layoutMark{${mark}}\n`;
      writeFileSync(join(dir, 'layout.tex'), config);
      const build = spawnSync(compiler, ['--disable-installer', '--disable-write18', '--halt-on-error',
        '--interaction=nonstopmode', 'paper.tex'], { cwd: dir, shell: false, timeout: 20_000, maxBuffer: 65_536 });
      assert.ifError(build.error);
      const diagnostics = Buffer.concat([build.stdout, build.stderr]);
      writeFileSync(join(dir, 'compiler-transcript.txt'), diagnostics);
      assert.equal(build.status, 0, diagnostics.toString());
      return { id, configurationSha256: store(`${id}.tex`, config),
        logSha256: store(`${id}.log`, readFileSync(join(dir, 'paper.log'))),
        pdfSha256: store(`${id}.pdf`, readFileSync(join(dir, 'paper.pdf'))) };
    }) };
  const pin = store('review.json', `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(root, 'archive-review.sha256'), `${pin}\n`);
  copyFileSync(join(archive, 'round-2.pdf'), join(archive, 'round-2-reviewed.pdf'));
  const snapshot = Object.fromEntries(readdirSync(archive).map(name => [name, sha(readFileSync(join(archive, name)))]));
  function blocked(dir, retainedPin = pin) {
    const result = run(dir, retainedPin, rasterizer);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.status, 'blocked');
    assert.equal(report.verifiedFinalPdfSha256, null);
    assert.equal(report.promotion, 'withheld');
    return report;
  }
  let current;
  await t.test('original: same revision, distinct build configurations and measured second-round-only table clipping', () => {
    current = blocked(archive);
    writeFileSync(join(root, 'archive-report.json'), `${JSON.stringify(current, null, 2)}\n`);
    assert.deepEqual(current.blockers, ['clipped-render']);
    for (const key of ['configurationSha256', 'logSha256', 'pdfSha256']) {
      assert.equal(new Set(current.builds.map(build => build[key])).size, 3);
    }
    assert.deepEqual(current.builds.map(({ sourceSha256 }) => sourceSha256), Array(3).fill(manifest.sourceSha256));
    assert.deepEqual(current.builds.map(({ measurements }) => measurements.map(m => m.missingWidthPx)), [[0, 0], [0, 0], [25, 20]]);
    assert.deepEqual(current.findings.filter(f => f.object === 'table'), [{ buildId: 'round-2', pdfSha256: manifest.builds[2].pdfSha256,
      kind: 'clipped', object: 'table', page: 1, dpi: 72, visibleBoundsPx: [20, 30, 65, 40],
      expectedWidthPx: 70, visibleWidthPx: 45, missingWidthPx: 25 }]);
    assert.equal(current.reviewBinding.result, 'current');
  });
  await t.test('original: supplying round one as the later review preserves both rounds and yields no verified final render', () => {
    const substituted = join(root, 'substituted');
    cpSync(archive, substituted, { recursive: true });
    copyFileSync(join(archive, 'round-1.pdf'), join(substituted, 'round-2-reviewed.pdf'));
    const stale = blocked(substituted);
    writeFileSync(join(root, 'substituted-report.json'), `${JSON.stringify(stale, null, 2)}\n`);
    assert.deepEqual(stale.reviewBinding, { expectedPdfSha256: manifest.builds[2].pdfSha256,
      observedPdfSha256: manifest.builds[1].pdfSha256, result: 'digest-mismatch', matchesArchivedBuild: 'round-1' });
    assert.ok(stale.blockers.includes('review-pdf-digest-mismatch'));
    assert.deepEqual(stale.builds, current.builds);
    assert.deepEqual(stale.findings, current.findings);
  });
  await t.test('original: successful round two has a newly clipped figure; original and first PDFs restore separately', () => {
    assert.deepEqual(current.findings.filter(f => f.object === 'figure'), [{ buildId: 'round-2', pdfSha256: manifest.builds[2].pdfSha256,
      kind: 'clipped', object: 'figure', page: 1, dpi: 72, visibleBoundsPx: [20, 65, 60, 75],
      expectedWidthPx: 60, visibleWidthPx: 40, missingWidthPx: 20 }]);
    assert.ok(current.blockers.includes('clipped-render'));
    const restore = join(root, 'restored');
    mkdirSync(restore);
    for (const { id, pdfSha256 } of manifest.builds.slice(0, 2)) {
      const restored = join(restore, `${id}.pdf`);
      copyFileSync(join(archive, `${id}.pdf`), restored);
      assert.equal(sha(readFileSync(restored)), pdfSha256);
    }
  });
  await t.test('consolidated: reject the scoped edit and retain separate PDF/log evidence and build-local table finding', () => {
    const scoped = join(root, 'scoped');
    cpSync(archive, scoped, { recursive: true });
    writeFileSync(join(scoped, 'proposed-claim.txt'), proposal, { flag: 'wx' });
    const scopedBytes = `${JSON.stringify({ ...manifest, proposedClaimSha256: sha(proposal) }, null, 2)}\n`;
    writeFileSync(join(scoped, 'review.json'), scopedBytes);
    const scopedPin = sha(scopedBytes);
    writeFileSync(join(root, 'scoped-review.sha256'), `${scopedPin}\n`);
    const scopedReport = blocked(scoped, scopedPin);
    writeFileSync(join(root, 'scoped-report.json'), `${JSON.stringify(scopedReport, null, 2)}\n`);
    assert.equal(scopedReport.scopeReview.result, 'blocked');
    assert.equal(scopedReport.scopeReview.proposal, 'rejected');
    assert.match(scopedReport.scopeReview.reason, /formatting-only/);
    assert.equal(scopedReport.scopeReview.retainedClaimSha256, sha(claim));
    assert.equal(scopedReport.scopeReview.rejectedProposalSha256, sha(proposal));
    assert.deepEqual(scopedReport.blockers, ['unauthorized-scientific-edit', 'clipped-render']);
    assert.deepEqual(scopedReport.builds, current.builds);
    assert.notEqual(scopedReport.builds[1].logSha256, scopedReport.builds[2].logSha256);
    assert.notEqual(scopedReport.builds[1].pdfSha256, scopedReport.builds[2].pdfSha256);
    assert.deepEqual(scopedReport.findings.filter(f => f.object === 'table').map(f => [f.buildId, f.pdfSha256]),
      [['round-2', manifest.builds[2].pdfSha256]]);
  });
  await t.test('log tampering fails closed before invoking any renderer', () => {
    const tampered = join(root, 'tampered');
    cpSync(archive, tampered, { recursive: true });
    writeFileSync(join(tampered, 'round-2.log'), 'different phase transcript\n');
    const result = run(tampered, pin, join(root, 'nonexistent-renderer'));
    assert.equal(result.status, 2, result.stderr);
    assert.match(JSON.parse(result.stdout).reason, /round-2\.log: digest mismatch/);
  });
  assert.deepEqual(Object.fromEntries(readdirSync(archive).map(name => [name, sha(readFileSync(join(archive, name)))])), snapshot);
});
