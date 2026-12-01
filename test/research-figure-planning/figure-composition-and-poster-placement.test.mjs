import assert from 'node:assert/strict';
import { posix } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import test from 'node:test';
import { checkFigure, composeFigure, posterPlacementFindings, retainedStyleFindings } from
  '../../skills/research-figure-planning/scripts/check-figure-composition-and-poster-placement.mjs';
import { compareFigurePlans } from '../../skills/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.mjs';

const interval = { low: 30, high: 50, method: 'fixture envelope', source: 'envelope-r1' };
const panel = (label, slice, value) => ({ label, slice, value, transform: 'fixed scale 0–100', description: `${label} folder total` });
const setup = {
  ledger: { north: { kind: 'count', revision: 'north-r1', value: 40, interval },
    south: { kind: 'count', revision: 'south-r1', value: 64 }, spare: { kind: 'count', revision: 'spare-r1', value: 52 } },
  slots: ['north', 'south'], panels: [{ ...panel('A', 'north', 40), interval }, panel('B', 'south', 64)],
  exclusions: [{ slice: 'spare', reason: 'not a display slot', decision: 'included-in-fixture-exclusion-record' }],
};
const proof = composition => ({ panelPins: composition.lineage, compositePin: composition.composite,
  outputs: composition.outputs, widthMm: 85, dpi: 300 });

function findFixtureIdat(png) {
  for (let at = 8; at + 12 <= png.length;) {
    const length = png.readUInt32BE(at), end = at + 12 + length;
    assert.ok(end <= png.length, 'truncated PNG chunk');
    if (png.toString('ascii', at + 4, at + 8) === 'IDAT') return { at, data: png.subarray(at + 8, end - 4), end };
    at = end;
  }
  assert.fail('missing fixture IDAT');
}

// Replace the local fixture's one IDAT chunk with independently mutated pixels and a valid CRC.
function replaceFixturePixels(png, data) {
  const payload = Buffer.concat([Buffer.from('IDAT'), deflateSync(data)]);
  let crc = 0xffffffff;
  for (const byte of payload) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(payload.length - 4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  const idat = findFixtureIdat(png);
  return Buffer.concat([png.subarray(0, idat.at), length, payload, checksum, png.subarray(idat.end)]);
}

test('two panels share layout across real vector and raster bytes; local include, dimensions, and label pixels agree', () => {
  const figure = composeFigure(setup);
  assert.deepEqual(checkFigure(figure, proof(figure)), []);
  assert.deepEqual(figure.captions, ['A: 40 folders (interval 30 to 50).', 'B: 64 folders.']);
  assert.deepEqual(figure.descriptions, [['A', 'A folder total'], ['B', 'B folder total']]);
  const packageFiles = new Map(Object.entries(figure.outputs).map(([file, bytes]) => [`draft/${file}`, bytes]));
  const include = /^\\includegraphics\[width=85mm\]\{([^}]+)\}$/.exec(figure.include)[1];
  const file = posix.join(posix.dirname('draft/main.tex'), include);
  assert.strictEqual(packageFiles.get(file), figure.outputs['figure.pdf']);
  assert.equal(packageFiles.has(posix.join('other', include)), false);
  const pdf = packageFiles.get(file).toString('ascii');
  assert.match(pdf, /\/MediaBox \[0 0 240\.944882 99\.212598\]/);
  assert.match(pdf, / re f\n/);
  assert.doesNotMatch(pdf, /\/Subtype \/Image/);
  assert.equal(pdf.slice(Number(/startxref\n(\d+)/.exec(pdf)[1]), Number(/startxref\n(\d+)/.exec(pdf)[1]) + 4), 'xref');
  const png = figure.outputs['figure.png'];
  assert.equal(png.readUInt32BE(16), 1004);
  assert.equal(png.readUInt32BE(20), 413);
  assert.equal(png.readUInt32BE(41), 11811);
  const data = inflateSync(findFixtureIdat(png).data);
  const sample = (x, y) => data[1005 * Math.round(y * 300 / 25.4) + 1 + Math.round(x * 300 / 25.4)];
  const s = 42.5 / 28;
  const readLabel = x => Array.from({ length: 5 }, (_, row) => Array.from({ length: 3 }, (_, col) =>
    sample(x + (2.5 + col) * s, (2.5 + row) * s) === 0 ? '1' : '0').join(''));
  assert.deepEqual(readLabel(0), ['010','101','111','101','101']);
  assert.deepEqual(readLabel(42.5), ['110','101','110','101','110']);
  assert.equal(sample(6 * s, 15 * s), 0);
  assert.equal(sample(42.5 + 6 * s, 15 * s), 255);
  assert.equal(sample(42.5 + 6 * s, 17 * s), 88);
  // Swap the glyph bands only. Resolution, panel marks, and manuscript references are unchanged.
  for (let row = 0; row < 150; row++) {
    const start = row * 1005 + 1;
    const a = Buffer.from(data.subarray(start, start + 100));
    data.copy(data, start, start + 502, start + 602);
    a.copy(data, start + 502);
  }
  assert.deepEqual(readLabel(0), ['110','101','110','101','110']);
  assert.deepEqual(readLabel(42.5), ['010','101','111','101','101']);
  const swapped = replaceFixturePixels(png, data);
  assert.deepEqual(checkFigure(figure, { ...proof(figure), outputs: { ...figure.outputs, 'figure.png': swapped } }),
    ['export-identity:figure.png']);
});

