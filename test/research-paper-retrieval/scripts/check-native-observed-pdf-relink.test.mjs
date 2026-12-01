import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { auditPdfRelink } from '../../../skills/research-paper-retrieval/scripts/check-native-observed-pdf-relink.mjs';

const enabled = process.env.AIO_NATIVE_PDF_RELINK;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

// One-page first-party PDF with a text stream, embedded note, and byte-indexed xref.
function pdf(label) {
  const stream = `BT /F1 12 Tf 30 100 Td (${label}) Tj ET\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 150] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R /Annots [6 0 R] >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
    '<< /Type /Annot /Subtype /Text /Rect [30 50 50 70] /Contents (Synthetic local note) /NM (local-note) /P 3 0 R >>',
  ];
  let content = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = Buffer.byteLength(content);
    content += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const xref = Buffer.byteLength(content);
  return Buffer.from(`${content}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

function snapshot(directory, prefix = '') {
  return readdirSync(directory).sort().flatMap(name => {
    const path = join(directory, name);
    const relative = `${prefix}${name}`;
    const stat = lstatSync(path, { bigint: true });
    if (stat.isDirectory()) return [[relative, 'directory'], ...snapshot(path, `${relative}/`)];
    assert.ok(stat.isFile(), `Unexpected nonfile ${relative}`);
    return [[relative, sha256(readFileSync(path)), stat.size, stat.ino, stat.mtimeNs, stat.ctimeNs]];
  });
}

test('85296a8e132a + a09c578517cf: dry-run relocation using actual local PDF bytes', {
  skip: !enabled || enabled === '0' ? 'set AIO_NATIVE_PDF_RELINK=1 to run' : false,
}, t => {
  assert.equal(enabled, '1', 'AIO_NATIVE_PDF_RELINK must be 1 to run');
  const scratch = process.env.AIO_NATIVE_PDF_RELINK_SCRATCH;
  assert.ok(scratch && isAbsolute(scratch) && lstatSync(scratch).isDirectory(), 'Use an existing absolute disposable scratch directory');
  const root = mkdtempSync(join(realpathSync(scratch), 'native-pdf-relink-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const subdir of ['old', 'archive', 'relocated', 'copy']) mkdirSync(join(root, subdir));
  const path = file => join(root, ...file.split('/'));
  const seed = (file, bytes) => writeFileSync(path(file), bytes, { flag: 'wx' });
  const previous = 'old/paper.pdf';
  const moved = 'relocated/corrected.pdf';
  const sameName = 'archive/paper.pdf';
  const copied = 'copy/backup.pdf';
  const targetCollision = 'copy/CORRECTED.pdf';
  seed(previous, pdf('Revision A'));
  const originalBytes = readFileSync(path(previous));
  const original = { path: previous, sha256: sha256(originalBytes) };
  const annotationLinks = [{ id: 'missing-note', path: previous, page: 2 }];
  const audit = candidates => {
    const before = snapshot(root);
    try {
      return auditPdfRelink({ root, original, candidates, annotationLinks });
    } finally {
      assert.deepEqual(snapshot(root), before, 'An audit must not change files or create, delete, or rename entries');
    }
  };
  const baseline = audit([previous]);
  assert.equal(baseline.status, 'unchanged');
  assert.equal(baseline.proposal, null);

  // Only fixture setup moves or writes files; the audit only reads them.
  renameSync(path(previous), path(moved));
  assert.throws(() => lstatSync(path(previous)), { code: 'ENOENT' });
  assert.deepEqual(readFileSync(path(moved)), originalBytes);
  seed(previous, pdf('Revision B'));
  seed(sameName, pdf('Revision C'));
  const candidates = [previous, moved, sameName];
  const receipt = audit(candidates);
  const oldNameCollision = { basename: 'paper.pdf', paths: [sameName, previous] };
  const openAnnotation = { ...annotationLinks[0], status: 'open', reason: 'annotation-anchor-unverified' };
  assert.deepEqual(receipt, {
    status: 'proposed',
    proposal: { from: previous, to: moved, sha256: original.sha256 },
    collisions: [oldNameCollision],
    observations: [
      { path: sameName, sha256: sha256(readFileSync(path(sameName))), matches: false },
      { path: previous, sha256: sha256(readFileSync(path(previous))), matches: false },
      { path: moved, sha256: original.sha256, matches: true },
    ],
    annotations: [openAnnotation],
  });
  assert.equal(new Set(receipt.observations.map(row => row.sha256)).size, 3);
  deepHold(audit([previous, sameName]), 'no-byte-match');

  seed(copied, originalBytes);
  assert.deepEqual(audit(candidates), receipt, 'Unlisted paths are outside the inventory');
  const ambiguous = audit([...candidates, copied]);
  deepHold(ambiguous, 'ambiguous-byte-match');
  assert.deepEqual(ambiguous.observations.filter(row => row.matches).map(row => row.path), [copied, moved]);

  seed(targetCollision, pdf('Revision D'));
  const colliding = audit([...candidates, targetCollision]);
  deepHold(colliding, 'target-name-collision');
  assert.deepEqual(colliding.collisions, [oldNameCollision, { basename: 'corrected.pdf', paths: [targetCollision, moved] }]);
  assert.throws(() => audit([moved, '../paper.pdf']), /safe PDF path/);
  t.diagnostic(JSON.stringify({ receipt, withheld: ['no-byte-match', ambiguous.status, colliding.status] }));

  function deepHold(held, status) {
    assert.equal(held.status, status);
    assert.equal(held.proposal, null);
    assert.deepEqual(held.annotations, [openAnnotation]);
  }
});
