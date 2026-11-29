// Standalone fictional exercise, not a general TeX/PDF scanner.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const classBytes = date => String.raw`\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{Lantern}[${date} Fictional Lantern template]
\LoadClass[letterpaper]{article}
`;
export const templates = Object.freeze(Object.fromEntries(['2031-01-15', '2031-05-20'].map(date => [date, classBytes(date.replaceAll('-', '/'))])));
export const date = '2031-01-15';
const retainedTemplateSha = '1cef0d8738f6586d856b9afc9cac85095896d42234afbdd67477c6f1c75319e7';
const policies = {
  'paper:review': { maxPages: 1, appendixExempt: true, blind: true, supplementRequired: false },
  'paper:camera-ready': { maxPages: 2, appendixExempt: false, blind: false, supplementRequired: true },
  'poster:review': { maxPages: 1, appendixExempt: false, blind: true, supplementRequired: false },
};
const identity = 'Fixture Author';
export const select = (kind, stage, release) => {
  const rule = policies[`${kind}:${stage}`];
  if (!Object.hasOwn(templates, release) || !rule || release !== date) throw new Error('No matching frozen local profile');
  return { kind, stage, release, policyDate: '2031-02-01', policyCurrency: 'not-verified', templateSha256: retainedTemplateSha, ...rule };
};

// Deliberately supports only literal commands in the fixed, flat fixture.
export const brokenInputs = Object.freeze({
  'Lantern.cls': templates[date],
  'paper.tex': String.raw`\documentclass{Lantern}
