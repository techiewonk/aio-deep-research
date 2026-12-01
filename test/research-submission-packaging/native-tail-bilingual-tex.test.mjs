import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const lf = (...lines) => `${lines.join('\n')}\n`;
const profile = Object.freeze({ engine: 'xelatex', mode: 'blind', standard: 'GB/T 7714',
  bibliography: 'inline-thebibliography', chapterOneFolio: '1' });

// Fixed first-party LaTeX only. The report class is a fixture choice, not a venue recommendation.
function specimen(fixed) {
  return {
    'proof.tex': lf(fixed ? '% delivery: blind' : '% delivery:',
      String.raw`\documentclass{report}`, String.raw`\usepackage{fontspec}`,
      String.raw`\setmainfont{Arial}`, String.raw`\tracinglostchars=2`, String.raw`\begin{document}`,
      String.raw`\pagenumbering{roman}`, 'Preliminary note.',
      fixed ? String.raw`\par Abstract / Аннотация.` : '% required abstract absent',
      String.raw`\clearpage`, fixed ? String.raw`\pagenumbering{arabic}` : '% arabic reset absent',
      String.raw`\input{first.tex}`, String.raw`\input{second.tex}`,
      String.raw`\input{references.tex}`, String.raw`\end{document}`),
    'first.tex': lf(String.raw`\chapter{First sample}`,
      fixed ? String.raw`\label{first-sample}` : String.raw`\label{chapter-repeat}`,
      'Bench note / Записка.', String.raw`See chapter~\ref{sample-target}.`,
      String.raw`Control citation: \cite{sample-note}.`,
      fixed ? 'Glyph probe: [Ж].' : String.raw`Glyph probe: [{\fontencoding{OT1}\fontfamily{cmr}\selectfont Ж}].`),
    'second.tex': lf(String.raw`\chapter{Second sample}`,
      fixed ? String.raw`\label{sample-target}` : String.raw`\label{chapter-repeat}`, 'Target text.'),
    'references.tex': lf(`% standard: ${profile.standard}`, ...(fixed ? [
      String.raw`\begin{thebibliography}{9}`, String.raw`\bibitem{sample-note} Synthetic bench entry.`,
      String.raw`\end{thebibliography}`,
    ] : [String.raw`\chapter*{Manual bibliography}`, 'Synthetic bench entry.'])),
  };
}

function declaredEngine(engine) {
  return engine === profile.engine ? { status: 'declared', engine }
    : { status: 'blocked-reproduction', code: 'engine-not-declared-for-profile', owner: 'build-profile' };
}

const prefix = 'AIO_MULTILINGUAL_';
const names = ['XELATEX', 'PDFTOTEXT', 'PDFFONTS'];
const missing = ['SCRATCH', ...names.flatMap(name => [name, `${name}_SHA256`])]
  .map(name => prefix + name).filter(name => !process.env[name]);
const local = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path)
  : isAbsolute(path) && !path.startsWith('//');

function bounded(path, limit = 1024 * 1024) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= limit, `Unexpected file type or size: ${path}`);
  const bytes = readFileSync(path);
  assert.equal(bytes.length, stat.size, `File size changed: ${path}`);
  return bytes;
}

function selectTool(name) {
  const path = process.env[prefix + name];
  assert.ok(local(path), `${prefix + name} must name a trusted local absolute executable`);
  const resolved = realpathSync(path);
  assert.ok(local(resolved) && (process.platform !== 'win32' || /\.exe$/i.test(resolved)));
  const pin = process.env[`${prefix}${name}_SHA256`];
  assert.match(pin, /^[a-f0-9]{64}$/);
  assert.equal(sha(bounded(resolved, 64 * 1024 * 1024)), pin, `${name} executable pin`);
  return { path, pin };
}

