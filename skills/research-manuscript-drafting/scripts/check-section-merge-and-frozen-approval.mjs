import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';

const id = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(s);
const digest = s => typeof s === 'string' && s.length === 64 && /^[a-f0-9]+$/u.test(s);
const text = s => typeof s === 'string' && s.length <= 240 && s.isWellFormed() && s.trim() && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(s);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function check(ok, message) { if (!ok) throw new Error(message); }
function fields(row, keys, label) {
  check(row && typeof row === 'object' && !Array.isArray(row) && Object.keys(row).length === keys.length &&
    keys.every(key => Object.hasOwn(row, key)), `Invalid ${label} fields.`);
}
function list(items, min, max, label) {
  check(Array.isArray(items) && items.length >= min && items.length <= max, `Invalid ${label} length.`);
  return items;
}
function unique(items, key, label) {
  check(new Set(items.map(key)).size === items.length, `Duplicate ${label}.`);
}
function pinned(path, pin) {
  check(path && !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:/, '').includes(':') && digest(pin),
    'Expected a trusted local path and a SHA-256 pin.');
  const before = lstatSync(path);
  check(before.isFile() && before.size <= 65536, 'Expected a regular file of at most 64 KiB.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.ino === before.ino && stat.dev === before.dev && stat.size === before.size,
      'File changed before reading.');
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const count = readSync(fd, buffer, size, buffer.length - size, null);
      if (!count) break;
      size += count;
    }
    const after = fstatSync(fd);
    check(size === stat.size && after.size === size && after.mtimeMs === stat.mtimeMs && after.ctimeMs === stat.ctimeMs,
      'File changed while reading.');
    bytes = buffer.subarray(0, size);
  } finally { closeSync(fd); }
  check(hash(bytes) === pin, 'SHA-256 pin mismatch.');
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const parsed = JSON.parse(raw);
  const stack = [];
  for (const [token, key] of raw.matchAll(/("(?:[^"\\]|\\.)*")[ \t\r\n]*:|"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    if (key !== undefined) {
      const name = JSON.parse(key);
      check(!stack.at(-1).has(name), 'Duplicate JSON member.');
      stack.at(-1).add(name);
    } else if (token === '{' || token === '[') {
      check(stack.length < 12, 'JSON nesting exceeds 12 levels.');
      stack.push(new Set());
    } else if (token === '}' || token === ']') stack.pop();
  }
  return parsed;
}

function plan(path, pin) {
  const row = pinned(path, pin);
  fields(row, ['kind', 'schemaVersion', 'taxonomy', 'chapters', 'sourceIds'], 'plan');
  check(row.kind === 'section-merge-plan' && row.schemaVersion === 1, 'Expected a version 1 section-merge-plan.');
  list(row.sourceIds, 0, 64, 'source');
  check(row.sourceIds.every(id), 'Invalid source ID.');
  unique(row.sourceIds, x => x, 'source ID');
  for (const leaf of list(row.taxonomy, 1, 8, 'taxonomy')) {
    fields(leaf, ['chapterId', 'label'], 'taxonomy leaf');
    check(id(leaf.chapterId) && text(leaf.label), 'Invalid taxonomy leaf.');
  }
  const h3s = [], needs = [], claims = [];
  for (const h2 of list(row.chapters, 1, 8, 'chapter')) {
    fields(h2, ['id', 'synthesis', 'lead', 'subsections'], 'chapter');
    check(id(h2.id) && (h2.synthesis === null || text(h2.synthesis)), 'Invalid chapter identity or synthesis.');
    const subsectionIds = [];
    for (const h3 of list(h2.subsections, 1, 12, 'subsection')) {
      fields(h3, ['id', 'focus', 'needs', 'claims'], 'subsection');
      check(id(h3.id) && text(h3.focus), 'Invalid subsection ID or focus.');
      subsectionIds.push(h3.id);
      h3s.push(h3);
      for (const need of list(h3.needs, 1, 12, 'evidence need')) {
        fields(need, ['id', 'request'], 'evidence need');
        check(id(need.id) && text(need.request), 'Invalid evidence need.');
        needs.push(need);
      }
      for (const claim of list(h3.claims, 0, 24, 'claim')) {
        fields(claim, ['id', 'kind', 'needIds', 'bindings'], 'claim');
        check(id(claim.id) && ['single', 'comparison'].includes(claim.kind), 'Invalid claim ID or kind.');
        list(claim.needIds, claim.kind === 'comparison' ? 2 : 1, 12, 'claim need');
        check(claim.needIds.every(key => h3.needs.some(need => need.id === key)), 'Claim need is outside its subsection.');
        unique(claim.needIds, x => x, 'claim need');
        for (const binding of list(claim.bindings, 0, 24, 'claim binding')) {
          fields(binding, ['needId', 'sourceId', 'tier'], 'claim binding');
          check(claim.needIds.includes(binding.needId) && row.sourceIds.includes(binding.sourceId) &&
            ['title', 'full'].includes(binding.tier), 'Invalid evidence binding.');
        }
        unique(claim.bindings, b => JSON.stringify([b.needId, b.sourceId]), 'claim binding pair');
        claims.push(claim);
      }
    }
    if (h2.lead !== null) {
      fields(h2.lead, ['obligation', 'subsectionIds'], 'lead');
      check(text(h2.lead.obligation) && equal(h2.lead.subsectionIds, subsectionIds), 'Lead must reference all H3 IDs in chapter order.');
    }
  }
  unique(row.chapters, x => x.id, 'chapter ID');
  unique(h3s, x => x.id, 'subsection ID');
  unique(needs, x => x.id, 'evidence need ID');
  unique(claims, x => x.id, 'claim ID');
  check(equal(row.taxonomy.map(x => x.chapterId), row.chapters.map(x => x.id)), 'Taxonomy and skeleton chapter IDs must agree in order.');
  return row;
}

