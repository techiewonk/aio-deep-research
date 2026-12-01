import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mergeFindingEvidence } from '../../../skills/research-submission-packaging/scripts/check-accessibility-artifact-scope-and-counts.mjs';

const scripts = new URL('../../../skills/research-submission-packaging/scripts/', import.meta.url);
const review = 'check-accessibility-artifact-scope-and-counts.mjs';
const retest = 'check-document-accessibility-retest.mjs';
const json = value => `${JSON.stringify(value, null, 2)}\n`;

// Fixed fixture bytes; neither the CLI nor the tests derive expected pins from the files under review.
const markdown = '# Rain diary\n\n### Tuesday\nGauge notes.\n\n![](rain.png)\n';
const markdownRevised = markdown.replace('Gauge notes.', 'Gauge tally.');
const markdownClean = markdown.replace('### Tuesday', '## Tuesday').replace('![]', '![Tuesday 4 mm]');
const unknown = '# This looks like Markdown but the format is undeclared\n';
const unsupported = '# Rain diary\n\n```\n### Not a heading\n```\n';
const html = label => `<!doctype html>\n<html lang="en"><title>Rain chart</title><main><h1>Rain chart</h1><button id="plot">Plot</button></main><!-- ${label} --></html>\n`;
// Small untagged, blank one-page PDF used only as bytes for routing; no PDF reader is invoked.
function tinyPdf() {
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, body] of [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 20 20] /Resources << >> >>',
  ].entries()) {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += 'xref\n0 4\n0000000000 65535 f \n';
  pdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  return `${pdf}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

const pins = {
  markdown: '0fad740145142e0c3d72aab77f2be141bc421277deaf7da073e59cf50d95f147',
  markdownRevised: 'dfd7c3dbf5a67c8b2f0de01517ae6487026536b126a0998faa9b2ea8690f9591',
  markdownClean: 'debc3faaa6f3b0f562f4cbdac282f3b38da50988d74c303c001d4537d5befc40',
  unknown: '1e4602da0961e7ee2845201dae3981e39cd27ee1608e348c2ae69e66995f9b91',
  unsupported: '119588b68f5f40038e43a1413d252a342da8636ee39c5c7305177e0ce3089010',
  pdf: '20c4f79fb1414cfd8cdd651fefd609fca80b07c99233f9f53b0280d2b2837e2f',
  a: 'e78f2813ccffa244b1473440b54aa85e2d96fedaa0c08706a2c25168ed1a73ab',
  b: 'e24e0af39630536e63fc0118f411fbb8349dd1db304c9f96d253f909a4286a1d',
  c: '026e568be79042575e9c35e26518defa13a76bd7a80181254e3e031d8c46ae0e',
  plan: '1cfdd7e811abe1a8072d134742a30e8a802e25e7ff2da226965f077b269dd28f',
  receiptA: '856f07180363e17e54e4f3a545fc77effaceb7e9b8dceb16037793b23796c126',
  receiptB: '5ed4ddb394056a290279e126ed3dab660ada3bba5b5a4b5a9b44a024fbc7ed07',
};
const checks = [
  ['heading-scan', 'automated', '1.3.1', '#section (heading hierarchy)'],
  ['heading-review', 'manual', '1.3.1', '#section (heading hierarchy)'],
  ['open-values', 'manual', '2.1.1', '#plot (Enter to open values)'],
  ['dismiss-values', 'manual', '2.1.1', '#plot (Escape to dismiss values)'],
  ['contrast', 'automated', '1.4.3', '#axis label'],
  ['reading-order', 'manual', '1.3.2', '#legend and #units'],
  ['descriptions', 'manual', '1.1.1', '#plot (describe the trend)'],
  ['focus-outline', 'manual', '2.4.7', '#plot (visible focus)'],
  ['links', 'manual', '2.4.4', '#download'],
  ['status', 'manual', '4.1.3', '#status'],
].map(([id, method, criterion, locator]) => ({ id, method, criterion, locator }));
const plan = json({ schemaVersion: 1, kind: 'document-accessibility-plan', standard: 'WCAG 2.2',
  scope: 'Modeled rain chart and surrounding tasks; no live accessibility inspection', required: checks });
const receipt = (artifactSha256, states) => json({ schemaVersion: 1, kind: 'document-accessibility-receipts',
  artifactSha256, planSha256: pins.plan, receipts: checks.filter(({ id }) => Object.hasOwn(states, id)).map(({ id, locator }) => {
    const result = states[id];
    return { id, locator, result, environment: result === 'not-run' ? null : 'Modeled receipt only; no observation',
      note: 'Synthetic receipt state for an accounting test.',
      severity: result !== 'fail' ? null : id.endsWith('values') ? 'critical' : 'medium',
      remediation: result === 'fail' ? 'Correct this synthetic issue and retest the exact task.' : null };
  }) });
const aStates = { 'heading-scan': 'fail', 'heading-review': 'fail', 'open-values': 'pass' };
const bStates = { 'heading-scan': 'fail', 'heading-review': 'fail', 'open-values': 'fail', 'dismiss-values': 'fail',
  contrast: 'scan-failed', 'reading-order': 'not-run' };
const cStates = { ...bStates, 'heading-scan': 'pass', 'heading-review': 'pass' };

function fixture(t) {
  const dir = mkdtempSync(join(realpathSync(process.env.A11Y_TEST_TMPDIR ?? tmpdir()), 'artifact-a11y-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return (name, data) => {
    const path = join(dir, name);
    writeFileSync(path, data);
    return path;
  };
}

function cli(script, exit, ...args) {
  const child = spawnSync(process.execPath, [fileURLToPath(new URL(script, scripts)), ...args], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024, shell: false,
  });
  assert.ifError(child.error);
  assert.equal(child.status, exit, child.stderr || child.stdout);
  return child;
}

test('routes each extension to its own versioned checks and explicitly requires unknown-format manual review', t => {
  const put = fixture(t);
  for (const [name, bytes, pin, format, targets] of [
    ['diary.Markdown', markdown, pins.markdown, 'markdown', [
      ['aio-markdown-source@1.0/heading-sequence', 'automated', 'fail'],
      ['aio-markdown-source@1.0/informative-image-alt', 'automated', 'fail'], ['wcag@2.2/1.1.1', 'manual', 'not-run'],
    ]],
    ['diary.PDF', tinyPdf(), pins.pdf, 'pdf', [
      ['pdf-ua@1.0/tagged-structure', 'automated', 'not-run'], ['wcag@2.2/1.3.2', 'manual', 'not-run'],
      ['wcag@2.2/1.1.1', 'manual', 'not-run'],
    ]],
    ['rain.htm', html('B'), pins.b, 'html', [
      ['wcag@2.2/4.1.2', 'automated', 'not-run'], ['wcag@2.2/2.1.1', 'manual', 'not-run'],
      ['wcag@2.2/1.1.1', 'manual', 'not-run'],
    ]],
    ['diary.md.backup', unknown, pins.unknown, 'unknown', [['aio-artifact-scope@1.0/unknown-format', 'manual', 'not-run']]],
  ]) {
    const report = JSON.parse(cli(review, 0, put(name, bytes), pin).stdout);
    assert.equal(report.format, format);
    assert.equal(report.artifactSha256, pin);
    assert.equal(report.manualReviewRequired, format === 'unknown');
    assert.deepEqual(report.checks.map(({ rule, method, result }) => [rule, method, result]), targets);
    if (format !== 'markdown') assert.deepEqual(report.findings, []);
  }
});

test('exports two observed Markdown findings at exact lines with stable IDs, ranked fixes and one unresolved manual row', t => {
  const put = fixture(t);
  const name = 'diary.md';
  const path = put(name, markdown);
  const expected = [
    ['ca8ef2bdefee6b3f9bf9bb97521c1770d1c3d0e68a5b86f0465dc40b9ed1968d', 'line:6', 'aio-markdown-source@1.0/informative-image-alt', 'P2',
      'Provide text conveying the information in the figure.'],
    ['44acc9853cd33ae068c16d41b4890bf4b7a3dda40331417068be61d7d23c3e3f', 'line:3', 'aio-markdown-source@1.0/heading-sequence', 'P3',
      'Use the level that represents the declared parent and subsection.'],
  ];
  const report = JSON.parse(cli(review, 0, path, pins.markdown).stdout);
  const findings = ({ findings }) => findings.map(({ id, locator, rule, priority, evidence }) =>
    [id, locator, rule, priority, evidence[0].remediation]);
  assert.deepEqual(findings(report), expected);
  assert.deepEqual(report.checks.filter(({ method }) => method === 'manual').map(({ rule, result }) => [rule, result]),
    [['wcag@2.2/1.1.1', 'not-run']]);
  const rows = [
    ['status', 'artifact_sha256', 'id', 'locator', 'rule', 'priority', 'remediation'],
    ...expected.map(row => ['finding', pins.markdown, ...row]),
    ['manual-not-run', pins.markdown, '', '', 'wcag@2.2/1.1.1', '', 'Review whether the rendered figure alternatives convey the same information'],
  ];
  // Compare the entire export, including row count, field order, quoting and line endings.
  assert.equal(cli(review, 0, path, pins.markdown, 'csv').stdout,
    rows.map(row => row.map(cell => `"${cell}"`).join(',')).join('\r\n') + '\r\n');
  assert.equal(Buffer.byteLength(markdown), Buffer.byteLength(markdownRevised));
  assert.deepEqual(findings(JSON.parse(cli(review, 0, put(name, markdownRevised), pins.markdownRevised).stdout)), expected);
  const corrected = JSON.parse(cli(review, 0, put(name, markdownClean), pins.markdownClean).stdout);
  assert.deepEqual(corrected.findings, []);
  assert.deepEqual(corrected.checks.map(row => row.result), ['pass', 'pass', 'not-run']);
});

test('rejects stale bytes, unrecognized Markdown, excess bytes and unsupported CSV routes without exporting evidence', t => {
  const put = fixture(t);
  for (const [path, pin, mode, error] of [
    [put('mutated.md', markdownRevised), pins.markdown, 'csv', /digest mismatch/],
    [put('fenced.md', unsupported), pins.unsupported, 'json', /Unsupported Markdown at line:3/],
    [put('oversize.md', 'x'.repeat(65_537)), pins.markdown, 'json', /65536 regular artifact bytes/],
    [put('rain.html', html('B')), pins.b, 'csv', /limited to Markdown/],
    [put('bad-utf8.md', Buffer.from([0xc3, 0x28])), 'eddf68639913a3cb8331cdfe7f87559e0beccf2c289c0d90ac4d89b3204004f8', 'json', /UTF-8/],
  ]) {
    const result = cli(review, 2, path, pin, mode);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, error);
  }
});

test('normalizes exact dual-method failures without conflating confidence, severity or distinct keyboard tasks', () => {
  const impact = 'Declared hierarchy is lost';
  const base = { rule: 'wcag@2.2/1.3.1', locator: checks[0].locator, severity: 'medium', impact,
    method: 'automated', confidence: 'high', remediation: 'Restore section heading.' };
  const manual = { ...base, method: 'manual', confidence: 'low' };
  const keyboard = checks.slice(2, 4).map(({ locator }) => ({ ...manual, locator, rule: 'wcag@2.2/2.1.1',
    severity: 'critical', impact: 'Keyboard task is blocked', remediation: 'Restore keyboard operation.' }));
  const observations = [base, manual, base, ...keyboard];
  const findings = mergeFindingEvidence('rain.htm', observations);
  assert.equal(new Set(findings.map(row => row.id)).size, 3);
  assert.deepEqual(findings.slice(0, 2).map(({ locator }) => locator).sort(), keyboard.map(({ locator }) => locator).sort());
  assert.deepEqual(findings.map(({ severity, priority }) => [severity, priority]),
    [['critical', 'P1'], ['critical', 'P1'], ['medium', 'P3']]);
  assert.deepEqual(findings.at(-1).evidence.map(({ method, confidence, severity }) => [method, confidence, severity]),
    [['automated', 'high', 'medium'], ['manual', 'low', 'medium']]);
  assert.equal(findings[0].evidence[0].confidence, 'low');
  // Neither a different impact nor a different version is exact matching evidence.
  assert.equal(mergeFindingEvidence('rain.htm', [base, { ...base, impact: 'Another barrier' }, { ...base, rule: 'wcag@2.1/1.3.1' }]).length, 3);
  assert.throws(() => mergeFindingEvidence('rain.htm', [{ ...manual, confidence: 'critical' }]), /Invalid finding observation/);
});

test('reuses reconciler for modeled 4-of-10 evidence, separate severe blockers and revision delta; stale or unknown is never a pass', t => {
  const put = fixture(t);
  const planPath = put('plan.json', plan);
  const a = put('a.html', html('A'));
  const b = put('b.html', html('B'));
  const c = put('c.html', html('C'));
  const aPath = put('a.json', receipt(pins.a, aStates));
  const bPath = put('b.json', receipt(pins.b, bStates));
  const cPath = put('c.json', receipt(pins.c, cStates));
  const compare = (current, baseline, before, after, pin) =>
    JSON.parse(cli(retest, 1, current, baseline, planPath, before, after, pins.plan, pin).stdout);
  const first = compare(b, a, aPath, bPath, pins.receiptA);
  assert.equal(first.status, 'blocked');
  assert.equal(first.baseline.artifactSha256, pins.a);
  assert.equal(first.current.artifactSha256, pins.b);
  assert.equal(first.baselineReceiptSha256, pins.receiptA);
  assert.deepEqual(first.current.coverage, { required: 10, tested: 4, pass: 0, fail: 4, 'not-run': 5, 'scan-failed': 1 });
  assert.deepEqual(first.findings.map(({ currentCheckIds, change }) => [currentCheckIds, change]), [
    [['heading-scan', 'heading-review'], 'carried'], [['open-values'], 'introduced'], [['dismiss-values'], 'newly-recorded'],
  ]);
  for (const id of ['open-values', 'dismiss-values']) {
    const row = first.current.results.find(row => row.id === id);
    assert.equal(row.severity, 'critical');
    assert.match(row.environment, /^Modeled receipt only/);
  }
  const next = compare(c, b, bPath, cPath, pins.receiptB);
  assert.equal(next.current.artifactSha256, pins.c);
  assert.deepEqual(next.current.coverage, { required: 10, tested: 4, pass: 2, fail: 2, 'not-run': 5, 'scan-failed': 1 });
  assert.deepEqual(next.findings.map(({ id, change, status }) => [id, change, status]), [
    [first.findings[0].id, 'resolved', 'resolved'], [first.findings[1].id, 'carried', 'open'],
    [first.findings[2].id, 'carried', 'open'],
  ]);
  for (const report of [first, next]) {
    assert.ok(report.current.bindingCurrent && report.baseline.bindingCurrent);
    const openChecks = report.current.results.filter(row => ['not-run', 'scan-failed'].includes(row.result));
    assert.equal(openChecks.length, 6);
    assert.ok(openChecks.every(row => report.blockers.some(blocker => blocker.id === row.id && blocker.code === `required-check-${row.result}`)));
  }
  const stale = compare(put('d.html', html('D')), b, bPath, cPath, pins.receiptB);
  assert.equal(stale.current.bindingCurrent, false);
  assert.equal(stale.current.coverage.tested, 0);
  assert.equal(stale.findings[0].status, 'open');
  assert.match(cli(retest, 2, c, b, planPath, bPath, cPath, pins.plan, pins.receiptA).stdout, /Retained baseline receipt digest mismatch/);
});