function run(tool, argv, cwd) {
  const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd };
  for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.PATH = [dirname(tool.path), ...(env.SystemRoot ? [join(env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'])].join(delimiter);
  const r = spawnSync(tool.path, argv, { cwd, env, shell: false, windowsHide: true,
    timeout: 15_000, killSignal: 'SIGKILL', maxBuffer: 512 * 1024, encoding: 'utf8' });
  assert.ifError(r.error);
  assert.equal(r.status, 0, `${r.signal ?? ''}\n${r.stderr}\n${r.stdout.slice(-3000)}`);
  return r;
}

const texArgs = ['--disable-installer', '--disable-write18', '--dont-parse-first-line',
  '--interaction=nonstopmode', '--halt-on-error', '--file-line-error', 'proof.tex'];
const loc = (src, name, needle) => {
  const lines = src[name].split('\n');
  const indexes = lines.flatMap((line, i) => line.includes(needle) ? [i + 1] : []);
  assert.equal(indexes.length, 1, `${name}: expected a unique ${needle} source location`);
  return `${name}:${indexes[0]}`;
};

function examine(src, log, pages) {
  const issues = [];
  const add = (code, severity, owner, at) => issues.push({ code, severity, owner, at });
  const delivery = /^% delivery:[ \t]*(\S+)?[ \t]*$/m.exec(src['proof.tex'])?.[1] ?? 'unset';
  if (delivery !== profile.mode) add('delivery-mode-unset', 'blocker', 'build-profile', loc(src, 'proof.tex', '% delivery:'));
  const foundStandard = /^% standard: (.+)$/m.exec(src['references.tex'])?.[1];
  assert.equal(foundStandard, profile.standard);
  const bibliography = src['references.tex'].includes(String.raw`\begin{thebibliography}`)
    ? 'inline-thebibliography' : 'manual-list';
  if (bibliography !== profile.bibliography) {
    add('bibliography-mode-mismatch', 'blocker', 'bibliography', loc(src, 'references.tex', 'Manual bibliography'));
  }
  for (const [kind, key, needle, code, owner] of [
    ['Reference', 'sample-target', String.raw`\ref{sample-target}`, 'unresolved-reference', 'chapter-source'],
    ['Citation', 'sample-note', String.raw`\cite{sample-note}`, 'broken-citation', 'bibliography'],
  ]) {
    const warning = new RegExp(`${kind} \`${key}' on page \\S+ undefined on input line (\\d+)\\.`).exec(log);
    if (warning) {
      const at = loc(src, 'first.tex', needle);
      assert.equal(`first.tex:${warning[1]}`, at, 'Native diagnostic must agree with the fixture locator');
      add(code, 'warning', owner, at);
    }
  }
  // XeTeX may report a font warning without a source line; map its unique probe to fixed bytes.
  if (/Missing character:[^\r\n]*(?:Ж|U\+0416)[^\r\n]*cmr10/i.test(log)) {
    add('missing-glyph', 'warning', 'chapter-font', loc(src, 'first.tex', 'Glyph probe:'));
  }
  if (/Label `chapter-repeat' multiply defined\./.test(log)) {
    add('duplicate-label', 'blocker', 'chapter-sources', ['first.tex', 'second.tex']
      .map(name => loc(src, name, String.raw`\label{chapter-repeat}`)));
  }
  if (!pages[0].includes('Abstract / Аннотация.')) add('missing-front-matter', 'blocker', 'front-matter', 'PDF page 1');
  const folio = pages[1].trim().split(/\r?\n/).at(-1).trim();
  if (folio !== profile.chapterOneFolio) add('roman-numbering-leak', 'blocker', 'main-source', 'PDF page 2 footer');
  return { delivery, foundStandard, bibliography, folio, issues };
}

function build(root, variant, engine, tools) {
  const src = specimen(variant === 'pinned-rerun');
  const inputPins = Object.fromEntries(Object.entries(src).map(([name, text]) => [name, sha(text)]));
  const declaration = declaredEngine(engine);
  if (declaration.status !== 'declared') return { ...declaration, inputPins }; // No fallback engine.
  const dir = join(root, variant);
  mkdirSync(dir);
  for (const [name, text] of Object.entries(src)) writeFileSync(join(dir, name), text, { flag: 'wx' });
  const pdf = join(dir, 'proof.pdf'), logPath = join(dir, 'proof.log');
  run(tools.XELATEX, texArgs, dir);
  rmSync(pdf);
  rmSync(logPath); // Keep only the auxiliary state needed by the second pass; require fresh PDF and log.
  run(tools.XELATEX, texArgs, dir);
  for (const [name, pin] of Object.entries(inputPins)) assert.equal(sha(bounded(join(dir, name))), pin, name);
  const log = bounded(logPath).toString('utf8');
  const pdfBytes = bounded(pdf);
  assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
  const outputSha256 = sha(pdfBytes);
  const text = run(tools.PDFTOTEXT, ['-layout', '-enc', 'UTF-8', 'proof.pdf', '-'], dir).stdout;
  const pages = text.split('\f').filter(page => page.trim());
  const fonts = run(tools.PDFFONTS, ['proof.pdf'], dir).stdout;
  // Bind both observations to the very same PDF; neither reader is a proof of appearance.
  assert.equal(sha(bounded(pdf)), outputSha256);
  assert.equal(pages.length, 4);
  assert.match(pages[0], /Preliminary note\./);
  assert.match(pages[0], /\n\s*i\s*$/);
  assert.match(pages[1], /Chapter 1\s+First sample/);
  assert.match(pages[1], /Bench note \/ Записка\./);
  assert.match(pages[2], /Chapter 2\s+Second sample/);
  assert.match(pages[3], /Synthetic bench entry\./);
  assert.match(fonts, /\bname\s+type\s+encoding\s+emb\s+sub\s+uni\b/);
  assert.match(fonts, /^\S*Arial\S*\s+[^\r\n]+\s+yes\s+(?:yes|no)\s+yes\s+\d+\s+\d+\s*$/m);
  return { inputPins, outputSha256, logSha256: sha(log), pages, log,
    observations: examine(src, log, pages) };
}

const blocked = () => build(undefined, 'seeded', undefined, undefined);

test('undeclared engine blocks the fixed fixture before native dispatch', () => {
  // Passing no tools or scratch is intentional: this path must return before either is used.
  const { inputPins, ...result } = blocked();
  assert.deepEqual(result, { status: 'blocked-reproduction', code: 'engine-not-declared-for-profile', owner: 'build-profile' });
  assert.deepEqual(Object.keys(inputPins), ['proof.tex', 'first.tex', 'second.tex', 'references.tex']);
  for (const pin of Object.values(inputPins)) assert.match(pin, /^[a-f0-9]{64}$/);
});

test('native bilingual TeX: profile faults, distinct diagnostics and pinned corrected rerun', {
  skip: missing.length ? `Native observations open; select ${missing.join(', ')}` : false,
}, t => {
  const tools = Object.fromEntries(names.map(name => [name, selectTool(name)]));
  const scratch = process.env[`${prefix}SCRATCH`];
  assert.ok(local(scratch), 'Select an existing dedicated local scratch base');
  const base = realpathSync(scratch);
  assert.ok(local(base) && lstatSync(base).isDirectory());
  const root = mkdtempSync(join(base, 'native-tail-bilingual-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const banners = Object.fromEntries(names.map(name => {
    const r = run(tools[name], [name === 'XELATEX' ? '--version' : '-v'], root);
    return [name, (r.stdout.trim() || r.stderr.trim()).split(/\r?\n/, 1)[0]];
  }));
  if (!/^MiKTeX-XeTeX /.test(banners.XELATEX) || !/^pdftotext version /.test(banners.PDFTOTEXT) ||
      !/^pdffonts version /.test(banners.PDFFONTS)) {
    t.skip('Native observations open: this fixture requires MiKTeX XeLaTeX and Poppler');
    return;
  }
  const undeclared = blocked();
  const seeded = build(root, 'seeded', profile.engine, tools);
  const corrected = build(root, 'pinned-rerun', profile.engine, tools);
  assert.deepEqual(seeded.inputPins, undeclared.inputPins);

  assert.equal(seeded.observations.delivery, 'unset');
  assert.equal(corrected.observations.delivery, profile.mode);
  assert.equal(seeded.observations.bibliography, 'manual-list');
  assert.equal(corrected.observations.bibliography, profile.bibliography);
  assert.deepEqual(seeded.observations.issues, [
    { code: 'delivery-mode-unset', severity: 'blocker', owner: 'build-profile', at: 'proof.tex:1' },
    { code: 'bibliography-mode-mismatch', severity: 'blocker', owner: 'bibliography', at: 'references.tex:2' },
    { code: 'unresolved-reference', severity: 'warning', owner: 'chapter-source', at: 'first.tex:4' },
    { code: 'broken-citation', severity: 'warning', owner: 'bibliography', at: 'first.tex:5' },
    { code: 'missing-glyph', severity: 'warning', owner: 'chapter-font', at: 'first.tex:6' },
    { code: 'duplicate-label', severity: 'blocker', owner: 'chapter-sources', at: ['first.tex:2', 'second.tex:2'] },
    { code: 'missing-front-matter', severity: 'blocker', owner: 'front-matter', at: 'PDF page 1' },
    { code: 'roman-numbering-leak', severity: 'blocker', owner: 'main-source', at: 'PDF page 2 footer' },
  ]);
  assert.equal(seeded.observations.folio, 'ii');
  assert.match(seeded.pages[1], /See chapter \?\?\./);
  assert.match(seeded.pages[1], /Control citation: \[\?\]\./);
  assert.match(seeded.pages[1], /Glyph probe: \[\s*\]\./);
  assert.deepEqual(corrected.observations.issues, []);
  assert.doesNotMatch(corrected.log, /(?:undefined (?:on input line|references)|multiply defined|Missing character:)/);
  assert.match(corrected.pages[1], /See chapter 2\./);
  assert.match(corrected.pages[1], /Control citation: \[1\]\./);
  assert.match(corrected.pages[1], /Glyph probe: \[Ж\]\./);
  assert.notDeepEqual(corrected.inputPins, seeded.inputPins);
  assert.notEqual(corrected.outputSha256, seeded.outputSha256);
  const evidence = ({ inputPins, outputSha256, logSha256, observations }) => ({ inputPins, outputSha256, logSha256, observations });
  t.diagnostic(JSON.stringify({ profile, engine: { banner: banners.XELATEX, sha256: tools.XELATEX.pin },
    toolBanners: banners, toolPins: Object.fromEntries(names.map(name => [name, tools[name].pin])),
    undeclared, seeded: evidence(seeded), corrected: evidence(corrected),
    open: ['visual/assistive-technology review', 'anonymity review', 'GB/T 7714 style conformance', 'institutional template and undisclosed checks'] }));
});