function merge(base, next, [left, right, into]) {
  const parent = base.chapters.find(h2 => h2.subsections.some(h3 => h3.id === left));
  const at = parent?.subsections.findIndex(h3 => h3.id === left);
  check(parent && parent.subsections[at + 1]?.id === right, 'Merge requires two adjacent H3s in one chapter, in plan order.');
  check(id(into) && !base.chapters.some(h2 => h2.subsections.some(h3 => h3.id === into)), 'Merge requires a new H3 ID.');
  const [a, b] = parent.subsections.slice(at, at + 2);
  const h3 = next.chapters.find(h2 => h2.id === parent.id)?.subsections[at];
  check(h3?.id === into, 'Merged H3 must replace the pair in place.');
  const expected = structuredClone(base);
  const target = expected.chapters.find(h2 => h2.id === parent.id);
  target.subsections.splice(at, 2, { id: into, focus: h3.focus, needs: [...a.needs, ...b.needs], claims: [...a.claims, ...b.claims] });
  if (target.lead) target.lead.subsectionIds.splice(at, 2, into);
  check(equal(next, expected), 'Merge must preserve ordered needs, claims, bindings and all unrelated fields.');
  return {
    previousMapStatus: 'stale',
    idMap: base.chapters.flatMap(h2 => h2.subsections.map(({ id }) => ({ chapterId: h2.id, from: id, to: [left, right].includes(id) ? into : id }))),
    needMap: base.chapters.flatMap(h2 => h2.subsections.flatMap(h3 => h3.needs.map(({ id }) =>
      ({ needId: id, from: h3.id, to: [left, right].includes(h3.id) ? into : h3.id })))),
  };
}

const sourceMapping = plan => plan.chapters.flatMap(h2 => h2.subsections.map(h3 => ({
  chapterId: h2.id, subsectionId: h3.id, claims: h3.claims.map(({ id, needIds, bindings }) => ({ id, needIds, bindings })),
})));

