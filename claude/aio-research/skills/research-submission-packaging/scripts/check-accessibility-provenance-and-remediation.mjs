import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { dirname, join, parse, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && value.length === 64;
const token = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value) && !/\s/u.test(value);
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 400 &&
  value.trim() === value && !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value);
const locator = value => text(value) && /^#[a-zA-Z][\w-]*$/u.test(value);
const fields = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const disclaimer = 'Synthetic evidence replay only; no scanner run, manual task, conformance or release determination.';

function record(bytes, label) {
  let source, obj;
  try { source = utf8.decode(bytes); obj = JSON.parse(source); }
  catch { throw new Error(`${label}: invalid UTF-8 JSON.`); }
  // The replay profile uses generated JSON; round-trip rejects duplicate keys even at nested levels.
  requireThat(source === `${JSON.stringify(obj, null, 2)}\n`, `${label}: expected canonical JSON without duplicate keys.`);
  return obj;
}

// Operate only in a quiescent local directory. Fixed filenames are never taken from input records.
function reader(directory) {
  requireThat(typeof directory === 'string' && !!directory && !/^[\\/]{2}/.test(directory) &&
    !/^[a-z]:(?![\\/])/i.test(directory), 'Expected a local fixture directory.');
  const dir = resolve(directory);
  const root = parse(dir).root;
  if (process.platform === 'win32') {
    const unsafe = /[:?*<>|"\x00-\x1f]|[ .]$|^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$) *(?:\.|$)/i;
    requireThat(/^[A-Za-z]:\\$/.test(root) && !dir.slice(root.length).split(sep).some(part => unsafe.test(part)),
      'Expected a local fixture directory.');
  }
  for (let path = dir; path !== root; path = dirname(path)) {
    requireThat(lstatSync(path).isDirectory(), 'Expected regular local directory components.');
  }
  return (name, pin) => {
    requireThat(digest(pin), `${name}: invalid SHA-256 pin.`);
    const path = join(dir, name);
    requireThat(lstatSync(path).isFile(), `${name}: expected a regular local file.`);
    const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const stat = fstatSync(fd);
      const { size } = stat;
      requireThat(stat.isFile() && size > 0 && size <= 32_768, `${name}: file outside replay bounds.`);
      const bytes = Buffer.alloc(size + 1);
      let used = 0;
      while (used < bytes.length) {
        const count = readSync(fd, bytes, used, bytes.length - used, null);
        if (count === 0) break;
        used += count;
      }
      requireThat(used === size && sha(bytes.subarray(0, used)) === pin, `${name}: SHA-256 mismatch.`);
      return bytes.subarray(0, used);
    } finally { closeSync(fd); }
  };
}

function lighthouse(record, expectedRevision) {
  requireThat(fields(record, ['schemaVersion', 'kind', 'artifactSha256', 'lhr']) && record.schemaVersion === 1 &&
    record.kind === 'synthetic-lighthouse-export' && record.artifactSha256 === expectedRevision, 'Invalid export binding.');
  const { lhr } = record;
  requireThat(fields(lhr, ['lighthouseVersion', 'categories', 'audits']) && text(lhr.lighthouseVersion) &&
    fields(lhr.categories, ['accessibility']) && fields(lhr.categories.accessibility, ['score', 'auditRefs']),
  'Invalid Lighthouse-shaped export.');
  const { score, auditRefs } = lhr.categories.accessibility;
  requireThat(typeof score === 'number' && score >= 0 && score <= 1 && Array.isArray(auditRefs) &&
    auditRefs.length > 0 && auditRefs.length <= 16 && auditRefs.every(ref => fields(ref, ['id']) && token(ref.id)) &&
    new Set(auditRefs.map(ref => ref.id)).size === auditRefs.length && fields(lhr.audits, auditRefs.map(ref => ref.id)),
  'Invalid accessibility category score or audit references.');
  const findings = [];
  for (const { id } of auditRefs) {
    const audit = lhr.audits[id];
    requireThat(fields(audit, ['id', 'score', 'scoreDisplayMode', 'details']) && audit.id === id &&
      audit.scoreDisplayMode === 'binary' && (audit.score === 0 || audit.score === 1) &&
      fields(audit.details, ['type', 'items']) && audit.details.type === 'table' &&
      Array.isArray(audit.details.items) && audit.details.items.length <= 16 &&
      (audit.score === 0 ? audit.details.items.length > 0 : audit.details.items.length === 0), 'Invalid binary audit.');
    const locators = new Set();
    for (const item of audit.details.items) {
      requireThat(fields(item, ['node']) && fields(item.node, ['type', 'selector']) && item.node.type === 'node' &&
        locator(item.node.selector) && !locators.has(item.node.selector), 'Invalid or duplicate audit locator.');
      locators.add(item.node.selector);
      findings.push({ rule: id, locator: item.node.selector, artifactSha256: expectedRevision });
    }
  }
  return { score, version: lhr.lighthouseVersion, findings };
}

