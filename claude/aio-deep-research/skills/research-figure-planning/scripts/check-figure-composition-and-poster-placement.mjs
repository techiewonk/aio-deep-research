import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const recordSha = value => sha(JSON.stringify(value));
const text = value => typeof value === 'string' && value.trim().length > 0;
const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
const glyphs = [ ['010','101','111','101','101'], ['110','101','110','101','110'],
  ['011','100','100','100','011'], ['110','101','101','101','110'],
  ['111','100','110','100','111'], ['111','100','110','100','100'] ];
const px = (mm, dpi) => Math.round(mm * dpi / 25.4);

function pdf(rects, widthMm, heightMm) {
  const pt = mm => (mm * 72 / 25.4).toFixed(6);
  const stream = rects.map(([x, y, w, h, gray]) =>
    `${(gray / 255).toFixed(6)} g ${pt(x)} ${pt(heightMm - y - h)} ${pt(w)} ${pt(h)} re f\n`).join('');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(widthMm)} ${pt(heightMm)}] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let body = '%PDF-1.4\n';
  const offsets = [];
  for (const object of objects) {
    offsets.push(body.length);
    body += `${offsets.length} 0 obj\n${object}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 5\n0000000000 65535 f \n${offsets.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.from(`${body}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

function chunk(type, data) {
  const payload = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of payload) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const size = Buffer.alloc(4), checksum = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([size, payload, checksum]);
}

function png(rects, widthMm, heightMm, dpi) {
  const width = px(widthMm, dpi), height = px(heightMm, dpi), stride = width + 1;
  const scan = Buffer.alloc(stride * height, 255);
  for (let y = 0; y < height; y++) scan[y * stride] = 0;
  for (const [x, y, w, h, gray] of rects) {
    for (let row = px(y, dpi); row < px(y + h, dpi); row++) {
      scan.fill(gray, row * stride + 1 + px(x, dpi), row * stride + 1 + px(x + w, dpi));
    }
  }
  const header = Buffer.alloc(13), density = Buffer.alloc(9);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8;
  const ppm = Math.round(dpi / 0.0254);
  density.writeUInt32BE(ppm, 0); density.writeUInt32BE(ppm, 4); density[8] = 1;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('pHYs', density), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}

// Only fictional ledger counts and simple conceptual marks. This is not an importer for PDF, PNG, or plot files.
export function composeFigure({ ledger, slots, panels, exclusions = [], columns = 2,
  widthMm = 85, heightMm = 35, dpi = 300 }) {
  if (![2, 6].includes(slots.length) || panels.length !== slots.length ||
      !Number.isInteger(columns) || columns < 1 || columns > 3 ||
      !Number.isInteger(dpi) || dpi < 72 || dpi > 600 ||
      ![widthMm, heightMm].every(n => Number.isFinite(n) && n >= 10 && n <= 180)) throw new RangeError('Unsupported figure geometry');
  const rowCount = Math.ceil(slots.length / columns), cw = widthMm / columns, ch = heightMm / rowCount;
  const issues = [], lineage = {}, captions = [], descriptions = [], rects = [], seen = new Set();
  const assigned = [...slots, ...exclusions.map(exclusion => exclusion.slice)];
  if (new Set(assigned).size !== assigned.length || Object.keys(ledger).some(id => !assigned.includes(id))) issues.push('slice-accounting');
  for (const { slice, reason, decision } of exclusions) {
    if (!Object.hasOwn(ledger, slice) || !text(reason) || decision !== 'included-in-fixture-exclusion-record') issues.push('exclusion-record');
  }
  for (const [i, panel] of panels.entries()) {
    const label = labels[i];
    if (seen.has(panel.label)) issues.push(`duplicate-label:${panel.label}`);
    seen.add(panel.label);
    if (label !== panel.label) issues.push(`slot-label:${label}`);
    if (slots[i] !== panel.slice || !Object.hasOwn(ledger, panel.slice)) { issues.push(`slice:${label}`); continue; }
    const row = ledger[panel.slice];
    if (!text(panel.transform) || !text(panel.description) || !text(row.revision)) issues.push(`panel-record:${label}`);
    if (row.kind === 'count') {
      if (!Number.isSafeInteger(row.value) || row.value < 0 || row.value > 100 || panel.value !== row.value) issues.push(`caption-value:${label}`);
      if (panel.interval !== undefined) {
        const { low, high, method, source } = panel.interval;
        if (![low, high].every(Number.isFinite) || !(low <= row.value && row.value <= high) ||
            !text(method) || !text(source) || recordSha([low, high, method, source]) !==
              recordSha([row.interval?.low, row.interval?.high, row.interval?.method, row.interval?.source])) issues.push(`interval:${label}`);
      } else if (row.interval) issues.push(`interval:${label}`);
      captions.push(`${label}: ${row.value} folders${row.interval ? ` (interval ${row.interval.low} to ${row.interval.high})` : ''}.`);
    } else if (row.kind === 'concept') {
      if (!text(row.reference) || panel.disclosure !== 'conceptual; not measured') issues.push(`disclosure:${label}`);
      captions.push(`${label}: conceptual; not measured.`);
    } else issues.push(`kind:${label}`);
    descriptions.push([label, panel.description]);
    lineage[label] = recordSha([panel.slice, row, panel]);
    const x = (i % columns) * cw, y = Math.floor(i / columns) * ch;
    const s = Math.min(cw / 28, ch / 23);
    glyphs[i].forEach((bits, line) => [...bits].forEach((bit, col) => {
      if (bit === '1') rects.push([x + (2 + col) * s, y + (2 + line) * s, s, s, 0]);
    }));
    if (row.kind === 'count') {
      // Fixed 0–100 scale across cells. Visibly different solid versus split marks, not hue alone.
      const w = 19 * s * row.value / 100;
      if (i % 2) rects.push([x + 5 * s, y + 12 * s, w, 2 * s, 88], [x + 5 * s, y + 16 * s, w, 2 * s, 88]);
      else rects.push([x + 5 * s, y + 12 * s, w, 6 * s, 0]);
    } else if (row.kind === 'concept') {
      rects.push([x + 5 * s, y + 12 * s, 5 * s, 5 * s, 88], [x + 13 * s, y + 12 * s, 5 * s, 5 * s, 88]);
    }
  }
  if (issues.length) return { issues };
  const outputs = { 'figure.pdf': pdf(rects, widthMm, heightMm), 'figure.png': png(rects, widthMm, heightMm, dpi) };
  const exportPins = Object.fromEntries(Object.entries(outputs).map(([file, bytes]) => [file, sha(bytes)]));
  const composite = recordSha([columns, widthMm, heightMm, dpi, lineage, captions, exclusions,
    exclusions.map(({ slice }) => ledger[slice]), exportPins]);
  return { issues, lineage, captions, descriptions, composite, exportPins, outputs,
    include: `\\includegraphics[width=${widthMm}mm]{figure.pdf}` };
}

