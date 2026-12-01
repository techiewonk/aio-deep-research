import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { isAbsolute, parse, resolve, dirname } from 'node:path';

// Synthetic declaration replay only. Round caps and closure receipts belong to check-bounded-review-rounds.
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const id = value => typeof value === 'string' && value.length <= 64 && /^[a-z0-9][a-z0-9-]*$/u.test(value) && !value.endsWith('\n');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const shape = (row, keys) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const roles = ['prior-source', 'current-source', 'prior-render', 'current-render', 'criteria', 'author-response'];
const scopes = ['body', 'appendix'];

function read(file, limit) {
  const path = resolve(file);
  const { root } = parse(path);
  check(isAbsolute(path) && (root === '/' || /^[A-Z]:[\\/]$/i.test(root)), 'Use a local path.');
  for (let parent = dirname(path); ; parent = dirname(parent)) {
    check(lstatSync(parent).isDirectory(), 'Use ordinary local directory parents.');
    if (parent === root) break;
  }
  const before = lstatSync(path);
  check(before.isFile() && before.size <= limit, 'Use regular synthetic inputs within the size limit.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const same = other => other.isFile() && ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].every(key => before[key] === other[key]);
    check(same(fstatSync(fd)), 'Input changed before reading.');
    const bytes = Buffer.alloc(before.size + 1);
    let offset = 0;
    for (let n; offset < bytes.length && (n = readSync(fd, bytes, offset, bytes.length - offset)) > 0;) offset += n;
    check(offset === before.size && same(fstatSync(fd)) && same(lstatSync(path)), 'Input changed while reading.');
    return bytes.subarray(0, offset);
  } finally { closeSync(fd); }
}

function decode(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text);
  const stack = [];
  for (const [, quoted, colon, bracket] of text.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?|([{}\[\]])/gs)) {
    if (colon) {
      const key = JSON.parse(quoted);
      const keys = stack.at(-1);
      check(!keys.has(key), 'Duplicate JSON key.');
      keys.add(key);
    } else if (bracket === '{' || bracket === '[') {
      check(stack.length < 8, 'Record nested too deeply.');
      stack.push(new Set());
    } else if (bracket) stack.pop();
  }
  return data;
}

