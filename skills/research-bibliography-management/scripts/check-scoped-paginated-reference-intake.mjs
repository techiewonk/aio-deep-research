import { createHash } from 'node:crypto';

const maxBytes = 64 * 1024;
const token = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/.test(value);
const fields = (row, ...keys) => row !== null && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
const list = (rows, max, check) => Array.isArray(rows) && rows.length <= max && rows.every(check);
const distinct = rows => new Set(rows).size === rows.length;
const need = (ok, message) => { if (!ok) throw new Error(message); };
const itemRef = row => ({ itemKey: row.itemKey, edition: row.edition });
const identity = row => [row.itemKey, row.workKey, row.edition].every(token);

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const row = JSON.parse(text);
  // After grammar validation, only quoted tokens followed by a colon are member names.
  const stack = [];
  for (const match of text.matchAll(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\]]|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
    const [part] = match;
    if (part === '{' || part === '[') {
      stack.push(part === '{' ? new Set() : null);
      need(stack.length <= 8, 'JSON nesting limit exceeded.');
    } else if (part === '}' || part === ']') stack.pop();
    else if (part.startsWith('"')) {
      if (!/^\s*:/.test(text.slice(match.index + part.length))) continue;
      const name = JSON.parse(part);
      need(!stack.at(-1).has(name), 'Duplicate JSON member.');
      stack.at(-1).add(name);
    } else need(!/[.eE]/.test(part), 'Use integer literals for numeric fields.');
  }
  return row;
}

function preview(batch, inputSha256) {
  need(fields(batch, 'schemaVersion', 'groupId', 'collections', 'mappings', 'library', 'responses') &&
    batch.schemaVersion === 1 && token(batch.groupId), 'Invalid version 1 batch.');
  need(list(batch.collections, 16, token) && distinct(batch.collections), 'Invalid declared collections.');
  need(list(batch.mappings, 16, row => fields(row, 'source', 'target') &&
    batch.collections.includes(row.source) && token(row.target)) && batch.mappings.length > 0 &&
    distinct(batch.mappings.map(row => row.source)), 'Invalid collection mappings.');
  const targets = new Map(batch.mappings.map(row => [row.source, row.target]));
  need(list(batch.library, 128, row => fields(row, 'itemKey', 'workKey', 'edition') && identity(row)) &&
    distinct(batch.library.map(row => row.itemKey)), 'Invalid existing library snapshot.');
  need(list(batch.responses, 8, row => row !== null && typeof row === 'object') && batch.responses.length > 0,
    'Invalid recorded response list.');

  const observed = new Map();
  const selected = new Map();
  const annotationParents = new Map();
  let pendingCursor = null;
  let rateLimited = false;
  let pagesRead = 0;
  const cursors = new Set();
  for (const [i, response] of batch.responses.entries()) {
    need(response.cursor === pendingCursor && (i === 0 || pendingCursor !== null), 'Response is not for the next cursor.');
    if (response.status === 429) {
      need(fields(response, 'status', 'cursor') && i === batch.responses.length - 1 && i > 0,
        'Rate limit must stop a captured continuation.');
      rateLimited = true;
      break;
    }
    need(response.status === 200 && fields(response, 'status', 'cursor', 'nextCursor', 'items') &&
      (response.nextCursor === null || (token(response.nextCursor) && !cursors.has(response.nextCursor))) &&
      list(response.items, 32, item => fields(item, 'itemKey', 'workKey', 'edition', 'collections', 'tags', 'annotations') &&
        identity(item) && list(item.collections, 16, id => batch.collections.includes(id)) && distinct(item.collections) &&
        list(item.tags, 32, token) && distinct(item.tags) && list(item.annotations, 16, token) && distinct(item.annotations)),
    'Invalid recorded page.');
    pendingCursor = response.nextCursor;
    if (pendingCursor !== null) cursors.add(pendingCursor);
    pagesRead++;
    for (const item of response.items) {
      const before = observed.get(item.itemKey);
      need(!before || (before.workKey === item.workKey && before.edition === item.edition),
        'A repeated item key changed work or edition.');
      observed.set(item.itemKey, item);
      for (const id of item.annotations) {
        need(!annotationParents.has(id) || annotationParents.get(id) === item.itemKey,
          'An annotation has ambiguous item/edition lineage.');
        annotationParents.set(id, item.itemKey);
      }
      const scope = item.collections.filter(id => targets.has(id));
      if (!scope.length) continue;
      if (!selected.has(item.itemKey)) selected.set(item.itemKey, {
        ...itemRef(item), workKey: item.workKey, tags: new Set(), memberships: new Set(), annotations: new Set(),
      });
      const row = selected.get(item.itemKey);
      for (const tag of item.tags) row.tags.add(tag);
      for (const id of scope) row.memberships.add(id);
      for (const id of item.annotations) row.annotations.add(id);
    }
  }

  const works = new Map();
  const items = Array.from(selected.values(), row => {
    if (!works.has(row.workKey)) works.set(row.workKey, { incoming: [], existing: [] });
    works.get(row.workKey).incoming.push(itemRef(row));
    return {
      ...itemRef(row), workKey: row.workKey, tags: [...row.tags],
      memberships: Array.from(row.memberships, sourceCollection => ({
        groupId: batch.groupId, sourceCollection, targetCollection: targets.get(sourceCollection),
      })),
      annotationLinks: Array.from(row.annotations, annotationId => ({ annotationId, ...itemRef(row) })),
    };
  });
  for (const row of batch.library) works.get(row.workKey)?.existing.push(itemRef(row));
  return {
    schemaVersion: 1, mode: 'offline-preview-only', inputSha256, groupId: batch.groupId,
    pagination: { status: pendingCursor === null ? 'captured-complete' : 'partial', pagesRead, pendingCursor, rateLimited },
    deletionAssessment: 'not-performed',
    mappings: batch.mappings,
    items,
    works: Array.from(works, ([workKey, refs]) => {
      const editions = new Set([...refs.incoming, ...refs.existing].map(row => row.edition));
      const status = editions.size > 1 ? 'edition-conflict' : refs.existing.length ? 'already-present' : 'candidate-addition';
      return { workKey, status, ...refs };
    }),
  };
}

try {
  const [pin, ...extra] = process.argv.slice(2);
  need(!extra.length && /^[0-9a-f]{64}$/.test(pin ?? ''), 'Usage: check-scoped-paginated-reference-intake.mjs INPUT_SHA256 < batch.json');
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    need(size <= maxBytes, 'Input exceeds 64 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const digest = createHash('sha256').update(bytes).digest('hex');
  need(digest === pin, 'Input SHA-256 does not match its pin.');
  process.stdout.write(`${JSON.stringify(preview(parse(bytes), digest), null, 2)}\n`);
} catch (error) {
  // Do not echo parse diagnostics, which may contain source data.
  console.error(error instanceof SyntaxError ? 'Invalid JSON.' : error.message);
  process.exitCode = 2;
}