test('replacing only B invalidates exactly B and composite pins; stale bytes and dimensions stay separate', () => {
  const base = composeFigure(setup);
  const next = composeFigure({ ...setup, ledger: { ...setup.ledger, south: { kind: 'count', revision: 'south-r2', value: 77 } },
    panels: [setup.panels[0], panel('B', 'south', 77)] });
  assert.equal(base.lineage.A, next.lineage.A);
  assert.deepEqual(checkFigure(next, { ...proof(base), outputs: next.outputs }), ['stale-panel:B', 'stale-composite']);
  assert.deepEqual(checkFigure(next, proof(base)), ['stale-panel:B', 'stale-composite', 'export-identity:figure.pdf', 'export-identity:figure.png']);
  assert.deepEqual(checkFigure(next, { ...proof(next), widthMm: 90, dpi: 350 }), ['physical-width', 'raster-resolution']);
  const low = composeFigure({ ...setup, dpi: 150 });
  assert.deepEqual(checkFigure(low, proof(low)), ['raster-resolution']);
});

test('mismatched labels, slices, numeric captions, intervals, and excluded rows block export', () => {
  const [a, b] = setup.panels;
  const check = panels => composeFigure({ ...setup, panels }).issues;
  assert.deepEqual(check([{ ...a, label: 'B' }, { ...b, label: 'A' }]), ['slot-label:A', 'slot-label:B']);
  assert.deepEqual(check([{ ...b, label: 'A' }, { ...a, label: 'B' }]), ['slice:A', 'slice:B']);
  assert.deepEqual(check([a, { ...b, value: 93 }]), ['caption-value:B']);
  assert.deepEqual(check([{ ...a, interval: { ...interval, source: 'obsolete' } }, b]), ['interval:A']);
  assert.deepEqual(composeFigure({ ...setup, exclusions: [] }).issues, ['slice-accounting']);
});

test('composition handles six unique slots and a conceptual panel with adaptation disclosure', () => {
  const slots = ['one', 'two', 'three', 'four', 'five', 'six'];
  const six = { slots, columns: 3, panels: slots.map((slice, i) => panel('ABCDEF'[i], slice, 20 + i)),
    ledger: Object.fromEntries(slots.map((slice, i) => [slice, { kind: 'count', revision: `${slice}-r1`, value: 20 + i }])) };
  assert.equal(Object.keys(composeFigure(six).lineage).length, 6);
  const duplicate = structuredClone(six);
  duplicate.panels[3].label = 'C';
  assert.deepEqual(composeFigure(duplicate).issues, ['duplicate-label:C', 'slot-label:D']);
  const undersized = composeFigure({ ...six, widthMm: 70 });
  assert.deepEqual(checkFigure(undersized, proof(undersized)), ['physical-width', 'raster-resolution']);
  const mixed = { ...setup, ledger: { ...setup.ledger, south: { kind: 'concept', revision: 'concept-r1', reference: 'fictional sketch' } },
    panels: [setup.panels[0], { label: 'B', slice: 'south', transform: 'adapt two boxes', description: 'two boxes without an arrow',
      disclosure: 'conceptual; not measured' }] };
  const figure = composeFigure(mixed);
  assert.deepEqual(checkFigure(figure, proof(figure)), []);
  assert.equal(figure.captions[1], 'B: conceptual; not measured.');
  delete mixed.panels[1].disclosure;
  assert.deepEqual(composeFigure(mixed).issues, ['disclosure:B']);
});

test('retained style reference does not supply evidence for a borrowed relationship', () => {
  const choice = { reference: 'fictional-grid', revision: 'r1', feature: 'spacing', locator: 'layout: top margin' };
  const references = [{ id: 'fictional-grid', revision: 'r1', scope: 'fixture-style-only', features: ['spacing'] }];
  assert.deepEqual(retainedStyleFindings([choice], references), []);
  assert.deepEqual(retainedStyleFindings([{ ...choice, revision: 'r0' }, { ...choice, feature: 'arrow' }], references),
    ['unbound-style:spacing', 'unbound-style:arrow']);
  const record = { id: 'grouped', layout: 'grouped', ledgerRevision: 'shelf-r1', observation: { locator: 'fixture', issue: 'crowding' },
    relationships: [{ from: 'shelf', to: 'folders', kind: 'causes' }] };
  assert.equal(compareFigurePlans({ revision: 'shelf-r1', relationships: [] }, [record]).rows[0].findings[0].code,
    'unsupported-relationship');
});

test('poster placement records detect swapped columns, outside-trim panels, and stronger wording separately', () => {
  const landscape = { trimMm: [48 * 25.4, 36 * 25.4], readingOrder: ['question', 'results', 'limit'],
    claimRegister: { total: 'This shelf has 40 folders.' }, content: [
      { id: 'question', box: [30, 200, 300, 400] },
      { id: 'results', box: [420, 200, 300, 400], claim: 'total', wording: 'This shelf has 40 folders.' },
      { id: 'limit', box: [810, 200, 300, 400] },
    ] };
  assert.deepEqual(posterPlacementFindings(landscape), []);
  const swapped = structuredClone(landscape);
  [swapped.content[1].box, swapped.content[2].box] = [swapped.content[2].box, swapped.content[1].box];
  assert.deepEqual(posterPlacementFindings(swapped), ['column-order']);
  const overstated = structuredClone(landscape);
  overstated.content[2].box[2] = 500;
  overstated.content[1].wording = 'Every shelf has 40 folders.';
  assert.deepEqual(posterPlacementFindings(overstated), ['unmatched-wording:results', 'outside-trim:limit']);
});
