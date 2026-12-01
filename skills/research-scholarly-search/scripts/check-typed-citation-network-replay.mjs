import { createHash } from 'node:crypto';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const byteLimit = 16 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,63}$/;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const comparePair = ([a, b], [c, d]) => compare(a, c) || compare(b, d);
const pairKey = pair => JSON.stringify(pair);

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function pinnedText(bytes, pin, label) {
  check(Buffer.isBuffer(bytes) && bytes.length <= byteLimit, `${label}: expected at most ${byteLimit} bytes`);
  check(typeof pin === 'string' && /^[0-9a-f]{64}$/.test(pin), `${label}: expected a lowercase SHA-256 pin`);
  check(createHash('sha256').update(bytes).digest('hex') === pin, `${label}: SHA-256 mismatch`);
  return decoder.decode(bytes);
}

// Return each unordered pair and the IDs of all buckets in which it occurs.
function project(buckets) {
  const pairs = new Map();
  for (const [witness, members] of buckets) {
    const sorted = [...members].sort(compare);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const works = [sorted[i], sorted[j]];
        const key = pairKey(works);
        if (!pairs.has(key)) pairs.set(key, { works, via: [] });
        pairs.get(key).via.push(witness);
      }
    }
  }
  return [...pairs.values()].sort((a, b) => comparePair(a.works, b.works))
    .map(({ works, via }) => ({ works, weight: via.length, via: via.sort(compare) }));
}

export function replayTypedCitationNetwork(holdBytes, holdPin, originalBytes, originalPin) {
  // The manifest is a fixed tuple: [version, works, similarity-only pairs, unqueried frontier].
  const hold = JSON.parse(pinnedText(holdBytes, holdPin, 'hold'));
  check(Array.isArray(hold) && hold.length === 4 && hold[0] === 1, 'hold: expected version 1 tuple');
  const [, works, similarity, unqueried] = hold;
  check(Array.isArray(works) && works.length >= 2 && works.length <= 64 &&
    works.every(id => typeof id === 'string' && idPattern.test(id)) && new Set(works).size === works.length,
  'hold: expected 2–64 distinct work IDs');
  const known = new Set(works);
  const validPair = pair => Array.isArray(pair) && pair.length === 2 &&
    pair[0] !== pair[1] && pair.every(id => known.has(id));
  check(Array.isArray(unqueried) && unqueried.every(id => known.has(id)) &&
    new Set(unqueried).size === unqueried.length, 'hold: invalid unqueried frontier');
  check(Array.isArray(similarity) && similarity.length <= 256 && similarity.every(validPair),
    'hold: invalid similarity-only pairs');

  const lines = pinnedText(originalBytes, originalPin, 'original references').split(/\r?\n/u);
  if (lines.at(-1) === '') lines.pop();
  check(lines.shift() === 'citing\tcited' && lines.length <= 256, 'original references: invalid TSV header or row count');
  const citations = lines.map((line, i) => {
    const pair = line.split('\t');
    check(validPair(pair), `original references: invalid directed edge at row ${i + 2}`);
    return pair;
  }).sort(comparePair);
  const directed = new Set(citations.map(pairKey));
  check(directed.size === citations.length, 'original references: duplicate directed edge');

  const similarityOnly = similarity.map(pair => [...pair].sort(compare)).sort(comparePair);
  check(new Set(similarityOnly.map(pairKey)).size === similarityOnly.length, 'hold: duplicate similarity-only pair');
  for (const [a, b] of similarityOnly) {
    check(!directed.has(pairKey([a, b])) && !directed.has(pairKey([b, a])),
      'hold: a similarity-only pair also has a held citation');
  }

  const outgoing = new Map(works.map(id => [id, []]));
  const incoming = new Map(works.map(id => [id, []]));
  for (const [citing, cited] of citations) {
    outgoing.get(citing).push(cited);
    incoming.get(cited).push(citing);
  }

  return {
    schemaVersion: 1,
    pins: { holdSha256: holdPin, originalReferencesSha256: originalPin },
    works: [...works].sort(compare),
    citations: citations.map(([citing, cited]) => ({ citing, cited, status: 'held' })),
    bibliographicCoupling: project(incoming),
    coCitation: project(outgoing),
    similarityOnly: similarityOnly.map(works => ({ works })),
    frontier: [...unqueried].sort(compare).map(work => ({ work, status: 'unqueried' })),
    scientificSupport: 'not-assessed',
  };
}

function readBounded(path) {
  const fd = openSync(path, 'r');
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size <= byteLimit, 'expected a bounded regular local file');
    const bytes = Buffer.alloc(byteLimit + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, length);
      if (!count) break;
      length += count;
    }
    check(length <= byteLimit, 'file exceeds byte limit');
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    check(args.length === 4, 'usage: check-typed-citation-network-replay.mjs HOLD HOLD_SHA256 REFERENCES REFERENCES_SHA256');
    const [hold, holdPin, references, referencesPin] = args;
    const result = replayTypedCitationNetwork(readBounded(hold), holdPin, readBounded(references), referencesPin);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
