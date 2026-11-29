import { createHash } from 'node:crypto';

const limit = 64 * 1024;
const maxRows = 128;
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const shape = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const rows = value => Array.isArray(value) && value.length <= maxRows;

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const page = JSON.parse(text, (key, value, context) => {
    if (key === 'schemaVersion' || key === 'page') requireThat(context?.source === '1', 'Expected exact version and page 1.');
    return value;
  });
  // After syntax validation, consume strings whole and compare decoded keys
  // within their own object, including equivalent escaped spellings.
  const objects = [];
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"[\t\r\n ]*:|"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (token.endsWith(':')) {
      const key = JSON.parse(token.slice(0, -1));
      const keys = objects.at(-1);
      requireThat(!keys.has(key), 'Duplicate JSON key.');
      keys.add(key);
    }
  }
  return page;
}

function inspectLinks(page) {
  requireThat(rows(page.entities) && rows(page.links), 'Invalid link arrays.');
  const roles = new Map();
  for (const row of page.entities) {
    requireThat(shape(row, ['id', 'role']) && id(row.id) && !roles.has(row.id) &&
      ['parent', 'child'].includes(row.role), 'Invalid or duplicate archive entity.');
    roles.set(row.id, row.role);
  }
  const parents = new Set();
  const capturedLinks = page.links.map((edge, index) => {
    requireThat(shape(edge, ['type', 'parentId', 'childId']) && edge.type === 'parent-includes-child' &&
      roles.get(edge.parentId) === 'parent' && roles.get(edge.childId) === 'child' && !parents.has(edge.childId),
    'Invalid, reversed, or ambiguous archived relationship.');
    parents.add(edge.childId);
    return { ...edge, locator: `/links/${index}` };
  });
  return { capturedLinks, unseenLinks: 'unknown' };
}

function inspectMatches(page, [anchor, ...candidates]) {
  requireThat(id(anchor) && anchor === page.anchorId && candidates.length > 0 && candidates.length <= maxRows &&
    candidates.every(candidate => id(candidate) && candidate !== anchor) && new Set(candidates).size === candidates.length,
  'Expected the archived anchor and distinct candidate IDs.');
  requireThat(rows(page.matches), 'Invalid match array.');
  const matches = new Map();
  for (const [index, row] of page.matches.entries()) {
    requireThat(shape(row, ['candidateId', 'features']) && id(row.candidateId) && row.candidateId !== anchor &&
      !matches.has(row.candidateId) && rows(row.features) && row.features.every(id), 'Invalid or ambiguous archived match.');
    matches.set(row.candidateId, row.features.map((_, feature) => `/matches/${index}/features/${feature}`));
  }
  return { anchorId: anchor, candidates: candidates.map(candidateId => {
    const featureLocators = matches.get(candidateId) ?? [];
    return { candidateId, status: featureLocators.length ? 'feature-supported' : 'unknown', featureLocators,
      ...(featureLocators.length ? {} : { reason: matches.has(candidateId) ? 'no-feature-in-captured-row' : 'not-in-captured-page' }) };
  }) };
}

async function main() {
  const [pin, mode, ...args] = process.argv.slice(2);
  requireThat(pin?.length === 64 && /^[a-f0-9]{64}$/.test(pin) &&
    ((mode === 'links' && !args.length) || mode === 'matches') && !process.stdin.isTTY,
  'Pass an independent lowercase SHA-256 pin and links or matches ANCHOR CANDIDATE..., with saved page bytes on stdin.');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= limit, 'Saved page exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  const captureSha256 = createHash('sha256').update(bytes).digest('hex');
  requireThat(captureSha256 === pin, 'Saved page digest mismatch.');
  const page = parse(bytes);
  const keys = mode === 'links' ? ['entities', 'links'] : ['anchorId', 'matches'];
  requireThat(shape(page, ['kind', 'schemaVersion', 'page', 'hasMore', ...keys]) &&
    page.kind === `partial-archive-${mode}` && page.schemaVersion === 1 && page.page === 1 && page.hasMore === true,
  'Expected one nonterminal archived page 1 of the requested kind.');
  const evidence = mode === 'links' ? inspectLinks(page) : inspectMatches(page, args);
  console.log(JSON.stringify({ schemaVersion: 1, kind: `partial-archive-${mode}-receipt`, captureSha256,
    coverage: { status: 'incomplete', capturedPage: 1, firstUnseenPage: 2 }, ...evidence }));
}

try {
  await main();
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON page.' : error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA' ? 'Invalid UTF-8 page.' : error.message);
  process.exitCode = 1;
}