\begin{document}
\ref{ghost-label} and \cite{ghost-key}.
\input{plot.tex}
\begin{quote}Unclosed text.
\bibliography{refs}
\end{document}
`,
  'refs.bib': '@misc{held-key, title={Synthetic entry}}\n',
});
export function preflightSource(inputs) {
  const snapshot = Object.fromEntries(['Lantern.cls', 'paper.tex', 'refs.bib', 'plot.tex'].map(name => [name, inputs[name] === undefined ? null : sha(inputs[name])]));
  const findings = [];
  if (snapshot['Lantern.cls'] !== retainedTemplateSha) findings.push('template-checksum');
  const tex = inputs['paper.tex'];
  const captures = (source, pattern) => [...source.matchAll(pattern)].map(match => match[1]);
  const labels = captures(tex, /\\label\{([\w-]+)\}/g);
  const keys = captures(inputs['refs.bib'], /@\w+\{([\w-]+),/g);
  for (const label of captures(tex, /\\ref\{([\w-]+)\}/g)) if (!labels.includes(label)) findings.push(`undefined-label:${label}`);
  for (const key of captures(tex, /\\cite\{([\w-]+)\}/g)) if (!keys.includes(key)) findings.push(`missing-bib-key:${key}`);
  for (const name of captures(tex, /\\input\{([\w.-]+)\}/g)) if (!Object.hasOwn(inputs, name)) findings.push(`missing-asset:${name}`);
  const stack = [];
  for (const [, action, name] of tex.matchAll(/\\(begin|end)\{(\w+)\}/g)) {
    if (action === 'begin') stack.push(name);
    else {
      while (stack.length && stack.at(-1) !== name) findings.push(`unclosed-environment:${stack.pop()}`);
      if (stack.pop() !== name) findings.push(`unexpected-environment-end:${name}`);
    }
  }
  findings.push(...stack.reverse().map(name => `unclosed-environment:${name}`));
  return { status: findings.length ? 'blocked-before-compile' : 'source-preflight-only', compile: 'not-run', outputSha256: null, inputs: snapshot, findings };
}

export function assess(profile, evidence) {
  const { candidateSha256, templateSha256, kind, pages, author, fonts, supplementPresent } = evidence;
  const findings = [];
  const sameKind = kind === profile.kind;
  if (!sameKind) findings.push('rule-scope-mismatch');
  if (templateSha256 !== profile.templateSha256) findings.push('template-checksum');
  // The fixture designates the sole exempt trailing page by its exact text; don't infer appendix boundaries in general.
  const exemption = profile.appendixExempt && pages.at(-1)?.trim() === 'Appendix note.' ? 1 : 0;
  const countedPages = sameKind ? pages.length - exemption : null;
  if (sameKind && countedPages > profile.maxPages) findings.push('page-limit');
  if (fonts.some(font => !font.embedded)) findings.push('unembedded-font');
  if (profile.blind && kind === profile.kind) {
    if (author.trim()) findings.push('author-metadata');
    pages.forEach((page, i) => {
      if (page.includes(identity)) findings.push(`author-text:page-${i + 1}`);
    });
  }
  if (profile.supplementRequired && kind === profile.kind && !supplementPresent) findings.push('missing-supplement');
  return { candidateSha256, findings, measuredPages: pages.length, countedPages, policyCurrency: profile.policyCurrency, visual: 'not-run' };
}

const localPath = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
export const nativeVars = ['AIO_TEST_PDF_SCRATCH', 'AIO_TEST_PDFLATEX', 'AIO_TEST_PDFINFO', 'AIO_TEST_PDFTOTEXT', 'AIO_TEST_PDFFONTS'];
export const nativeSelected = () => nativeVars.every(key => !!process.env[key]);

export function replayNative() {
  if (!nativeSelected()) return { native: 'not-run', reason: 'Explicit tool paths and disposable offline scratch were not all supplied.' };
  const [scratch, latex, pdfinfo, pdftotext, pdffonts] = nativeVars.map(key => process.env[key]);
  for (const [i, path] of [scratch, latex, pdfinfo, pdftotext, pdffonts].entries()) {
    if (!localPath(path)) throw new Error('Expected absolute local paths');
    const resolved = realpathSync(path);
    if (!localPath(resolved) || (i === 0 ? !lstatSync(resolved).isDirectory() :
      !lstatSync(resolved).isFile() || (process.platform === 'win32' && !/\.exe$/i.test(resolved)))) throw new Error('Invalid scratch or native tool path');
  }
  const root = mkdtempSync(join(scratch, 'lantern-preflight-'));
  try {
    const home = join(root, 'home');
    mkdirSync(home);
    for (const name of ['appdata', 'local', 'config', 'data']) mkdirSync(join(home, name));
    function run(exe, args, cwd) {
      const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd, HOME: home, USERPROFILE: home,
        APPDATA: join(home, 'appdata'), LOCALAPPDATA: join(home, 'local'), MIKTEX_USERCONFIG: join(home, 'config'),
        MIKTEX_USERDATA: join(home, 'data'), TEXMFHOME: home, TEXMFVAR: join(home, 'data'), TEXMFCONFIG: join(home, 'config') };
      for (const key of ['SystemRoot', 'WINDIR']) if (process.env[key]) env[key] = process.env[key];
      const system = process.platform === 'win32' ? (env.SystemRoot ? [join(env.SystemRoot, 'System32')] : []) : ['/usr/bin', '/bin'];
      env.PATH = [dirname(exe), ...system].join(delimiter);
      const res = spawnSync(exe, args, { cwd, env, encoding: 'utf8', shell: false, windowsHide: true, timeout: 20_000, maxBuffer: 256 * 1024 });
      if (res.error) throw res.error;
      if (res.status === null) throw new Error('Native invocation did not exit normally');
      return res;
    }
    function output(exe, args, cwd) {
      const res = run(exe, args, cwd);
      if (res.status !== 0) throw new Error(`Native tool exited ${res.status}`);
      return res.stdout;
    }
    const version = output(latex, ['--version'], root).split(/\r?\n/)[0];
    const miktex = /MiKTeX/.test(version);
    if (!/pdfTeX/.test(version) || !(miktex || /TeX Live/.test(version))) throw new Error('Expected preinstalled MiKTeX or TeX Live pdfLaTeX');
    const flags = miktex ? ['--disable-installer', '--disable-write18'] : ['-no-shell-escape', '-no-mktex=pk', '-no-mktex=tfm', '-no-mktex=tex'];
    function build(dir, inputs, halt = true) {
      mkdirSync(dir);
      for (const [name, text] of Object.entries(inputs)) writeFileSync(join(dir, name), text);
      const compile = run(latex, [...flags, '-interaction=nonstopmode', ...(halt ? ['-halt-on-error'] : []), 'paper.tex'], dir);
      const exactInputs = Object.fromEntries(Object.entries(inputs).map(([name, text]) => {
        const after = sha(readFileSync(join(dir, name)));
        if (after !== sha(text)) throw new Error('Source was modified during build');
        return [name, after];
      }));
      return { compile, exactInputs };
    }
    const setup = String.raw`\pdfmapline{=cmr10 Helvetica "TeXBase1Encoding ReEncodeFont" <8r.enc}
