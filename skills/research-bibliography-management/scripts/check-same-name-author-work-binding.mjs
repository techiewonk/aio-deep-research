import { createHash } from 'node:crypto';

const MAX_SNAPSHOT_BYTES = 16_384;
const exact = (value, fields) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === fields.length &&
  fields.every(field => Object.hasOwn(value, field));
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);
const text = value => typeof value === 'string' && value.length <= 120 && value.length > 0 &&
  value === value.trim() && !/[\p{Cc}\p{Cs}]/u.test(value);
const orcid = value => matches(value, /^synthetic-orcid:[0-9]{4}(?:-[0-9]{4}){2}-[0-9]{3}[0-9X](?![\s\S])/u);
const workId = value => matches(value, /^synthetic-work:[a-z0-9-]{1,40}(?![\s\S])/u);
const reviewerId = value => matches(value, /^synthetic-reviewer:[a-z0-9-]{1,40}(?![\s\S])/u);
const month = value => matches(value, /^[0-9]{4}-(?:0[1-9]|1[0-2])(?![\s\S])/u);
const pair = (work, person) => JSON.stringify([work, person]);

function validAuthor(author) {
  return exact(author, ['orcid', 'name', 'affiliations']) && orcid(author.orcid) && text(author.name) &&
    Array.isArray(author.affiliations) && author.affiliations.length >= 1 && author.affiliations.length <= 8 &&
    author.affiliations.every(claim => exact(claim, ['month', 'organization', 'locator']) &&
      month(claim.month) && text(claim.organization) && text(claim.locator));
}

// This bounded replay does not authenticate identities or read a provider/exporter.
export function checkSameNameAuthorWorkBinding(bytes, expectedSha256) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 1 || bytes.byteLength > MAX_SNAPSHOT_BYTES) {
    throw new Error('Expected 1–16384 snapshot bytes.');
  }
  const held = Buffer.from(bytes);
  const snapshotSha256 = createHash('sha256').update(held).digest('hex');
  if (snapshotSha256 !== expectedSha256) throw new Error('Snapshot SHA-256 mismatch.');
  const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(held);
  const snapshot = JSON.parse(source);
  // Restrict the replay format to compact JSON + LF; this also rejects duplicate object members.
  if (`${JSON.stringify(snapshot)}\n` !== source) throw new Error('Expected compact JSON plus one LF.');
  if (!exact(snapshot, ['schemaVersion', 'authors', 'works', 'reviews']) || snapshot.schemaVersion !== 1) {
    throw new Error('Invalid binding snapshot schema.');
  }
  const { authors, works, reviews } = snapshot;
  if (!Array.isArray(authors) || authors.length !== 2 || !authors.every(validAuthor) ||
      authors[0].orcid === authors[1].orcid || authors[0].name !== authors[1].name) {
    throw new Error('Expected two homonyms with distinct synthetic ORCIDs and dated affiliations.');
  }
  const people = new Set(authors.map(author => author.orcid));
  if (!Array.isArray(works) || works.length < 1 || works.length > 16) throw new Error('Expected 1–16 candidate works.');
  const seenWorks = new Set();
  const candidates = new Map();
  let overlap = false;
  for (const work of works) {
    if (!exact(work, ['workId', 'title', 'candidateOrcids']) || !workId(work.workId) || !text(work.title) ||
        seenWorks.has(work.workId) || !Array.isArray(work.candidateOrcids) ||
        work.candidateOrcids.length < 1 || work.candidateOrcids.length > 2 ||
        new Set(work.candidateOrcids).size !== work.candidateOrcids.length ||
        !work.candidateOrcids.every(id => people.has(id))) {
      throw new Error('Invalid or duplicate candidate work or author.');
    }
    seenWorks.add(work.workId);
    overlap ||= work.candidateOrcids.length === 2;
    for (const id of work.candidateOrcids) candidates.set(pair(work.workId, id), { workId: work.workId, orcid: id });
  }
  if (!overlap) throw new Error('Expected an overlapping candidate work.');
  if (!Array.isArray(reviews) || reviews.length > candidates.size) throw new Error('Invalid review list.');
  const decisions = new Map();
  for (const review of reviews) {
    if (!exact(review, ['workId', 'orcid', 'reviewerId', 'decision', 'locator']) ||
        !workId(review.workId) || !orcid(review.orcid) || !reviewerId(review.reviewerId) ||
        !['approved', 'rejected'].includes(review.decision) || !text(review.locator)) {
      throw new Error('Invalid work-to-person review.');
    }
    const key = pair(review.workId, review.orcid);
    if (!candidates.has(key) || decisions.has(key)) throw new Error('Review must bind one unique exact candidate pair.');
    decisions.set(key, review);
  }
  const withheld = [];
  const exportLinks = [];
  for (const [key, candidate] of candidates) {
    const review = decisions.get(key);
    if (review?.decision === 'approved') exportLinks.push(candidate);
    else withheld.push({ ...candidate, reason: review ? 'rejected' : 'unreviewed' });
  }
  return { snapshotSha256, authors, works, reviews, withheld, exportLinks };
}
