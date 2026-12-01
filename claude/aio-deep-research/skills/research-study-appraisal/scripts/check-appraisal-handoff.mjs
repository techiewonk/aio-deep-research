import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const text = value => typeof value === 'string' && value.length <= 512 && value.trim().length > 0;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function readLocal(path, limit, label) {
  const message = `Expected a bounded regular ${label} file.`;
  if (!lstatSync(path).isFile()) throw new Error(message);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error(message);
    const buffer = Buffer.alloc(stat.size + 1);
    let used = 0;
    while (used < buffer.length) {
      const count = readSync(fd, buffer, used, buffer.length - used, null);
      if (count === 0) break;
      used += count;
    }
    if (used !== stat.size) throw new Error(`The ${label} file changed size during the read.`);
    return buffer.subarray(0, used);
  } finally {
    closeSync(fd);
  }
}

function parseRecord(bytes) {
  const json = decode(bytes);
  const record = JSON.parse(json, (key, value, context) => {
    if ((key === 'start' || key === 'end') && typeof value === 'number' && !/^(?:0|[1-9]\d*)$/.test(context.source)) {
      throw new Error('Excerpt offsets require exact nonnegative integer tokens.');
    }
    return value;
  });
  const tokens = /"(?:[^"\\]|\\.)*"|[{}[\]:,]/gs;
  const stack = [];
  let previous;
  for (const [token] of json.matchAll(tokens)) {
    if (token === '{' || token === '[') {
      stack.push(token === '{' ? new Set() : null);
      if (stack.length > 16) throw new Error('JSON nesting exceeds the handoff limit.');
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else if (token.startsWith('"') && (previous === '{' || previous === ',') && stack.at(-1)) {
      const key = JSON.parse(token);
      if (stack.at(-1).has(key)) throw new Error('Appraisal input contains a duplicate JSON key.');
      stack.at(-1).add(key);
    }
    previous = token;
  }
  return record;
}

function hasFields(record, fields) {
  return record && typeof record === 'object' && !Array.isArray(record) &&
    Object.keys(record).length === fields.length && fields.every(field => Object.hasOwn(record, field));
}

function check(sourcePath, reviewPath, excerptPaths) {
  const reviewBytes = readLocal(reviewPath, 128 * 1024, 'review');
  const review = parseRecord(reviewBytes);
  if (!hasFields(review, ['kind', 'schemaVersion', 'sourceId', 'sourceSha256', 'reviewer', 'rubric', 'judgments']) ||
      review.kind !== 'study-appraisal-review' || review.schemaVersion !== 1 || !text(review.sourceId) ||
      !digest(review.sourceSha256) || !text(review.reviewer) || !text(review.rubric) ||
      !Array.isArray(review.judgments) || review.judgments.length < 1 || review.judgments.length > 128) {
    throw new Error('Invalid appraisal review.');
  }
  const sourceBytes = readLocal(sourcePath, 2 * 1024 * 1024, 'source');
  if (sha(sourceBytes) !== review.sourceSha256) throw new Error('Source bytes do not match the reviewed digest.');
  const points = Array.from(decode(sourceBytes));
  const excerpts = new Map();
  for (const path of excerptPaths) {
    const bytes = readLocal(path, 64 * 1024, 'excerpt');
    const excerptSha256 = sha(bytes);
    const record = parseRecord(bytes);
    if (!hasFields(record, ['schemaVersion', 'sourceId', 'sourceSha256', 'locator', 'start', 'end', 'offsetUnit', 'excerpt', 'support']) ||
        record.schemaVersion !== 1 || record.sourceId !== review.sourceId || record.sourceSha256 !== review.sourceSha256 ||
        !text(record.locator) || record.offsetUnit !== 'Unicode code points' || record.support !== 'not-reviewed' ||
        !Number.isSafeInteger(record.start) || !Number.isSafeInteger(record.end) ||
        record.start < 0 || record.end <= record.start || record.end - record.start > 4000 || record.end > points.length ||
        record.excerpt !== points.slice(record.start, record.end).join('')) {
      throw new Error('Excerpt does not match the source identity, exact span, or unreviewed extraction format.');
    }
    if (excerpts.has(excerptSha256)) throw new Error('Duplicate excerpt artifact.');
    excerpts.set(excerptSha256, record);
  }

  const ids = new Set();
  const resultEvidence = [];
  const judgments = review.judgments.map(row => {
    if (!hasFields(row, ['id', 'kind', 'locator', 'excerptSha256', 'locatorReview', 'judgment', 'note']) ||
        !text(row.id) || ids.has(row.id) || !text(row.locator) || !text(row.note) ||
        (row.excerptSha256 !== null && !digest(row.excerptSha256)) ||
        !['verified', 'unresolved'].includes(row.locatorReview) ||
        !(row.kind === 'methods' ? ['adequate', 'concern', 'uncertain'].includes(row.judgment) :
          row.kind === 'result' && ['supported', 'unsupported', 'uncertain'].includes(row.judgment))) {
      throw new Error('Invalid or duplicate appraisal judgment.');
    }
    ids.add(row.id);
    const extraction = excerpts.get(row.excerptSha256);
    const unresolvedReason = !extraction ? 'excerpt-unavailable' :
      extraction.locator !== row.locator ? 'locator-mismatch' :
      row.locatorReview !== 'verified' ? 'locator-not-reviewed' :
      row.judgment === 'uncertain' ? 'reviewer-uncertain' : null;
    const outcome = unresolvedReason ? 'unresolved' : row.judgment;
    if (row.kind === 'result' && outcome === 'supported') {
      const { support, ...span } = extraction;
      resultEvidence.push({ id: row.id, excerptSha256: row.excerptSha256, ...span, support: 'reviewer-supported' });
    }
    const { judgment, ...decision } = row;
    return { ...decision, requestedJudgment: judgment, outcome, unresolvedReason };
  });

  return { kind: 'study-appraisal-handoff', schemaVersion: 1, sourceId: review.sourceId,
    sourceSha256: review.sourceSha256, reviewSha256: sha(reviewBytes), reviewer: review.reviewer,
    rubric: review.rubric, judgments, resultEvidence };
}

try {
  const [sourcePath, reviewPath, ...excerptPaths] = process.argv.slice(2);
  if (!sourcePath || !reviewPath || excerptPaths.length > 32) {
    throw new Error('Usage: check-appraisal-handoff.mjs SOURCE REVIEW [EXCERPT ...] (up to 32 excerpts)');
  }
  console.log(JSON.stringify(check(sourcePath, reviewPath, excerptPaths), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