function replay(bytes, pins) {
  const input = decode(bytes);
  check(shape(input, ['kind', 'schemaVersion', 'pins', 'findingId', 'frozenAt', 'responseRevealedAt', 'reconciledAt', 'assessments', 'revisions']) &&
    input.kind === 'synthetic-stable-finding-coverage' && input.schemaVersion === 1 && id(input.findingId) &&
    shape(input.pins, roles) && roles.every(role => input.pins[role] === pins[role]) &&
    Array.isArray(input.assessments) && input.assessments.length === 2 &&
    Array.isArray(input.revisions) && input.revisions.length === 2, 'Invalid record or synthetic artifact pins.');
  const step = value => Number.isInteger(value) && value >= 1 && value <= 32;
  check(step(input.frozenAt) && step(input.responseRevealedAt) && input.frozenAt < input.responseRevealedAt &&
    step(input.reconciledAt), 'Invalid freeze, disclosure or reconciliation order.');
  const assessments = input.assessments.map(row => {
    check(shape(row, ['reviewerId', 'modelId', 'execution', 'lens', 'findingId', 'artifact', 'artifactSha256', 'criteriaSha256',
      'completedAt', 'responseSeenAt', 'declaredBlind', 'covered', 'verdict']) && id(row.reviewerId) && id(row.modelId) &&
      ['separate-session', 'same-model-fallback', 'self-check'].includes(row.execution) && id(row.lens) &&
      row.findingId === input.findingId && roles.slice(0, 4).includes(row.artifact) && row.artifactSha256 === pins[row.artifact] &&
      row.criteriaSha256 === pins.criteria && step(row.completedAt) && input.frozenAt < row.completedAt && row.completedAt < input.reconciledAt &&
      (row.responseSeenAt === null || step(row.responseSeenAt)) && typeof row.declaredBlind === 'boolean' &&
      Array.isArray(row.covered) && row.covered.length <= scopes.length && row.covered.every(scope => scopes.includes(scope)) &&
      new Set(row.covered).size === row.covered.length && ['open', 'closed'].includes(row.verdict),
    'Expected two exact-artifact judgments before reconciliation.');
    const exposure = Math.min(row.responseSeenAt ?? Infinity, input.responseRevealedAt);
    return { ...row, blinding: exposure <= row.completedAt ? 'unblinded' : row.declaredBlind ? 'declared-blind' : 'not-declared',
      unchecked: scopes.filter(scope => !row.covered.includes(scope)) };
  });
  const [first, second] = assessments;
  const sameArtifact = first.artifact === second.artifact;
  check(first.reviewerId !== second.reviewerId && first.completedAt !== second.completedAt &&
    (second.execution !== 'same-model-fallback' || (first.modelId === second.modelId && first.completedAt < second.completedAt &&
      first.execution === 'separate-session' && sameArtifact && first.artifact.startsWith('current-'))) &&
    first.execution !== 'same-model-fallback', 'Inconsistent assessment labels, sequence, artifact, or fallback model.');
  const revisions = input.revisions.map((row, index) => {
    check(shape(row, ['sourceSha256', 'wording', 'unsupportedClaim', 'score']) &&
      row.sourceSha256 === pins[index ? 'current-source' : 'prior-source'] &&
      ['open', 'fixed'].includes(row.wording) && typeof row.unsupportedClaim === 'boolean' &&
      Number.isInteger(row.score) && row.score >= 0 && row.score <= 100, 'Invalid pinned revision declaration.');
    return row;
  });
  const unsupportedRegression = !revisions[0].unsupportedClaim && revisions[1].unsupportedClaim;
  const bothOnCurrentSource = assessments.every(row => row.artifact === 'current-source');
  const currentRenderCoverage = scopes.filter(scope => assessments.some(row => row.artifact === 'current-render' &&
    row.execution !== 'self-check' && row.covered.includes(scope)));
  return { schemaVersion: 1, recordSha256: hash(bytes), pins, revisions,
    retainedEarlierSourceSha256: unsupportedRegression ? pins['prior-source'] : null,
    unsupportedRegression, frozenAt: input.frozenAt, responseRevealedAt: input.responseRevealedAt, reconciledAt: input.reconciledAt,
    finding: { id: input.findingId, assessments, dissent: sameArtifact && first.verdict !== second.verdict,
      sameArtifactAgreement: sameArtifact && first.verdict === second.verdict },
    twoCurrentSourceJudgmentsBeforeReveal: bothOnCurrentSource && assessments.every(row => row.completedAt < input.responseRevealedAt),
    sameModel: first.modelId === second.modelId,
    uncheckedCurrentRenderScopes: scopes.filter(scope => !currentRenderCoverage.includes(scope)),
    independence: 'not-established',
    limits: 'Synthetic recorded declarations only. Does not verify semantics, exposure, timing, execution, evidence, rendering, identity, independence or readiness.' };
}

try {
  const [recordFile, recordPin, ...files] = process.argv.slice(2);
  check(recordFile && digest(recordPin) && files.length === roles.length,
    'Usage: check-review-stable-finding-coverage.mjs RECORD RECORD_SHA256 PRIOR_SOURCE CURRENT_SOURCE PRIOR_RENDER CURRENT_RENDER CRITERIA AUTHOR_RESPONSE');
  const bytes = read(recordFile, 16 * 1024);
  check(hash(bytes) === recordPin, 'Record does not match its separately frozen SHA-256.');
  const pins = Object.fromEntries(roles.map((role, index) => [role, hash(read(files[index], 1024))]));
  check(new Set(Object.values(pins)).size === roles.length, 'Use distinct bytes for each synthetic artifact role.');
  console.log(JSON.stringify(replay(bytes, pins), null, 2));
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid synthetic review JSON.' : error.code ? 'Could not read local synthetic inputs.' : error.message);
  process.exitCode = 2;
}
