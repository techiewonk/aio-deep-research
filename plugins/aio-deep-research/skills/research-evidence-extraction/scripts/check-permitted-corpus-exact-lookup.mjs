import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const rankingMethod = 'literal-count-v1';
const baselineNotes = 'The route passes paper lanterns.';
const changedNotes = 'Start at paper lanterns, pass paper lanterns, and stop at paper lanterns.';
const sha = value => createHash('sha256').update(value, 'utf8').digest('hex');

// Only this fixture reader knows the fictional passage text. The excluded ID has no payload.
export function readFixtureText(variant, { documentId, locator }) {
  if (documentId === 'LANTERN-MAP' && locator.page === 2) {
    return 'The map marks paper lanterns. Each lane ends at paper lanterns.';
  }
  if (documentId === 'LANTERN-MAP' && locator.page === 3) {
    throw Object.assign(new Error('Fictional page has no usable text layer'), { code: 'FIXTURE_PARSE_FAILED' });
  }
  if (documentId === 'LANTERN-NOTES' && locator.heading === 'Route') {
    return variant === 'baseline' ? baselineNotes : changedNotes;
  }
  throw new Error('No read permitted for this fixture locator');
}

export function replayLookup({ variant = 'baseline', query = 'paper lanterns', readText = readFixtureText } = {}) {
  if (variant !== 'baseline' && variant !== 'changed') throw new Error('Unknown fixture variant');
  if (typeof query !== 'string' || !query.trim() || query.length > 64) throw new Error('Query must have 1–64 code units and not be blank');
  const plan = [
    { documentId: 'LANTERN-MAP', locator: { page: 2 }, permitted: true,
      textSha256: '8583e35eee314c4899d890b9d4aa5b96091fdf213e6df351f219f802245793fd' },
    { documentId: 'LANTERN-RESTRICTED', permitted: false },
    { documentId: 'LANTERN-MAP', locator: { page: 3 }, permitted: true },
    { documentId: 'LANTERN-NOTES', locator: { heading: 'Route' }, permitted: true,
      textSha256: variant === 'baseline' ? 'ed9a3cd5ef9cb450467dbb4d8845313937bd996d01e5d5a5ef4386875b740344'
        : '704d8dbc69369982de0f14d48722ee8fe7a6e57663e82e0743a552e2ac117925' },
  ];
  const index = [];
  const excluded = [];
  const failures = [];
  for (const { documentId, locator, permitted, textSha256 } of plan) {
    if (!permitted) {
      excluded.push({ documentId, reason: 'not-permitted' });
      continue;
    }
    let text;
    try {
      text = readText(variant, { documentId, locator: { ...locator } });
    } catch (error) {
      // Only the recorded fixture extraction failure can be carried past intake.
      if (textSha256 || error?.code !== 'FIXTURE_PARSE_FAILED') throw error;
      failures.push({ documentId, locator, status: 'failed', reason: 'parse-failed' });
      continue;
    }
    if (!textSha256 || typeof text !== 'string' || text.length > 256 || sha(text) !== textSha256) {
      throw new Error(`${documentId}: fixture text pin mismatch`);
    }
    index.push({ documentId, locator, textSha256, text });
  }
  const indexed = index.map(({ documentId, locator, textSha256 }) => ({ documentId, locator, textSha256 }));
  const indexRevision = sha(JSON.stringify({ rankingMethod, indexed }));
  const ranked = [];
  for (const source of index) {
    const { text } = source;
    const starts = [];
    for (let pos = text.indexOf(query); pos !== -1; pos = text.indexOf(query, pos + query.length)) starts.push(pos);
    if (starts.length) ranked.push({ ...source, starts, count: starts.length });
  }
  ranked.sort((a, b) => b.count - a.count || (a.documentId > b.documentId) - (a.documentId < b.documentId));
  const hits = ranked.map((hit, i) => ({ rank: i + 1, ...hit }));
  return { query, rankingMethod, indexRevision, indexed, excluded, failures, hits };
}

export function compareRanks(previous, current) {
  const lineage = { previousIndexRevision: previous.indexRevision, currentIndexRevision: current.indexRevision };
  if (previous.indexRevision !== current.indexRevision) return { status: 'stale', reason: 'index-revision-changed', ...lineage };
  if (previous.query !== current.query) return { status: 'not-comparable', reason: 'query-changed', ...lineage };
  return { status: 'comparable', ...lineage };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 2) throw new Error('This fixture accepts no input files or arguments');
  const baseline = replayLookup();
  const changed = replayLookup({ variant: 'changed' });
  console.log(JSON.stringify({ baseline, changed, comparison: compareRanks(baseline, changed) }, null, 2));
}
