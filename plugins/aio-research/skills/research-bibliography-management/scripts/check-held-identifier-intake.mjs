import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { join, parse, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 1024 * 1024;
const MAX_ROWS = 128;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value) && value.length === 64;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const only = (value, fields) => object(value) && Object.keys(value).every(key => fields.includes(key));
const matches = (value, pattern) => typeof value === 'string' && pattern.exec(value)?.[0] === value;
const token = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/u;
const citationKey = /^[A-Za-z][A-Za-z0-9:_-]{0,95}$/u;
const plain = (value, max) => typeof value === 'string' && value.length <= max && value.length > 0 &&
  value.trim() === value && value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const kinds = ['doi', 'pmid', 'arxiv'];
const metadata = ['key', 'type', 'title', 'year', 'version', 'authors', 'journal'];
const fail = message => { throw new Error(message); };
const local = path => !/^[\\/]{2}|[\p{Cc}\p{Cf}]/u.test(path) && !path.replace(/^[A-Za-z]:[\\/]/u, '').includes(':');

function readPinned(path, pin, label) {
  if (!local(path)) fail(`${label} must be a regular local file.`);
  const resolved = resolve(path);
  if (!local(resolved)) fail(`${label} must resolve to a local path.`);
  // Check each component before any operation that would follow a parent link.
  const { root } = parse(resolved);
  const parts = resolved.slice(root.length).split(sep);
  let current = root;
  let before;
  for (const [i, part] of parts.entries()) {
    current = join(current, part);
    before = lstatSync(current);
    if (i === parts.length - 1 ? !before.isFile() : !before.isDirectory()) {
      fail(`${label} must be a regular local file without symlinks or junctions.`);
    }
  }
  const fd = openSync(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > MAX_BYTES || stat.dev !== before.dev || stat.ino !== before.ino) {
      fail(`${label} must be an unchanged regular file up to 1 MiB.`);
    }
    const bytes = Buffer.alloc(stat.size + 1);
    let n = 0;
    while (n < bytes.length) {
      const length = readSync(fd, bytes, n, bytes.length - n, null);
      if (!length) break;
      n += length;
    }
    const after = fstatSync(fd);
    if (n !== stat.size || after.size !== stat.size || after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) {
      fail(`${label} changed while reading.`);
    }
    if (createHash('sha256').update(bytes.subarray(0, n)).digest('hex') !== pin) fail(`${label} SHA-256 mismatch.`);
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, n)); }
    catch { fail(`${label} must be valid UTF-8.`); }
    if (text.startsWith('\uFEFF')) fail(`${label} must not start with a UTF-8 BOM.`);
    return { text, resolved };
  } finally { closeSync(fd); }
}

function parseFixture(text) {
  let data;
  try {
    data = JSON.parse(text, (key, value, context) => {
      if (['year', 'schemaVersion'].includes(key) && typeof value === 'number' &&
          !/^[1-9][0-9]{0,3}$/u.test(context.source)) fail('Fixture numbers must use decimal integer notation.');
      return value;
    });
  } catch (error) {
    if (error instanceof SyntaxError) fail('Fixture is not valid JSON.');
    if (error instanceof RangeError) fail('Fixture exceeds the JSON nesting limit.');
    throw error;
  }
  // With the JSON grammar checked, a string token followed by a colon is an object key.
  const parents = [];
  let previous;
  for (const [part] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gsu)) {
    if (part === '{' || part === '[') {
      parents.push(part === '{' ? new Set() : null);
      if (parents.length > 8) fail('Fixture exceeds the JSON nesting limit.');
    } else if (part === '}' || part === ']') parents.pop();
    else if (part === ':') {
      const name = JSON.parse(previous);
      const names = parents.at(-1);
      if (names.has(name)) fail('Fixture contains a duplicate JSON object key.');
      names.add(name);
    }
    previous = part;
  }
  if (!only(data, ['schemaVersion', 'records']) || data.schemaVersion !== 1 || !Array.isArray(data.records) ||
      !data.records.length || data.records.length > MAX_ROWS) fail('Expected 1–128 version 1 fixture records.');
  return data.records;
}

function normalize(kind, raw) {
  if (typeof raw !== 'string' || raw.length > 512 || !plain(raw.trim(), 512) || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(raw)) return null;
  const value = raw.trim();
  if (/[^\x20-\x7e]/u.test(value)) return null;
  if (kind === 'doi') {
    const doi = value.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi: *)/iu, '').toLowerCase();
    // A bounded DOI subset; do not URL-decode or infer suffix punctuation.
    return matches(doi, /^10\.[0-9]{4,9}\/[a-z0-9._;()/:+-]+$/u) ? doi : null;
  }
  if (kind === 'pmid') {
    const pmid = value.replace(/^pmid: */iu, '').replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/([0-9]+)\/?$/iu, '$1');
    return matches(pmid, /^[1-9][0-9]{0,15}$/u) ? pmid : null;
  }
  const arxiv = value.replace(/^(?:arxiv: *|https?:\/\/arxiv\.org\/abs\/)/iu, '').toLowerCase();
  return matches(arxiv, /^(?:[0-9]{2}(?:0[1-9]|1[0-2])\.[0-9]{4,5}|[a-z]+(?:[.-][a-z]+)*\/[0-9]{2}(?:0[1-9]|1[0-2])[0-9]{3})(?:v[1-9][0-9]{0,5})?$/u) ? arxiv : null;
}

