import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const requirePin = (bytes, pin) => requireThat(sha(bytes) === pin, 'revision mismatch');

// Only the deliberately small Markdown dialect used in the replay (not a Markdown parser).
export function documentReview(bytes, pin, illustration, descriptionReview = null) {
  requirePin(bytes, pin);
  const source = bytes.toString('utf8');
  const anchors = new Set([...source.matchAll(/^<a id="([\w-]+)"><\/a>$/gm)].map(([, id]) => `#${id}`));
  const row = /^\|[^|]+\|[^|]+\|$/;
  const separator = /^\| *-{3,} *\| *-{3,} *\|$/;
  const findings = [];
  const checks = [];
  const record = (kind, locator, result, disposition) => {
    const row = { kind, locator, disposition, result };
    checks.push(row);
    if (result !== 'pass') findings.push(row);
  };
  const mechanical = (kind, locator, failed) => record(kind, locator, failed ? 'finding' : 'pass', 'mechanical');
  let level = 0;
  source.split('\n').forEach((line, i, lines) => {
    const locator = `line ${i + 1}`;
    const heading = /^(#{1,6}) /.exec(line);
    if (heading) {
      mechanical('heading', locator, heading[1].length > level + 1);
      level = heading[1].length;
    }
    const link = /^\[[^\]]+\]\((#[\w-]+)\)$/.exec(line);
    if (link) mechanical('local-link', locator, !anchors.has(link[1]));
    if (row.test(line) && !row.test(lines[i - 1] ?? '')) {
      mechanical('table-header', locator, !separator.test(lines[i + 1] ?? ''));
    }
    const image = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line);
    if (image) {
      requireThat(image[2] === illustration.path, 'illustration not in fixture scope');
      const matchedReview = descriptionReview?.revision === pin && descriptionReview.locator === locator &&
        descriptionReview.reviewedDescription === image[1];
      record('alt-text', locator, image[1] !== illustration.reviewDescription ? 'finding' :
        matchedReview ? 'pass' : 'review-pending', 'author-review');
    }
  });
  return { revision: pin, findings, checks };
}

// Inspect literal source declarations, not a rendered DOM or assistive-technology output.
export function tableReview(bytes, pin) {
  requirePin(bytes, pin);
  const html = bytes.toString('utf8');
  const headers = new Set([...html.matchAll(/<th id="([\w-]+)"(?: [^>]*)?>/g)].map(([, id]) => id));
  const values = [...html.matchAll(/<td id="([\w-]+)" headers="([\w -]+)">(\d+)<\/td>/g)]
    .map(([, id, refs, value]) => ({ locator: `#${id}`, refs: refs.split(' '), value }));
  const sortHeaders = [...html.matchAll(/<th id="([\w-]+)"([^>]*)><button data-sort="(ascending|descending)">/g)];
  requireThat(headers.size >= 2 && values.length > 0 && sortHeaders.length > 0, 'table outside fixture scope');
  const findings = values.flatMap(({ locator, refs }) => {
    const missing = refs.filter(id => !headers.has(id));
    return missing.length ? [{ kind: 'header-association', locator, missing }] : [];
  });
  for (const [, id, attrs, direction] of sortHeaders) {
    if (!attrs.includes(` aria-sort="${direction}"`)) findings.push({ kind: 'sort-state-not-exposed', locator: `#${id}`, direction });
  }
  return { revision: pin, findings, values: values.map(({ locator, value }) => ({ locator, value })) };
}

// First-party, bounded stored ZIP only. Never extracts to disk or follows relationships.
const MAX_BYTES = 64 * 1024;
const MAX_PARTS = 12;
const signatures = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 };
export function fixtureZip(parts) {
  const locals = [], directory = [];
  let offset = 0;
  for (const [key, xml] of Object.entries(parts)) {
    const name = Buffer.from(key), data = Buffer.from(xml);
    const l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(signatures.local); c.writeUInt32LE(signatures.central);
    l.writeUInt16LE(20, 4); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
    l.writeUInt16LE(33, 12); c.writeUInt16LE(33, 14);
    l.writeUInt32LE(crc32(data), 14); c.writeUInt32LE(crc32(data), 16);
    for (const at of [18, 22]) l.writeUInt32LE(data.length, at);
    for (const at of [20, 24]) c.writeUInt32LE(data.length, at);
    l.writeUInt16LE(name.length, 26); c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    locals.push(l, name, data); directory.push(c, name);
    offset += l.length + name.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(signatures.end);
  end.writeUInt16LE(directory.length / 2, 8); end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

function storedParts(zip) {
  requireThat(Buffer.isBuffer(zip) && zip.length >= 22 && zip.length <= MAX_BYTES, 'ZIP fixture size');
  const parts = Object.create(null);
  let p = 0;
  while (p + 30 <= zip.length && zip.readUInt32LE(p) === signatures.local) {
    requireThat(Object.keys(parts).length < MAX_PARTS && zip.readUInt32LE(p + 6) === 0 &&
      zip.readUInt16LE(p + 28) === 0, 'unsupported ZIP fixture features');
    const size = zip.readUInt32LE(p + 18);
    const start = p + 30 + zip.readUInt16LE(p + 26), end = start + size;
    requireThat(end <= zip.length && size === zip.readUInt32LE(p + 22), 'ZIP part size');
    const name = zip.toString('ascii', p + 30, start), bytes = zip.subarray(start, end);
    requireThat(/^[\w./\[\]-]+$/.test(name) && !Object.hasOwn(parts, name) &&
      zip.readUInt32LE(p + 14) === crc32(bytes), 'invalid ZIP part');
    parts[name] = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    p = end;
  }
  // Validate the central directory too by matching the sole supported layout byte-for-byte.
  requireThat(zip.equals(fixtureZip(parts)) && typeof parts['word/document.xml'] === 'string', 'unsupported ZIP fixture layout');
  return parts;
}

const paragraphs = xml => [...xml.matchAll(/<w:p>(.*?)<\/w:p>/gs)].map(([, body]) => body);
const text = xml => [...xml.matchAll(/<w:(?:t|delText)>([^<]*)<\/w:(?:t|delText)>/g)].map(([, value]) => value).join('');
const revisionTags = /<w:(ins|del) w:id="(\d+)" w:author="([\w -]+)">(.*?)<\/w:\1>/gs;
function projection(xml, kept) {
  const lines = paragraphs(xml).map(p => text(p.replace(revisionTags, (_, tag, id, author, body) => tag === kept ? body : '')));
  return `${lines.join('\n')}\n`;
}

export function trackedReview({ candidate, baseline, candidatePin, baselinePin, intended, reportedCount, promisedText }) {
  requirePin(candidate, candidatePin);
  requirePin(baseline, baselinePin);
  const xml = storedParts(candidate)['word/document.xml'];
  const old = storedParts(baseline)['word/document.xml'];
  const native = [...xml.matchAll(revisionTags)].map(([, kind, id, author, body]) => ({ kind, id, author, text: text(body) }));
  const unsupported = source => (source.match(/<w:(?:ins|del)\b/g) ?? []).length !== [...source.matchAll(revisionTags)].length;
  requireThat(!unsupported(xml) && !unsupported(old) && ![...old.matchAll(revisionTags)].length, 'unsupported fixture revisions');
  const accepted = projection(xml, 'ins');
  const rejected = native.length ? projection(xml, 'del') : projection(old, 'del');
  const beforeLines = rejected.trimEnd().split('\n'), afterLines = accepted.trimEnd().split('\n');
  requireThat(beforeLines.length === afterLines.length, 'fixture must retain paragraph alignment');
  const inferred = native.length ? [] : afterLines.flatMap((after, i) => {
    const before = beforeLines[i];
    return before === after ? [] : [{ paragraph: i + 1, before, after, author: 'unknown' }];
  });
  const snapshots = Object.fromEntries([['acceptAll', accepted], ['rejectAll', rejected]].map(([key, value]) => {
    const actual = sha(value);
    return [key, { expected: intended[key], actual, matches: actual === intended[key] }];
  }));
  const count = value => Number(/^Count: (\d+)\.$/m.exec(value)?.[1]);
  const before = count(rejected), after = count(accepted);
  requireThat(Number.isSafeInteger(before) && Number.isSafeInteger(after), 'missing fixture count');
  return { candidatePin, baselinePin, mode: native.length ? 'native-tags' : 'inferred-comparison', native, inferred, snapshots,
    number: { before, after, changed: before !== after, reported: reportedCount, wrongReport: after !== reportedCount },
    promise: { exactText: promisedText, fulfilled: accepted.split('\n').includes(promisedText) } };
}

export function disposition({ candidate, revision, locator, observedText, reviewerInference, authorCounterevidence, rationale, proposedAction }) {
  requirePin(candidate, revision);
  const excerpt = candidate.toString('utf8').split('\n')[locator.line - 1];
  requireThat(excerpt === observedText, 'observation does not match the cited line');
  requireThat(['disputed', 'mutually-recorded'].includes(rationale), 'unknown rationale state');
  return { revision, locator, observedText, reviewerInference, authorCounterevidence, rationale, proposedAction,
    agreedAction: rationale === 'mutually-recorded' ? proposedAction : null };
}

// Local record reconciliation only: actor IDs and evidence contents are supplied declarations.
export function reconcile(assignments, deliveries) {
  requireThat(new Set(assignments.map(row => row.id)).size === assignments.length &&
    new Set(deliveries.map(row => row.id)).size === deliveries.length &&
    deliveries.every(row => assignments.some(a => a.id === row.id)), 'ambiguous or unassigned delivery');
  return assignments.map(assignment => {
    const { id, revision, requirement, producerId, rollback, rationale, amendmentStatus } = assignment;
    const delivered = deliveries.find(row => row.id === id);
    const delivery = delivered ? { revision: delivered.revision, actualRevision: sha(delivered.artifact),
      review: delivered.review, evidenceSha256: delivered.evidence ? sha(delivered.evidence) : null } : null;
    const rollbackVerified = delivered?.rollbackEvidence && rollback?.evidenceSha256 &&
      sha(delivered.rollbackEvidence) === rollback.evidenceSha256 && rollback.restoredRevision === revision &&
      delivery.actualRevision === revision;
    const review = delivery?.review;
    const evidenceMatches = delivered?.evidence && delivery.evidenceSha256 === review?.evidenceSha256 &&
      review.assignmentId === id && review.revision === revision && review.result === 'matches' &&
      delivered.evidence.toString('utf8') === `${JSON.stringify({ assignmentId: id, revision,
        reviewerId: review.reviewerId, observedText: delivered.artifact.toString('utf8') })}\n`;
    const reason = rollback?.claimedClosed && !rollbackVerified ? 'rollback-unverified' :
      !delivery ? 'omitted' :
      delivery.revision !== revision || delivery.actualRevision !== revision ? 'revision-mismatch' :
      !delivery.review?.reviewerId || delivery.review.reviewerId === producerId || delivery.review.kind !== 'independent' ? 'independent-review-missing' :
      !evidenceMatches ? 'evidence-unverified' : null;
    return { id, assignment: { revision, requirement, producerId, rationale, amendmentStatus, rollback }, delivery,
      status: reason ? 'open' : 'reconciled', reason };
  });
}

function protectedAnchors(parts) {
  const xml = parts['word/document.xml'];
  const capture = regex => [...xml.matchAll(regex)].map(match => match.slice(1));
  const relationships = parts['word/_rels/document.xml.rels'] ?? '';
  return {
    tracked: capture(revisionTags).map(([type, id, author]) => ({ type, id, author })),
    headings: capture(/<w:pPr><w:outlineLvl w:val="(\d+)"\/><\/w:pPr>/g).flat(),
    comments: capture(/<w:(commentRangeStart|commentRangeEnd|commentReference) w:id="(\d+)"\/>/g),
    chartLinks: capture(/<c:chart\b[^>]* r:id="([\w-]+)"\/>/g).flat().map(id => ({ id,
      target: [...relationships.matchAll(/<Relationship Id="([\w-]+)" Type="[^\"]+\/chart" Target="([^\"]+)"\/>/g)]
        .find(([, relId]) => id === relId)?.[2] ?? null })),
    relationshipSha256: sha(relationships),
  };
}

export function copyReview({ original, originalPin, candidate, candidatePin, scope }) {
  requirePin(original, originalPin);
  requirePin(candidate, candidatePin);
  const base = storedParts(original), copy = storedParts(candidate), doc = 'word/document.xml';
  const expectedBefore = `<w:p><w:r><w:t>${scope.before}</w:t></w:r></w:p>`;
  const expectedAfter = `<w:p><w:r><w:t>${scope.after}</w:t></w:r></w:p>`;
  requireThat(scope.before !== scope.after && [scope.before, scope.after].every(s => /^[A-Za-z .]+$/.test(s)), 'invalid fixture scope');
  const anchor = paragraphs(base[doc]).map(body => `<w:p>${body}</w:p>`);
  requireThat(anchor[scope.paragraph - 1] === expectedBefore && anchor.filter(p => p === expectedBefore).length === 1,
    'uniquely located editable paragraph required');
  const before = protectedAnchors(base), after = protectedAnchors(copy);
  const differences = Object.keys(before).filter(key => !same(before[key], after[key]));
  if (!same(Object.keys(base).filter(p => p !== doc).sort(), Object.keys(copy).filter(p => p !== doc).sort()) ||
      Object.keys(base).some(p => p !== doc && base[p] !== copy[p])) differences.push('package-parts');
  if (base[doc].replace(expectedBefore, expectedAfter) !== copy[doc]) differences.push('outside-scoped-edit');
  return { originalPin, candidatePin, before, after, differences,
    status: differences.length ? 'rejected' : 'matches-local-scope' };
}
