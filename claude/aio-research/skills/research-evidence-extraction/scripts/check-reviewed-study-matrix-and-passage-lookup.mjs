import { createHash } from 'node:crypto';

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const bounded = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const batch = (rows, max) => {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > max) throw new Error(`Expected 1–${max} records`);
  return rows;
};

// `packet` must be the direct result of the bundled mixed-source verifier.
// `currentPages` is the trusted mapping from a source/page to its current derivative pin.
export function intakeClaims(claims, packet, currentPages) {
  return batch(claims, 16).map(({ decisionKey, sourceId, page, revision, start, end, quote }) => {
    const blocked = reason => ({ decisionKey, status: 'blocked', reason });
    const row = packet.items.find(item => item.decisionKey === decisionKey && item.sourceId === sourceId);
    if (!digest(revision)) return blocked('unversioned-row');
    if (row?.captureState === 'truncated') return blocked('truncated-quote');
    if (row?.captureState === 'unavailable' || row?.limitations.includes('missing-file')) {
      return blocked('full-text-unavailable');
    }
    if (!currentPages.some(pin => pin.sourceId === sourceId && pin.page === page && pin.textSha256 === revision)) {
      return blocked('not-current-page');
    }
    const held = row?.pinnedSnapshot;
    const locator = held?.locator;
    if (row?.status !== 'available' || held?.sha256 !== revision || locator?.type !== 'text-span' ||
        locator.start !== start || locator.end !== end || !bounded(quote, 8000) || quote !== row.selection) {
      return blocked('exact-match-required');
    }
    return { decisionKey, status: 'admitted', quote, locator: { sourceId, page, textSha256: revision, start, end } };
  });
}

// Receipts are direct outputs from the native PDF helper. Reviews are bound to a
// PDF pin and page-text pin; the reviewer, not native extraction, classifies gaps.
export function reviewedMatrix(columns, papers) {
  const keys = batch(columns, 8);
  if (new Set(keys).size !== keys.length || keys.some(key => typeof key !== 'string' || !/^[A-Za-z][A-Za-z ]{0,31}$/.test(key))) {
    throw new Error('Expected unique field labels');
  }
  return batch(papers, 8).map(({ sourceId, receipt, review }) => {
    const page = receipt.pages.find(item => item.page === review.page);
    if (!digest(review.sourceSha256) || receipt.sourceSha256 !== review.sourceSha256 ||
        page?.status !== 'native-text' || typeof page.text !== 'string' || page.text.length > 16_384 ||
        page.textSha256 !== review.textSha256 || sha(page.text) !== review.textSha256) {
      throw new Error('Review does not match a pinned native-text page');
    }
    const cells = keys.map(column => {
      const prefix = `${column}:`;
      const matches = [...page.text.matchAll(/^.*$/gm)].filter(line => line[0].startsWith(prefix));
      const status = Object.hasOwn(review.fields, column) ? review.fields[column] : null;
      if (status === 'absent' && matches.length === 0) return { column, status };
      if (matches.length !== 1) throw new Error('Expected one reviewed field on the pinned page');
      const [line] = matches;
      const raw = line[0].slice(prefix.length);
      const value = raw.trim();
      if (status === 'illegible' && !value) return { column, status };
      if (status !== 'populated' || !value) throw new Error('Field disagrees with its pinned review');
      const start = Array.from(page.text.slice(0, line.index + prefix.length + raw.length - raw.trimStart().length)).length;
      return { column, status, value, locator: { page: page.page, sourceSha256: review.sourceSha256,
        textSha256: page.textSha256, start, end: start + Array.from(value).length } };
    });
    return { sourceId, cells };
  });
}

// The caller supplies the trusted scope and current manifest separately from the query.
// The loader is called only after collection and current-revision checks.
export function groundPassage({ collections, manifest, query, load }) {
  if (!bounded(query, 128)) throw new Error('Expected a bounded literal query');
  const approved = new Set(batch(collections, 8));
  const seen = new Set();
  const indexed = [];
  let passage = null;
  for (const entry of batch(manifest, 16)) {
    if (!approved.has(entry.collection) || entry.current !== true) continue;
    const { collection, documentId, revision, page, textSha256 } = entry;
    const key = JSON.stringify([collection, documentId]);
    if (!bounded(collection, 128) || !bounded(documentId, 128) || !bounded(revision, 128) ||
        !Number.isSafeInteger(page) || page < 1 || !digest(textSha256) || seen.has(key)) {
      throw new Error('Expected exactly one pinned current passage per indexed document');
    }
    seen.add(key);
    const text = load({ collection, documentId, revision, page });
    if (!bounded(text, 4096) || sha(text) !== textSha256) throw new Error('Current passage does not match its pin');
    const pin = { collection, documentId, revision, page, textSha256 };
    indexed.push(pin);
    if (!passage && text.includes(query)) {
      passage = { query, text, locator: { ...pin, start: 0, end: Array.from(text).length } };
    }
  }
  return { indexed, passage };
}
