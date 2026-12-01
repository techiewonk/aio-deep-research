import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import { test } from 'node:test';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const serialize = value => `${JSON.stringify(value)}\n`;
const asset = new URL('../../../skills/research-viva-preparation/assets/sourced-slide-footer-proof.md', import.meta.url);
const registerBytes = /^```json\n([\s\S]+?)\n```$/m.exec(readFileSync(asset, 'utf8').replace(/\r\n/g, '\n'))[1];
const { current, superseded } = JSON.parse(registerBytes);
const ids = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06'];
const locator = ({ id, revision, locator }) => `${id} / ${revision} / ${locator}`;
const figures = Object.freeze({ R1: '0 0 1 rg 45 110 30 15 re f\n', R2: '0 0 1 rg 285 110 30 15 re f\n' });
const fixtures = {
  held: { figureRev: 'R1', footerX: 257, notes: current.map(row => row.id === 'S05' ? superseded : row) },
  control: { figureRev: 'R2', footerX: 24, notes: current },
};
// Exact LF-normalized register, operands, packets and emitted PDFs.
const pins = {
  register: '05747c69b215451eefd9bac73a38a401954b78a0a324443dbab3fae927cb977b',
  current: [
    '4c9cbd3ab290d02a21835f9efdb547b68295ae92e7fbb6260a884f264c2c34e7',
    '339593d62d157dd60a6ab98ee1a6db2cc673b94f66e4dbcec09a75b49a929aa4',
    '9f016eab5f9c1f7dcc08217545628ee7bd417cc5002b199da864c355917be6cf',
    'f2a0d3c26e1454bcc9d026a29504105fd1ac628076e7f2d31e18827af9c4de18',
    '575144430fc5c6b34a8b2d55f192d9cd628b30d14fff955a308a6c22a13178d6',
    '49495ec83b00989062cef109ae1a51bbea5e5a58699cd7db4a39f33233240cf2',
  ],
  superseded: 'ba892f3ac4d76e37cdba1a00805bff565d46733d0cc47652f2dd4a701313494c',
  figures: {
    R1: 'eacdce698260e4bd503477cfd390340cfc8f75efe6d7ab1b61313d8e539e835b',
    R2: 'ee79469182447d34cacbf0f7636ea9bbb6b6825015ad14ae8450195981481984',
  },
  held: {
    pdf: '2954a133b7eabf28eda8d45ebf6a145ca5f4cc41908602557a7055dfb7073f36',
    notes: '430e8eafa970b834c67a41d57ae35c18133086542d075a0964addf4fb0c2002c',
  },
  control: {
    pdf: 'aea26365c4fb0f28079cb8f463a0a266b0cef3978ec12d1e072df28d9787c17b',
    notes: 'a2fa090b22ab44ba472399d7907f4ff4ad8b2ad66938c4002e41b5a56d14c06e',
  },
};

const width = 360, height = 202;
const footer = 'SOURCE REGISTER / ROW 04 / R2';
function pdfText(text, x, y, color = '0 0 0', size = 12) {
  // Only plain, bounded first-party fixture text is allowed in literal PDF strings.
  assert.match(text, /^[A-Za-z0-9 .:/-]{1,64}$/);
  return `BT ${color} rg /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm (${text}) Tj ET\n`;
}

