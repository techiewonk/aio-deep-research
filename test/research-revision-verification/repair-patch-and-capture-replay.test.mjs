import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { basename, isAbsolute } from 'node:path';
import { test } from 'node:test';
import { tableReview } from '../../skills/research-revision-verification/scripts/check-docx-review-records.mjs';
import { auditRevisionDependencies } from '../../skills/research-revision-verification/scripts/check-dependency-and-recipient-retests.mjs';
import { correctionMatrix, digest } from '../../skills/research-revision-verification/scripts/check-tutorial-and-reading-view-retests.mjs';
import { compareCaptures, patchPreview, repairReplay, skillLedger } from '../../skills/research-revision-verification/scripts/check-repair-patch-and-capture-replay.mjs';

const bytes = text => Buffer.from(text);
const stamp = value => digest(JSON.stringify(value));

test('table declaration findings locate the broken association and sort markup without altering values', () => {
  const pinned = bytes(`<table><caption>Kite inventory</caption><thead>
<tr><th id="stock" colspan="2">Stock</th></tr>
<tr><th id="red"><button data-sort="ascending">Red</button></th><th id="blue">Blue</th></tr>
</thead><tbody><tr><td id="cell-a" headers="stock missing">08</td><td id="cell-b" headers="stock blue">12</td></tr></tbody></table>`);
  const pin = digest(pinned);
  const hold = tableReview(pinned, pin);
  assert.deepEqual(hold.findings, [
    { kind: 'header-association', locator: '#cell-a', missing: ['missing'] },
    { kind: 'sort-state-not-exposed', locator: '#red', direction: 'ascending' },
  ]);
  const revised = bytes(pinned.toString().replace('stock missing', 'stock red').replace('id="red"', 'id="red" aria-sort="ascending"'));
  assert.throws(() => tableReview(revised, pin), /revision mismatch/);
  const replay = tableReview(revised, digest(revised));
  assert.deepEqual(replay.findings, []);
  assert.deepEqual(replay.values, hold.values);
  assert.deepEqual(hold.values.map(row => row.value), ['08', '12']);
  assert.equal(digest(pinned), pin);
});

test('capture comparator separately localizes synthetic narrow caption and legend changes', () => {
  function capture(width, ink, role = 'reference') {
    const height = 8;
    const pixels = Buffer.alloc(width * height, 255);
    for (const [x, y] of ink) pixels[y * width + x] = 0;
    return { width, height, pixels, pixelSha256: digest(pixels), scale: 1, fonts: 'fictional fixed font', renderer: 'synthetic pixels', role };
  }
  const regions = [{ id: 'caption', box: [1, 5, 8, 8] }, { id: 'legend', box: [1, 0, 8, 4] }];
  const narrow = capture(8, [[5, 6], [6, 6], [7, 6]]);
  const clipped = capture(8, [[5, 6]], 'candidate');
  assert.equal(compareCaptures({ ...narrow, scale: 2 }, clipped, regions).status, 'unmatched');
  assert.equal(compareCaptures({ ...narrow, role: 'historical' }, clipped, regions).status, 'unmatched');
  assert.equal(compareCaptures(narrow, { ...clipped, fonts: 'other font' }, regions).status, 'unmatched');
  assert.deepEqual(compareCaptures(narrow, clipped, regions), { status: 'changed', changedPixels: 2, bounds: [6, 6, 8, 7], regions: ['caption'] });
  const wide = capture(16, [[5, 6], [6, 6], [7, 6]]);
  assert.deepEqual(compareCaptures(wide, { ...wide, role: 'candidate' }, regions), { status: 'unchanged', changedPixels: 0, bounds: null, regions: [] });
  const legend = capture(8, [[5, 6], [6, 6], [7, 6], [4, 2]], 'candidate');
  assert.deepEqual(compareCaptures(narrow, legend, regions), { status: 'changed', changedPixels: 1, bounds: [4, 2, 5, 3], regions: ['legend'] });
});

