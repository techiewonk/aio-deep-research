import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';

const maxBytes = 64 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}(?![\s\S])/.test(value);
const citationKey = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}(?![\s\S])/.test(value);
const text = (value, max) => typeof value === 'string' && value.length <= max && value.isWellFormed() &&
  Boolean(value.trim()) && !/[\p{Cc}\u{2028}\u{2029}]/u.test(value);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, names, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)), `Invalid ${label} fields.`);
}

function list(value, max, label, min = 0) {
  requireThat(Array.isArray(value) && value.length >= min && value.length <= max, `Invalid ${label} list.`);
  return value;
}

function readPinned(path, pin, label) {
  requireThat(path && !/^[\\/]{2}|:\/\//.test(path) && !path.replace(/^[A-Za-z]:/, '').includes(':'), 'Use trusted local paths.');
  const before = lstatSync(path);
  requireThat(before.isFile() && before.size <= maxBytes, `${label}: expected a regular file of at most 64 KiB.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const stat = fstatSync(fd);
    requireThat(stat.isFile() && stat.dev === before.dev && stat.ino === before.ino && stat.size === before.size,
      `${label}: file changed before reading.`);
    const buffer = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const n = readSync(fd, buffer, length, buffer.length - length, null);
      if (!n) break;
      length += n;
    }
    const after = fstatSync(fd);
    requireThat(length === stat.size && after.size === stat.size && after.mtimeMs === stat.mtimeMs && after.ctimeMs === stat.ctimeMs,
      `${label}: file changed while reading.`);
    bytes = buffer.subarray(0, length);
  } finally { closeSync(fd); }
  requireThat(sha(bytes) === pin, `${label}: SHA-256 pin mismatch.`);
  let raw;
  try { raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error(`${label}: invalid UTF-8.`); }
  const value = JSON.parse(raw);
  // JSON grammar was checked above. Decode member names before comparing them.
  const stack = [];
  for (const [token, member] of raw.matchAll(/("(?:[^"\\]|\\.)*")[ \t\r\n]*:|"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    if (member) {
      const key = JSON.parse(member);
      const names = stack.at(-1);
      requireThat(!names.has(key), `${label}: duplicate JSON member.`);
      names.add(key);
    } else if (token === '{' || token === '[') {
      requireThat(stack.length < 8, `${label}: JSON nesting exceeds 8 levels.`);
      stack.push(token === '{' ? new Set() : null);
    } else if (token === '}' || token === ']') stack.pop();
  }
  return value;
}

function record(value, kind, names) {
  fields(value, ['schemaVersion', 'kind', ...names], kind);
  requireThat(value.schemaVersion === 1 && value.kind === kind, `Expected ${kind} version 1.`);
  return value;
}

function check(corpus, plan, review, pins) {
  record(corpus, 'frozen-citation-corpus', ['citationKeys']);
  const keys = list(corpus.citationKeys, 128, 'held citation key', 1);
  requireThat(keys.every(citationKey) && new Set(keys.map(key => key.toLowerCase())).size === keys.length,
    'Expected distinct held citation keys without case collisions.');
  const held = new Set(keys);
  record(plan, 'frozen-section-citation-plan', ['corpusSha256', 'sections']);
  requireThat(plan.corpusSha256 === pins.corpus, 'Plan does not name the pinned corpus revision.');
  record(review, 'frozen-section-citation-review', ['corpusSha256', 'planSha256', 'reviewerId', 'decision']);
  requireThat(digest(review.corpusSha256) && digest(review.planSha256) && id(review.reviewerId) &&
    ['accepted', 'pending', 'declined'].includes(review.decision), 'Invalid review declaration.');
  const reviewCurrent = review.planSha256 === pins.plan && review.corpusSha256 === pins.corpus;
  const reviewBlockers = !reviewCurrent ? ['stale-review'] : review.decision === 'accepted' ? [] : ['accepted-review-required'];

  const h3Ids = new Set();
  const used = new Set();
  const chapters = new Map();
  const occurrences = new Map();
  const sections = list(plan.sections, 64, 'H3', 1).map(section => {
    fields(section, ['chapterId', 'h3Id', 'hook', 'intendedClaim', 'allowedKeys', 'citations', 'suggestedKeys'], 'H3');
    const { chapterId, h3Id, hook, intendedClaim } = section;
    requireThat(id(chapterId) && id(h3Id) && !h3Ids.has(h3Id) && text(hook, 256) && text(intendedClaim, 512), 'Invalid or duplicate H3 declaration.');
    h3Ids.add(h3Id);
    const allowed = list(section.allowedKeys, 32, 'allowed key');
    requireThat(new Set(allowed).size === allowed.length && allowed.every(key => held.has(key)), 'Allowed keys must be distinct held keys.');
    const scope = new Set(allowed);
    const chapter = chapters.get(chapterId) ?? { direct: new Set(), indirect: new Set() };
    chapters.set(chapterId, chapter);
    const direct = [];
    const indirect = [];
    const misaligned = [];
    const scopeViolations = [];
    const seen = new Set();
    const cited = new Set();
    for (const citation of list(section.citations, 32, 'citation occurrence')) {
      fields(citation, ['key', 'locator', 'judgment'], 'citation occurrence');
      const { key, locator, judgment } = citation;
      const pair = JSON.stringify([key, locator]);
      requireThat(citationKey(key) && text(locator, 128) && ['direct', 'indirect', 'misaligned'].includes(judgment) &&
        !seen.has(pair), 'Invalid citation occurrence or duplicate key and locator in H3.');
      seen.add(pair);
      cited.add(key);
      const occurrence = { key, locator };
      const inScope = scope.has(key);
      if (!inScope) scopeViolations.push({ ...occurrence, code: held.has(key) ? 'out-of-scope-key' : 'unheld-key' });
      if (judgment === 'misaligned') misaligned.push(occurrence);
      if (held.has(key)) {
        used.add(key);
        if (!occurrences.has(key)) occurrences.set(key, []);
        occurrences.get(key).push({ chapterId, h3Id, locator, judgment, inScope });
      }
      if (inScope && judgment !== 'misaligned') {
        (judgment === 'direct' ? direct : indirect).push(occurrence);
        chapter[judgment].add(key);
      }
    }
    const suggestedKeys = list(section.suggestedKeys, 32, 'suggested key');
    requireThat(new Set(suggestedKeys).size === suggestedKeys.length && suggestedKeys.every(key => held.has(key) && !cited.has(key)),
      'Suggestions must be distinct held keys not already cited in this H3.');
    const evidence = direct.length ? 'direct' : indirect.length ? 'indirect' : 'absent';
    const route = { direct: 'bind', indirect: 'verify-or-narrow', absent: 'block' }[evidence];
    const blockers = [...reviewBlockers];
    if (scopeViolations.length) blockers.push('citation-scope-violation');
    if (misaligned.length) blockers.push('misaligned-citation');
    if (evidence !== 'direct') blockers.push('direct-support-required');
    return { chapterId, h3Id, hook, intendedClaim, evidence, route, draftClearance: blockers.length === 0,
      blockers, direct, indirect, misaligned, scopeViolations, suggestedKeys };
  });
  return {
    kind: 'frozen-section-citation-coverage', schemaVersion: 1, pins, reviewCurrent, reviewDecision: review.decision,
    sections,
    unusedKeys: keys.filter(key => !used.has(key)),
    chapters: [...chapters].map(([chapterId, { direct, indirect }]) => ({ chapterId,
      directKeys: [...direct], indirectKeys: [...indirect], indirectOnly: !direct.size && indirect.size > 0 })),
    repeatedSources: [...occurrences].filter(([, rows]) => new Set(rows.map(row => row.h3Id)).size > 1)
      .map(([key, locations]) => ({ key, locations })),
  };
}

try {
  const args = process.argv.slice(2);
  const [corpusPath, corpusPin, planPath, planPin, reviewPath, reviewPin] = args;
  requireThat(args.length === 6 && [corpusPin, planPin, reviewPin].every(digest),
    'Usage: check-frozen-section-citation-coverage.mjs CORPUS CORPUS_SHA256 PLAN PLAN_SHA256 REVIEW REVIEW_SHA256');
  const report = check(readPinned(corpusPath, corpusPin, 'Corpus'), readPinned(planPath, planPin, 'Plan'),
    readPinned(reviewPath, reviewPin, 'Review'), { corpus: corpusPin, plan: planPin, review: reviewPin });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.sections.every(section => section.draftClearance) ? 0 : 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON record.' : error.code ? 'Could not read a regular local file.' : error.message);
  process.exitCode = 2;
}
