import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const {
  AIO_GY_DOCX_REFERENCE: enabled,
  AIO_GY_DOCX_PANDOC: pandoc,
  AIO_GY_DOCX_PDFTOTEXT: pdftotext,
  AIO_GY_DOCX_PDFLATEX: pdflatex,
  AIO_GY_DOCX_SCRATCH: scratch,
} = process.env;

// Run from the checkout root: node --test test/research-submission-packaging/native-gy-docx-reference.test.mjs
// Opt in with AIO_GY_DOCX_REFERENCE=1, absolute paths to trusted installed tools,
// and an existing absolute disposable scratch directory. TeX must already have
// the pdflatex format, standard article class and fonts installed and usable offline.
// Adapted from the isolated Antigravity reference-fixture.mjs and
// reference-fixture.test.mjs: mutate only a DOCX input derivative, not the source.
const title = 'Fictional Isolated Dossier';
const marker = '[^fictional-ref-alpha]';
const note = 'Fictional reference definition alpha.';
const definition = `${marker}: ${note}\n`;
const body = 'Primary fictional statement citing';
const tail = 'in body text.';
const closing = 'Closing fictional sentence.';
const source = Buffer.from(`# ${title}\n\n${body}${marker} ${tail}\n\n${closing}\n\n${definition}`);

function selected(path, name) {
  assert.ok(path && isAbsolute(path), `set an absolute path to installed ${name}`);
  assert.ok([name, `${name}.exe`].includes(basename(path).toLowerCase()), `expected ${name} executable`);
}

