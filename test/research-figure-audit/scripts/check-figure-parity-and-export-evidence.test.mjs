import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { compositionProof, disclosureWorklist, figureParity, sceneProvenance } from '../../../skills/research-figure-audit/scripts/check-figure-parity-and-export-evidence.mjs';

const bytes = value => Buffer.from(JSON.stringify(value));
const sha = value => createHash('sha256').update(value).digest('hex');

const ledger = {
  unit: 'tiles', places: 2, rows: [
    { id: 'P01', group: 'West', label: 'Slate', value: 1.25, lower: 1.1, upper: 1.4 },
    { id: 'P02', group: 'East', label: 'Linen', value: 2.2, lower: 2.1, upper: 2.3 },
    { id: 'P03', group: 'West', label: 'Paper', value: 3.456, lower: 3.101, upper: 3.904 },
  ],
};
const ledgerBytes = bytes(ledger);
const ledgerPin = sha(ledgerBytes);
const display = [
  { id: 'P01', label: 'Slate', value: '1.25', lower: '1.10', upper: '1.40', unit: 'tiles' },
  { id: 'P02', label: 'Linen', value: '2.20', lower: '2.10', upper: '2.30', unit: 'tiles' },
  { id: 'P03', label: 'Paper', value: '3.46', lower: '3.10', upper: '3.90', unit: 'tiles' },
];
const capture = (value, pin = ledgerPin) => ({ ledgerSha256: pin, display: value });
function sample(group) {
  const rows = group === 'West' ? [display[0], display[2]] : group === 'East' ? [display[1]] : [...display];
  return {
    ledgerBytes, ledgerPin, group, point: group === 'East' ? 'P02' : 'P03', captures: {
      tooltip: capture(rows.at(-1)), chart: capture([...rows]), linked: capture([...rows]),
      fallback: capture([...rows]), publication: capture([...display]),
      caption: capture({ group, count: rows.length, unit: 'tiles' }),
    },
  };
}

test('compare independent parity records for selected, switched and cleared group state', () => {
  for (const group of ['West', 'East', null]) assert.deepEqual(figureParity(sample(group)), []);
  const control = sample('West');
  for (const [surface, changed] of [
    ['tooltip', { ...display[2], upper: '3.9' }],
    ['tooltip', { ...display[2], value: '3.47' }],
    ['fallback', [display[1], display[2]]], // Same count, different row and label.
    ['linked', [display[0]]],
    ['caption', { group: 'East', count: 2, unit: 'tiles' }],
  ]) assert.deepEqual(figureParity({ ...control, captures: { ...control.captures, [surface]: capture(changed) } }), [
    { surface, finding: 'display-mismatch' },
  ]);
  assert.throws(() => figureParity({ ...control, ledgerBytes: bytes({ ...ledger, unit: 'boxes' }) }), /ledger pin mismatch/);
  assert.throws(() => figureParity({ ...control, point: 'P02' }), /outside the current group/);
  const stalePublication = { ...control.captures, publication: capture(display, sha(bytes({ ...ledger, revision: 'old' }))) };
  assert.deepEqual(figureParity({ ...control, captures: stalePublication }), [{ surface: 'publication', finding: 'stale-ledger' }]);
  delete control.captures.tooltip;
  assert.deepEqual(figureParity(control), [{ surface: 'tooltip', finding: 'missing-capture' }]);
});

test('normalization, missing category and exact plotted height by position', () => {
  const symbols = ['X', 'Y', 'Z'];
  const clean = [{ position: 1, points: { X: 30, Y: 55, Z: 15 } }, { position: 2, points: { Z: 40, X: 60, Y: 0 } }];
  const broken = bytes([clean[0], { position: 2, points: { X: 60, Z: 30 } }]);
  assert.deepEqual(compositionProof(broken, sha(broken), symbols), {
    tableSha256: sha(broken), positions: [1, 2], plot: null,
    findings: [{ position: 2, symbol: 'Y', finding: 'omitted-symbol' }, { position: 2, finding: 'not-normalized' }],
  });
  const input = bytes(clean);
  assert.throws(() => compositionProof(input, sha(broken), symbols), /table pin mismatch/);
  const accepted = compositionProof(input, sha(input), symbols);
  assert.equal(accepted.tableSha256, sha(input));
  assert.deepEqual(accepted.findings, []);
  assert.deepEqual(accepted.positions, [1, 2]);
  const rows = accepted.plot.split('\n');
  assert.equal(rows.length, 100);
  assert.ok(rows.every(row => /^[XYZ] [XYZ]$/.test(row)));
  // Compare the emitted top-to-bottom glyphs, not just an input echo.
  assert.equal(rows.map(row => row[0]).join(''), 'Z'.repeat(15) + 'Y'.repeat(55) + 'X'.repeat(30));
  assert.equal(rows.map(row => row[2]).join(''), 'Z'.repeat(40) + 'X'.repeat(60));
});

