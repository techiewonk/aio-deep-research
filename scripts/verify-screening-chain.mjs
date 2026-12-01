import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const isSha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const key = (a, b) => JSON.stringify([a, b]);
const check = (ok, message) => { if (!ok) throw new Error(message); };
const sameSet = (a, b) => a.size === b.size && [...a].every(value => b.has(value));
const script = name => fileURLToPath(new URL(`../skills/${name}`, import.meta.url));

function parseRecord(text) {
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error('Expected a UTF-8 JSON worklist.'); }
  const objects = [];
  let previous;
  // After syntax validation, reject ambiguous names including escaped duplicates.
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === '{') objects.push(new Set());
    else if (token === '[') objects.push(null);
    else if (token === '}' || token === ']') objects.pop();
    else if (token === ':') {
      const name = JSON.parse(previous);
      const keys = objects.at(-1);
      if (keys.has(name)) throw new Error('Duplicate JSON object key.');
      keys.add(name);
    }
    previous = token;
  }
  return data;
}

function snapshot(path, limit) {
  check(lstatSync(path).isFile(), 'Select regular worklist files.');
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size <= limit, 'Expected a bounded regular worklist.');
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    check(size === stat.size, 'Worklist size changed while reading.');
    const bytes = buffer.subarray(0, size);
    const data = parseRecord(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return { path, data, bytes, digest: sha(bytes) };
  } finally { closeSync(fd); }
}

function replay(name, source, label, stdin = false) {
  const cmd = stdin ? [script(name)] : [script(name), source.path];
  const result = spawnSync(process.execPath, cmd, { input: stdin ? source.bytes : undefined, encoding: 'utf8', timeout: 15_000, maxBuffer: 8 * 1024 * 1024 });
  check(!result.error && result.status === 0, `${label} did not pass its local checker.`);
  let receipt;
  try { receipt = JSON.parse(result.stdout); }
  catch { throw new Error(`${label} did not produce a JSON receipt.`); }
  check(receipt?.inputSha256 === source.digest, `${label} changed during replay.`);
  return receipt;
}

function confirmStage(input, stage, protocol, expected) {
  const { data } = input;
  check(data?.schemaVersion === 1 && data.kind === 'dual-screening-worklist' && data.stage === stage &&
    data.protocolRevision === protocol && Array.isArray(data.records), `Invalid ${stage} protocol or worklist.`);
  check(expected.size === data.records.length, `The ${stage} review set differs from the handoff.`);
  if (!expected.size) return;
  const receipt = replay('research-study-screening/scripts/review-pairs.mjs', input, stage);
  const outcomes = new Map(receipt.records.map(row => [row.id, row]));
  const audit = new Map(receipt.audit.map(row => [row.id, row.code]));
  for (const record of data.records) {
    const want = expected.get(record.id);
    const outcome = outcomes.get(record.id);
    check(want && isSha(want.revision) && record.sourceRevision === want.revision && outcome?.decision === want.decision,
      `A ${stage} decision or source revision differs from current checked reviews.`);
    if (want.decision === 'exclude') {
      const reasons = audit.get(record.id) === 'adjudicated' ? [outcome.reason] : [record.first?.reason, record.second?.reason];
      check(reasons.includes(want.reason), `A ${stage} exclusion reason differs from current checked reviews.`);
    }
  }
}

function verify(directory) {
  const load = (name, limit = 2 * 1024 * 1024) => snapshot(join(directory, `${name}.json`), limit);
  const protocol = load('protocol');
  check(protocol.data && typeof protocol.data === 'object' && !Array.isArray(protocol.data) && Object.keys(protocol.data).length,
    'Expected a nonempty frozen protocol object.');
  const search = load('search');
  const identities = load('identities');
  const title = load('title-abstract');
  const full = load('full-text');
  const handoff = load('handoff', 1024 * 1024);
  check(handoff.data?.protocolSha256 === protocol.digest && search.data?.protocolRevision === protocol.digest,
    'The search or handoff does not bind the exact protocol.');
  const declared = replay('research-study-screening/scripts/check-search-handoff.mjs', handoff, 'Declared handoff', true);
  const coverage = replay('research-scholarly-search/scripts/check-search-export.mjs', search, 'Search export');
  const queries = new Map(search.data.queries.map(row => [row.id, new Set(row.pages.flatMap(page => page.recordIds))]));
  const complete = new Set(coverage.queries.filter(row => row.status === 'complete-recorded').map(row => row.id));
  check(handoff.data.exports.length === queries.size, 'The handoff omits or adds an export.');
  for (const row of handoff.data.exports) {
    check(complete.has(row.id) && row.exportSha256 === search.digest && sameSet(new Set(row.recordIds), queries.get(row.id)),
      'The handoff export differs from the checked search bytes or record set.');
  }
  const sourceLinks = new Map(handoff.data.links.map(row => [key(row.exportId, row.recordId), row.reportId]));
  const bibliography = identities.data;
  check(bibliography?.schemaVersion === 1 && Array.isArray(bibliography.records) && bibliography.records.length === sourceLinks.size,
    'The bibliography record set does not cover the exported records.');
  const mapped = new Map();
  if (bibliography.records.length) {
    const checked = replay('research-bibliography-management/scripts/reconcile-identities.mjs', identities, 'Bibliographic identities');
    check(!checked.unresolved.length, 'The exact-identity worklist has unresolved conflicts.');
    const canonical = new Map();
    for (const row of checked.merged) for (const dup of row.duplicateIds) canonical.set(dup, row.keptId);
    for (const row of bibliography.records) {
      const identity = key(row.exportId, row.recordId);
      check(sourceLinks.has(identity) && !mapped.has(identity), 'The bibliography mapping is incomplete or duplicated.');
      mapped.set(identity, canonical.get(row.id) ?? row.id);
    }
  }
  for (const [source, report] of sourceLinks) check(mapped.get(source) === report, 'A report link differs from checked exact identity.');
  const titleSet = new Map(handoff.data.reports.map(row => [row.id, { revision: row.titleSourceSha256, decision: row.titleAbstract, reason: row.reason }]));
  const fullSet = new Map(handoff.data.reports.filter(row => row.titleAbstract === 'include')
    .map(row => [row.id, { revision: row.revisionSha256, decision: row.fullText, reason: row.reason }]));
  confirmStage(title, 'title-abstract', protocol.digest, titleSet);
  confirmStage(full, 'full-text', protocol.digest, fullSet);
  return { schemaVersion: 1, status: 'checked-inputs-reconciled', includedStudies: declared.provisionalIncludedStudies, counts: declared.counts,
    inputs: { protocol: protocol.digest, search: search.digest, identities: identities.digest, titleAbstract: title.digest, fullText: full.digest, handoff: handoff.digest },
    limits: 'Local replay of supplied inputs only. Does not authenticate source metadata, reviewers, study IDs, or permissions.' };
}

try {
  const [directory, ...extra] = process.argv.slice(2);
  check(directory && !extra.length, 'Usage: verify-screening-chain.mjs WORKLIST-DIRECTORY');
  console.log(JSON.stringify(verify(directory), null, 2));
} catch (error) {
  console.log(JSON.stringify({ schemaVersion: 1, status: 'not-ready', includedStudies: null,
    reason: error.code ? 'Could not read or replay one of the worklists.' : error.message }, null, 2));
  process.exitCode = 1;
}
