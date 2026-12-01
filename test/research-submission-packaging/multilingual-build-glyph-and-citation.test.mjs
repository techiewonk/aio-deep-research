import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const lf = (...lines) => `${lines.join('\n')}\n`;
const template = lf(String.raw`\documentclass{report}`, String.raw`\usepackage{fontspec}`,
  String.raw`\setmainfont{Arial}`, String.raw`\tracinglostchars=2`, String.raw`\begin{document}`,
  String.raw`\input{chapter.tex}`, String.raw`\input{references.tex}`, String.raw`\end{document}`);
const cleanChapter = lf(String.raw`\chapter{Bench note}`, String.raw`Control citation: \cite{bench}.`,
  'Glyph probe: [Ж].', String.raw`\input{marker.tex}`);
const seededChapter = lf(String.raw`\chapter{Bench note}`, String.raw`Control citation: \cite{missingbench}.`,
  String.raw`Glyph probe: [{\fontencoding{OT1}\fontfamily{cmr}\selectfont Ж}].`, String.raw`\input{marker.tex}`);
const bibliography = lf(String.raw`\begin{thebibliography}{1}`, String.raw`\bibitem{bench} Synthetic Bench Note.`,
  String.raw`\end{thebibliography}`);
const marker = lf('Pinned synthetic marker.');
const sources = { template, cleanChapter, seededChapter, bibliography, marker };
const pins = {
  template: 'e5dc31ce569b47729cd81facc41b7746177ac0b93c1fe9b0d9b876a7d9c85ccc',
  cleanChapter: '92710b06a22a16b66147fd20d5c7ea52b6cba3ba9b51cfdc6f8adf3c347f68a2',
  seededChapter: '522953d5feda85153a9e56651062ffbd9106a066d4b970d469c9397d514bcd81',
  bibliography: '165bc514fe0b6f45fd8747b8c99cd6a32f085c8cc481ec762f0d06d2e1b83426',
  marker: 'a24d912978b489854d4526c67eaa66a929ebcff13ec3d6920485224eb499abf4',
};

function assertPins() {
  assert.deepEqual(Object.fromEntries(Object.entries(sources).map(([key, bytes]) => [key, sha(bytes)])), pins);
}

test('freeze five independent first-party inputs before native rendering', assertPins);

const prefix = 'AIO_MULTILINGUAL_';
const keys = ['XELATEX', 'XELATEX_SHA256', 'PDFTOTEXT', 'PDFTOTEXT_SHA256', 'SCRATCH'];
const missing = keys.filter(key => !process.env[prefix + key]);
const local = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
const json = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;
const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const texFlags = ['--disable-installer', '--disable-write18', '--dont-parse-first-line',
  '--interaction=nonstopmode', '--halt-on-error', '--file-line-error'];

function trustedPath(value) {
  assert.ok(local(value), 'Expected an absolute local path');
  const resolved = realpathSync(value);
  assert.ok(local(resolved), 'Expected a local resolved path');
  return resolved;
}

function bounded(path, limit = 1024 * 1024) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= limit, `Unexpected file type or size: ${path}`);
  return readFileSync(path);
}

function tool(key) {
  const path = trustedPath(process.env[prefix + key]);
  const pin = process.env[`${prefix}${key}_SHA256`];
  assert.match(pin, /^[a-f0-9]{64}$/);
  assert.equal(sha(bounded(path, 64 * 1024 * 1024)), pin, `${key} executable pin`);
  return { path, pin };
}