function diagnose(plan) {
  const reuse = new Map();
  const unsupportedComparisons = [], overlaps = [];
  const chapters = plan.chapters.map(h2 => {
    const subsections = h2.subsections.map(h3 => {
      const cluster = new Set();
      const coverage = new Set();
      const claims = h3.claims.map(claim => {
        for (const { sourceId, needId, tier } of claim.bindings) {
          cluster.add(sourceId);
          if (!reuse.has(sourceId)) reuse.set(sourceId, new Set());
          reuse.get(sourceId).add(claim.id);
          if (tier === 'full') coverage.add(needId);
        }
        const missing = claim.needIds.filter(needId => !claim.bindings.some(b => b.needId === needId && b.tier === 'full'));
        if (claim.kind === 'comparison' && missing.length) unsupportedComparisons.push({ chapterId: h2.id, subsectionId: h3.id, claimId: claim.id, needIds: missing });
        return { id: claim.id, status: !missing.length ? 'full-declared' : claim.bindings.length ? 'limited' : 'blocked',
          missingEvidence: h3.needs.filter(need => missing.includes(need.id)) };
      });
      return { id: h3.id, sources: [...cluster].sort(), missingEvidence: h3.needs.filter(need => !coverage.has(need.id)), claims };
    });
    for (const [i, a] of subsections.entries()) for (const b of subsections.slice(i + 1)) {
      if (!a.sources.length || !equal(a.sources, b.sources)) continue;
      const [left, right] = [a, b].map(item => h2.subsections.find(h3 => h3.id === item.id));
      const exclusive = (x, y) => x.needs.filter(need => !y.needs.some(other => other.request === need.request));
      const limits = [exclusive(left, right), exclusive(right, left)];
      overlaps.push({ chapterId: h2.id, subsectionIds: [a.id, b.id], sourceIds: a.sources, distinction: limits.every(x => x.length) ?
        [a, b].map(({ id }, j) => ({ subsectionId: id, confineTo: limits[j] })) : null });
    }
    const retrievalRequired = subsections.some(h3 => h3.missingEvidence.length);
    return { id: h2.id, synthesis: h2.synthesis, lead: h2.lead, h2CardComplete: h2.synthesis !== null && h2.lead !== null,
      retrievalRequired, decomposition: retrievalRequired ? 'hold-for-retrieval' : 'no-declared-retrieval-gap', subsections };
  });
  const reusedSources = [...reuse].filter(([, claims]) => claims.size > 1)
    .map(([sourceId, claims]) => ({ sourceId, distinctClaims: claims.size, claimIds: [...claims] }));
  return { chapters, reusedSources, unsupportedComparisons, overlaps };
}

try {
  const [basePath, baseSha256, proposalPath, proposalSha256, reviewPath, reviewSha256, ...pair] = process.argv.slice(2);
  check(reviewSha256 && (pair.length === 0 || pair.length === 3),
    'Usage: check-section-merge-and-frozen-approval.mjs BASE BASE_SHA256 PROPOSAL PROPOSAL_SHA256 REVIEW REVIEW_SHA256 [LEFT RIGHT NEW_ID]');
  const base = plan(basePath, baseSha256);
  const proposal = plan(proposalPath, proposalSha256);
  const review = pinned(reviewPath, reviewSha256);
  fields(review, ['kind', 'schemaVersion', 'planSha256', 'reviewerId', 'decision'], 'review');
  check(review.kind === 'section-merge-review' && review.schemaVersion === 1 && review.planSha256 === baseSha256 &&
    id(review.reviewerId) && ['accepted', 'pending', 'declined'].includes(review.decision), 'Review must name the exact base and declare its decision.');
  const map = pair.length ? merge(base, proposal, pair) : null;
  const diagnostics = diagnose(proposal);
  const status = review.decision !== 'accepted' ? 'not-approved' : baseSha256 === proposalSha256 ? 'current' : 'stale';
  const approval = { status, requiresNewReview: status !== 'current', baseDecision: review.decision, reviewerId: review.reviewerId,
    taxonomyChanged: !equal(base.taxonomy, proposal.taxonomy),
    skeletonChanged: !equal(base.chapters.map(h2 => [h2.id, h2.subsections.map(h3 => [h3.id, h3.focus])]),
      proposal.chapters.map(h2 => [h2.id, h2.subsections.map(h3 => [h3.id, h3.focus])])),
    sourceMappingChanged: !equal(sourceMapping(base), sourceMapping(proposal)) };
  console.log(JSON.stringify({ kind: 'section-merge-preview', schemaVersion: 1, baseSha256, proposalSha256, reviewSha256,
    approval, merge: map, ...diagnostics, draftReady: false }, null, 2));
  if (status !== 'current' || diagnostics.unsupportedComparisons.length || diagnostics.overlaps.length ||
      diagnostics.chapters.some(h2 => !h2.h2CardComplete || h2.retrievalRequired ||
        h2.subsections.some(h3 => h3.claims.some(claim => claim.status !== 'full-declared')))) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON record.' : error.message);
  process.exitCode = 2;
}
