import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = new URL('../../../skills/research-submission-packaging/scripts/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const checksum = key => `${key}Sha256`;
const pdfinfo = process.env.A11Y_PDFINFO; // Opt-in trusted installed binary, never searched on PATH.

function fixture(t) {
  const dir = mkdtempSync(join(realpathSync(process.env.A11Y_TEST_TMPDIR ?? tmpdir()), 'a11y-provenance-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (name, bytes) => {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    return path;
  };
  const cli = (script, status, ...args) => {
    const run = spawnSync(process.execPath, [fileURLToPath(new URL(script, scripts)), ...args], {
      encoding: 'utf8', timeout: 10_000, maxBuffer: 65_536,
    });
    assert.ifError(run.error);
    assert.equal(run.status, status, run.stderr || run.stdout);
    return JSON.parse(run.stdout);
  };
  function run(manifest, status = 0, pin = sha(json(manifest))) {
    put('manifest.json', json(manifest));
    return cli('check-accessibility-provenance-and-remediation.mjs', status, dir, pin);
  }
  return { dir, put, cli, run };
}

// This handwritten, deterministic generator emits only the fixed one-page specimens below.
function pdf(label, role, revision) {
  const body = `BT /F1 18 Tf 48 720 Td /${role} <</MCID 0>> BDC (${label}) Tj EMC ET\n`;
  const table = role === 'TD';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /MarkInfo << /Marked true >> /StructTreeRoot 6 0 R /Lang (en) >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /StructParents 0 >>',
    `<< /Length ${Buffer.byteLength(body)} >>\nstream\n${body}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /StructTreeRoot /K 7 0 R /ParentTree 9 0 R /ParentTreeNextKey 1 >>',
    '<< /Type /StructElem /S /Document /P 6 0 R /K 8 0 R >>',
    table ? '<< /Type /StructElem /S /Table /P 7 0 R /K 10 0 R >>' :
      `<< /Type /StructElem /S /${role} /P 7 0 R /Pg 3 0 R /K 0 >>`,
    `<< /Nums [0 [${table ? 11 : 8} 0 R]] >>`,
    ...(table ? [
      '<< /Type /StructElem /S /TR /P 8 0 R /K 11 0 R >>',
      '<< /Type /StructElem /S /TD /P 10 0 R /Pg 3 0 R /K 0 >>',
    ] : []),
  ];
  let source = `%PDF-1.4\n% Synthetic revision ${revision}\n`;
  const offsets = objects.map((object, i) => {
    const offset = Buffer.byteLength(source);
    source += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(source);
  source += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) source += `${String(offset).padStart(10, '0')} 00000 n \n`;
  return Buffer.from(`${source}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, 'ascii');
}

const pdfFixtures = {
  'north-v1': pdf('North logs', 'P', 1), 'north-v2': pdf('North logs', 'H1', 2),
  'south-v1': pdf('South logs', 'P', 1), 'table-v1': pdf('Day', 'TD', 1),
  'table-v2': pdf('Day', 'TD', 2),
};
// Retain pins from controlled source bytes, before creating or reading any on-disk input.
const pdfPins = Object.fromEntries(Object.entries(pdfFixtures).map(([name, bytes]) => [name, sha(bytes)]));
function observe(t, path, pin) {
  assert.ok(isAbsolute(pdfinfo) && !/^[\\/]{2}/.test(pdfinfo) && lstatSync(pdfinfo).isFile(),
    'A11Y_PDFINFO must be the absolute path to a trusted installed pdfinfo binary.');
  const bytes = readFileSync(path);
  assert.ok(bytes.length <= 4096);
  assert.equal(sha(bytes), pin);
  const run = spawnSync(pdfinfo, ['-enc', 'UTF-8', '-struct-text', path], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 16_384,
  });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
  t.diagnostic(`${path}: ${JSON.stringify(run.stdout.trim())}`);
  return run.stdout;
}

const north = { id: 'tag-inspection', method: 'automated', criterion: '1.3.1', locator: 'Page 1, North logs title' };
const south = { ...north, locator: 'Page 1, South logs title' };
const table = { ...north, locator: 'Page 1, Table 1, row 1 column 1 (Day)' };