`;
    function candidate(name, kind, stage, { bodyPages = 1, appendix = false, footnote = false, metadata = false, changed = false, ruleKind = kind } = {}) {
      const dir = join(root, name);
      const cls = kind === 'poster' ? '\\documentclass[landscape]{Lantern}\n' : '\\documentclass{Lantern}\n';
      const input = cls + setup + (metadata ? `\\pdfinfo{/Author (${identity})}\n` : '') + '\\begin{document}\n' +
        Array.from({ length: bodyPages }, (_, i) => `Lantern fixture ${i + 1}.${i === 0 && footnote ? `\\footnote{${identity}}` : ''}`).join('\n\\newpage\n') +
        (appendix ? '\n\\newpage\n\\thispagestyle{empty}\nAppendix note.' : '') + '\n\\end{document}\n';
      const { compile, exactInputs } = build(dir, { 'Lantern.cls': templates[date] + (changed ? '% Local modification\n' : ''), 'paper.tex': input });
      if (compile.status !== 0) throw new Error(`Fixture ${name} did not compile successfully: ${compile.stderr.trim().slice(-1000)} ${compile.stdout.trim().slice(-1000)}`);
      const path = join(dir, 'paper.pdf');
      const candidateSha256 = sha(readFileSync(path));
      const info = output(pdfinfo, ['paper.pdf'], dir);
      const pages = output(pdftotext, ['-enc', 'UTF-8', 'paper.pdf', '-'], dir).split('\f');
      const last = pages.pop();
      if (last !== '' || Number(/^Pages:\s+(\d+)\s*$/m.exec(info)?.[1]) !== pages.length) throw new Error('Page extraction did not reconcile');
      const fontLines = output(pdffonts, ['paper.pdf'], dir).trimEnd().split(/\r?\n/);
      const fonts = fontLines.slice(2).map(line => {
        const match = /^(\S+).*\s(yes|no)\s+(?:yes|no)\s+(?:yes|no)\s+\d+\s+\d+\s*$/.exec(line);
        if (!match) throw new Error('Unrecognized pdffonts row');
        return { name: match[1], embedded: match[2] === 'yes' };
      });
      if (!/^name\s+type\s+/i.test(fontLines[0]) || !fonts.length || sha(readFileSync(path)) !== candidateSha256) throw new Error('Font observation or PDF identity not retained');
      const profile = select(ruleKind, stage, date);
      const supplementPresent = existsSync(join(dir, 'supplement.txt'));
      const result = assess(profile, { candidateSha256, templateSha256: exactInputs['Lantern.cls'],
        kind, pages, author: /^Author:[ \t]*(.*)$/m.exec(info)?.[1] ?? '', fonts, supplementPresent });
      return { ...result, kind, profile, compileExit: compile.status, exactInputs, fonts };
    }
    const failed = build(join(root, 'failed'), brokenInputs, false);
    const source = preflightSource(brokenInputs);
    const compilerLines = failed.compile.stdout.split(/\r?\n/);
    const compilerFindings = {
      asset: compilerLines.find(line => /File [`']plot\.tex['`] not found/.test(line)) ?? null,
      citation: compilerLines.find(line => /Citation .*ghost-key.*undefined/.test(line)) ?? null,
      reference: compilerLines.find(line => /Reference .*ghost-label.*undefined/.test(line)) ?? null,
    };
    if (!failed.compile.status || !compilerFindings.asset) throw new Error('Missing-plot failure was not observed in the compiler run');
    return { native: 'observed', version, failed: { ...source, status: 'failed', compile: 'observed', compileExit: failed.compile.status,
      inputs: { ...failed.exactInputs, 'plot.tex': null }, compilerFindings, compilerTranscriptSha256: sha(failed.compile.stdout) },
      camera: candidate('camera', 'paper', 'camera-ready', { metadata: true }),
      footnote: candidate('footnote', 'paper', 'review', { footnote: true }),
      posterWrongPolicy: candidate('poster', 'poster', 'review', { ruleKind: 'paper' }),
      appendix: candidate('appendix', 'paper', 'review', { appendix: true, metadata: true }),
      consolidated: candidate('consolidated', 'paper', 'review', { bodyPages: 2, metadata: true }),
      checksum: candidate('checksum', 'paper', 'review', { bodyPages: 2, changed: true }) };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  console.log(JSON.stringify({ source: preflightSource(brokenInputs), native: replayNative() }, null, 2));
}
