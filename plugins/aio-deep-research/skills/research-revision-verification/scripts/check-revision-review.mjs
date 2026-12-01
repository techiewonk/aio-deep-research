import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);

function read(path, limit) {
  if (!lstatSync(path).isFile()) throw new Error('Select regular review files.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error('Review file exceeds its allowed size.');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== stat.size) throw new Error('Review file size changed while reading.');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text);
  const objects = [];
  let previous;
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

function check(candidateSha256, work) {
  const input = parse(work);
  if (input?.schemaVersion !== 1 || input.kind !== 'revision-review-worklist' || !digest(input.priorSha256) || !digest(input.candidateSha256) ||
      input.priorSha256 === input.candidateSha256 || !Array.isArray(input.authorIds) || !input.authorIds.length || input.authorIds.length > 128 ||
      !input.authorIds.every(id) || !Array.isArray(input.findings) || !input.findings.length || input.findings.length > 512 ||
      !Array.isArray(input.reviews) || input.reviews.length > 512) throw new Error('Invalid revision review worklist.');
  const authors = new Set(input.authorIds.map(name => name.toLowerCase()));
  if (authors.size !== input.authorIds.length) throw new Error('Author IDs must be distinct.');
  const findings = new Map();
  for (const row of input.findings) {
    if (!id(row?.id) || findings.has(row.id) || !digest(row.findingSha256) || !digest(row.closureCriterionSha256) ||
        !['required', 'advisory'].includes(row.level)) throw new Error('Invalid or duplicate finding.');
    findings.set(row.id, row);
  }
  const reviews = new Map();
  for (const row of input.reviews) {
    if (!findings.has(row?.id) || reviews.has(row.id) || !id(row.reviewerId) || !digest(row.candidateSha256) ||
        !digest(row.findingSha256) || !digest(row.closureCriterionSha256) || !['closed', 'open', 'blocked'].includes(row.verdict) ||
        !(row.evidenceSha256 === null || digest(row.evidenceSha256))) throw new Error('Invalid, unexpected, or duplicate review.');
    reviews.set(row.id, row);
  }
  const candidateMatches = candidateSha256 === input.candidateSha256;
  const results = [...findings.values()].map(finding => {
    const review = reviews.get(finding.id);
    const status = !candidateMatches ? 'candidate-mismatch' : !review ? 'missing' : review.candidateSha256 !== candidateSha256 ||
      review.findingSha256 !== finding.findingSha256 || review.closureCriterionSha256 !== finding.closureCriterionSha256 ? 'stale' :
      authors.has(review.reviewerId.toLowerCase()) ? 'reviewer-is-author' : review.verdict !== 'closed' ? review.verdict :
      !review.evidenceSha256 ? 'evidence-not-recorded' : 'declared-closed';
    return { id: finding.id, level: finding.level, status };
  });
  const ready = candidateMatches && results.every(row => row.level === 'advisory' || row.status === 'declared-closed');
  return { schemaVersion: 1, candidateSha256, worklistSha256: sha(work), status: ready ? 'required-closures-recorded' : 'not-ready', results,
    limits: 'Checks the actual candidate bytes and declared review records only. Does not authenticate distinct people, inspect evidence, or authorize release.' };
}

try {
  const [artifact, worklist, ...extra] = process.argv.slice(2);
  if (!artifact || !worklist || extra.length) throw new Error('Usage: check-revision-review.mjs REVISED-ARTIFACT WORKLIST');
  const result = check(sha(read(artifact, 16 * 1024 * 1024)), read(worklist, 1024 * 1024));
  console.log(JSON.stringify(result, null, 2));
  if (result.status === 'not-ready') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a review file.' : error.message);
  process.exitCode = 1;
}
