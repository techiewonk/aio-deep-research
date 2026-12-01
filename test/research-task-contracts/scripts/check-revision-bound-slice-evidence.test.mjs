import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import {
  parsePinnedRecord, reconcileSliceEvidence,
} from '../../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const bytes = value => Buffer.from(JSON.stringify(value));
const sha = value => createHash('sha256').update(value).digest('hex');
const widthMm = 178, heightMm = 40, dpi = 300;
const minWidth = Math.ceil(widthMm * dpi / 25.4);
const minHeight = Math.ceil(heightMm * dpi / 25.4);
const page = { width: 200, height: 60, x: 11, y: 10 };
// Two row-keyed synthetic panels. Dark calibration marks encode the row values in mm.
const ledger = bytes({ schemaVersion: 1, unit: 'mm', rows: [
  { id: 'a-first', panel: 'a', value: 7 }, { id: 'a-second', panel: 'a', value: 13 },
  { id: 'b-first', panel: 'b', value: 10 }, { id: 'b-second', panel: 'b', value: 17 },
] });
const edited = bytes({ ...JSON.parse(ledger), rows: JSON.parse(ledger).rows.map(row =>
  row.id === 'b-second' ? { ...row, value: 23 } : row) });
const panels = ['a', 'b'];
const checks = [...panels, 'composite'];
const magic = Buffer.from('89504e470d0a1a0a', 'hex');
// Retained SHA-256 values, independent of the fixture bytes calculated during a replay.
const pins = {
  ledgers: ['c73928195ad3303f45937d485b74a6c90d403a36b6ee409d1509bb6d5902c067',
    '4df9e4d007024077cbbc390bef3b53d95614eea618ef0b12a71461746fe6e1b4'],
  panels: [
    ['b0f64cd04ffcf8acbf50743febf1d5fe3f9d33176dbba6adf044a2e25b34ddfe', '89a27784533c64d4d8dcaad1c8ce018278d4d964a82d2af23e31946f06bbf8f8'],
    ['b0f64cd04ffcf8acbf50743febf1d5fe3f9d33176dbba6adf044a2e25b34ddfe', '3ca5969fbfcf57951174de354e627adaede3f169c183cdeedb3a6c646b84e2a8'],
  ],
  // Order: PDF, PNG, composition manifest, review plan.
  baseline: [
    '82f9657be7a4383b8db49302f71f13619d8f1c7aad282ebe9755512724d066b1',
    '65bac8350742a9fc1190c193d863484cca1a5cbcc5d9c3962b3871f8aad984c3',
    '0d66b8b23aca55fe6ef233780ce2295618248edfa26a223481a5dbbee716524f',
    'e0919289e9502cc773c4373c5a34dbb4b26fac3eab4e3eed243e6cfdd037e819',
  ],
  changedB: [
    '01a76c40cda14d983c0b3ec44080a954e5271b266fe089ae35e5e38bab6622d7',
    'cf34d20cf64bb2b28c99d606a071fda74227cbd0e20a38573fba187bb241b657',
    '1214b5257f84a622acc6f9cc7d526072aab21ed517420d3c09d3a915ec816185',
    '4c6e700a6c5f8a50e159c8bd51f890581b13bef15786deb8170443ebc32ad337',
  ],
  undersized: [
    '82f9657be7a4383b8db49302f71f13619d8f1c7aad282ebe9755512724d066b1',
    'a0957fd5cbd7fdebad339dea06aade7f51970c9509855db88268b27883418828',
    'be5d58982178f8b99d8991318e61c8263fcf9e5c46e1bb8fadeec13ab99c3ac5',
    '7e36484a56d6498ffb549519306666e022619e6998efbfe46821641acfaf2e15',
  ],
  narrowProof: [
    '79753da2ffdc7bbf2fe3a9d92082bff22677069c50728cbc0f657eea8888bfa8',
    '5f2e78eab8c1417bb20c9f2d72fc1d8890b50712829b876df1ea65a1aa8161a0',
    '996987f415ac646ba0d49a63ad697a063010ddf5c84e76c315f4cbeee0497350',
    'a0c824cc63864a68997229ed397c0efb5795bd6dd26fca42b9df72975858620e',
  ],
  receipts: '9654e27a709e8d88fcd5648fbe401672a2109a58e390ca88d9237b4df8bcc106',
};

