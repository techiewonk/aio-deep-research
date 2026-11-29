import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, join } from 'node:path';

const sha = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value);

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const baseName = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(value) && !value.endsWith('.') &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value);

function parseRecord(text) {
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error('Expected valid UTF-8 JSON.'); }
  const objects = [];
  let previous;
  // Syntax has already been checked; only member names need a second pass.
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') objects.push(new Set());
    else if (token === '[') objects.push(null);
    else if (token === '}' || token === ']') objects.pop();
    else if (token === ':') {
      const name = JSON.parse(previous);
      const keys = objects.at(-1);
      if (keys.has(name)) throw new Error('Duplicate JSON object key.');
      keys.add(name);
    }
    previous = token;
  }
  return data;
}

function readBounded(path, limit) {
  if (!lstatSync(path).isFile()) throw new Error('Expected a regular review artifact.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error('Review artifact exceeds its byte limit.');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== stat.size) throw new Error('Review artifact size changed while reading.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function checkFigures(input, manifestPath, checklistPath) {
  if (!manifestPath) {
    if (Object.hasOwn(input, 'figureReviews')) throw new Error('Figure reviews require the candidate manifest and checklist paths.');
    return null;
  }
  const manifestBytes = readBounded(manifestPath, 256 * 1024);
  if (digest(manifestBytes) !== input.candidateSha256) return { status: 'not-ready', issues: ['candidate-digest-mismatch'] };
  if (digest(readBounded(checklistPath, 256 * 1024)) !== input.checklistSha256) return { status: 'not-ready', issues: ['checklist-digest-mismatch'] };
  const manifest = parseRecord(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
  if (manifest?.kind !== 'submission-figure-manifest' || manifest.schemaVersion !== 1 || !Array.isArray(manifest.figures) ||
      manifest.figures.length > 64 || !Array.isArray(input.figureReviews) || input.figureReviews.length > 64) throw new Error('Invalid figure coverage worklist.');
  const figures = new Map();
  const names = new Set();
  for (const row of manifest.figures) {
    if (!id(row?.id) || figures.has(row.id) || !validFigure(row) || names.has(row.name.toLowerCase())) throw new Error('Invalid or duplicate manifest figure.');
    figures.set(row.id, row);
    names.add(row.name.toLowerCase());
  }
  const reviews = new Map();
  for (const row of input.figureReviews) {
    if (!figures.has(row?.id) || reviews.has(row.id) || !sha(row.figureSha256) || !sha(row.candidateSha256) || !sha(row.checklistSha256) ||
        !['passed', 'failed', 'incomplete'].includes(row.result)) throw new Error('Invalid, duplicate, or unexpected figure review.');
    reviews.set(row.id, row);
  }
  const checks = [...figures.values()].map(figure => {
    const row = reviews.get(figure.id);
    const issues = [];
    try {
      if (digest(readBounded(join(dirname(manifestPath), figure.name), 8 * 1024 * 1024)) !== figure.sha256) issues.push('render-digest-mismatch');
    } catch { issues.push('render-unavailable'); }
    if (figure.origin !== 'original' && !(typeof figure.creditLine === 'string' && figure.creditLine.trim() && figure.creditLine.length <= 512)) {
      issues.push('credit-not-recorded');
    }
    if (!row) issues.push('review-missing');
    else {
      if (row.figureSha256 !== figure.sha256 || row.candidateSha256 !== input.candidateSha256 || row.checklistSha256 !== input.checklistSha256) {
        issues.push('review-stale');
      }
      if (row.result !== 'passed') issues.push(`review-${row.result}`);
      if (!sha(row.rightsEvidenceSha256) || !sha(row.renderQaEvidenceSha256)) issues.push('review-evidence-not-recorded');
    }
    return { id: figure.id, issues };
  });
  return { status: checks.some(row => row.issues.length) ? 'not-ready' : 'declared-figure-coverage-current', checks };
}

function validFigure(row) {
  return baseName(row.name) && /\.(?:pdf|png|jpe?g|svg|tiff?|webp)$/i.test(row.name) && sha(row.sha256) &&
    ['original', 'reused', 'adapted'].includes(row.origin);
}

function check(input, manifestPath, checklistPath) {
  if (input?.kind !== 'submission-review-worklist' || input.schemaVersion !== 1 || !sha(input.candidateSha256) ||
      !sha(input.checklistSha256) || !Array.isArray(input.required) || !input.required.length || input.required.length > 256 ||
      !Array.isArray(input.receipts) || input.receipts.length > 256) throw new Error('Invalid submission review worklist.');
  const needed = new Set();
  for (const key of input.required) {
    if (!id(key) || needed.has(key)) throw new Error('Invalid or duplicate required check.');
    needed.add(key);
  }
  const receipts = new Map();
  for (const row of input.receipts) {
    if (!needed.has(row?.id) || receipts.has(row.id) || !sha(row.candidateSha256) || !sha(row.checklistSha256) ||
        !['passed', 'failed', 'incomplete'].includes(row.result) || !(row.evidenceSha256 === null || sha(row.evidenceSha256))) {
      throw new Error('Invalid, unexpected, or duplicate receipt.');
    }
    receipts.set(row.id, row);
  }
  const checks = [...needed].map(id => {
    const row = receipts.get(id);
    const status = !row ? 'missing' : row.candidateSha256 !== input.candidateSha256 || row.checklistSha256 !== input.checklistSha256 ? 'stale' :
      row.result !== 'passed' ? row.result : row.evidenceSha256 === null ? 'evidence-not-recorded' : 'recorded-pass';
    return { id, status, evidenceSha256: row?.evidenceSha256 ?? null };
  });
  const figureCoverage = checkFigures(input, manifestPath, checklistPath);
  return { schemaVersion: 1, candidateSha256: input.candidateSha256, checklistSha256: input.checklistSha256,
    status: checks.every(row => row.status === 'recorded-pass') && figureCoverage?.status !== 'not-ready' ? 'required-receipts-current' : 'not-ready',
    checks, figureCoverage, limits: 'Checks declared receipts and optional figure manifest bytes. Does not verify review evidence bytes, manifest completeness, checklist applicability, reviewer identity, or owner authorization. Does not submit.' };
}

try {
  const args = process.argv.slice(2);
  const [manifestPath, checklistPath] = args;
  if ((args.length !== 0 && (args.length !== 2 || !manifestPath?.trim() || !checklistPath?.trim())) || process.stdin.isTTY) {
    throw new Error('Pipe the worklist JSON into check-submission-receipts.mjs [CANDIDATE-MANIFEST CHECKLIST].');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('Worklist exceeds 1 MiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const input = parseRecord(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const receipt = check(input, manifestPath, checklistPath);
  console.log(JSON.stringify({ ...receipt, inputSha256: digest(bytes) }, null, 2));
  if (receipt.status === 'not-ready') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read the submission worklist.' : error.message);
  process.exitCode = 1;
}
