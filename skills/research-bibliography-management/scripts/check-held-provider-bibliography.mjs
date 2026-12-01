import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const maxInput = 128 * 1024;
const maxRecords = 32;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = reason => { throw new Error(reason); };
const local = path => !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');

function readPinned(path, digest) {
  if (!local(path) || !local(resolve(path))) fail('Use a regular local held export.');
  const selected = resolve(path);
  const before = lstatSync(selected);
  if (!before.isFile() || before.size > maxInput) fail('Expected a regular held export of at most 128 KiB.');
  const canonical = realpathSync.native(selected);
  if (!local(canonical)) fail('Use a regular local held export.');
  const fd = openSync(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.size > maxInput || opened.dev !== before.dev || opened.ino !== before.ino) {
      fail('Held export changed before reading.');
    }
    const bytes = Buffer.alloc(opened.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size !== opened.size) fail('Held export changed size while reading.');
    const exact = bytes.subarray(0, size);
    if (sha(exact) !== digest) fail('Held export SHA-256 does not match its pin.');
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(exact); }
    catch { fail('Held export is not valid UTF-8.'); }
  } finally { closeSync(fd); }
}

function parse(text) {
  let input;
  try { input = JSON.parse(text); }
  catch { fail('Held export must be valid JSON without a BOM.'); }
  // Grammar is already checked: the only string tokens followed by a colon are member names.
  const parents = [];
  const skipSpace = index => {
    while (' \t\r\n'.includes(text[index] ?? ':')) index++;
    return index;
  };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      const start = i++;
      while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1;
      const colon = skipSpace(i + 1);
      if (text[colon] !== ':') continue;
      const name = JSON.parse(text.slice(start, i + 1));
      const seen = parents.at(-1);
      if (seen.has(name)) fail('Duplicate JSON object key in held export.');
      seen.add(name);
      if (name === 'issuedYear') {
        const startValue = skipSpace(colon + 1);
        if (!/^[1-9][0-9]{3}[ \t\r\n,}]/.test(text.slice(startValue, startValue + 5))) {
          fail('issuedYear must be an exact four-digit integer.');
        }
      }
    } else if (text[i] === '{' || text[i] === '[') {
      if (parents.length === 8) fail('Held export exceeds the JSON nesting limit.');
      parents.push(text[i] === '{' ? new Set() : null);
    } else if (text[i] === '}' || text[i] === ']') parents.pop();
  }
  return input;
}

