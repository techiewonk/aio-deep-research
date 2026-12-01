import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMIT = 256 * 1024;
const QUERY_LIMIT = 4096;
const KINDS = new Set(['claim', 'construct', 'conjecture', 'source', 'code', 'dataset', 'run', 'table', 'proof', 'falsifier', 'derivative']);
const RELATIONS = new Set(['empirical-support', 'contradiction', 'claims-proof', 'derived-from', 'uses-input', 'produced-by', 'falsifier', 'uses-code', 'association']);
const LOCATED_KINDS = new Set(['source', 'code', 'dataset', 'run', 'table', 'proof', 'derivative']);
const sha = value => createHash('sha256').update(value).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,63}$/u.test(value);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const tuple = (...fields) => JSON.stringify(fields);
const recordKey = (project, ref) => tuple(project, ref.id, ref.revision);
const linkKey = (project, id) => tuple(project, id);
const matches = (a, b) => a.id === b.id && a.revision === b.revision;
const evidence = str => typeof str === 'string' && str.trim().length > 0 && str.length <= 160 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(str);

function need(value, message) {
  if (!value) throw new TypeError(message);
}
function shape(row, required, optional = []) {
  return row !== null && typeof row === 'object' && !Array.isArray(row) &&
    required.every(k => Object.hasOwn(row, k)) && Object.keys(row).every(k => required.includes(k) || optional.includes(k));
}
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const actual = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(actual.getTime()) && actual.toISOString().slice(0, 10) === value;
}
function ref(value) {
  return shape(value, ['id', 'revision']) && token(value.id) && token(value.revision);
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort(compare).map(key => [key, canonical(value[key])]));
  }
  return value;
}
const encoded = value => JSON.stringify(canonical(value));

function parseBytes(bytes, limit, pin) {
  need(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= limit, 'Invalid input byte length');
  if (pin !== null) need(digest(pin) && sha(bytes) === pin, 'Input SHA-256 mismatch');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const value = JSON.parse(text);
  const levels = [];
  for (const match of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")([ \t\r\n]*:)?|[{}\[\]]/gu)) {
    const [part, quoted, colon] = match;
    if (part === '{' || part === '[') {
      levels.push(part === '{' ? new Set() : null);
      need(levels.length <= 12, 'Input JSON depth exceeds limit');
    } else if (part === '}' || part === ']') levels.pop();
    else if (quoted && colon) {
      const name = JSON.parse(quoted), scope = levels.at(-1);
      need(scope && !scope.has(name), 'Duplicate JSON key');
      scope.add(name);
    }
  }
  return value;
}
function insert(map, key, row, message) {
  need(!map.has(key), message);
  map.set(key, row);
}
function dates(row) {
  return date(row.effectiveOn) && date(row.assertedOn);
}
const knownAt = (row, asOf) => row.effectiveOn <= asOf && row.assertedOn <= asOf;
function aliasActive(row, asOf) {
  return row.effectiveOn <= asOf && (row.expiresOn === undefined || asOf < row.expiresOn);
}

