import { createHash } from 'node:crypto';

const maxMetadataBytes = 4096;
const maxIndexBytes = 16 * 1024;
const maxPassageBytes = 4000;
const maxSections = 16;
const text = value => typeof value === 'string' && value.length <= 512 && Boolean(value.trim());
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const ordinal = value => Number.isSafeInteger(value) && value > 0;
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);

// The caller supplies a trusted pin and a local reader for independently retained records.
// A null return means unavailable. Invalid records fail closed rather than becoming unknowns.
export function readHeldPaper({ paper, question, read }) {
  const { paperId, version, metadataSha256, headingsSha256 } = paper;
  const { id, query, kind } = question;
  if (!text(paperId) || !text(version) || !digest(metadataSha256) || typeof read !== 'function' ||
      !text(id) || !text(query) || !['identity', 'passages'].includes(kind)) {
    throw new Error('Invalid paper pin or question.');
  }
  const requested = kind === 'passages' && question.sectionIds;
  if (kind === 'passages' && (!digest(headingsSha256) || !Array.isArray(requested) ||
      !requested.length || requested.length > maxSections || !Array.from(requested).every(text) ||
      new Set(requested).size !== requested.length)) {
    throw new Error('A passage question requires a pinned heading index and unique section IDs.');
  }
  const sectionIds = requested ? [...requested] : [];
  const trace = [];
  function load(level, sha256, maxBytes, sectionId) {
    const key = { paperId, version, level, ...(sectionId === undefined ? {} : { sectionId }) };
    const bytes = read({ ...key });
    if (bytes == null) {
      trace.push({ ...key, sha256, status: 'unavailable' });
      return null;
    }
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > maxBytes) {
      throw new Error(`Invalid ${level} record size or type.`);
    }
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      throw new Error(`${level} record does not match the pinned digest.`);
    }
    const contents = decode(bytes);
    trace.push({ ...key, sha256, status: 'verified' });
    return contents;
  }
  function parseRecord(record, level) {
    const parsed = JSON.parse(record);
    if (parsed?.schemaVersion !== 1 || parsed.paperId !== paperId || parsed.version !== version) {
      throw new Error(`${level} record does not identify the pinned paper version.`);
    }
    return parsed;
  }

  const receipt = { schemaVersion: 1, paperId, version, question: { id, query, kind }, trace };
  const metadata = load('metadata', metadataSha256, maxMetadataBytes);
  if (metadata === null) throw new Error('Pinned paper metadata is unavailable.');
  const { title } = parseRecord(metadata, 'metadata');
  if (!text(title)) throw new Error('Invalid paper title.');
  receipt.metadata = { title };
  if (kind === 'identity') return { ...receipt, stopReason: 'identity-confirmed', sections: [] };

  const index = load('heading-index', headingsSha256, maxIndexBytes);
  const byId = new Map();
  if (index !== null) {
    const { sections } = parseRecord(index, 'heading-index');
    if (!Array.isArray(sections) || sections.length > maxSections) throw new Error('Invalid heading index.');
    for (const { sectionId, heading, page, paragraph, passageSha256 } of sections) {
      if (!text(sectionId) || !text(heading) || !ordinal(page) || !ordinal(paragraph) ||
          !digest(passageSha256) || byId.has(sectionId)) throw new Error('Invalid or duplicate heading index entry.');
      byId.set(sectionId, { locator: { heading, page, paragraph }, passageSha256 });
    }
  }
  const sections = sectionIds.map(sectionId => {
    const entry = byId.get(sectionId);
    if (!entry) {
      return { sectionId, status: 'unknown', reason: index === null ? 'heading-index-unavailable' : 'section-not-in-held-index' };
    }
    const { locator, passageSha256 } = entry;
    const excerpt = load('exact-passage', passageSha256, maxPassageBytes, sectionId);
    if (excerpt === null) return { sectionId, locator, status: 'unknown', reason: 'held-passage-unavailable' };
    if (!excerpt.trim()) throw new Error('Empty evidence passage.');
    return { sectionId, locator, passageSha256, excerpt, status: 'located', support: 'not-reviewed' };
  });
  const stopReason = sections.every(section => section.status === 'located') ? 'passages-located' : 'requested-evidence-unresolved';
  return { ...receipt, stopReason, sections };
}