function validate(rows, sha256, findings) {
  const seen = new Set();
  return rows.map((row, index) => {
    if (!only(row, ['id', 'request', 'reply']) || !matches(row.id, token) || seen.has(row.id) ||
        !only(row.request, ['kind', 'value']) || !kinds.includes(row.request.kind) || !own(row.request, 'value') ||
        !(row.reply === null || only(row.reply, [...kinds, ...metadata]))) fail(`Invalid fixture record at index ${index}.`);
    seen.add(row.id);
    const at = path => ({ sha256, pointer: `/records/${index}/${path}` });
    const issue = (code, path) => findings.push({ code, recordId: row.id, source: at(path) });
    const { kind, value } = row.request;
    const requested = normalize(kind, value);
    if (!requested) issue('invalid-request-identifier', 'request/value');
    const request = { kind, ...(requested && { raw: value, canonical: requested }), source: at('request/value') };
    const identifiers = {};
    const fields = {};
    let matched = false;
    if (row.reply === null) issue('reply-missing', 'reply');
    else {
      for (const type of kinds) {
        if (!own(row.reply, type)) continue;
        const raw = row.reply[type];
        const canonical = normalize(type, raw);
        if (!canonical) issue('invalid-reply-identifier', `reply/${type}`);
        else identifiers[type] = { raw, canonical, source: at(`reply/${type}`) };
      }
      if (requested) {
        if (!own(row.reply, kind)) issue('reply-identifier-missing', `reply/${kind}`);
        else if (identifiers[kind] && identifiers[kind].canonical !== requested) issue('reply-identifier-mismatch', `reply/${kind}`);
        else matched = Boolean(identifiers[kind]);
      }
      const checks = {
        key: value => matches(value, citationKey), type: value => ['article', 'misc'].includes(value),
        title: value => plain(value, 512), year: value => Number.isInteger(value) && value >= 1000 && value <= 9999,
        version: value => plain(value, 128) && value.toLowerCase() !== 'unspecified',
        authors: value => Array.isArray(value) && value.length > 0 && value.length <= 64 &&
          value.every(name => only(name, ['family', 'given']) && plain(name.family, 128) && plain(name.given, 128)),
        journal: value => plain(value, 512),
      };
      for (const field of metadata) {
        const path = `reply/${field}`;
        if (own(row.reply, field)) {
          if (checks[field](row.reply[field])) fields[field] = { value: row.reply[field], source: at(path) };
          else issue('invalid-bibtex-metadata', path);
        } else if (field !== 'journal' || row.reply.type === 'article') issue('missing-bibtex-metadata', path);
      }
    }
    return { id: row.id, request, replyStatus: matched ? 'matched' : row.reply === null ? 'missing' : 'unmatched', identifiers, fields };
  });
}

