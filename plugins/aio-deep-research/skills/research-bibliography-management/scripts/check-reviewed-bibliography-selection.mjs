import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const maxBytes = 1024 * 1024;
const maxRows = 64;
const exporter = fileURLToPath(new URL('./export-reviewed-bibtex.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = text => typeof text === 'string' && text.length === 64 && !/[^a-f0-9]/.test(text);
const sourceId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/u.exec(value)?.[0] === value;
const citationKey = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9:_-]{0,95}$/u.exec(value)?.[0] === value;
const local = path => !/^[\\/]{2}/.test(path) && !path.replace(/^[A-Za-z]:[\\/]/, '').includes(':');

function readPinned(path, expected, limit, label) {
  if (!local(path) || !local(resolve(path))) throw new Error(`Select a regular local ${label}.`);
  const before = lstatSync(resolve(path));
  if (!before.isFile() || before.size > limit) throw new Error(`Select a regular ${label} up to ${limit / maxBytes} MiB.`);
  const canonical = realpathSync.native(resolve(path));
  if (!local(canonical)) throw new Error(`Select a regular local ${label}.`);
  const fd = openSync(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = fstatSync(fd);
    if (!opened.isFile() || opened.size > limit || opened.dev !== before.dev || opened.ino !== before.ino) {
      throw new Error(`${label} changed before reading.`);
    }
    const buffer = Buffer.alloc(opened.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    const after = fstatSync(fd);
    if (size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.ctimeMs !== opened.ctimeMs) {
      throw new Error(`${label} changed while reading.`);
    }
    const bytes = buffer.subarray(0, size);
    if (sha(bytes) !== expected) throw new Error(`${label} does not match its SHA-256 pin.`);
    return bytes;
  } finally { closeSync(fd); }
}

function audit(records, full, checkRows) {
  const findings = full.findings.filter(({ code }) => code !== 'citation-key-collision');
  // Reconciliation runs before the default metadata check. It can omit a row even
  // when that row has a repeated key or bad metadata. Recover those row diagnostics.
  const merged = [
    ...full.keyMap.map(row => row.sourceIds),
    ...full.findings.filter(row => row.code === 'entry-metadata-missing').map(row => row.recordIds),
  ].filter(ids => ids.length > 1);
  for (const recordIds of merged) findings.push({ code: 'identity-merge-forbidden', recordIds });
  const byId = new Map(records.map(row => [row.id, row]));
  for (let i = 1; merged.some(group => i < group.length); i++) {
    // No two rows from one identity group are in this pass; check the original fields unchanged.
    const rows = merged.filter(group => i < group.length).map(group => byId.get(group[i]));
    findings.push(...checkRows(rows).findings.filter(({ code }) => code !== 'citation-key-collision'));
  }
  const keys = new Map();
  for (const row of records) {
    if (!citationKey(row.bibtex?.key)) continue;
    const folded = row.bibtex.key.toLowerCase();
    if (!keys.has(folded)) keys.set(folded, []);
    keys.get(folded).push(row.id);
  }
  for (const recordIds of keys.values()) {
    if (recordIds.length > 1) findings.push({ code: 'citation-key-collision', field: 'key', recordIds });
  }
  return findings.map(issue => {
    if (issue.code === 'journal-metadata-missing-or-invalid') return { ...issue, field: 'journal' };
    if (issue.code === 'author-metadata-missing-or-invalid') return { ...issue, field: 'author' };
    return issue;
  });
}

function main() {
  const [mode, path, inputSha256, ...args] = process.argv.slice(2);
  const [candidatePath, candidatePin] = mode === 'round-trip' ? args.splice(0, 2) : [];
  if (!['check', 'export', 'round-trip'].includes(mode) || !path || !digest(inputSha256) ||
      (mode === 'round-trip' && (!candidatePath || !digest(candidatePin))) ||
      !args.length || args.length > maxRows || !args.every(sourceId)) {
    throw new Error('Usage: check-reviewed-bibliography-selection.mjs check|export BATCH BATCH_SHA256 ID... | round-trip BATCH BATCH_SHA256 BIBTEX BIBTEX_SHA256 ID...');
  }
  const batch = readPinned(path, inputSha256, maxBytes, 'Batch');
  const { schemaVersion, records } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(batch)) ?? {};
  if (schemaVersion !== 1 || !Array.isArray(records) || records.length < 1 || records.length > maxRows) {
    throw new Error('Expected a version 1 bibliography worklist with 1–64 records.');
  }
  const tempRoot = realpathSync.native(tmpdir());
  if (!local(tempRoot)) throw new Error('Use a local temporary directory.');
  const temporary = mkdtempSync(join(tempRoot, 'reviewed-bibliography-'));
  try {
    const deadline = Date.now() + 20000;
    function run(command, ...parameters) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Local bibliography checks exceeded the time limit.');
      const result = spawnSync(process.execPath, [exporter, command, ...parameters], {
        encoding: 'utf8', timeout: remaining, maxBuffer: 20 * maxBytes, windowsHide: true,
      });
      if (result.error || ![0, 1].includes(result.status)) throw new Error('Local bibliography check failed.');
      return { stdout: result.stdout, ok: result.status === 0 };
    }
    function snapshot(name, bytes) {
      const frozenPath = join(temporary, name);
      writeFileSync(frozenPath, bytes, { mode: 0o600 });
      return frozenPath;
    }
    function check(frozenPath, expected) {
      const { stdout } = run('check', frozenPath);
      if (!stdout) throw new Error('Batch identity or worklist structure is invalid; no subset can be approved.');
      const report = JSON.parse(stdout);
      if (report.inputSha256 !== expected) throw new Error('Local check did not read the expected worklist bytes.');
      return report;
    }
    const encode = rows => JSON.stringify({ schemaVersion: 1, records: rows });
    const full = check(snapshot('batch.json', batch), inputSha256);
    const findings = audit(records, full, rows => {
      const bytes = encode(rows);
      return check(snapshot('diagnostic.json', bytes), sha(bytes));
    });
    const selected = new Set();
    const selectionFindings = [];
    const known = new Set(records.map(row => row.id));
    for (const id of args) {
      if (selected.has(id)) selectionFindings.push({ code: 'selection-id-repeated', recordIds: [id] });
      else if (!known.has(id)) selectionFindings.push({ code: 'selection-id-unknown', recordIds: [id] });
      selected.add(id);
    }
    const ineligible = new Set(findings.flatMap(row => row.recordIds));
    const entries = records.map(({ id }) => ({ sourceId: id, selected: selected.has(id), eligible: !ineligible.has(id) }));
    for (const { sourceId: id, selected, eligible } of entries) {
      if (selected && !eligible) selectionFindings.push({ code: 'selected-entry-ineligible', recordIds: [id] });
    }
    const report = { schemaVersion: 1, inputSha256, selectedSourceIds: args, entries, findings, selectionFindings, keyMap: [] };
    if (selectionFindings.length) return { ...report, status: 'selection-blocked' };

    const subset = records.filter(row => selected.has(row.id));
    const subsetBytes = encode(subset);
    report.subsetSha256 = sha(subsetBytes);
    const subsetPath = snapshot('selected.json', subsetBytes);
    const subsetCheck = check(subsetPath, report.subsetSha256);
    if (subsetCheck.status !== 'declared-export-ready' || subsetCheck.keyMap.length !== subset.length ||
        subsetCheck.keyMap.some((row, i) => row.keptId !== subset[i].id || row.sourceIds.length !== 1 || row.sourceIds[0] !== subset[i].id)) {
      return { ...report, status: 'selection-blocked', selectionFindings: [{ code: 'strict-subset-check-failed', recordIds: subset.map(row => row.id) }],
        subsetFindings: subsetCheck.findings };
    }
    report.keyMap = subsetCheck.keyMap;
    if (mode === 'check') return { ...report, status: 'selection-export-ready' };
    if (mode === 'export') {
      const { stdout, ok } = run('export', subsetPath);
      if (!ok || !stdout) throw new Error('Strict selected export failed.');
      return { ...report, status: 'selection-exported', bibtexSha256: sha(stdout), bibtex: stdout };
    }
    const candidate = readPinned(candidatePath, candidatePin, 20 * maxBytes, 'BibTeX file');
    const { stdout, ok } = run('round-trip', subsetPath, report.subsetSha256, snapshot('candidate.bib', candidate));
    if (!stdout) return { ...report, status: 'round-trip-invalid', bibtexSha256: candidatePin };
    const replay = JSON.parse(stdout);
    if (replay.inputSha256 !== report.subsetSha256 || replay.bibtexSha256 !== candidatePin ||
        JSON.stringify(replay.keyMap) !== JSON.stringify(report.keyMap)) throw new Error('Round-trip did not match the reviewed inputs.');
    return { ...report, status: ok ? 'round-trip-preserved' : 'round-trip-mismatch', bibtexSha256: candidatePin,
      roundTripFindings: replay.findings };
  } finally { rmSync(temporary, { recursive: true, force: true }); }
}

try {
  const report = main();
  console.log(JSON.stringify(report, null, 2));
  if (['selection-blocked', 'round-trip-invalid', 'round-trip-mismatch'].includes(report.status)) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not read or check the local bibliography inputs.' : error.message);
  process.exitCode = 2;
}