// Small fixed PDF writer: ASCII only, six pages, a standard font, no external references,
// scripts, attachments, or actions. The renderer independently reads these bytes.
function makePdf({ figureRev, footerX }) {
  assert.deepEqual(current.map(row => row.id), ids);
  assert.ok(Object.hasOwn(figures, figureRev) && [24, 257].includes(footerX));
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count 6 /Kids [${ids.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
  ];
  for (const [index, row] of current.entries()) {
    let content = pdfText(`SLIDE ${row.id}`, 24, 174) + pdfText(locator(row), 24, 149) + pdfText(row.text, 24, 83);
    if (row.id === 'S03') content += figures[figureRev] + pdfText(`FIG-A3 ${figureRev}`, 24, 61);
    if (row.id === 'S04') content += pdfText(footer, footerX, 18, '1 0 0', 10);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`);
  }
  let data = '%PDF-1.4\n';
  const xref = ['0000000000 65535 f \n'];
  for (const [i, body] of objects.entries()) {
    xref.push(`${String(Buffer.byteLength(data)).padStart(10, '0')} 00000 n \n`);
    data += `${i + 1} 0 obj\n${body}\nendobj\n`;
  }
  return Buffer.from(`${data}xref\n0 ${xref.length}\n${xref.join('')}trailer\n<< /Size ${xref.length} /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(data)}\n%%EOF\n`);
}

function notesBytes(rows) {
  return serialize(rows.map(row => ({ source: locator(row), sourceSha256: sha(serialize(row)), cue: row.text })));
}
const packet = Object.fromEntries(Object.entries(fixtures).map(([key, fixture]) => [key, {
  pdf: makePdf(fixture), notes: notesBytes(fixture.notes),
}]));

function placedFigureSha(pdf) {
  // Read the single literal placement operation from the exact pinned PDF; not a general PDF parser.
  const matches = [...pdf.toString('ascii').matchAll(/^0 0 1 rg \d+ 110 30 15 re f\n/gm)];
  assert.equal(matches.length, 1, 'Expected exactly one fixture figure placement');
  return sha(matches[0][0]);
}

function currentNoteFindings(notes) {
  const actual = JSON.parse(notes);
  assert.deepEqual(actual.map(row => row.source.split(' / ')[0]), ids);
  return current.flatMap((row, i) => {
    const note = actual[i];
    const known = [row, superseded].find(source => locator(source) === note.source);
    assert.ok(known && known.id === row.id, 'Expected exact known note source');
    assert.equal(note.sourceSha256, sha(serialize(known)));
    assert.equal(note.cue, known.text);
    return known !== row ? [{ slide: row.id, code: 'stale-notes', actual: locator(known), expected: locator(row) }] : [];
  });
}

function gate(bytes, exact, observations) {
  if (sha(bytes.pdf) !== exact.pdf || sha(bytes.notes) !== exact.notes) return { state: 'held', causes: ['packet-pin-mismatch'] };
  const causes = currentNoteFindings(bytes.notes).map(row => row.code);
  if (placedFigureSha(bytes.pdf) !== pins.figures.R2) causes.push('wrong-figure-revision');
  if (!observations || observations.pdfSha256 !== exact.pdf) causes.push('unverified-render');
  else if (observations.clippedFooter) causes.push('clipped-footer');
  return { state: causes.length ? 'held' : 'clear-in-fixture', causes };
}

test('exact register, figure, deck and notes byte pins; six current rows with one retained superseded row', () => {
  const observed = {
    register: sha(registerBytes), current: current.map(row => sha(serialize(row))), superseded: sha(serialize(superseded)),
    figures: Object.fromEntries(Object.entries(figures).map(([rev, art]) => [rev, sha(art)])),
    ...Object.fromEntries(Object.entries(packet).map(([id, { pdf, notes }]) => [id, { pdf: sha(pdf), notes: sha(notes) }])),
  };
  assert.deepEqual(observed, pins);
  assert.equal(new Set(observed.current).size, 6);
  assert.ok(!observed.current.includes(observed.superseded));
});

test('consolidated source census: current slide rows do not clear the separately pinned stale notes', () => {
  assert.deepEqual(current.map(locator), ['S01 / R2 / Scope A1', 'S02 / R2 / Method A2', 'S03 / R2 / Figure A3',
    'S04 / R2 / Checks A4', 'S05 / R2 / Limits A5', 'S06 / R2 / Next A6']);
  assert.deepEqual(currentNoteFindings(packet.held.notes), [
    { slide: 'S05', code: 'stale-notes', actual: 'S05 / R1 / Limits A5', expected: 'S05 / R2 / Limits A5' },
  ]);
  assert.deepEqual(currentNoteFindings(packet.control.notes), []);
  assert.deepEqual(gate(packet.control, pins.control), { state: 'held', causes: ['unverified-render'] });
  assert.deepEqual(gate({ ...packet.held, notes: packet.control.notes }, pins.held), { state: 'held', causes: ['packet-pin-mismatch'] });
});

const vars = ['AIO_SOURCED_SLIDE_PDFTOTEXT', 'AIO_SOURCED_SLIDE_PDFTOPPM', 'AIO_SOURCED_SLIDE_SCRATCH'];
const missing = vars.filter(name => !process.env[name]);
const localAbsolute = path => process.platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : isAbsolute(path) && !path.startsWith('//');
function localPath(path, tool) {
  assert.ok(localAbsolute(path), 'Select an absolute local path');
  const resolved = realpathSync(path);
  assert.ok(localAbsolute(resolved), 'Select an absolute local path after resolution');
  const stat = lstatSync(resolved);
  if (tool) assert.ok(stat.isFile() && (process.platform !== 'win32' || /\.exe$/i.test(resolved)));
  else assert.ok(stat.isDirectory());
  return resolved;
}
function run(exe, args, cwd) {
  const env = { LANG: 'C', LC_ALL: 'C', TMP: cwd, TEMP: cwd, TMPDIR: cwd };
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
  env.PATH = [dirname(exe), ...(env.SystemRoot ? [join(env.SystemRoot, 'System32')] : ['/usr/bin', '/bin'])].join(delimiter);
  const result = spawnSync(exe, args, { cwd, env, shell: false, windowsHide: true, encoding: 'utf8',
    timeout: 15_000, killSignal: 'SIGKILL', maxBuffer: 128 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result;
}

function raster(path) {
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size === 3 * width * height + 15, 'Expected bounded 72 DPI RGB raster');
  const bytes = readFileSync(path);
  const header = `P6\n${width} ${height}\n255\n`;
  assert.equal(bytes.subarray(0, header.length).toString('ascii'), header);
  assert.equal(bytes.length, header.length + 3 * width * height);
  function ink(channel) {
    let minX = width, maxX = -1, minY = height, maxY = -1, count = 0;
    for (let y = 0, i = header.length; y < height; y++) for (let x = 0; x < width; x++, i += 3) {
      const color = bytes[i + channel];
      if (color < 190 || color - Math.max(bytes[i + 1], bytes[i + (2 - channel)]) < 35) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      count++;
    }
    return { minX, maxX, minY, maxY, count };
  }
  return { sha256: sha(bytes), red: ink(0), blue: ink(2) };
}

const skip = missing.length ? `Offline renderer proof not selected; set ${missing.join(', ')} explicitly.` : false;
test('original PDF acceptance and consolidated held review: six sourced pages, wrong figure, clipped footer and stale notes', { skip }, t => {
  const [pdftotext, pdftoppm, scratch] = vars.map((name, index) => localPath(process.env[name], index < 2));
  const root = mkdtempSync(join(scratch, 'sourced-slide-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }));
  const versions = [pdftotext, pdftoppm].map(exe => {
    const { stdout, stderr } = run(exe, ['-v'], root);
    return (stderr || stdout).split(/\r?\n/)[0];
  });
  assert.match(versions[0], /^pdftotext version /);
  assert.match(versions[1], /^pdftoppm version /);
  t.diagnostic(JSON.stringify({ versions }));

  function inspect(id) {
    const dir = join(root, id);
    mkdirSync(dir);
    const pdf = join(dir, 'deck.pdf');
    writeFileSync(pdf, packet[id].pdf, { flag: 'wx' });
    assert.equal(sha(readFileSync(pdf)), pins[id].pdf);
    const { stdout } = run(pdftotext, ['-layout', 'deck.pdf', '-'], dir);
    const pages = stdout.split('\f');
    assert.equal(pages.pop().trim(), '');
    assert.equal(pages.length, 6);
    for (const [index, row] of current.entries()) {
      const lines = pages[index].split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      assert.deepEqual(lines.slice(0, 3), [`SLIDE ${ids[index]}`, locator(row), row.text]);
      if (row.id === 'S03') assert.deepEqual(lines.slice(3), [`FIG-A3 ${fixtures[id].figureRev}`]);
      else if (row.id === 'S04' && id === 'control') assert.deepEqual(lines.slice(3), [footer]);
      else if (row.id !== 'S04') assert.equal(lines.length, 3);
    }
    run(pdftoppm, ['-r', '72', 'deck.pdf', 'slide'], dir);
    const names = readdirSync(dir).filter(name => name.endsWith('.ppm')).sort();
    assert.deepEqual(names, ids.map((_, i) => `slide-${i + 1}.ppm`));
    const images = names.map(name => raster(join(dir, name)));
    for (const [i, image] of images.entries()) {
      assert.equal(image.blue.count > 0, ids[i] === 'S03');
      assert.equal(image.red.count > 0, ids[i] === 'S04');
    }
    assert.equal(sha(readFileSync(pdf)), pins[id].pdf);
    return { pdfSha256: pins[id].pdf, rasters: images.map(row => row.sha256), figure: images[2].blue, footer: images[3].red };
  }
  const held = inspect('held'), control = inspect('control');

  // Original acceptance: compare the placed and approved bytes AND check distinct PDF ink on page 3.
  assert.equal(placedFigureSha(packet.held.pdf), pins.figures.R1);
  assert.equal(placedFigureSha(packet.control.pdf), pins.figures.R2);
  assert.notEqual(pins.figures.R1, pins.figures.R2);
  assert.deepEqual([held.figure.minX, held.figure.maxX, control.figure.minX, control.figure.maxX], [45, 74, 285, 314]);
  assert.equal(held.figure.count, control.figure.count);

  // Footer clipping is a raster observation, not inferred from the declared position or extracted text.
  t.diagnostic(JSON.stringify({ held, control }));
  assert.ok(control.footer.maxX < width - 100 && control.footer.count >= 100);
  const shift = held.footer.minX - control.footer.minX;
  assert.equal(shift, 233);
  assert.ok(control.footer.maxX + shift >= width + 50, 'The translated full footer would extend beyond the page');
  assert.ok(held.footer.maxX >= width - 6 && held.footer.count < control.footer.count * 0.75);
  assert.deepEqual([held.footer.minY, held.footer.maxY], [control.footer.minY, control.footer.maxY]);
  assert.ok(held.footer.minY >= 172 && held.footer.maxY < 190);
  held.clippedFooter = true;
  control.clippedFooter = false;
  for (const i of [0, 1, 4, 5]) assert.equal(held.rasters[i], control.rasters[i]);
  for (const i of [2, 3]) assert.notEqual(held.rasters[i], control.rasters[i]);

  // Consolidated acceptance: no missing page, but readiness remains blocked by independent findings.
  assert.deepEqual(gate(packet.held, pins.held, held), {
    state: 'held', causes: ['stale-notes', 'wrong-figure-revision', 'clipped-footer'],
  });
  assert.deepEqual(gate(packet.held, pins.held, control), {
    state: 'held', causes: ['stale-notes', 'wrong-figure-revision', 'unverified-render'],
  });
  assert.deepEqual(gate(packet.control, pins.control, control), { state: 'clear-in-fixture', causes: [] });
});