test('scene receipt separates camera movement from changed geometry and stale render bytes', () => {
  const sourceBytes = bytes([[0, 0, 0], [1, 0, 0]]);
  const sourcePin = sha(sourceBytes);
  const units = 'grid cells';
  const inputs = { sourceBytes, sourcePin, units };
  const camera = { eye: [0, 0, 3], target: [0, 0, 0] };
  function sampleRender(eye, recordSource = sourcePin) {
    const view = { ...camera, eye };
    // These are fictional scene output records, not a native renderer replay.
    const renderBytes = bytes({ eye, scene: recordSource });
    return { renderBytes, receipt: { renderSha256: sha(renderBytes), sourceSha256: recordSource, units, camera: view } };
  }
  const first = sampleRender(camera.eye);
  const second = sampleRender([3, 0, 0]);
  for (const sample of [first, second]) assert.deepEqual(sceneProvenance({ ...inputs, ...sample }), {
    sourceSha256: sourcePin, renderSha256: sha(sample.renderBytes), units, camera: sample.receipt.camera, findings: [],
  });
  const changed = sampleRender([3, 0, 0], sha(bytes([[0, 0, 0], [2, 0, 0]])));
  assert.deepEqual(sceneProvenance({ ...inputs, ...changed }).findings, ['different-source']);
  assert.deepEqual(sceneProvenance({ ...inputs, renderBytes: second.renderBytes, receipt: first.receipt }).findings, ['stale-render-receipt']);
  const badMetadata = { ...first.receipt, units: 'other', camera: { eye: [0, 0, 0], target: [0, 0, 0] } };
  assert.deepEqual(sceneProvenance({ ...inputs, renderBytes: first.renderBytes, receipt: badMetadata }).findings, ['unexpected-units', 'invalid-camera']);
});

function toyPdf(revision) {
  // Minimal one-page ASCII PDF, no script, widget, URI or external reference.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] /Resources << >> >>',
    `<< /Subject (Disclosure ${revision}) >>`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((obj, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += 'xref\n0 5\n0000000000 65535 f \n' + offsets.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  return Buffer.from(pdf + `trailer\n<< /Size 5 /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

test('only the stale disclosure export is flagged; no release permission is returned', () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="32" viewBox="0 0 180 32"><desc>Disclosure r2</desc><text x="4" y="20">Fictional tray</text></svg>');
  const pdf = toyPdf('r1');
  const inventory = [
    { id: 'toy-svg', bytes: svg, disclosure: { exportSha256: sha(svg), policyRevision: 'r2' } },
    { id: 'toy-pdf', bytes: pdf, disclosure: { exportSha256: sha(pdf), policyRevision: 'r1' } },
  ];
  const observed = disclosureWorklist({ policyRevision: 'r2', exports: inventory });
  assert.deepEqual(observed, [
    { id: 'toy-svg', exportSha256: sha(svg), findings: [], releaseAuthorization: 'owner-decision-required' },
    { id: 'toy-pdf', exportSha256: sha(pdf), findings: ['stale-or-missing-disclosure'], releaseAuthorization: 'owner-decision-required' },
  ]);
  // A receipt naming the current policy is still stale against different bytes.
  assert.deepEqual(disclosureWorklist({ policyRevision: 'r2', exports: [{ ...inventory[0], bytes: Buffer.concat([svg, Buffer.from('\n')]) }] })[0].findings, ['stale-or-missing-disclosure']);
});