function inspect(snapshot) {
  need(shape(snapshot, ['schemaVersion', 'kind', 'projects', 'records', 'aliases', 'links']) &&
    snapshot.schemaVersion === 1 && snapshot.kind === 'research-evidence-index', 'Invalid snapshot schema');
  for (const [key, cap] of [['projects', 4], ['records', 128], ['aliases', 64], ['links', 192]]) {
    need(Array.isArray(snapshot[key]) && snapshot[key].length <= cap, `Invalid ${key} inventory`);
  }
  const projects = new Map(), records = new Map(), links = new Map(), aliases = new Map();
  for (const row of snapshot.projects) {
    need(shape(row, ['id', 'from', 'through']) && token(row.id) && date(row.from) && date(row.through) && row.from <= row.through, 'Invalid project coverage');
    insert(projects, row.id, row, 'Duplicate project');
  }
  for (const row of snapshot.records) {
    need(shape(row, ['project', 'id', 'revision', 'kind', 'sha256', 'effectiveOn', 'assertedOn'], ['supersedes']) &&
      projects.has(row.project) && token(row.id) && token(row.revision) && KINDS.has(row.kind) && digest(row.sha256) && dates(row) &&
      (row.supersedes === undefined || token(row.supersedes)), 'Invalid evidence identity');
    insert(records, recordKey(row.project, row), row, 'Duplicate evidence identity');
  }
  const revisionSuccessors = new Set();
  for (const row of snapshot.records.filter(x => x.supersedes !== undefined)) {
    const key = recordKey(row.project, { id: row.id, revision: row.supersedes });
    const prior = records.get(key);
    need(prior && prior.kind === row.kind && prior.effectiveOn < row.effectiveOn && !revisionSuccessors.has(key), 'Invalid or branched evidence history');
    revisionSuccessors.add(key);
  }
  for (const row of snapshot.aliases) {
    need(shape(row, ['project', 'alias', 'target', 'reviewed', 'effectiveOn'], ['expiresOn', 'reviewSha256']) &&
      projects.has(row.project) && token(row.alias) && ref(row.target) && typeof row.reviewed === 'boolean' && date(row.effectiveOn) &&
      (row.expiresOn === undefined || date(row.expiresOn) && row.effectiveOn < row.expiresOn) &&
      (row.reviewed ? digest(row.reviewSha256) : row.reviewSha256 === undefined), 'Invalid alias review record');
    const key = tuple(row.project, row.alias), siblings = aliases.get(key) ?? [];
    need(!siblings.some(other => other.effectiveOn === row.effectiveOn && other.reviewed === row.reviewed), 'Duplicate alias record');
    if (row.reviewed) {
      const target = records.get(recordKey(row.project, row.target));
      need(target && ['claim', 'construct', 'conjecture'].includes(target.kind) && target.effectiveOn <= row.effectiveOn, 'Reviewed alias must name a current in-project subject');
      need(!siblings.some(other => other.reviewed &&
        (other.expiresOn === undefined || row.effectiveOn < other.expiresOn) &&
        (row.expiresOn === undefined || other.effectiveOn < row.expiresOn)), 'Ambiguous reviewed alias');
    }
    siblings.push(row);
    aliases.set(key, siblings);
  }
  for (const row of snapshot.links) {
    need(shape(row, ['project', 'id', 'from', 'to', 'relation', 'effectiveOn', 'assertedOn'], ['source', 'supersedes']) &&
      projects.has(row.project) && token(row.id) && ref(row.from) && ref(row.to) && RELATIONS.has(row.relation) && dates(row) &&
      (row.supersedes === undefined || token(row.supersedes)), 'Invalid typed link');
    if (row.source !== undefined) {
      need(shape(row.source, ['id', 'revision', 'locator']) && token(row.source.id) && token(row.source.revision) && evidence(row.source.locator), 'Invalid source locator');
    }
    insert(links, linkKey(row.project, row.id), row, 'Duplicate link identity');
  }
  const successors = new Set();
  for (const row of snapshot.links.filter(x => x.supersedes !== undefined)) {
    const key = linkKey(row.project, row.supersedes), prior = links.get(key);
    need(prior && prior.relation === row.relation && prior.from.id === row.from.id &&
      prior.effectiveOn < row.effectiveOn && !successors.has(key), 'Invalid or branched link history');
    successors.add(key);
  }
  return { projects, records, aliases };
}

function linkProblem(row, records, asOf) {
  const from = records.get(recordKey(row.project, row.from));
  const to = records.get(recordKey(row.project, row.to));
  if (!from || !to) return 'orphan-endpoint';
  if (from.effectiveOn > row.effectiveOn || to.effectiveOn > row.effectiveOn || !knownAt(from, asOf) || !knownAt(to, asOf)) return 'future-endpoint';
  if (row.source === undefined) return 'missing-provenance';
  const source = records.get(recordKey(row.project, row.source));
  if (!source) return 'orphan-source';
  if (!LOCATED_KINDS.has(source.kind)) return 'invalid-source-kind';
  if (source.effectiveOn > row.effectiveOn || !knownAt(source, asOf)) return 'future-source';
  return null;
}

export function queryIndex(snapshotBytes, pin, queryBytes) {
  need(digest(pin), 'Expected independently supplied snapshot SHA-256');
  const snapshot = parseBytes(snapshotBytes, LIMIT, pin);
  const { projects, records, aliases } = inspect(snapshot);
  const query = parseBytes(queryBytes, QUERY_LIMIT, null);
  need(shape(query, ['project', 'asOf'], ['claim', 'alias']) && token(query.project) && date(query.asOf) &&
    (query.alias === undefined ? ref(query.claim) : query.claim === undefined && token(query.alias)), 'Invalid query or cutoff');
  const { project, asOf } = query;
  const result = { status: 'empty', claim: null, alias: null, links: [], sources: [], findings: [], superseded: [] };
  const finish = () => ({ snapshotSha256: pin, querySha256: sha(queryBytes), resultSha256: sha(encoded(result)), result });
  const coverage = projects.get(project);
  if (!coverage || asOf < coverage.from || asOf > coverage.through) {
    result.status = 'out-of-coverage';
    return finish();
  }
  const reviewed = query.alias === undefined ? null : (aliases.get(tuple(project, query.alias)) ?? []).find(x => x.reviewed && aliasActive(x, asOf));
  const selected = reviewed?.target ?? query.claim;
  const claim = selected && records.get(recordKey(project, selected));
  if (!claim || !knownAt(claim, asOf) || !['claim', 'construct', 'conjecture'].includes(claim.kind)) {
    result.status = 'unknown-claim';
    return finish();
  }
  result.claim = claim;
  if (reviewed) result.alias = { alias: reviewed.alias, target: reviewed.target, reviewSha256: reviewed.reviewSha256 };
  const local = snapshot.links.filter(row => row.project === project && knownAt(row, asOf));
  const validSuccessors = new Map(local.filter(row => row.supersedes !== undefined && linkProblem(row, records, asOf) === null)
    .map(row => [row.supersedes, row.id]));
  const sources = new Map();
  for (const row of local.filter(row => matches(row.from, selected) || matches(row.to, selected)).sort((a, b) => compare(a.id, b.id))) {
    const problem = linkProblem(row, records, asOf);
    if (problem) result.findings.push({ linkId: row.id, reason: problem });
    else if (validSuccessors.has(row.id)) result.superseded.push({ linkId: row.id, supersededBy: validSuccessors.get(row.id) });
    else {
      result.links.push(row);
      for (const pointer of [row.from, row.to, row.source]) {
        sources.set(recordKey(project, pointer), records.get(recordKey(project, pointer)));
      }
    }
  }
  result.sources = [...sources].sort(([a], [b]) => compare(a, b)).map(([, row]) => row);
  if (result.links.length) result.status = 'located';
  return finish();
}