function run(executable, args, cwd) {
  // No PATH discovery, inherited tool overrides, or forwarding provider credentials.
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(SystemRoot|WINDIR|ProgramData|ProgramFiles|ProgramFiles\(x86\)|LOCALAPPDATA|APPDATA|USERPROFILE|HOME)$/i.test(name)));
  const result = spawnSync(executable, args, {
    cwd, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000, maxBuffer: 1024 * 1024,
    env: {
      ...env, TEMP: cwd, TMP: cwd, TMPDIR: cwd, SOURCE_DATE_EPOCH: '946684800',
      MKTEXFMT: '0', MKTEXMF: '0', MKTEXPK: '0', MKTEXTEX: '0', MKTEXTFM: '0',
    },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${basename(executable)} ${args.join(' ')}\n${result.stderr}\n${result.stdout}`);
  return result.stdout.toString('utf8');
}

function nodes(node, tag) {
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, tag));
  if (!node || typeof node !== 'object') return [];
  return [...(node.t === tag ? [node] : []), ...nodes(node.c, tag)];
}

function inlineText(node) {
  if (Array.isArray(node)) return node.map(inlineText).join('');
  if (!node || typeof node !== 'object' || node.t === 'Note') return '';
  if (node.t === 'Str') return node.c;
  if (['Space', 'SoftBreak', 'LineBreak'].includes(node.t)) return ' ';
  return inlineText(node.c);
}

function receipt(file, bytes, verdict, observation) {
  return { file, verdict, observation, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

const skip = enabled === '1' ? false : 'set AIO_GY_DOCX_REFERENCE=1 with absolute installed tool and scratch paths';
test('real HTML/PDF reference checks pass without closing the real DOCX reference gap', { skip }, t => {
  selected(pandoc, 'pandoc');
  selected(pdftotext, 'pdftotext');
  selected(pdflatex, 'pdflatex');
  assert.ok(scratch && isAbsolute(scratch), 'set AIO_GY_DOCX_SCRATCH to an existing absolute disposable directory');
  const cwd = mkdtempSync(join(scratch, 'native-gy-docx-'));
  const read = name => readFileSync(join(cwd, name));
  const write = (name, data) => writeFileSync(join(cwd, name), data, { flag: 'wx' });
  const convert = args => run(pandoc, ['--data-dir=.', ...args], cwd);
  try {
    const clean = source.toString('utf8');
    assert.equal(clean.split(definition).length, 2, 'remove exactly one definition');
    const seeded = clean.replace(definition, '');
    assert.equal(seeded + definition, clean, 'seed changes only the terminal definition');
    assert.ok(seeded.includes(marker));
    write('source.md', source);
    write('docx-seeded.md', seeded);

    convert(['--from=markdown', '--to=html5', '--standalone', '--wrap=none', '--output=clean.html', 'source.md']);
    const htmlBytes = read('clean.html');
    const html = htmlBytes.toString('utf8');
    assert.match(html, /<!DOCTYPE html>/i);
    assert.ok(html.includes(body) && html.includes(closing));
    assert.match(html, /<a\b[^>]*\bhref="#fn1"[^>]*>\s*<sup>1<\/sup>\s*<\/a>/);
    const footnote = html.match(/<li\b[^>]*\bid="fn1"[^>]*>([\s\S]*?)<\/li>/)?.[1];
    assert.ok(footnote?.includes(note), 'HTML reference links to the intended definition');
    assert.ok(!html.includes(marker));
    const htmlResult = receipt('clean.html', htmlBytes, 'pass', 'Reference anchor resolves to the expected footnote');
    t.diagnostic(JSON.stringify({ html: htmlResult }));

    // Wrap Pandoc's simple fragment in a fixed, package-free document. Invoke
    // pdflatex directly so its installer/shell controls are not delegated to Pandoc.
    const latex = convert(['--from=markdown', '--to=latex', '--wrap=none', 'source.md']);
    write('clean.tex', `\\documentclass{article}\n\\begin{document}\n${latex}\n\\end{document}\n`);
    const version = run(pdflatex, ['--version'], cwd);
    const texOptions = /MiKTeX/i.test(version)
      ? ['--disable-installer', '--disable-write18']
      : /TeX Live/i.test(version)
        ? ['-no-shell-escape', '-no-mktex=tex', '-no-mktex=tfm', '-no-mktex=pk']
        : assert.fail('pdflatex must identify as TeX Live or MiKTeX for offline typesetting controls');
    run(pdflatex, [...texOptions, '-interaction=nonstopmode', '-halt-on-error', 'clean.tex'], cwd);
    const pdfBytes = read('clean.pdf');
    assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');
    const pdfText = run(pdftotext, ['-enc', 'UTF-8', 'clean.pdf', '-'], cwd).replace(/\s+/g, ' ');
    assert.ok(pdfText.includes(title) && pdfText.includes(closing));
    assert.match(pdfText, /Primary fictional statement citing\s*1\s*in body text\./);
    assert.match(pdfText.slice(pdfText.indexOf(closing) + closing.length), /\b1\s*Fictional reference definition alpha\./);
    assert.equal(pdfText.split(note).length, 2);
    assert.ok(!pdfText.includes(marker));
    const pdfResult = receipt('clean.pdf', pdfBytes, 'pass', 'Extracted PDF includes the numbered reference and its definition');
    t.diagnostic(JSON.stringify({ pdf: pdfResult }));

    convert(['--from=markdown', '--to=docx', '--output=control.docx', 'source.md']);
    convert(['--from=markdown', '--to=docx', '--output=seeded.docx', 'docx-seeded.md']);
    const inspectDocx = name => {
      const bytes = read(name);
      assert.equal(bytes.readUInt32LE(0), 0x04034b50, 'DOCX must be a ZIP package');
      const { blocks } = JSON.parse(convert(['--from=docx', '--to=json', name]));
      assert.ok(Array.isArray(blocks));
      const paragraphs = blocks.filter(block => ['Para', 'Plain'].includes(block.t)).map(inlineText);
      assert.deepEqual(nodes(blocks, 'Header').map(h => inlineText(h.c[2])), [title]);
      return { bytes, paragraphs, notes: nodes(blocks, 'Note').map(n => inlineText(n.c)) };
    };
    const control = inspectDocx('control.docx');
    assert.deepEqual(control.notes, [note], 'clean DOCX proves the reader sees a real footnote');
    assert.deepEqual(control.paragraphs, [`${body} ${tail}`, closing]);
    t.diagnostic(JSON.stringify({ docxControl: receipt('control.docx', control.bytes, 'pass', 'Clean DOCX has the expected footnote') }));

    const docx = inspectDocx('seeded.docx');
    assert.deepEqual(docx.paragraphs, [`${body}${marker} ${tail}`, closing]);
    assert.deepEqual(docx.notes, []);
    const verdicts = { html: htmlResult.verdict, pdf: pdfResult.verdict,
      docx: docx.paragraphs.some(line => line.includes(marker)) && !docx.notes.includes(note) ? 'open' : 'unexpected' };
    assert.deepEqual(verdicts, { html: 'pass', pdf: 'pass', docx: 'open' });
    t.diagnostic(JSON.stringify({ verdicts, docx: receipt('seeded.docx', docx.bytes, verdicts.docx,
      'Literal reference marker remains, but its footnote is absent from the generated DOCX') }));
    assert.deepEqual(read('source.md'), source, 'source is unchanged after all renders');
    assert.equal(read('docx-seeded.md').toString('utf8'), seeded);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
