import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const digest = value => typeof value === 'string' && value.length === 64 && !/[^a-f0-9]/u.test(value);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function run(script, args) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  });
  if (result.error || ![0, 1].includes(result.status)) {
    throw new Error(result.status === 2 && result.stderr.trim() || 'Local bibliography helper failed.');
  }
  return JSON.parse(result.stdout);
}

function project(intake, id) {
  // A stable key is necessary but not sufficient: only bridge a reviewed DOI/PMID alias.
  const stable = intake.stableKeys.find(row => row.recordId === id);
  if (!stable?.aliasIds.length) return null;
  const byId = new Map(intake.records.map(row => [row.id, row]));
  const sourceIds = [id, ...stable.aliasIds];
  const sources = sourceIds.map(sourceId => byId.get(sourceId));
  const [kept] = sources;
  if (sources.some(row => row.request.kind === 'arxiv' || row.identifiers.arxiv) ||
      !sources.some(row => row.request.kind === 'doi') || !sources.some(row => row.request.kind === 'pmid')) return null;

  const { key, type, title, year, version, authors, journal } = kept.fields;
  // Prefer the kept reply; use an alias only for an observed identifier in the same agreed group.
  const doi = sources.find(row => row.identifiers.doi)?.identifiers.doi;
  const pmid = sources.find(row => row.identifiers.pmid)?.identifiers.pmid;
  if (!doi || !pmid) return null;
  const fieldSources = { key: key.source, type: type.source, title: title.source, author: authors.source,
    year: year.source, note: version.source, ...(journal && { journal: journal.source }), doi: doi.source, pmid: pmid.source };
  const provenance = Object.fromEntries(Object.entries(fieldSources)
    .filter(([field]) => field !== 'key' && field !== 'type')
    .map(([field, source]) => [field === 'note' ? 'version' : field,
      { sourceSha256: source.sha256, locator: source.pointer }]));
  const record = { id, title: title.value, year: year.value, version: version.value, doi: doi.canonical, pmid: pmid.canonical,
    bibtex: { key: key.value, type: type.value, authors: authors.value, ...(journal && { journal: journal.value }), provenance } };
  return { sourceIds, fieldSources, record };
}

function main() {
  const [mode, fixture, fixturePin, id, candidate, candidatePin, ...extra] = process.argv.slice(2);
  if (!fixture || !digest(fixturePin) || !id || id.length > 96 || !/^[A-Za-z0-9]/u.test(id) || /[^A-Za-z0-9._-]/u.test(id) ||
      extra.length || !((mode === 'export' && candidate === undefined) || (mode === 'round-trip' && candidate && digest(candidatePin)))) {
    throw new Error('Usage: check-held-identifier-export.mjs export FIXTURE FIXTURE_SHA256 KEPT_ID | round-trip FIXTURE FIXTURE_SHA256 KEPT_ID BIBTEX BIBTEX_SHA256');
  }
  // Intake owns the raw-input boundary, including byte pins, bounds, JSON and local-path checks.
  const intake = run('./check-held-identifier-intake.mjs', [fixture, fixturePin, ...(candidate ? [candidate, candidatePin] : [])]);
  if (intake.inputSha256 !== fixturePin || (candidate && intake.bibtexRepair?.bibtexSha256 !== candidatePin)) {
    throw new Error('Intake did not check the pinned bytes.');
  }
  const report = { schemaVersion: 1, inputSha256: fixturePin, requestedSourceId: id, intake };
  const projection = project(intake, id);
  if (!projection) return { ...report, status: 'selection-blocked', reason: 'not-an-eligible-kept-doi-pmid-alias' };
  if (intake.bibtexRepair?.findings.length) return { ...report, status: 'round-trip-invalid' };

  // Only the projected kept row enters the worklist; the complete source audit stays in intake.
  const { sourceIds, fieldSources, record } = projection;
  const worklist = JSON.stringify({ schemaVersion: 1, records: [record] });
  const worklistSha256 = sha(worklist);
  const tempRoot = realpathSync.native(tmpdir());
  if (/^[\\/]{2}/u.test(tempRoot)) throw new Error('Use a trusted local temporary directory.');
  const temporary = mkdtempSync(join(tempRoot, 'held-identifier-export-'));
  try {
    const path = join(temporary, 'worklist.json');
    writeFileSync(path, worklist, { mode: 0o600, flag: 'wx' });
    const selection = run('./check-reviewed-bibliography-selection.mjs',
      [mode, path, worklistSha256, ...(candidate ? [candidate, candidatePin] : []), id]);
    if (selection.inputSha256 !== worklistSha256 ||
        (candidate && selection.status !== 'selection-blocked' && selection.bibtexSha256 !== candidatePin)) {
      throw new Error('Reviewed selection did not check the pinned bytes.');
    }
    const expectedStatus = candidate ? 'round-trip-preserved' : 'selection-exported';
    if (selection.status === expectedStatus) {
      const [key] = selection.keyMap;
      if (selection.keyMap.length !== 1 || key.keptId !== id || key.citationKey !== record.bibtex.key ||
          key.sourceIds.length !== 1 || key.sourceIds[0] !== id || (!candidate && sha(selection.bibtex) !== selection.bibtexSha256)) {
        throw new Error('Reviewed selection did not preserve the kept key and source.');
      }
    }
    return { ...report, status: selection.status, sourceIds, fieldSources, worklistSha256, selection };
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

try {
  const report = main();
  console.log(JSON.stringify(report, null, 2));
  if (!['selection-exported', 'round-trip-preserved'].includes(report.status)) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? 'Could not check local bibliography inputs.' : error.message);
  process.exitCode = 2;
}