function identity(records) {
  // As in the DOI/PMID reconciler, audit whole connected components before proposing aliases.
  // An arXiv family edge can reveal a version conflict, but is never sufficient to merge versions.
  const groups = new Map();
  const byIdentifier = new Map();
  const parents = records.map((_, i) => i);
  const root = i => {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  };
  for (const [i, row] of records.entries()) {
    if (row.replyStatus !== 'matched') continue;
    for (const kind of kinds) {
      const value = row.identifiers[kind]?.canonical;
      if (!value) continue;
      const tag = `${kind}:${kind === 'arxiv' ? value.replace(/v[0-9]+$/u, '') : value}`;
      if (byIdentifier.has(tag)) parents[root(i)] = root(byIdentifier.get(tag));
      else byIdentifier.set(tag, i);
    }
  }
  records.forEach((row, i) => {
    if (row.replyStatus !== 'matched') return;
    const r = root(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(row);
  });
  const aliases = [];
  const unresolvedIdentities = [];
  const eligible = [];
  const keyOwners = [];
  for (const group of groups.values()) {
    const reasons = [];
    const idOf = row => row.id;
    for (const kind of kinds) {
      if (new Set(group.map(row => row.identifiers[kind]?.canonical).filter(Boolean)).size > 1) reasons.push(`conflicting-${kind}`);
    }
    if (group.some(row => row.identifiers.arxiv && !/v[0-9]+$/u.test(row.identifiers.arxiv.canonical))) reasons.push('unversioned-arxiv');
    if (group.some(row => !row.fields.version) || new Set(group.map(row => row.fields.version?.value)).size > 1) {
      reasons.push('different-or-unverified-version');
    }
    for (const field of metadata.filter(field => !['key', 'version'].includes(field))) {
      // Name property insertion order is not bibliographic content.
      const rep = field === 'authors' ? names => names.map(({ family, given }) => [family, given]) : value => value;
      const values = group.flatMap(row => row.fields[field] ? [JSON.stringify(rep(row.fields[field].value))] : []);
      if (new Set(values).size > 1) reasons.push(`conflicting-${field}`);
    }
    if (reasons.length) {
      unresolvedIdentities.push({ recordIds: group.map(idOf), reasons });
      for (const row of group) keyOwners.push([row]);
    } else {
      const [kept, ...duplicates] = group;
      if (duplicates.length) aliases.push({ keptId: kept.id, aliasIds: duplicates.map(idOf) });
      eligible.push(group);
      keyOwners.push(group);
    }
  }
  return { aliases, unresolvedIdentities, eligible, keyOwners };
}

function keys({ eligible, keyOwners }, findings) {
  const owners = new Map();
  const blocked = new Set();
  for (const group of keyOwners) {
    const proposed = group.filter(row => row.fields.key).map(row => ({ recordId: row.id, ...row.fields.key }));
    if (new Set(proposed.map(key => key.value)).size > 1) {
      findings.push({ code: 'alias-key-disagreement', keys: proposed });
      group.forEach(row => blocked.add(row.id));
    }
    for (const key of proposed) {
      const folded = key.value.toLowerCase();
      if (!owners.has(folded)) owners.set(folded, new Map());
      const byGroup = owners.get(folded);
      if (!byGroup.has(group)) byGroup.set(group, []);
      byGroup.get(group).push(key);
    }
  }
  for (const byGroup of owners.values()) {
    if (byGroup.size > 1) {
      findings.push({ code: 'citation-key-collision', keys: [...byGroup.values()].flat() });
      for (const group of byGroup.keys()) group.forEach(row => blocked.add(row.id));
    }
  }
  for (const finding of findings) if (finding.recordId) blocked.add(finding.recordId);
  return eligible.filter(group => group.every(row => !blocked.has(row.id))).map(([kept, ...aliases]) => ({
    recordId: kept.id, aliasIds: aliases.map(row => row.id), key: kept.fields.key.value, source: kept.fields.key.source,
  }));
}

function checkBibtex(input, pin, records) {
  const script = fileURLToPath(new URL('./check-bibtex-repair.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, input.resolved], { encoding: 'utf8', timeout: 10000, maxBuffer: 4 * MAX_BYTES });
  if (result.error || ![0, 1].includes(result.status)) fail('Local BibTeX diagnostic failed.');
  const report = JSON.parse(result.stdout);
  if (report.bibtexSha256 !== pin) fail('BibTeX changed during diagnosis.');
  const sourceRows = new Map();
  for (const row of records) {
    if (row.replyStatus !== 'matched' || !row.fields.key) continue;
    const folded = row.fields.key.value.toLowerCase();
    if (!sourceRows.has(folded)) sourceRows.set(folded, []);
    sourceRows.get(folded).push(row);
  }
  const headers = new Map();
  for (const line of input.text.split(/\r?\n/u)) {
    const key = /^@(?:article|misc)\{([A-Za-z][A-Za-z0-9:_-]{0,95}),$/u.exec(line)?.[1]?.toLowerCase();
    if (key) headers.set(key, (headers.get(key) ?? 0) + 1);
  }
  // Only bind a diagnosed named field when the candidate and held reply each identify one row.
  // This is a field to inspect, not a claim that candidate bytes came from that reply.
  const supported = new Set(['title', 'authors', 'year', 'version', 'journal', 'doi', 'pmid']);
  const findings = report.findings.map(finding => {
    const field = ({ author: 'authors', note: 'version' })[finding.field] ?? finding.field;
    const folded = finding.citationKey?.toLowerCase();
    const candidates = sourceRows.get(folded);
    const row = candidates?.length === 1 && headers.get(folded) === 1 && candidates[0].fields.key.value === finding.citationKey ? candidates[0] : null;
    const source = supported.has(field) && row ? (row.fields[field] ?? row.identifiers[field])?.source : undefined;
    return { ...finding, ...(source && { source }) };
  });
  return { ...report, findings };
}

try {
  const [path, sha256, bibtex, bibtexSha256, ...extra] = process.argv.slice(2);
  if (!path || !digest(sha256) || (bibtex !== undefined && (!bibtex || !digest(bibtexSha256))) || extra.length) {
    fail('Usage: check-held-identifier-intake.mjs FIXTURE SHA256 [BIBTEX BIBTEX_SHA256]');
  }
  const input = readPinned(path, sha256, 'Fixture');
  const findings = [];
  const records = validate(parseFixture(input.text), sha256, findings);
  const { aliases, unresolvedIdentities, eligible, keyOwners } = identity(records);
  const stableKeys = keys({ eligible, keyOwners }, findings);
  const bibtexRepair = bibtex === undefined ? null : checkBibtex(readPinned(bibtex, bibtexSha256, 'BibTeX candidate'), bibtexSha256, records);
  const blocked = Boolean(findings.length || unresolvedIdentities.length || bibtexRepair?.findings.length);
  console.log(JSON.stringify({ schemaVersion: 1, inputSha256: sha256, status: blocked ? 'blocked' : 'passed',
    records, aliases, unresolvedIdentities, stableKeys, findings, bibtexRepair, citationSupport: 'not-assessed' }, null, 2));
  if (blocked) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read a regular local input file.' : error.message);
  process.exitCode = 2;
}