function composition(rawLedger, placedWidth = widthMm) {
  const entries = JSON.parse(rawLedger);
  const layers = panels.map((id, i) => {
    const source = bytes({ unit: entries.unit, rows: entries.rows.filter(row => row.panel === id) });
    const x = i * 92;
    const marks = JSON.parse(source).rows.map((row, j) => [x + 18 + j * 35, 8, 5, row.value, 0]);
    return { id, sourceSha256: sha(source), marks };
  });
  const scene = [[0, 0, placedWidth, heightMm, 224], ...layers.flatMap(layer => layer.marks)];
  const panelSubjects = layers.map(layer => sha(bytes(layer)));
  return { scene, panelSubjects };
}

function pdfOf(scene) {
  const pt = mm => (mm * 72 / 25.4).toFixed(8);
  const content = scene.map(([x, y, w, h, gray]) =>
    `${(gray / 255).toFixed(8)} g ${pt(x + page.x)} ${pt(y + page.y)} ${pt(w)} ${pt(h)} re f`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(page.width)} ${pt(page.height)}] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let text = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = text.length;
    text += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return Buffer.from(`${text}xref\n0 5\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${text.length}\n%%EOF\n`);
}

const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const crcTable = Array.from({ length: 256 }, (_, c) => {
  for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  return c;
});
const crc = buf => (~buf.reduce((c, n) => (c >>> 8) ^ crcTable[(c ^ n) & 255], -1)) >>> 0;
function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name), data]);
  return Buffer.concat([u32(data.length), body, u32(crc(body))]);
}

// Deterministic stored deflate blocks: fixture pins do not depend on the system encoder.
function storedZlib(raw) {
  const blocks = [Buffer.from([0x78, 0x01])];
  let a = 1, b = 0;
  for (let start = 0; start < raw.length; start += 65535) {
    const data = raw.subarray(start, start + 65535);
    const head = Buffer.alloc(5);
    head[0] = start + data.length === raw.length ? 1 : 0;
    head.writeUInt16LE(data.length, 1);
    head.writeUInt16LE(data.length ^ 65535, 3);
    blocks.push(head, data);
    for (const byte of data) { a = (a + byte) % 65521; b = (b + a) % 65521; }
  }
  return Buffer.concat([...blocks, u32(b * 65536 + a)]);
}

