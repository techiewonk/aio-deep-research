import { createHash } from 'node:crypto';
import { replayTypedCitationNetwork } from './check-typed-citation-network-replay.mjs';

const byteLimit = 16 * 1024;
const pin = bytes => createHash('sha256').update(bytes).digest('hex');
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const statuses = new Set(['complete', 'unavailable', 'unqueried']);
const edgeKey = (citing, cited) => JSON.stringify([citing, cited]);

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function pinnedText(bytes, sha256, label) {
  check(Buffer.isBuffer(bytes) && bytes.length <= byteLimit, `${label}: expected a Buffer of at most ${byteLimit} bytes`);
  check(pin(bytes) === sha256, `${label}: SHA-256 mismatch`);
  return decoder.decode(bytes);
}

export function deriveCitationReceipt(holdBytes, holdSha256, exportBytes, exportSha256) {
  const hold = JSON.parse(pinnedText(holdBytes, holdSha256, 'hold'));
  check(Array.isArray(hold) && hold.length === 4 && hold[0] === 2, 'hold: expected version 2 tuple');
  const [, works, similarity, branchRows] = hold;
  check(Array.isArray(works) && works.length >= 2 && works.length <= 64, 'hold: invalid work count');
  const known = new Set(works);
  check(known.size === works.length, 'hold: expected distinct work IDs');
  check(Array.isArray(branchRows) && branchRows.length === works.length, 'hold: expected one branch per work');
  const branches = new Map();
  for (const [i, row] of branchRows.entries()) {
    check(Array.isArray(row) && row.length === 2 && known.has(row[0]) &&
      statuses.has(row[1]) && !branches.has(row[0]), `hold: invalid branch at /3/${i}`);
    branches.set(row[0], { work: row[0], status: row[1], locator: { sha256: holdSha256, pointer: `/3/${i}` } });
  }

  const lines = pinnedText(exportBytes, exportSha256, 'export').split(/\r?\n/u);
  if (lines.at(-1) === '') lines.pop();
  check(lines.shift() === 'citing\tcited' && lines.length <= 256, 'export: invalid TSV header or row count');
  const byEdge = new Map();
  const uniqueRows = [];
  for (const [i, line] of lines.entries()) {
    const fields = line.split('\t');
    const [citing, cited] = fields;
    const physicalLine = i + 2;
    check(fields.length === 2 && known.has(citing) && known.has(cited) && citing !== cited,
      `export: invalid directed edge at line ${physicalLine}`);
    const key = edgeKey(citing, cited);
    if (!byEdge.has(key)) {
      byEdge.set(key, []);
      uniqueRows.push(line);
    }
    byEdge.get(key).push({ sha256: exportSha256, line: physicalLine });
  }

  // Reuse the typed projection on deduplicated derivatives; never expose derivative pins as locators.
  const replayHold = Buffer.from(JSON.stringify([1, works, similarity, []]));
  const replayExport = Buffer.from(['citing\tcited', ...uniqueRows].join('\n'));
  const replay = replayTypedCitationNetwork(replayHold, pin(replayHold), replayExport, pin(replayExport));
  const located = (citing, cited) => ({ citing, cited, locators: byEdge.get(edgeKey(citing, cited)) });
  const citations = replay.citations.map(({ citing, cited, status }) => ({ ...located(citing, cited), status }));
  const withWitnesses = (pairs, witnessEdge) => pairs.map(pair => ({
    ...pair,
    witnesses: pair.via.map(work => ({ work, edges: pair.works.map(member => located(...witnessEdge(work, member))) })),
  }));
  const outgoing = new Map(replay.works.map(work => [work, 0]));
  for (const { citing } of citations) outgoing.set(citing, outgoing.get(citing) + 1);
  const coverage = replay.works.map(work => {
    const branch = branches.get(work);
    return { ...branch, edgeCount: branch.status === 'complete' ? outgoing.get(work) : null };
  });
  return {
    pins: { holdSha256, exportSha256 },
    directedEdgeCount: citations.length,
    citations,
    coCitation: withWitnesses(replay.coCitation, (witness, member) => [witness, member]),
    bibliographicCoupling: withWitnesses(replay.bibliographicCoupling, (witness, member) => [member, witness]),
    similarityOnly: replay.similarityOnly,
    coverage: { status: coverage.every(branch => branch.status === 'complete') ? 'complete' : 'partial', branches: coverage },
    scientificSupport: replay.scientificSupport,
  };
}