// Check expected byte identity against this deterministic compositor, not arbitrary third-party files.
export function checkFigure(result, { panelPins = {}, compositePin, outputs = {}, widthMm, dpi }) {
  if (result.issues.length) return result.issues;
  const findings = Object.keys(result.lineage).filter(label => result.lineage[label] !== panelPins[label])
    .map(label => `stale-panel:${label}`);
  if (result.composite !== compositePin) findings.push('stale-composite');
  for (const [file, pin] of Object.entries(result.exportPins)) {
    if (!Buffer.isBuffer(outputs[file]) || sha(outputs[file]) !== pin) findings.push(`export-identity:${file}`);
  }
  const pdfBytes = outputs['figure.pdf'];
  const match = Buffer.isBuffer(pdfBytes) && /\/MediaBox \[0 0 ([\d.]+) [\d.]+\]/.exec(pdfBytes.toString('ascii'));
  if (!match || Math.abs(Number(match[1]) * 25.4 / 72 - widthMm) > 0.001 || !Number.isFinite(widthMm)) findings.push('physical-width');
  const pngBytes = outputs['figure.png'];
  if (!Buffer.isBuffer(pngBytes) || pngBytes.length < 54 || pngBytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      pngBytes.toString('ascii', 12, 16) !== 'IHDR' || pngBytes.toString('ascii', 37, 41) !== 'pHYs' ||
      pngBytes[49] !== 1 || pngBytes.readUInt32BE(16) !== px(widthMm, dpi) ||
      pngBytes.readUInt32BE(41) !== Math.round(dpi / 0.0254) || pngBytes.readUInt32BE(45) !== Math.round(dpi / 0.0254)) findings.push('raster-resolution');
  return findings;
}

export function retainedStyleFindings(choices, references) {
  return choices.flatMap(choice => {
    const reference = references.find(item => item.id === choice.reference && item.revision === choice.revision);
    return reference?.scope === 'fixture-style-only' && reference.features.includes(choice.feature) && text(choice.locator)
      ? [] : [`unbound-style:${choice.feature}`];
  });
}

// Consume placement and wording records, not observations of a PDF or evidence of scientific support.
export function posterPlacementFindings({ trimMm, content, readingOrder, claimRegister }) {
  const findings = [];
  const [width, height] = trimMm;
  if (![width, height].every(n => Number.isFinite(n) && n > 0)) throw new RangeError('Invalid poster trim');
  const ids = new Set();
  for (const { id, box, wording, claim } of content) {
    if (ids.has(id)) findings.push(`duplicate:${id}`);
    ids.add(id);
    const [x, y, w, h] = box;
    if (!box.every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > width || y + h > height) findings.push(`outside-trim:${id}`);
    if (wording !== undefined && (!Object.hasOwn(claimRegister, claim) || claimRegister[claim] !== wording)) findings.push(`unmatched-wording:${id}`);
  }
  // Specific to a single header-free band of left-to-right columns.
  const placed = [...content].sort((a, b) => a.box[0] - b.box[0]).map(item => item.id);
  if (recordSha(placed) !== recordSha(readingOrder) || new Set(content.map(item => item.box[0])).size !== content.length) findings.push('column-order');
  return findings;
}