function pngOf(scene, width) {
  const height = minHeight, stride = width + 1;
  const rows = Buffer.alloc(stride * height);
  for (let j = 0; j < height; j++) rows.fill(255, j * stride + 1, (j + 1) * stride);
  const col = x => Math.round(x * width / widthMm);
  const row = y => Math.round((heightMm - y) * height / heightMm);
  for (const [x, y, w, h, gray] of scene) {
    for (let j = row(y + h); j < row(y); j++) rows.fill(gray, j * stride + 1 + col(x), j * stride + 1 + col(x + w));
  }
  const ppm = Math.round(dpi / 0.0254);
  return Buffer.concat([magic,
    chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 0, 0, 0, 0])])),
    chunk('pHYs', Buffer.concat([u32(ppm), u32(ppm), Buffer.from([1])])),
    chunk('IDAT', storedZlib(rows)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// The decoder is intentionally for this bounded grayscale fixture, not arbitrary PNGs.
function readPng(png) {
  assert.ok(png.length < 2 * 1024 * 1024);
  assert.deepEqual(png.subarray(0, 8), magic);
  let cursor = 8;
  const [header, phys, compressed, end] = ['IHDR', 'pHYs', 'IDAT', 'IEND'].map(tag => {
    assert.ok(cursor + 12 <= png.length, 'complete PNG chunk header');
    const length = png.readUInt32BE(cursor);
    const stop = cursor + 8 + length;
    assert.ok(stop + 4 <= png.length, 'complete PNG chunk payload');
    assert.deepEqual(png.subarray(cursor + 4, cursor + 8), Buffer.from(tag));
    assert.equal(crc(png.subarray(cursor + 4, stop)), png.readUInt32BE(stop), 'PNG CRC');
    const data = png.subarray(cursor + 8, stop);
    cursor = stop + 4;
    return data;
  });
  assert.equal(cursor, png.length);
  assert.equal(end.length, 0);
  assert.equal(header.length, 13);
  assert.deepEqual([...header.subarray(8)], [8, 0, 0, 0, 0]);
  assert.equal(phys.length, 9);
  assert.equal(phys[8], 1);
  const pixelsPerMetre = [phys.readUInt32BE(0), phys.readUInt32BE(4)];
  assert.ok(pixelsPerMetre.every(n => Math.abs(n * 0.0254 - dpi) < 0.02));
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  assert.ok(width > 0 && width <= 2200 && height > 0 && height <= 500);
  const stride = width + 1, length = stride * height;
  const { buffer: rows, engine } = inflateSync(compressed, { info: true, maxOutputLength: length });
  assert.equal(engine.bytesWritten, compressed.length, 'no trailing zlib data');
  assert.equal(rows.length, length);
  for (let j = 0; j < height; j++) assert.equal(rows[j * stride], 0);
  return {
    width, height, effectivePpi: width * 25.4 / widthMm,
    blockers: [...(width < minWidth ? ['undersized-png-width'] : []), ...(height < minHeight ? ['undersized-png-height'] : [])],
    ink: (x, y) => rows[Math.floor((heightMm - y) * height / heightMm) * stride + 1 + Math.floor(x * width / widthMm)],
  };
}

function fixture(rawLedger, revision, placedWidth = widthMm, pngWidth = minWidth) {
  const { scene, panelSubjects } = composition(rawLedger, placedWidth);
  const pdf = pdfOf(scene), png = pngOf(scene, pngWidth);
  const manifest = bytes({ schemaVersion: 1, placement: { widthMm, heightMm, dpi },
    panels: panels.map((id, index) => ({ id, subjectSha256: panelSubjects[index] })),
    proofSha256: sha(pdf), pngSha256: sha(png) });
  const subjects = [...panelSubjects, sha(manifest)];
  const plan = bytes({ schemaVersion: 1, requirements: checks.map(id => ({ id, slice: id })),
    slices: checks.map((id, index) => ({ id, owner: 'synthetic-reviewer', revision: id === 'a' ? 'r1' : revision,
      subjectSha256: subjects[index], check: 'placed-review' })) });
  return { pdf, png, manifest, plan, subjects };
}

const baseline = fixture(ledger, 'r1');
const changedB = fixture(edited, 'r2');
const undersized = fixture(ledger, 'r1', widthMm, minWidth - 1);
const narrowProof = fixture(ledger, 'r1', 170);
const oldReceipts = bytes({ schemaVersion: 1, receipts: checks.map((id, i) => ({ id: `review-${id}`, slice: id,
  revision: 'r1', subjectSha256: baseline.subjects[i], check: 'placed-review', outcome: 'pass' })) });
const fixtureDigests = f => ['pdf', 'png', 'manifest', 'plan'].map(key => sha(f[key]));

test('binds exact ledgers, composites and historical review independently', t => {
  const observed = { ledgers: [sha(ledger), sha(edited)], panels: [baseline.subjects.slice(0, 2), changedB.subjects.slice(0, 2)],
    baseline: fixtureDigests(baseline), changedB: fixtureDigests(changedB), undersized: fixtureDigests(undersized),
    narrowProof: fixtureDigests(narrowProof), receipts: sha(oldReceipts) };
  t.diagnostic(JSON.stringify(observed));
  assert.deepEqual(observed, pins);
  const duplicate = Buffer.from('{"schemaVersion":1,"schemaVersion":1}');
  assert.throws(() => parsePinnedRecord(duplicate, sha(duplicate)), /duplicate keys/);
});

test('a B-only revision preserves A review and rejects the old B and composite reviews', () => {
  assert.deepEqual(JSON.parse(ledger).rows.slice(0, 3), JSON.parse(edited).rows.slice(0, 3));
  assert.equal(baseline.subjects[0], changedB.subjects[0]);
  assert.notEqual(baseline.subjects[1], changedB.subjects[1]);
  assert.notEqual(baseline.subjects[2], changedB.subjects[2]);
  const before = reconcileSliceEvidence(baseline.plan, pins.baseline[3], oldReceipts, pins.receipts);
  assert.deepEqual(before.currentPassingSliceIds, checks);
  const after = reconcileSliceEvidence(changedB.plan, pins.changedB[3], oldReceipts, pins.receipts);
  assert.deepEqual(after.currentPassingSliceIds, ['a']);
  assert.deepEqual(after.staleReceiptIds, ['review-b', 'review-composite']);
  assert.deepEqual(after.coverage.map(row => row.state), ['covered', 'unverified', 'unverified']);
  // Swapping just the PNG must also invalidate the composite, even without a revision bump.
  const swapped = reconcileSliceEvidence(undersized.plan, pins.undersized[3], oldReceipts, pins.receipts);
  assert.deepEqual(swapped.currentPassingSliceIds, ['a', 'b']);
  assert.deepEqual(swapped.mismatchedReceiptIds, ['review-composite']);
});

// Interior probes deliberately avoid all boundaries; B's second mark grows, A does not.
const probes = [[20, 13], [55, 19], [112, 15], [147, 23], [147, 29], [89, 22]];
function probe(ink, revised) {
  const marks = probes.map(([x, y]) => ink(x, y) < 128);
  assert.deepEqual(marks, [true, true, true, true, revised, false]);
  return marks;
}

test('verifies decoded corresponding 300 dpi PNGs and rejects a 1 px short PNG with the same DPI tag', t => {
  assert.deepEqual([minWidth, minHeight], [2103, 473]);
  for (const [name, f] of Object.entries({ baseline, changedB, undersized })) {
    assert.equal(sha(f.png), pins[name][1]);
    const { width, height, blockers, effectivePpi, ink } = readPng(f.png);
    const small = name === 'undersized';
    assert.deepEqual([width, height], [small ? 2102 : 2103, 473]);
    assert.equal(effectivePpi >= dpi, !small);
    assert.deepEqual(blockers, small ? ['undersized-png-width'] : []);
    probe(ink, name === 'changedB');
    t.diagnostic(JSON.stringify({ name, width, height, effectivePpi, blockers }));
  }
  assert.equal(sha(baseline.pdf), sha(undersized.pdf), 'only the raster is undersized');
  const corrupt = Buffer.from(baseline.png);
  corrupt[29] ^= 1;
  assert.throws(() => readPng(corrupt), /PNG CRC/);
});

const tools = { pdfinfo: process.env.FIGURE_PROOF_PDFINFO, pdftoppm: process.env.FIGURE_PROOF_PDFTOPPM };
function run(tool, args, input) {
  assert.ok(isAbsolute(tools[tool]), `select an absolute path to trusted, preinstalled ${tool}`);
  const result = spawnSync(tools[tool], args, { input, timeout: 15_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr?.toString());
  return result;
}

function measuredPlacement(pgm, pageWidthPt, pageHeightPt) {
  const renderDpi = 254; // 10 px/mm; independent of the publication PNG width check.
  const head = /^P5\r?\n([1-9]\d{0,3}) ([1-9]\d{0,3})\r?\n255\r?\n/.exec(pgm.subarray(0, 48).toString('latin1'));
  assert.ok(head, 'bounded binary PGM header');
  const [, w, h] = head, width = Number(w), height = Number(h);
  assert.equal(pgm.length, head[0].length + width * height);
  assert.ok(Math.abs(width - pageWidthPt * renderDpi / 72) <= 1);
  assert.ok(Math.abs(height - pageHeightPt * renderDpi / 72) <= 1);
  const pixel = (x, y) => pgm[head[0].length + y * width + x];
  const scan = (length, at) => {
    const occupied = Array.from({ length }, (_, i) => i).filter(i => at(i) < 250);
    assert.ok(occupied.length > 0);
    assert.equal(occupied.length, occupied.at(-1) - occupied[0] + 1, 'contiguous footprint');
    return { start: occupied[0], size: occupied.length };
  };
  // Scan through blank areas within the backing, not through data marks.
  const horizontal = scan(width, i => pixel(i, 120));
  const vertical = scan(height, j => pixel(120, j));
  const scale = 25.4 / renderDpi;
  return { widthMm: horizontal.size * scale, heightMm: vertical.size * scale,
    xMm: horizontal.start * scale, topMm: vertical.start * scale,
    ink: (x, y) => pixel(horizontal.start + Math.floor(x / scale), vertical.start + Math.floor((heightMm - y) / scale)) };
}

const missing = Object.entries(tools).filter(([, path]) => !path).map(([name]) => name);
test('measures the actual PDF placement, not the page or manifest width', {
  skip: missing.length ? `not-tested: select trusted, preinstalled ${missing.join(', ')}` : false,
}, t => {
  for (const tool of Object.keys(tools)) {
    const result = run(tool, ['-v']);
    const line = `${result.stderr}\n${result.stdout}`.trim().split(/\r?\n/)[0];
    assert.match(line, new RegExp(`^${tool} version [0-9]+(?:\\.[0-9]+)+$`));
    t.diagnostic(line);
  }
  for (const [name, f] of Object.entries({ baseline, changedB, narrowProof })) {
    assert.equal(sha(f.pdf), pins[name][0]);
    const info = run('pdfinfo', ['-box', '-'], f.pdf);
    const lines = info.stdout.toString('latin1').split(/\r?\n/);
    const unique = key => {
      const line = lines.filter(s => s.startsWith(`${key}:`));
      assert.equal(line.length, 1, `one ${key} field`);
      return line[0];
    };
    assert.match(unique('Pages'), /^Pages:[ \t]+1$/);
    assert.match(unique('Page rot'), /^Page rot:[ \t]+0$/);
    const box = /^MediaBox:[ \t]+0\.00[ \t]+0\.00[ \t]+([1-9]\d{0,3}\.\d{2})[ \t]+([1-9]\d{0,3}\.\d{2})$/.exec(unique('MediaBox'));
    assert.ok(box, 'positive zero-origin media bounds');
    const [, w, h] = box.map(Number);
    const render = run('pdftoppm', ['-f', '1', '-l', '1', '-singlefile', '-gray', '-r', '254', '-aaVector', 'no', '-'], f.pdf);
    const { ink, ...observed } = measuredPlacement(render.stdout, w, h);
    const expectedWidth = name === 'narrowProof' ? 170 : 178;
    assert.ok(Math.abs(observed.widthMm - expectedWidth) <= 0.1);
    assert.ok(Math.abs(observed.heightMm - 40) <= 0.1);
    assert.ok(Math.abs(observed.xMm - 11) <= 0.1 && Math.abs(observed.topMm - 10) <= 0.1);
    const blockers = Math.abs(observed.widthMm - 178) > 0.1 ? ['wrong-placed-pdf-width'] : [];
    assert.deepEqual(blockers, expectedWidth === 178 ? [] : ['wrong-placed-pdf-width']);
    const pixelProbes = probe(ink, name === 'changedB');
    if (expectedWidth === 178) assert.deepEqual(pixelProbes, probe(readPng(f.png).ink, name === 'changedB'));
    t.diagnostic(JSON.stringify({ name, pageWidthMm: w * 25.4 / 72, ...observed, blockers }));
  }
});