const fields = (value, required, optional = []) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  required.every(key => Object.hasOwn(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
const plain = (value, max = 512) => typeof value === 'string' && value.length <= max && Boolean(value.trim()) && value === value.trim() &&
  value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const nameList = list => Array.isArray(list) && list.length >= 1 && list.length <= 16 &&
  list.every(name => fields(name, ['surname', 'forename']) && plain(name.surname, 128) && plain(name.forename, 128));
const names = list => list.map(({ surname, forename }) => ({ family: surname, given: forename }));
const optionalScalars = { journal: 'periodical', volume: 'volumeLabel', number: 'issueLabel', pages: 'pageRange' };

function reviewedWorklist(input, sourceSha256) {
  if (!fields(input, ['schemaVersion', 'kind', 'items']) || input.schemaVersion !== 1 || input.kind !== 'synthetic-held-bibliography' ||
      !Array.isArray(input.items) || input.items.length < 1 || input.items.length > maxRecords) {
    fail('Expected a version 1 synthetic held export with 1–32 items.');
  }
  const itemIds = new Set();
  const records = input.items.map((item, index) => {
    if (!fields(item, ['itemId', 'reviewedKey', 'metadata']) || !plain(item.itemId, 96) ||
        !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(item.itemId) || itemIds.has(item.itemId) ||
        !plain(item.reviewedKey, 96) || !/^[A-Za-z][A-Za-z0-9:_-]*$/.test(item.reviewedKey)) {
      fail(`Invalid item ID or reviewed key, or duplicate item ID, at item ${index}.`);
    }
    itemIds.add(item.itemId);
    const m = item.metadata;
    if (!fields(m, ['entryType', 'displayTitle', 'issuedYear', 'releaseVersion', 'creators'],
      ['editors', 'doiText', 'pmidText', ...Object.values(optionalScalars)]) || !['article', 'misc'].includes(m.entryType) ||
      !plain(m.displayTitle) || !Number.isInteger(m.issuedYear) || !plain(m.releaseVersion, 128) ||
      m.releaseVersion.toLowerCase() === 'unspecified' || !nameList(m.creators) ||
      (Object.hasOwn(m, 'editors') && !nameList(m.editors)) || (m.entryType === 'article' && !Object.hasOwn(m, 'periodical'))) {
      fail(`Invalid or unsupported reviewed metadata at item ${index}.`);
    }
    const provenance = {};
    const trace = (field, path) => { provenance[field] = { sourceSha256, locator: `/items/${index}/${path}` }; };
    const metadata = (field, name) => { trace(field, `metadata/${name}`); return m[name]; };
    trace('id', 'itemId');
    trace('key', 'reviewedKey');
    const row = { id: item.itemId, title: metadata('title', 'displayTitle'), year: metadata('year', 'issuedYear'),
      version: metadata('version', 'releaseVersion') };
    const entry = { key: item.reviewedKey, type: metadata('type', 'entryType'), authors: names(metadata('author', 'creators')) };
    if (Object.hasOwn(m, 'editors')) entry.editors = names(metadata('editor', 'editors'));
    for (const [field, name, target] of [
      ...Object.entries(optionalScalars).map(([field, name]) => [field, name, entry]),
      ['doi', 'doiText', row], ['pmid', 'pmidText', row],
    ]) {
      if (!Object.hasOwn(m, name)) continue;
      if (!plain(m[name])) fail(`Invalid ${field} at item ${index}.`);
      target[field] = metadata(field, name);
    }
    row.bibtex = { ...entry, provenance };
    return row;
  });
  return { schemaVersion: 1, records };
}

const exporter = fileURLToPath(new URL('./export-reviewed-bibtex.mjs', import.meta.url));
function run(mode, args, statuses = [0]) {
  const result = spawnSync(process.execPath, [exporter, mode, ...args], {
    encoding: 'utf8', windowsHide: true, timeout: 25000, maxBuffer: 2 * 1024 * 1024,
  });
  if (result.error || !statuses.includes(result.status) || !result.stdout) fail(`Local reviewed BibTeX ${mode} failed.`);
  return result.stdout;
}

function check(worklist, sourceSha256) {
  const configuredTemp = tmpdir();
  if (!local(configuredTemp) || !local(resolve(configuredTemp))) fail('Use a trusted local temporary directory.');
  const tempRoot = realpathSync.native(configuredTemp);
  if (!local(tempRoot)) fail('Use a trusted local temporary directory.');
  const temp = mkdtempSync(join(tempRoot, 'held-provider-bibliography-'));
  try {
    const path = join(temp, 'worklist.json');
    const bytes = Buffer.from(JSON.stringify(worklist));
    const worklistSha256 = sha(bytes);
    writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
    // The exporter check calls the shared identity reconciler. Its proposed key map is never a blocked output.
    const checked = JSON.parse(run('check', [path], [0, 1]));
    if (checked.inputSha256 !== worklistSha256) fail('Generated worklist changed during checking.');
    const base = { schemaVersion: 1, sourceSha256, worklistSha256 };
    const findings = checked.findings.map(({ code, recordIds, field, reasons }) => ({ code, recordIds, field, reasons }));
    if (checked.status === 'declared-export-ready') {
      for (const { sourceIds } of checked.keyMap) {
        if (sourceIds.length > 1) findings.push({ code: 'identity-merge-not-round-tripped', recordIds: sourceIds });
      }
    }
    if (checked.status !== 'declared-export-ready' || findings.length) return { ...base, status: 'blocked', findings };

    const candidate = join(temp, 'candidate.bib');
    const bibtex = run('export', [path]);
    writeFileSync(candidate, bibtex, { flag: 'wx', mode: 0o600 });
    const receipt = JSON.parse(run('round-trip', [path, worklistSha256, candidate]));
    if (receipt.status !== 'round-trip-preserved' || receipt.inputSha256 !== worklistSha256 || receipt.bibtexSha256 !== sha(bibtex)) {
      fail('Local reviewed BibTeX replay did not preserve the pinned worklist and candidate.');
    }
    return { ...base, status: 'round-trip-preserved', worklist, bibtex, receipt };
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

try {
  const [path, digest, ...extra] = process.argv.slice(2);
  if (!path || digest?.length !== 64 || /[^a-f0-9]/.test(digest) || extra.length) {
    fail('Usage: check-held-provider-bibliography.mjs HELD_EXPORT.json HELD_EXPORT_SHA256');
  }
  const worklist = reviewedWorklist(parse(readPinned(path, digest)), digest);
  const report = check(worklist, digest);
  console.log(JSON.stringify(report, null, 2));
  if (report.status === 'blocked') process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not process the local held export or private temporary files.' : error.message);
  process.exitCode = 2;
}
