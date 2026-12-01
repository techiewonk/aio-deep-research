import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const lf = lines => `${lines.join('\n')}\n`;
const checker = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-manuscript-build.mjs', import.meta.url));
const ids = Array.from({ length: 44 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`);
const specimen = lf([
  '# Bench note / Записка', '',
  'Sample A / Проба А: 12.5 mm [@bench].', '',
  '$x^2 = 4$', '',
  '![Calibration marker / Метка](marker.png)', '',
  '## Table 1: repeated measurements', '',
  '| Trial | Reading (mm) |', '|:------|-------------:|',
  ...ids.map((id, i) => `| ${id} | ${i + 10}.5 |`), '',
  '# References', '', '::: {#refs}', ':::',
]);
const files = {
  'report.md': ['section', specimen],
  'bench.bib': ['bibliography', '@misc{bench, author={Example, N.}, title={Synthetic Bench Note}, year={2020}}\n'],
  'marker.png': ['asset', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAAAAAA6mKC9AAAAQ0lEQVR4nHWP2w0AIAgDbw32X65j+ES0ifzQHFCA0BOBHhJCN+kSXWQIVGQmSi7MKe42cjyNfsBH3NTX+mF+uj/n7zeIc84hyQ5bHwAAAABJRU5ErkJggg==', 'base64')],
  'proof.tex': ['template', lf([
    '\\documentclass[11pt]{article}', '\\usepackage[paperwidth=148mm,paperheight=180mm,margin=16mm]{geometry}',
    '\\usepackage{fontspec,longtable,booktabs,array,amsmath,graphicx,hyperref}', '\\setmainfont{Arial}',
    '\\setkeys{Gin}{width=8mm}',
    '\\setlength{\\emergencystretch}{2em}', '\\providecommand{\\tightlist}{}',
    '\\newenvironment{CSLReferences}[2]{\\par\\begingroup}{\\par\\endgroup}',
    '\\begin{document}', '$body$', '\\end{document}',
  ])],
};
const pins = {
  'report.md': '7b4ec3806316742f250e62a72e63dff4e07f2ad424ed4128fef6d088519c2dec',
  'bench.bib': '632761070cfb85cb604d3b562507b380984f27b7a40eef9820fbf733141953f5',
  'marker.png': '8a874d6ac663a0658ca714c78f9715e75eb693156c79dabaa78b008db054349c',
  'proof.tex': 'ec54b24e70b60a8d80d336087e34e3458db97d8a3beddbe63ede87e29d81e0de',
  // Approved for this exercise only: the exact reference DOCX emitted by Pandoc 2.12 on the selected installation.
  'reference.docx': 'd8df5f4d3c4ecc5ee7dc80098ded59fa72270c0ee96392cbc86c0a8a53bdb3d1',
};

test('pin editable bilingual source, reference data, asset and proof template before building', () => {
  const { 'reference.docx': _native, ...expected } = pins;
  assert.deepEqual(Object.fromEntries(Object.entries(files).map(([name, [, bytes]]) => [name, sha(bytes)])), expected);
});

const toolIds = ['PANDOC', 'XELATEX', 'PDFTOTEXT', 'PDFTOPPM', 'PDFFONTS', 'TAR'];
const envName = id => `AIO_BILINGUAL_${id}`;
const selected = Object.fromEntries(toolIds.map(id => [id, process.env[envName(id)]]));
const scratch = process.env.AIO_BILINGUAL_SCRATCH;
const missing = [...toolIds.filter(id => !selected[id]).map(envName), ...(!scratch ? ['AIO_BILINGUAL_SCRATCH'] : [])];
const local = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');

function run(exe, args, cwd) {
  const env = { LC_ALL: 'C', LANG: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd, SOURCE_DATE_EPOCH: '1700000000' };
  for (const key of ['SystemRoot', 'WINDIR', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOME']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.PATH = [dirname(exe), ...(env.SystemRoot ? [join(env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'])].join(delimiter);
  const result = spawnSync(exe, args, { cwd, env, shell: false, windowsHide: true, timeout: 15_000, maxBuffer: 512 * 1024 });
  assert.ifError(result.error);
  return result;
}

function ok(exe, args, cwd) {
  const r = run(exe, args, cwd);
  assert.equal(r.status, 0, `${exe} failed: ${r.stderr}\n${r.stdout.toString('utf8').slice(-3000)}`);
  return r.stdout;
}

function readBounded(path) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 1024 * 1024, path);
  return readFileSync(path);
}

// Pandoc 2.12 stamps the built-in ZIP with the current time. Freeze only DOS timestamps
// before pinning; any change to the compressed parts or remaining archive bytes still fails.
function normalizeReference(bytes) {
  assert.ok(bytes.length > 22 && bytes.length < 64 * 1024);
  const eocd = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(eocd), 0x06054b50);
  const count = bytes.readUInt16LE(eocd + 10);
  assert.ok(count > 0 && count < 40);
  const stamp = (offset, signature) => {
    assert.equal(bytes.readUInt32LE(offset), signature);
    bytes.writeUInt16LE(0, offset + (signature === 0x04034b50 ? 10 : 12));
    bytes.writeUInt16LE(0x21, offset + (signature === 0x04034b50 ? 12 : 14));
  };
  let entry = bytes.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    stamp(entry, 0x02014b50);
    stamp(bytes.readUInt32LE(entry + 42), 0x04034b50);
    entry += 46 + bytes.readUInt16LE(entry + 28) + bytes.readUInt16LE(entry + 30) + bytes.readUInt16LE(entry + 32);
  }
  assert.equal(entry, eocd);
  return bytes;
}

function docxText(xml) {
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map(m => m[1]).join('');
}

function inspectDocx(xml) {
  assert.match(xml, /<w:document\b/);
  const paragraphs = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)].map(m => docxText(m[0]));
  const body = paragraphs.find(line => line.startsWith('Sample A'));
  assert.ok(paragraphs.includes('Bench note / Записка'));
  assert.ok(paragraphs.includes('Calibration marker / Метка'));
  assert.ok(body?.endsWith(': 12.5 mm (Example 2020).'));
  assert.ok(paragraphs.some(line => line.includes('Synthetic Bench Note')));
  assert.match(xml, /<m:sSup>\s*<m:e>[\s\S]*?<m:t>x<\/m:t>[\s\S]*?<m:sup>[\s\S]*?<m:t>2<\/m:t>[\s\S]*?<\/m:sSup>[\s\S]*?<m:t>=<\/m:t>[\s\S]*?<m:t>4<\/m:t>/);
  const tables = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)];
  assert.equal(tables.length, 1);
  const rows = [...tables[0][0].matchAll(/<w:tr>[\s\S]*?<\/w:tr>/g)].map(row =>
    [...row[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>/g)].map(cell => docxText(cell[0])));
  assert.deepEqual(rows.shift(), ['Trial', 'Reading (mm)']);
  return { body, rows };
}

function inspectPdf(text) {
  const pages = text.split('\f').filter(page => page.trim());
  assert.equal(pages.length, 3);
  assert.match(pages[0], /Bench note \/ Записка/);
  assert.match(pages[0], /Calibration marker \/ Метка/);
  assert.match(pages[0], /12\.5 mm \(Example 2020\)/);
  assert.match(pages[0], /x\s*2\s*=\s*4/);
  assert.match(pages[2], /Synthetic Bench Note/);
  const rowsByPage = pages.map(page => [...page.matchAll(/^\s*(R\d\d)\s+(\d+\.5)\s*$/gm)].map(m => m.slice(1)));
  assert.ok(rowsByPage[0].length > 0 && rowsByPage[1].length > 0);
  for (const [i, rows] of rowsByPage.entries()) if (rows.length) assert.match(pages[i], /Trial\s+Reading \(mm\)/);
  return { pages, rowsByPage };
}

const versionToken = line => line.replace(/[^a-zA-Z0-9.]+/g, '-').replace(/-$/, '').toLowerCase();
const json = (kind, fields) => `${JSON.stringify({ schemaVersion: 1, kind, ...fields }, null, 2)}\n`;

// Replay only exact input/output bindings and native observations; a receipt does not inspect a proof.
function preflight(root, input, pdf, version, pdfBytes, pages) {
  const manifest = json('manuscript-build-inputs', { files: [...Object.entries(files), ['reference.docx', ['template']]]
    .map(([name, [role]]) => ({ role, name, sha256: pins[name] })) });
  const engine = versionToken(version);
  const bibliography = 'pandoc-2.12-citeproc-0.3.0.8';
  const requirements = json('manuscript-build-requirements', { venueId: 'synthetic-bench-note', engine, bibliography, maxPages: 4 });
  const outputSha256 = sha(pdfBytes);
  const log = lf(['recorded-manuscript-log v1', `manifest-sha256 ${sha(manifest)}`, `engine ${engine}`,
    `bibliography ${bibliography}`, 'exit 0', `output ${outputSha256} ${pages}`]);
  const review = json('manuscript-build-review', { manifestSha256: sha(manifest), requirementsSha256: sha(requirements),
    logSha256: sha(log), outputSha256, warningDecisions: [] });
  const paths = ['manifest.json', 'rules.json', 'build.txt', 'review.json'].map(name => join(root, name));
  [manifest, requirements, log, review].forEach((bytes, i) => writeFileSync(paths[i], bytes));
  const retainedReview = sha(review);
  return expected => {
    const [m, req, l, rev] = paths;
    const r = run(process.execPath, [checker, input, m, req, l, pdf, rev, retainedReview], root);
    assert.equal(r.status, expected, r.stderr.toString());
    return JSON.parse(r.stdout);
  };
}

test('local fixed DOCX/PDF: exact source, parity, missing asset and planted output losses', {
  skip: missing.length ? `Native proof not run; select trusted local paths: ${missing.join(', ')}` : false,
}, t => {
  assert.ok(local(scratch));
  const tools = Object.fromEntries(Object.entries(selected).map(([id, path]) => {
    assert.ok(local(path), `${envName(id)} must name a trusted absolute local executable`);
    const resolved = realpathSync(path);
    assert.ok(local(resolved) && lstatSync(resolved).isFile());
    return [id, resolved];
  }));
  const root = mkdtempSync(join(scratch, 'bilingual-proof-'));
  t.after(() => {
    if (process.env.AIO_BILINGUAL_KEEP === '1') t.diagnostic(`Synthetic visual evidence retained locally: ${root}`);
    else rmSync(root, { recursive: true, force: true });
  });
  const data = join(root, 'empty-data');
  mkdirSync(data);
  const pandoc = (...args) => ok(tools.PANDOC, ['--data-dir', data, ...args], root);
  const oneLine = bytes => bytes.toString('utf8').split(/\r?\n/, 1)[0];
  const versions = Object.fromEntries(toolIds.map(id => {
    const r = run(tools[id], [id.startsWith('PDF') ? '-v' : '--version'], root);
    assert.equal(r.status, 0);
    return [id, oneLine(r.stdout.length ? r.stdout : r.stderr)];
  }));
  assert.match(versions.PANDOC, /^pandoc(?:\.exe)? 2\.12$/);
  assert.match(versions.XELATEX, /^MiKTeX-XeTeX /);
  const reference = normalizeReference(pandoc('--print-default-data-file=reference.docx'));
  assert.equal(sha(reference), pins['reference.docx']);
  const inputs = join(root, 'inputs');
  mkdirSync(inputs);
  for (const [name, [, bytes]] of Object.entries(files)) {
    assert.equal(sha(bytes), pins[name], name);
    writeFileSync(join(inputs, name), bytes);
  }
  writeFileSync(join(inputs, 'reference.docx'), reference);
  // Native tools see only the fixed synthetic bytes. The seed is introduced into a throwaway writer input,
  // never into the pinned editable report. R30 is on the continuation page in this paper geometry.
  const expectedRows = ids.map((id, i) => [id, `${i + 10}.5`]);
  const seeded = specimen.replace('Проба А', 'Pr#ba ?').replace(/^\| R30 .*\n/m, '');
  assert.equal(sha(seeded), '1a7cefb209e4f9422d6a659f7a025ef4c8675c9808c69eb9c407280fcc9fd5f7');
  const texArgs = ['--disable-installer', '--disable-write18', '-interaction=nonstopmode', '-halt-on-error'];
  const reviews = {};
  for (const [label, bytes] of [['clean', specimen], ['seeded', seeded]]) {
    const input = join(inputs, label === 'clean' ? 'report.md' : 'seed.md');
    if (label === 'seeded') writeFileSync(input, bytes);
    const docx = join(root, `${label}.docx`), pdf = join(root, `${label}.pdf`);
    const common = ['-f', 'markdown', '--citeproc', '--bibliography', join(inputs, 'bench.bib'), '--resource-path', inputs, input];
    pandoc(...common, '--reference-doc', join(inputs, 'reference.docx'), '-o', docx);
    pandoc(...common, '--template', join(inputs, 'proof.tex'), '-s', '-o', join(root, `${label}.tex`));
    // Pandoc gives XeLaTeX a relative image filename; stage the pinned image beside the generated TeX.
    writeFileSync(join(root, 'marker.png'), readBounded(join(inputs, 'marker.png')));
    for (let pass = 0; pass < 2; pass++) ok(tools.XELATEX, [...texArgs, `${label}.tex`], root);
    const log = readBounded(join(root, `${label}.log`)).toString();
    assert.doesNotMatch(log, /(?:Warning:|Missing character:|^! )/m);
    const archive = entry => ok(tools.TAR, ['-xOf', docx, entry], root);
    const xml = archive('word/document.xml').toString('utf8');
    const rels = archive('word/_rels/document.xml.rels').toString('utf8');
    const id = /<a:blip r:embed="(rId\d+)"/.exec(xml)?.[1];
    assert.ok(id, 'word/document.xml: missing drawing embed');
    const image = new RegExp(`Id="${id}" Target="(media/[A-Za-z0-9.]+\\.png)"`).exec(rels);
    assert.ok(image, 'word/_rels/document.xml.rels: missing embedded marker');
    const extracted = archive(`word/${image[1]}`);
    assert.equal(sha(extracted), pins['marker.png']);
    const theme = archive('word/theme/theme1.xml').toString('utf8');
    assert.match(theme, /<a:majorFont><a:latin typeface="Calibri"/);
    assert.match(theme, /<a:minorFont><a:latin typeface="Cambria"/);
    assert.match(xml, /<w:drawing>/);
    const d = inspectDocx(xml);
    const p = inspectPdf(ok(tools.PDFTOTEXT, ['-layout', '-enc', 'UTF-8', pdf, '-'], root).toString('utf8'));
    const pdfBytes = readBounded(pdf), docxBytes = readBounded(docx);
    assert.equal(pdfBytes.subarray(0, 5).toString(), '%PDF-');
    assert.equal(docxBytes.subarray(0, 2).toString(), 'PK');
    const fonts = ok(tools.PDFFONTS, [pdf], root).toString('utf8').trim().split(/\r?\n/).slice(2).map(line => line.trim().split(/\s+/, 1)[0]);
    assert.ok(fonts.some(font => font.includes('Arial')));
    ok(tools.PDFTOPPM, ['-f', '1', '-l', '2', '-r', '100', '-png', pdf, join(root, label)], root);
    const raster = [1, 2].map(i => {
      const png = readBounded(join(root, `${label}-${i}.png`));
      assert.equal(png.subarray(1, 4).toString(), 'PNG');
      return sha(png);
    });
    reviews[label] = { d, p, docx: sha(docxBytes), pdf: sha(pdfBytes), pdfBytes, fonts, raster, extracted, writerInput: sha(bytes) };
  }
  const { clean, seeded: bad } = reviews;
  assert.equal(clean.d.body, 'Sample A / Проба А: 12.5 mm (Example 2020).');
  assert.match(clean.p.pages[0], /Sample A \/ Проба А: 12\.5 mm \(Example 2020\)/);
  assert.deepEqual(clean.d.rows, expectedRows);
  assert.deepEqual(clean.p.rowsByPage.flat(), expectedRows);
  assert.ok(clean.p.rowsByPage[1].some(([id]) => id === 'R30'), 'clean PDF page 2, Table 1, row R30');
  assert.equal(bad.d.body, 'Sample A / Pr#ba ?: 12.5 mm (Example 2020).');
  assert.match(bad.p.pages[0], /Sample A \/ Pr#ba \?: 12\.5 mm \(Example 2020\)/);
  const remaining = expectedRows.filter(([id]) => id !== 'R30');
  assert.deepEqual(bad.d.rows, remaining);
  assert.deepEqual(bad.p.rowsByPage.flat(), remaining);
  assert.ok(bad.p.rowsByPage[1].some(([id], i, rows) => id === 'R29' && rows[i + 1]?.[0] === 'R31'),
    'seeded PDF page 2, Table 1 jumps from R29 to R31');
  assert.notEqual(clean.docx, bad.docx);
  assert.notEqual(clean.pdf, bad.pdf);
  clean.raster.forEach((pin, i) => assert.notEqual(pin, bad.raster[i], `page ${i + 1} raster must differ (not a visual verdict)`));
  const pdf = join(root, 'clean.pdf');
  writeFileSync(join(inputs, 'marker.png'), clean.extracted);
  const replay = preflight(root, inputs, pdf, versions.XELATEX, clean.pdfBytes, clean.p.pages.length);
  assert.equal(replay(0).status, 'recorded-build-checks-current');
  rmSync(join(inputs, 'marker.png'));
  assert.deepEqual(replay(1).blockers, [{ code: 'missing-input', name: 'marker.png' }, { code: 'stale-output' }]);
  const missingAsset = join(root, 'missing-asset');
  mkdirSync(missingAsset);
  writeFileSync(join(missingAsset, 'clean.tex'), readBounded(join(root, 'clean.tex')));
  const broken = run(tools.XELATEX, [...texArgs, 'clean.tex'], missingAsset);
  assert.notEqual(broken.status, 0);
  assert.match(broken.stdout.toString('utf8'), /File [`']marker\.png' not found/);
  writeFileSync(join(inputs, 'marker.png'), clean.extracted);
  writeFileSync(pdf, bad.pdfBytes);
  assert.deepEqual(replay(1).blockers, [{ code: 'stale-output' }]);
  writeFileSync(pdf, clean.pdfBytes);
  assert.equal(replay(0).status, 'recorded-build-checks-current');
  t.diagnostic(JSON.stringify({ versions, inputPins: pins, docxTheme: { major: 'Calibri', minor: 'Cambria' },
    reviews: Object.fromEntries(Object.entries(reviews).map(([label, { docx, pdf, fonts, raster, writerInput }]) =>
      [label, { docx, pdf, fonts, raster, writerInput }])) }));
});