function run(exe, args, cwd, expected = 0) {
  const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd, SOURCE_DATE_EPOCH: '1700000000' };
  for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.PATH = [dirname(exe), ...(env.SystemRoot ? [join(env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'])].join(delimiter);
  const result = spawnSync(exe, args, { cwd, env, shell: false, windowsHide: true, timeout: 15_000, maxBuffer: 512 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, expected, `${exe}: ${result.stderr}\n${result.stdout.toString('utf8').slice(-2000)}`);
  return result;
}

function build(root, variant, chapterKey, xe, extract) {
  const cwd = join(root, variant);
  mkdirSync(cwd);
  const files = [['template', 'proof.tex', 'template'], ['section', 'chapter.tex', chapterKey],
    ['bibliography', 'references.tex', 'bibliography'], ['asset', 'marker.tex', 'marker']]
    .map(([role, name, key]) => {
      const path = join(cwd, name);
      writeFileSync(path, sources[key], { flag: 'wx' });
      assert.equal(sha(bounded(path)), pins[key]);
      return { role, name, sha256: pins[key] };
    });
  const first = run(xe.path, [...texFlags, 'proof.tex'], cwd);
  const final = run(xe.path, [...texFlags, 'proof.tex'], cwd);
  const log = bounded(join(cwd, 'proof.log'));
  const pdf = join(cwd, 'proof.pdf');
  const pdfBytes = bounded(pdf);
  assert.equal(pdfBytes.subarray(0, 5).toString(), '%PDF-');
  const pages = run(extract.path, ['-layout', '-enc', 'UTF-8', 'proof.pdf', '-'], cwd).stdout
    .toString('utf8').split('\f').filter(page => page.trim());
  assert.equal(pages.length, 2);
  assert.match(pages[0], /Pinned synthetic marker\./);
  assert.match(pages[1], /\[1\]\s+Synthetic Bench Note\./);
  return { cwd, files, pdf, pdfBytes, pages, log: log.toString('utf8'), logPin: sha(log),
    first: first.stdout.toString('utf8'), exit: final.status };
}

function receipt(build, engine, diagnostics) {
  const bibliography = 'latex-thebibliography-two-pass';
  const manifest = json('manuscript-build-inputs', { files: build.files });
  const requirements = json('manuscript-build-requirements', { venueId: 'synthetic-multilingual', engine, bibliography, maxPages: 2 });
  const outputSha256 = sha(build.pdfBytes);
  const log = lf('recorded-manuscript-log v1', `manifest-sha256 ${sha(manifest)}`, `engine ${engine}`,
    `bibliography ${bibliography}`, ...diagnostics, `exit ${build.exit}`, `output ${outputSha256} ${build.pages.length}`);
  const review = json('manuscript-build-review', { manifestSha256: sha(manifest), requirementsSha256: sha(requirements),
    logSha256: sha(log), outputSha256, warningDecisions: [] });
  const paths = ['manifest.json', 'requirements.json', 'recorded.log', 'review.json'].map(name => join(build.cwd, name));
  [manifest, requirements, log, review].forEach((bytes, i) => writeFileSync(paths[i], bytes, { flag: 'wx' }));
  // The retained receipt is not recomputed when a different PDF is presented.
  const reviewPin = sha(review);
  return { reviewPin, manifestPin: sha(manifest), outputSha256, check(pdf, status) {
    const [m, req, l, rev] = paths;
    return JSON.parse(run(process.execPath, [checker, build.cwd, m, req, l, pdf, rev, reviewPin], build.cwd, status).stdout);
  } };
}

test('native XeLaTeX fixture separates unresolved citation, missing glyph and stale PDF', {
  skip: missing.length ? `Offline proof not run; set ${missing.map(key => prefix + key).join(', ')}` : false,
}, t => {
  assertPins();
  const xe = tool('XELATEX'), extract = tool('PDFTOTEXT');
  const scratch = trustedPath(process.env[`${prefix}SCRATCH`]);
  assert.ok(lstatSync(scratch).isDirectory());
  const root = mkdtempSync(join(scratch, 'multilingual-build-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const version = (exe, arg) => {
    const r = run(exe, [arg], root);
    return (r.stdout.length ? r.stdout : r.stderr).toString('utf8').split(/\r?\n/, 1)[0];
  };
  const engineVersion = version(xe.path, '--version');
  const extractVersion = version(extract.path, '-v');
  assert.match(engineVersion, /^MiKTeX-XeTeX /);
  assert.match(extractVersion, /^pdftotext version /);
  const engine = `xelatex-${xe.pin}`;
  const clean = build(root, 'clean', 'cleanChapter', xe, extract);
  const seed = build(root, 'seeded', 'seededChapter', xe, extract);

  // Original: exact native diagnostics and page witnesses, not the status of the process alone.
  assert.match(clean.first, /Citation `bench' on page 1 undefined on input line 2\./);
  assert.doesNotMatch(clean.log, /(?:Citation .*undefined|Missing character:)/);
  assert.match(clean.pages[0], /Control citation: \[1\]\./);
  assert.match(clean.pages[0], /Glyph probe: \[Ж\]\./);
  const citation = /LaTeX Warning: Citation `missingbench' on page 1 undefined on input line 2\./.exec(seed.log)?.[0];
  const glyph = /Missing character: There is no Ж(?: \(U\+0416\))? in font cmr10!/.exec(seed.log)?.[0];
  assert.ok(citation, 'chapter.tex:2, page 1: expected missingbench warning after both passes');
  assert.ok(glyph, `chapter.tex:3, page 1: expected U+0416 cmr10 warning; got ${seed.log.match(/Missing character:[^\r\n]*/g)}`);
  assert.match(seed.pages[0], /Control citation: \[\?\]\./);
  assert.match(seed.pages[0], /Glyph probe: \[\s*\]\./);

  // Consolidated: pin the engine, fixed inputs and observed outputs; reconcile distinct blockers.
  const baseline = receipt(clean, engine, []);
  const seeded = receipt(seed, engine, [
    `citation: chapter.tex:2, page 1: ${citation}`,
    `warning: chapter.tex:3, page 1: ${glyph}`,
  ]);
  assert.notEqual(baseline.manifestPin, seeded.manifestPin);
  assert.notEqual(baseline.outputSha256, seeded.outputSha256);
  const current = baseline.check(clean.pdf, 0);
  assert.equal(current.engine, engine);
  assert.equal(current.manifestSha256, baseline.manifestPin);
  assert.equal(current.reviewSha256, baseline.reviewPin);
  assert.equal(current.output.sha256, baseline.outputSha256);
  assert.equal(current.status, 'recorded-build-checks-current');
  const blocked = seeded.check(seed.pdf, 1);
  assert.equal(blocked.manifestSha256, seeded.manifestPin);
  assert.equal(blocked.output.status, 'matches-recorded-build');
  assert.equal(blocked.output.sha256, seeded.outputSha256);
  assert.deepEqual(blocked.blockers, [
    { code: 'unresolved-citation', line: 5 }, { code: 'unreviewed-warning', line: 6 },
  ]);

  // Original stale digest: present the old clean PDF under the new receipt without repinning anything.
  const stale = seeded.check(clean.pdf, 1);
  assert.equal(stale.output.sha256, baseline.outputSha256);
  assert.equal(stale.output.recordedSha256, seeded.outputSha256);
  assert.deepEqual(stale.blockers.map(({ code }) => code), ['stale-output', 'unresolved-citation', 'unreviewed-warning']);
  assert.deepEqual(baseline.check(seed.pdf, 1).blockers, [{ code: 'stale-output' }]);
  t.diagnostic(JSON.stringify({ engineVersion, extractVersion, enginePin: xe.pin, extractPin: extract.pin, inputPins: pins,
    clean: { ...baseline, nativeLogPin: clean.logPin }, seeded: { ...seeded, nativeLogPin: seed.logPin }, citation, glyph }));
});
