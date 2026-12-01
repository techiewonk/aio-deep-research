import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { isAbsolute } from 'node:path';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const maxPdf = 8 * 1024 * 1024;
const maxText = 4 * 1024 * 1024;
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

function readPdf(path) {
  if (!lstatSync(path).isFile()) throw new Error('Select a regular PDF file.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size < 5 || stat.size > maxPdf) throw new Error('Expected a regular PDF up to 8 MiB.');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== stat.size || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') throw new Error('Could not read a stable PDF snapshot.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function run(exe, args, input, label) {
  const result = spawnSync(exe, args, { input, timeout: 15_000, maxBuffer: maxText, windowsHide: true, shell: false,
    env: { ...process.env, LC_ALL: 'C', LANG: 'C' } });
  if (result.error || result.status !== 0) throw new Error(`${label} failed, timed out, or exceeded its output limit.`);
  return result;
}

function inspect(pdf, info, converter) {
  const bytes = readPdf(pdf);
  const details = run(info, ['-enc', 'UTF-8', '-'], bytes, 'PDF page inventory');
  if (details.stderr.length) throw new Error('PDF page inventory reported a warning; review the source locally.');
  const match = /^Pages:\s*([1-9]\d*)\s*$/m.exec(decode(details.stdout));
  const pageCount = Number(match?.[1]);
  if (!Number.isSafeInteger(pageCount) || pageCount > 200) throw new Error('Could not establish a PDF page count of 1–200.');
  const version = run(converter, ['-v'], undefined, 'Text converter version check');
  const versionLine = decode(version.stderr.length ? version.stderr : version.stdout).split(/\r?\n/, 1)[0];
  if (!/^pdftotext version [0-9][0-9A-Za-z.+-]{0,60}$/.test(versionLine)) throw new Error('Could not identify the text converter version.');
  const out = run(converter, ['-enc', 'UTF-8', '-layout', '-eol', 'unix', '-', '-'], bytes, 'PDF text extraction');
  if (out.stderr.length) throw new Error('PDF text extraction reported a warning; review the source locally.');
  const pieces = decode(out.stdout).split('\f');
  if (pieces.pop() !== '' || pieces.length !== pageCount) throw new Error('Extracted page boundaries did not match the PDF inventory.');
  const pages = pieces.map((text, i) => ({ page: i + 1, status: text.trim() ? 'native-text' : 'no-text-extracted',
    text, textSha256: digest(Buffer.from(text, 'utf8')) }));
  return { schemaVersion: 1, sourceSha256: digest(bytes), converter: versionLine, pageCount, pages,
    limits: 'Physical page numbers only. No OCR, table or image reconstruction, or analysis of extraction accuracy. Empty text is not proof of a blank page.' };
}

try {
  const [pdf, info, converter, ...rest] = process.argv.slice(2);
  if (!pdf || !info || !converter || rest.length || !isAbsolute(info) || !isAbsolute(converter)) {
    throw new Error('Usage: extract-pdf-pages.mjs PDF ABSOLUTE-PDFINFO ABSOLUTE-PDFTOTEXT');
  }
  console.log(JSON.stringify(inspect(pdf, info, converter), null, 2));
} catch (error) {
  console.error(error.code ? 'Could not read the PDF snapshot or converter text.' : error.message);
  process.exitCode = 1;
}
