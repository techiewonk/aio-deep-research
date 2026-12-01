import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import test from 'node:test';
import { planIntake } from '../../skills/research-intake/scripts/plan-intake-handoff.mjs';

const tool = process.env.AIO_TEST_PDFINFO;
const scratch = process.env.AIO_TEST_PDF_SCRATCH;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function makePdf() {
  const stream = 'BT /F1 12 Tf 72 720 Td (Fictional intake fixture) Tj ET';
  const bodies = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let text = '%PDF-1.4\n';
  const xref = bodies.map((body, i) => {
    const at = text.length;
    text += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(at).padStart(10, '0')} 00000 n \n`;
  });
  const start = text.length;
  return Buffer.from(`${text}xref\n0 6\n0000000000 65535 f \n${xref.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`, 'ascii');
}

test('held intake binds actual local PDF bytes while other content stays unresolved', {
  skip: !(tool && scratch) && 'Select explicit trusted PDF info and scratch paths',
}, t => {
  assert.ok(isAbsolute(tool) && isAbsolute(scratch));
  const folder = mkdtempSync(join(realpathSync(scratch), 'native-pdf-intake-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, 'held.pdf');
  writeFileSync(path, makePdf(), { flag: 'wx' });
  const pdfPin = sha(readFileSync(path));
  const info = spawnSync(tool, [path], {
    cwd: folder, shell: false, encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024,
  });
  assert.ifError(info.error);
  assert.equal(info.status, 0, info.stderr);
  assert.match(info.stdout, /^Pages:\s+1\s*$/m);
  const owner = 'fixture-owner';
  const sources = [
    { id: 'paper', kind: 'local-pdf', identity: 'held.pdf', revision: pdfPin, owner },
    { id: 'draft', kind: 'draft-placeholder', identity: 'draft.md', revision: 'draft-r1', owner },
    { id: 'video', kind: 'video', identity: 'synthetic-video', revision: 'video-r2', owner, transcript: { permitted: false } },
    { id: 'repo', kind: 'repository', identity: 'toy-index', revision: '1234567890abcdef1234567890abcdef12345678', owner },
  ];
  const frozen = structuredClone(sources);
  const receipt = planIntake({ manifest: { sources } }).manifest;
  assert.deepEqual(receipt, [
    { ...sources[0], readiness: 'held-unread', extracted: false },
    { ...sources[1], readiness: 'missing-content', extracted: false },
    { id: 'video', kind: 'video', identity: 'synthetic-video', revision: 'video-r2', owner, readiness: 'transcript-unresolved', extracted: false },
    { ...sources[3], readiness: 'revision-supplied-uninspected', extracted: false },
  ]);
  assert.deepEqual(sources, frozen);
  assert.equal(sha(readFileSync(path)), pdfPin);
});