export function previewAdd(snapshotBytes, pin, updateBytes, updatePin) {
  need(digest(pin) && digest(updatePin), 'Expected independently supplied input SHA-256 values');
  const snapshot = parseBytes(snapshotBytes, LIMIT, pin);
  inspect(snapshot);
  const update = parseBytes(updateBytes, LIMIT, updatePin);
  need(shape(update, ['schemaVersion', 'kind', 'project', 'records', 'aliases', 'links']) &&
    update.schemaVersion === 1 && update.kind === 'research-evidence-update' && token(update.project) &&
    snapshot.projects.some(x => x.id === update.project), 'Invalid update scope');
  const candidate = { ...snapshot };
  for (const key of ['records', 'aliases', 'links']) {
    need(Array.isArray(update[key]) && update[key].every(row => row?.project === update.project), 'Update contains an out-of-scope record');
    candidate[key] = [...snapshot[key], ...update[key]];
  }
  const { projects, records } = inspect(candidate);
  const candidateText = encoded(candidate);
  need(Buffer.byteLength(candidateText) <= LIMIT, 'Candidate exceeds snapshot byte limit');
  const cutoff = projects.get(update.project).through;
  const backlinks = new Map();
  for (const row of candidate.links.filter(x => x.project === update.project && knownAt(x, cutoff))) {
    if (linkProblem(row, records, cutoff)) continue;
    const key = recordKey(update.project, row.to);
    const entry = backlinks.get(key) ?? { target: row.to, linkIds: [] };
    entry.linkIds.push(row.id);
    backlinks.set(key, entry);
  }
  return { snapshotSha256: pin, updateSha256: updatePin, candidateSha256: sha(candidateText), candidate,
    backlinks: [...backlinks].sort(([a], [b]) => compare(a, b)).map(([, row]) => ({ ...row, linkIds: row.linkIds.sort(compare) })) };
}

const localAbsolute = value => isAbsolute(value) && (process.platform === 'win32'
  ? /^[a-z]:[\\/](?![\\/])/iu.test(value) : !value.startsWith('//'));
const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
function readLocal(root, name, limit) {
  need(token(name) && !name.endsWith('.') && !/^(?:con|aux|prn|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(name), 'Expected local filename');
  const path = join(root, name), before = lstatSync(path);
  need(before.isFile() && before.size > 0 && before.size <= limit && samePath(realpathSync(path), path), 'Expected bounded regular local file');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  const unchanged = (a, b) => b.isFile() && a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs;
  try {
    need(unchanged(before, fstatSync(fd)), 'Input changed before read');
    const bytes = Buffer.alloc(before.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const got = readSync(fd, bytes, size, bytes.length - size, size);
      if (!got) break;
      size += got;
    }
    need(size === before.size && unchanged(before, fstatSync(fd)) && unchanged(before, lstatSync(path)), 'Input changed while read');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [mode, workspace, snapshot, pin, request, updatePin, ...extra] = process.argv.slice(2);
    need(!extra.length && workspace && snapshot && pin && request &&
      (mode === 'query' && updatePin === undefined || mode === 'preview-add' && digest(updatePin)),
    'Usage: query WORKSPACE SNAPSHOT SHA256 QUERY | preview-add WORKSPACE SNAPSHOT SHA256 UPDATE UPDATE_SHA256');
    need(localAbsolute(workspace), 'Select an absolute local workspace directory');
    const root = resolve(workspace);
    need(lstatSync(root).isDirectory() && samePath(realpathSync(root), root), 'Expected a real workspace directory');
    const input = readLocal(root, snapshot, LIMIT);
    const output = mode === 'query' ? queryIndex(input, pin, readLocal(root, request, QUERY_LIMIT)) :
      previewAdd(input, pin, readLocal(root, request, LIMIT), updatePin);
    process.stdout.write(encoded(output) + '\n');
  } catch (error) {
    process.stderr.write(`Evidence index: ${error instanceof TypeError ? error.message : 'invalid or unreadable input'}\n`);
    process.exitCode = 2;
  }
}