function kitePdf(label, neighbor) {
  const pages = ['Kite inventory', label, neighbor];
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [4 0 R 6 0 R 8 0 R] /Count 3 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const [i, text] of pages.entries()) {
    const stream = `BT /F1 12 Tf 12 40 Td (${text}) Tj ET\n`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 160 72] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`);
  }
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  return bytes(`${pdf}xref\n0 10\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 10 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

const raster = process.env.FIGURE_PROOF_PDFTOPPM;
const textTool = process.env.FIGURE_PROOF_PDFTOTEXT;
const native = raster && textTool;
test('native PDF: page 2 typo correction leaves page 3 intact only in the intended revision', {
  skip: !native && 'open: select trusted preinstalled FIGURE_PROOF_PDFTOPPM and FIGURE_PROOF_PDFTOTEXT',
}, () => {
  function tool(bin, name, args, input) {
    assert.ok(isAbsolute(bin));
    assert.ok([name, `${name}.exe`].includes(basename(bin).toLowerCase()));
    const result = spawnSync(bin, args, { input, timeout: 10_000, maxBuffer: 128 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr.toString());
    return result.stdout;
  }
  const old = kitePdf('Red ktie', 'Blue kite');
  const good = kitePdf('Red kite', 'Blue kite');
  const bad = kitePdf('Red kite', 'Green kite');
  const [originalSha256, revisedSha256, variantSha256] = [old, good, bad].map(digest);
  assert.equal(new Set([originalSha256, revisedSha256, variantSha256]).size, 3);
  const read = pdf => tool(textTool, 'pdftotext', ['-f', '2', '-l', '2', '-', '-'], pdf).toString().trim();
  for (const [pdf, label] of [[old, 'Red ktie'], [good, 'Red kite'], [bad, 'Red kite']]) assert.equal(read(pdf), label);
  function render(pdf, page) {
    const data = tool(raster, 'pdftoppm', ['-f', page, '-l', page, '-singlefile', '-gray', '-r', '72', '-'], pdf);
    const header = bytes('P5\n160 72\n255\n');
    assert.ok(data.subarray(0, header.length).equals(header));
    assert.equal(data.length, header.length + 160 * 72);
    assert.ok(data.subarray(header.length).some(pixel => pixel < 255));
    return digest(data);
  }
  function receipt(pdf, pin) {
    assert.equal(digest(pdf), pin);
    assert.equal(digest(old), originalSha256);
    const pages = ['1', '2', '3'].map(page => ({ page, before: render(old, page), after: render(pdf, page) }));
    return { originalSha256, revisionSha256: pin, pages,
      status: read(pdf) === 'Red kite' && pages.filter(row => row.before !== row.after).map(row => row.page).join() === '2'
        ? 'fixture-correction-matched' : 'rejected' };
  }
  const accepted = receipt(good, revisedSha256);
  const rejected = receipt(bad, variantSha256);
  assert.equal(accepted.status, 'fixture-correction-matched');
  assert.equal(rejected.status, 'rejected');
  assert.equal(accepted.pages[2].before, accepted.pages[2].after);
  assert.notEqual(rejected.pages[2].before, rejected.pages[2].after);
  assert.throws(() => receipt(bad, revisedSha256));
});

test('one shared root retest clears only its two symptoms across three reports', () => {
  const candidate = bytes('kite names normalized');
  const fixture = bytes('red kite; blue kite');
  const reports = [
    { id: 'one', symptoms: [{ id: 'a', root: 'label' }] },
    { id: 'compound', symptoms: [{ id: 'b', root: 'label' }, { id: 'c', root: 'filter' }] },
    { id: 'three', symptoms: [{ id: 'd', root: 'filter' }] },
  ];
  const observations = [{ root: 'label', candidateSha256: digest(candidate), fixtureSha256: digest(fixture), passed: true },
    { root: 'filter', candidateSha256: digest('old revision'), fixtureSha256: digest(fixture), passed: true }];
  const result = correctionMatrix(reports, candidate, fixture, observations);
  assert.deepEqual(result.roots, { label: 'pass', filter: 'unverified' });
  assert.deepEqual(result.reports.map(row => row.status), ['cleared', 'partial', 'open']);
  assert.deepEqual(result.reports[1].symptoms.map(({ id, status }) => [id, status]), [['b', 'cleared'], ['c', 'open']]);
});

const before = '# Kite labels\nSTOP [missing-count]: Stop when counts are missing.\nOUTPUT [label]: Print the label.\nREF [guide]: old.md\n';
const shortened = '# Kite labels\nOUTPUT [label]: Print the label.\nREF [guide]: new.md\n';
function skill(candidate = shortened) {
  return { before, candidate, oldFiles: { 'old.md': 'Kite label guide' }, newFiles: { 'new.md': 'Kite label guide' },
    moves: [{ id: 'guide', from: 'old.md', to: 'new.md', beforeSha256: digest(before),
      candidateSha256: digest(candidate), contentSha256: digest('Kite label guide') }], changes: [], selectedIds: [], checks: [] };
}
function assertMandatoryStop(result) {
  assert.equal(result.obligations.formatting, 'pass');
  assert.deepEqual(result.obligations.entries.find(row => row.id === 'guide'), { id: 'guide', status: 'accepted', reason: 'reviewed-relocation' });
  assert.deepEqual(result.obligations.entries.find(row => row.id === 'missing-count'), { id: 'missing-count', status: 'blocked', reason: 'missing-or-changed-stop' });
  assert.equal(result.status, 'blocked');
}

test('skill obligation ledger records covered trigger and missing output check despite green format', () => {
  // In the toy skill the heading is the literal request trigger.
  const input = skill(shortened.replace('# Kite labels', '# Kite inventory').replace('Print the label.', 'Print the count.'));
  input.changes = [{ id: 'trigger', target: 'trigger', fixture: 'kite-trigger-retest', preimage: '# Kite labels' },
    { id: 'output', target: 'output', fixture: null, preimage: 'Print the label.' }];
  input.selectedIds = ['trigger', 'output'];
  const [trigger] = skillLedger(input).entries;
  input.checks = [{ subject: trigger.subject, fixture: trigger.fixture, passed: input.candidate.split('\n')[0] === '# Kite inventory' }];
  const result = skillLedger(input);
  assert.deepEqual(result.entries.map(row => row.status), ['verified-on-fixture', 'missing-check']);
  assertMandatoryStop(result);
});

test('competing trigger edits cannot both be selected; selecting one retains its preimage and required check', () => {
  const input = skill();
  input.changes = ['narrow', 'broad'].map(id => ({ id, target: 'trigger', preimage: 'Inventory request', fixture: `kite-${id}` }));
  input.selectedIds = ['narrow', 'broad'];
  assert.deepEqual(skillLedger(input).entries.map(row => row.status), ['collision', 'collision']);
  input.selectedIds = ['narrow'];
  const [entry] = skillLedger(input).entries;
  assert.equal(entry.preimage, 'Inventory request');
  assert.deepEqual(entry.alternatives, ['broad']);
  assert.equal(entry.fixture, 'kite-narrow');
  assert.equal(entry.status, 'missing-check');
  input.checks = [{ subject: entry.subject, fixture: entry.fixture, passed: true }];
  const result = skillLedger(input);
  assert.deepEqual(result.entries.map(row => row.status), ['verified-on-fixture', 'unselected']);
  assertMandatoryStop(result);
});

test('shared skill changes require both affected pack checks and do not give an untested pack a verdict', () => {
  const index = [{ id: 'shared', owner: null, dependencies: [] }, { id: 'pack-a', owner: 'a', dependencies: ['shared'] },
    { id: 'pack-b', owner: 'b', dependencies: ['shared'] }, { id: 'pack-c', owner: 'c', dependencies: [] }];
  const prior = index.map(({ id }) => ({ id, locator: `${id}.md`, sha256: digest(id === 'shared' ? before : id) }));
  const current = prior.map(row => row.id === 'shared' ? { ...row, sha256: digest(shortened) } : row);
  const args = { index, prior, current, checks: [] };
  const [a, b, c] = auditRevisionDependencies(args);
  assert.deepEqual([a.scopeChanged, b.scopeChanged, c.scopeChanged], [true, true, false]);
  const retest = row => ({ id: row.id, scopeSha256: row.scopeSha256, evidenceSha256: digest(`${row.id} fixture`), verdict: 'pass' });
  assert.deepEqual(auditRevisionDependencies({ ...args, checks: [retest(a)] }).map(row => row.status),
    ['verified-on-held-records', 'missing-check', 'missing-check']);
  assert.deepEqual(auditRevisionDependencies({ ...args, checks: [retest(a), retest(b)] }).map(row => row.status),
    ['verified-on-held-records', 'verified-on-held-records', 'missing-check']);
  assertMandatoryStop(skillLedger(skill()));
});

test('repair replay rejects an out-of-scope file and stops with outstanding findings at the declared cap', () => {
  const baseline = new Map([['kite.md', bytes('prior')]]);
  const clean = new Map([['kite.md', bytes('first repair')]]);
  const outside = new Map([...clean, ['other.md', bytes('outside')]]);
  const plan = { baseline, allowed: ['kite.md'], required: ['title', 'count'], cap: 2, attempts: [] };
  const pin = files => stamp([...files].map(([key, data]) => [key, digest(data)]));
  const first = { files: clean, priorSha256: pin(baseline), checks: [{ id: 'title', candidateSha256: pin(clean), passed: true },
    { id: 'count', candidateSha256: pin(clean), passed: false }] };
  const second = { files: outside, priorSha256: pin(clean), checks: [{ id: 'count', candidateSha256: pin(outside), passed: true }] };
  assert.equal(repairReplay({ ...plan, attempts: [first] }).stop, 'pending');
  const result = repairReplay({ ...plan, attempts: [first, second] });
  assert.equal(result.stop, 'budget-exhausted');
  assert.equal(result.candidateSha256, pin(clean));
  assert.deepEqual(result.open, ['count']);
  assert.deepEqual(result.history.map(row => row.checks), [first.checks, second.checks]);
  assert.deepEqual(result.history[1].outside, ['other.md']);
  assert.equal(result.history[1].status, 'scope-rejected');
  assertMandatoryStop(skillLedger(skill()));
});

test('one current per-edit record projects only the typo, retaining both competing and deferred proposals', () => {
  const source = bytes('Red ktie is on display.\nA blue tag accompanies the kite.\nThe shelf holds a paper flag.\n');
  const edits = [
    { id: 'typo', origin: 'annotation-1', line: 1, before: 'Red ktie is on display.', after: 'Red kite is on display.' },
    { id: 'claim', origin: 'tracked-1', line: 2, before: 'A blue tag accompanies the kite.', after: 'A blue tag causes the kite.' },
    { id: 'wording', origin: 'annotation-1', line: 2, before: 'A blue tag accompanies the kite.', after: 'The kite has a blue tag.' },
  ];
  const args = { path: 'kite.md', source, edits, decisions: [] };
  const preview = patchPreview(args);
  assert.deepEqual(preview.entries.map(row => row.anchor), ['matched', 'matched', 'matched']);
  assert.ok(preview.projected.equals(source));
  const decisions = preview.entries.map(({ id, subject }, i) => ({ id, subject,
    decision: ['approved', 'rejected', 'deferred'][i], rationale: ['Copyedit only', 'Changes meaning', 'Revisit wording'][i] }));
  const result = patchPreview({ ...args, decisions });
  assert.equal(result.status, 'admitted-for-fixture-review');
  assert.equal(result.actualAuthorization, 'not-verified');
  assert.deepEqual(result.entries.map(row => row.recordedDecision), ['approved', 'rejected', 'deferred']);
  assert.equal(result.entries[1].rationale, 'Changes meaning');
  assert.deepEqual(result.diff, [{ id: 'typo', line: 1, before: edits[0].before, after: edits[0].after }]);
  assert.equal(result.projected.toString(), source.toString().replace('ktie', 'kite'));
  assert.equal(digest(source), preview.sourceSha256);
  assert.equal(patchPreview({ ...args, decisions, source: Buffer.concat([source, bytes('\n')]) }).status, 'held');
  assert.equal(patchPreview({ ...args, decisions: [...decisions, decisions[0]] }).status, 'held');
  assert.equal(patchPreview({ ...args, decisions: decisions.map(row => ({ ...row, decision: 'approved' })) }).status, 'held');
});