function tagResult(tree, id) {
  if (id === 'table-v1') {
    assert.match(tree, /^\s*Document\b[\s\S]*^\s*Table\b[\s\S]*^\s*TR\b[\s\S]*^\s*TD\b[\s\S]*"Day"/m);
    assert.doesNotMatch(tree, /^\s*TH\b/m);
    return 'fail';
  }
  const label = id.startsWith('north') ? 'North logs' : 'South logs';
  const heading = new RegExp(`^\\s*H1\\b[^\\r\\n]*[\\r\\n]+\\s*"${label}"`, 'm').test(tree);
  const para = new RegExp(`^\\s*P\\b[^\\r\\n]*[\\r\\n]+\\s*"${label}"`, 'm').test(tree);
  assert.notEqual(heading, para, 'Expected exactly one known tag around the fixed text');
  return heading ? 'pass' : 'fail';
}

const skipPdf = pdfinfo ? false : 'Set A11Y_PDFINFO to an explicit trusted installed pdfinfo executable';
test('observed PDF tags: shared template, distinct findings, unrelated table, only fresh fixed revision closes', { skip: skipPdf }, t => {
  const f = fixture(t);
  const results = new Map();
  for (const [doc, template, check, before, after] of [
    ['north', 'title-template-r1', north, 'north-v1', 'north-v2'],
    ['south', 'title-template-r1', south, 'south-v1', 'south-v1'],
    ['table', 'table-template-r1', table, 'table-v1', 'table-v1'],
  ]) {
    const plan = json({ schemaVersion: 1, kind: 'document-accessibility-plan', standard: 'WCAG 2.2 (exercise only)',
      scope: `Fictional ${doc} PDF tag inspection`, required: [check,
        { id: 'assisted-review', method: 'manual', criterion: '1.3.2', locator: 'Page 1, reader navigation' }] });
    const planPin = sha(plan);
    const planPath = f.put(`${doc}-plan.json`, plan);
    function snapshot(id) {
      const path = f.put(`${id}.pdf`, pdfFixtures[id]);
      const result = tagResult(observe(t, path, pdfPins[id]), id);
      const receipts = json({ schemaVersion: 1, kind: 'document-accessibility-receipts', artifactSha256: pdfPins[id],
        planSha256: planPin, receipts: [{ id: check.id, locator: check.locator, result,
          environment: 'Installed Poppler pdfinfo -struct-text', note: 'Observed this synthetic tag tree only.',
          severity: result === 'fail' ? 'medium' : null,
          remediation: result === 'fail' ? 'Correct the native structure and re-export.' : null }] });
      return { path, receipts, record: f.put(`${id}-receipts.json`, receipts) };
    }
    const prior = snapshot(before);
    const current = before === after ? prior : snapshot(after);
    const output = f.cli('check-document-accessibility-retest.mjs', 1, current.path, prior.path, planPath,
      prior.record, current.record, planPin, sha(prior.receipts));
    assert.equal(output.baseline.artifactSha256, pdfPins[before]);
    assert.equal(output.current.artifactSha256, pdfPins[after]);
    assert.equal(output.baseline.results[0].result, 'fail');
    assert.equal(output.current.results[1].result, 'not-run');
    assert.deepEqual(output.findings.map(({ locator, status }) => [locator, status]),
      [[check.locator, before === after ? 'open' : 'resolved']]);
    if (before !== after) {
      const stale = f.cli('check-document-accessibility-retest.mjs', 1, prior.path, prior.path, planPath,
        prior.record, current.record, planPin, sha(prior.receipts));
      assert.equal(stale.current.bindingCurrent, false);
      assert.equal(stale.findings[0].status, 'open');
    }
    results.set(doc, { ...output.findings[0], template,
      defect: doc === 'table' ? 'no-column-header-tag' : 'title-uses-paragraph-tag' });
  }
  const byCause = new Map();
  for (const [doc, { template, defect }] of results) {
    const cause = `${template}:${defect}`;
    byCause.set(cause, [...(byCause.get(cause) ?? []), doc]);
  }
  assert.deepEqual([...byCause], [
    ['title-template-r1:title-uses-paragraph-tag', ['north', 'south']],
    ['table-template-r1:no-column-header-tag', ['table']],
  ]);
  assert.equal(new Set([...results.values()].map(({ id }) => id)).size, 3);
});

const html = build => `<!doctype html>\n<title>Fixture</title>\n<main><button id="mode"></button><button id="other"></button></main><!-- ${build} -->\n`;
const manualRecord = { schemaVersion: 1, kind: 'synthetic-manual-record', artifactSha256: sha(html('M')),
  rule: 'button-name', locator: '#mode', result: 'fail', note: 'Modeled manual record only; no browser task performed.' };