function replay(read, manifest) {
  const { candidateSha256, scannedSha256, manualArtifactSha256, report1Sha256, report2Sha256, manualSha256 } = manifest;
  read('candidate.html', candidateSha256);
  read('scanned.html', scannedSha256);
  read('manual.html', manualArtifactSha256);
  const reports = [report1Sha256, report2Sha256].map((pin, index) => {
    const result = lighthouse(record(read(`report-${index + 1}.json`, pin), 'Lighthouse export'), scannedSha256);
    return { ...result, evidenceSha256: pin };
  });
  const manual = record(read('manual.json', manualSha256), 'Manual evidence');
  requireThat(fields(manual, ['schemaVersion', 'kind', 'artifactSha256', 'rule', 'locator', 'result', 'note']) &&
    manual.schemaVersion === 1 && manual.kind === 'synthetic-manual-record' && manual.artifactSha256 === manualArtifactSha256 &&
    token(manual.rule) && locator(manual.locator) && manual.result === 'fail' && text(manual.note), 'Invalid manual finding or binding.');
  const findings = new Map();
  function add(finding, evidence) {
    const { rule, locator, artifactSha256 } = finding;
    const key = JSON.stringify([rule, locator, artifactSha256]);
    if (!findings.has(key)) findings.set(key, { rule, locator, artifactSha256, result: 'fail',
      status: artifactSha256 === candidateSha256 ? 'bound-to-candidate' : 'stale-for-candidate', evidence: [] });
    findings.get(key).evidence.push(evidence);
  }
  reports.forEach(({ findings, evidenceSha256 }, index) => {
    for (const finding of findings) add(finding, { kind: 'synthetic-lighthouse-export', report: index + 1, evidenceSha256 });
  });
  add(manual, { kind: manual.kind, evidenceSha256: manualSha256, note: manual.note });
  return { candidateSha256, candidateScanStatus: candidateSha256 === scannedSha256 ? 'recorded-synthetic-export' : 'untested',
    reports: reports.map(({ score, version, evidenceSha256 }) => ({ score, version, evidenceSha256, artifactSha256: scannedSha256 })),
    findings: [...findings.values()] };
}

function remediation(read, manifest) {
  const { baselineSha256, proposedSha256, findingsSha256 } = manifest;
  read('baseline.pdf', baselineSha256);
  if (proposedSha256 !== null) read('proposed.pdf', proposedSha256);
  const data = record(read('findings.json', findingsSha256), 'Remediation findings');
  requireThat(fields(data, ['schemaVersion', 'kind', 'artifactSha256', 'findings']) && data.schemaVersion === 1 &&
    data.kind === 'synthetic-remediation-findings' && data.artifactSha256 === baselineSha256 &&
    Array.isArray(data.findings) && data.findings.length > 0 && data.findings.length <= 16, 'Invalid remediation record binding or count.');
  const ids = new Set();
  const findings = data.findings.map(row => {
    requireThat(fields(row, ['document', 'rule', 'page', 'location', 'criterion', 'staleHelpUrl', 'nativeReference']) &&
      token(row.document) && token(row.rule) && Number.isInteger(row.page) && row.page > 0 && row.page <= 256 &&
      text(row.location) && fields(row.nativeReference, ['id', 'revision', 'tool', 'steps']) &&
      token(row.nativeReference.id) && token(row.nativeReference.revision) && text(row.nativeReference.tool) &&
      text(row.nativeReference.steps), 'Invalid remediation finding or reference.');
    const advisory = row.criterion === null;
    requireThat(advisory ? text(row.staleHelpUrl) && /^https:\/\/example\.invalid\/[a-z0-9/-]+$/.test(row.staleHelpUrl) :
      text(row.criterion) && /^WCAG 2\.2 [1-4]\.[1-9]\.[1-9][0-9]?$/.test(row.criterion) && row.staleHelpUrl === null,
    'Expected a criterion-backed finding or a synthetic stale help advisory.');
    const id = sha(JSON.stringify([row.document, row.rule, row.page, row.location]));
    requireThat(!ids.has(id), 'Duplicate remediation finding.');
    ids.add(id);
    return { id, ...row, classification: advisory ? 'advisory' : 'standards-backed-failure',
      status: advisory ? 'stale-reference' : 'open-pending-native-reexport-retest' };
  });
  // Quote all cells, escape quotes and neutralize spreadsheet formula-leading strings.
  const cell = value => `"${String(value ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
  const csv = [['id', 'document', 'baseline_sha256', 'rule', 'page', 'location', 'criterion', 'classification', 'status',
    'stale_help_url', 'native_reference', 'reference_revision', 'native_tool', 'native_steps'],
  ...findings.map(row => [row.id, row.document, baselineSha256, row.rule, row.page, row.location, row.criterion,
    row.classification, row.status, row.staleHelpUrl, row.nativeReference.id, row.nativeReference.revision,
    row.nativeReference.tool, row.nativeReference.steps])].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
  return { baselineSha256, proposedSha256, proposedStatus: 'untested', findings, csv };
}

const schema = new Map([
  ['replay', ['candidateSha256', 'scannedSha256', 'manualArtifactSha256', 'report1Sha256', 'report2Sha256', 'manualSha256']],
  ['remediation', ['baselineSha256', 'proposedSha256', 'findingsSha256']],
]);
export function check(directory, manifestPin) {
  const read = reader(directory);
  const manifest = record(read('manifest.json', manifestPin), 'Manifest');
  const keys = schema.get(manifest?.mode);
  requireThat(keys && fields(manifest, ['schemaVersion', 'mode', ...keys]) && manifest.schemaVersion === 1, 'Invalid fixture manifest.');
  const result = manifest.mode === 'replay' ? replay(read, manifest) : remediation(read, manifest);
  return { schemaVersion: 1, mode: manifest.mode, manifestSha256: manifestPin, disclaimer, ...result };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    requireThat(process.argv.length === 4, 'Usage: check-accessibility-provenance-and-remediation.mjs FIXTURE_DIR RETAINED_MANIFEST_SHA256');
    console.log(JSON.stringify(check(process.argv[2], process.argv[3]), null, 2));
  } catch (error) {
    console.log(JSON.stringify({ schemaVersion: 1, status: 'invalid-evidence', error: error.message }));
    process.exitCode = 2;
  }
}