function lighthouse(score, selectors) {
  return { schemaVersion: 1, kind: 'synthetic-lighthouse-export', artifactSha256: sha(html('S')), lhr: {
    lighthouseVersion: '12.0.0 (synthetic)', categories: { accessibility: { score, auditRefs: [{ id: 'button-name' }] } },
    audits: { 'button-name': { id: 'button-name', score: 0, scoreDisplayMode: 'binary', details: { type: 'table',
      items: selectors.map(selector => ({ node: { type: 'node', selector } })) } } },
  } };
}
function replayFixture(t, candidateBuild = 'C') {
  const f = fixture(t);
  const files = [
    ['candidate', 'candidate.html', html(candidateBuild)], ['scanned', 'scanned.html', html('S')],
    ['manualArtifact', 'manual.html', html('M')], ['report1', 'report-1.json', json(lighthouse(0.85, ['#mode']))],
    ['report2', 'report-2.json', json(lighthouse(0.8, ['#mode', '#other']))], ['manual', 'manual.json', json(manualRecord)],
  ];
  const manifest = { schemaVersion: 1, mode: 'replay',
    ...Object.fromEntries(files.map(([key, , approved]) => [checksum(key), sha(approved)])) };
  for (const [, name, bytes] of files) f.put(name, bytes);
  return { ...f, manifest };
}

test('two saved synthetic reports preserve scores and merge only exact rule, locator and byte revision', t => {
  const { run, manifest } = replayFixture(t, 'S');
  const result = run(manifest);
  assert.equal(result.candidateScanStatus, 'recorded-synthetic-export');
  assert.deepEqual(result.reports.map(({ score, version, evidenceSha256, artifactSha256 }) =>
    [score, version, evidenceSha256, artifactSha256]), [
    [0.85, '12.0.0 (synthetic)', manifest.report1Sha256, manifest.scannedSha256],
    [0.8, '12.0.0 (synthetic)', manifest.report2Sha256, manifest.scannedSha256],
  ]);
  assert.deepEqual(result.findings.map(row => [row.rule, row.locator, row.artifactSha256, row.status,
    row.evidence.map(evidence => evidence.kind)]), [
    ['button-name', '#mode', manifest.scannedSha256, 'bound-to-candidate', ['synthetic-lighthouse-export', 'synthetic-lighthouse-export']],
    ['button-name', '#other', manifest.scannedSha256, 'bound-to-candidate', ['synthetic-lighthouse-export']],
    ['button-name', '#mode', manifest.manualArtifactSha256, 'stale-for-candidate', ['synthetic-manual-record']],
  ]);
  assert.equal(result.findings[2].evidence[0].note, manualRecord.note);
  assert.match(result.disclaimer, /no scanner run, manual task/);
});

test('changed same-length bytes never inherit a scan or old manual result', t => {
  const { run, manifest } = replayFixture(t);
  assert.equal(Buffer.byteLength(html('C')), Buffer.byteLength(html('S')));
  assert.notEqual(manifest.candidateSha256, manifest.scannedSha256);
  const result = run(manifest);
  assert.equal(result.candidateSha256, manifest.candidateSha256);
  assert.equal(result.candidateScanStatus, 'untested');
  assert.ok(result.findings.every(row => row.status === 'stale-for-candidate'));
});

test('replay fails closed on independent pin mismatch, duplicate JSON, wrong revisions, and out-of-profile records', t => {
  const { put, run, manifest } = replayFixture(t);
  function invalidReport(bytes, error) {
    put('report-1.json', bytes);
    const result = run({ ...manifest, report1Sha256: sha(bytes) }, 2);
    assert.equal(result.status, 'invalid-evidence');
    assert.match(result.error, error);
    assert.ok(!Object.hasOwn(result, 'findings'));
  }
  assert.match(run(manifest, 2, '0'.repeat(64)).error, /manifest.json: SHA-256 mismatch/);
  const valid = json(lighthouse(0.85, ['#mode']));
  put('report-1.json', valid.replace('0.85', '0.86'));
  assert.match(run(manifest, 2).error, /report-1.json: SHA-256 mismatch/);
  invalidReport(valid.replace('"score": 0.85,', '"score": 0.85,\n        "score": 0.85,'), /without duplicate keys/);
  invalidReport(json({ ...lighthouse(0.85, ['#mode']), artifactSha256: manifest.candidateSha256 }), /export binding/);
  invalidReport(json(lighthouse(0.85, ['https://example.invalid/'])), /audit locator/);
  invalidReport(json(lighthouse(0.85, ['#mode', '#mode'])), /duplicate audit locator/);
  invalidReport(json(lighthouse(1.1, ['#mode'])), /category score/);
  invalidReport(Buffer.from([0xff]), /invalid UTF-8/);
  invalidReport(Buffer.alloc(32_769, 0x20), /outside replay bounds/);
  put('report-1.json', valid);
  put('candidate.html', html('S'));
  assert.match(run(manifest, 2).error, /candidate.html: SHA-256 mismatch/);
});

function remediationFixture(t) {
  const f = fixture(t);
  const nativeReference = { id: 'word-tagged-table', revision: 'v2026-01', tool: 'Microsoft Word (proposed Office workflow)',
    steps: 'Designate the top row as a header, export tagged PDF, and retest the same table and header associations.' };
  const rows = [{ document: 'day-log', rule: 'table-header', page: 1, location: 'Table 1, row 1 column 1 (Day)',
    criterion: 'WCAG 2.2 1.3.1', staleHelpUrl: null, nativeReference },
  { document: 'day-log', rule: 'help-reference', page: 1, location: 'Table 1 remediation sidebar', criterion: null,
    staleHelpUrl: 'https://example.invalid/retired/table-help', nativeReference }];
  const record = json({ schemaVersion: 1, kind: 'synthetic-remediation-findings', artifactSha256: pdfPins['table-v1'], findings: rows });
  const manifest = { schemaVersion: 1, mode: 'remediation', baselineSha256: pdfPins['table-v1'],
    proposedSha256: pdfPins['table-v2'], findingsSha256: sha(record) };
  const baseline = f.put('baseline.pdf', pdfFixtures['table-v1']);
  f.put('proposed.pdf', pdfFixtures['table-v2']);
  f.put('findings.json', record);
  return { ...f, manifest, baseline, nativeReference, rows };
}

test('table export retains a stable page-specific ID and stays open despite new, pinned proposed bytes', t => {
  const { run, manifest, nativeReference } = remediationFixture(t);
  const result = run(manifest);
  assert.notEqual(manifest.baselineSha256, manifest.proposedSha256);
  assert.equal(result.proposedStatus, 'untested');
  assert.equal(result.proposedSha256, manifest.proposedSha256);
  const finding = result.findings[0];
  assert.equal(finding.id, sha(JSON.stringify(['day-log', 'table-header', 1, 'Table 1, row 1 column 1 (Day)'])));
  assert.equal(run({ ...manifest, proposedSha256: null }).findings[0].id, finding.id);
  assert.deepEqual([finding.page, finding.location, finding.nativeReference, finding.status],
    [1, 'Table 1, row 1 column 1 (Day)', nativeReference, 'open-pending-native-reexport-retest']);
  const csvLines = result.csv.trimEnd().split('\r\n');
  assert.equal(csvLines.length, 3);
  assert.ok(csvLines[1].startsWith(`"${finding.id}","day-log","${manifest.baselineSha256}","table-header","1","Table 1, row 1 column 1 (Day)",`));
  assert.ok(csvLines[1].includes(`"word-tagged-table","v2026-01","${nativeReference.tool}","${nativeReference.steps}"`));
});

test('stale help is a separate advisory with versioned native remediation, never a fixed finding', t => {
  const { put, run, manifest, nativeReference, rows } = remediationFixture(t);
  const result = run(manifest);
  assert.deepEqual(result.findings.map(row => [row.classification, row.criterion, row.staleHelpUrl, row.status]), [
    ['standards-backed-failure', 'WCAG 2.2 1.3.1', null, 'open-pending-native-reexport-retest'],
    ['advisory', null, 'https://example.invalid/retired/table-help', 'stale-reference'],
  ]);
  assert.deepEqual(result.findings.map(row => row.nativeReference), [nativeReference, nativeReference]);
  const amended = { ...rows[1], status: 'fixed' };
  const forged = json({ schemaVersion: 1, kind: 'synthetic-remediation-findings', artifactSha256: manifest.baselineSha256,
    findings: [rows[0], amended] });
  put('findings.json', forged);
  assert.match(run({ ...manifest, findingsSha256: sha(forged) }, 2).error, /Invalid remediation finding/);
});
