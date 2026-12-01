import assert from 'node:assert/strict';
import test from 'node:test';
import { auditDraft, rawDigest, sha256, traceValues } from '../../../skills/research-claim-audit/scripts/check-manuscript-inventory-and-quantitative-traceability.mjs';

const audit = (draft, raw, without = []) => {
  const initial = auditDraft(draft, raw, []);
  return initial.claims.flatMap((row, i) => without.includes(i) ? [] : [{
    claimId: row.id, draftSha256: initial.draftSha256, judgment: 'supports',
    rawBindings: [{ id: raw[i]?.id ?? raw[0].id, sha256: rawDigest(raw[i] ?? raw[0]) }],
  }]);
};
const rawOutputs = () => [
  { id: 'tray', kind: 'measured-result', scope: 'Tray', metric: 'Tiles', value: '8' },
  { id: 'shelf', kind: 'measured-result', scope: 'Shelf', metric: 'Tiles', value: '9' },
];
const changeValue = (rows, index) => rows.map((row, i) => i === index ? { ...row, value: '10' } : row);

function register() {
  return {
    revision: 'fixture-r1', source: '// Fictional tile tally\nconst estimate = total / count;\nconst reserve = other;',
    results: [
      { id: 'tiles', revision: 'fixture-r1', line: 2, sourceText: 'const estimate = total / count;', inputs: ['total=25', 'count=4'], value: '6.25', primary: true },
      { id: 'reserve', revision: 'fixture-r1', line: 3, sourceText: 'const reserve = other;', inputs: ['other=2'], value: '2', primary: true },
    ],
    displays: [
      { id: 'prose', locator: 'paragraph 2', resultId: 'tiles', decimals: 1, value: '6.3' },
      { id: 'table', locator: 'table 1 row 2 col 2', resultId: 'tiles', value: '6.25' },
    ],
  };
}

test('F1 e303 original: modeled display backlinks and pinned formula line', () => {
  const data = register();
  data.displays[0].pdfAnchor = 'page-1';
  data.displays[1].pdfAnchor = 'page-5';
  data.pdfAnchors = ['page-1'];
  data.equations = [{ id: 'eq-1', line: 2, expression: 'total / (2 * count)' }];
  const report = traceValues(data);
  assert.deepEqual(report.traces.map(row => [row.id, row.inputs, row.line, row.sourceText]),
    data.displays.map(row => [row.id, ['total=25', 'count=4'], 2, 'const estimate = total / count;']));
  assert.deepEqual(report.findings.filter(row => ['broken-backlink', 'formula-not-in-pinned-line'].includes(row.code)),
    [{ id: 'table', code: 'broken-backlink' }, { id: 'eq-1', code: 'formula-not-in-pinned-line' }]);
});

test('F1 0243 original: two prose judgments, unsupported scope, shared dependency goes stale', () => {
  const raw = rawOutputs();
  const draft = 'Tray: Tiles = 8.\nWarehouse: Tiles = 9.';
  const verdicts = audit(draft, raw);
  verdicts[0].rawBindings.push({ id: raw[1].id, sha256: rawDigest(raw[1]) });
  const fresh = auditDraft(draft, raw, verdicts);
  assert.equal(fresh.status, 'not-ready');
  assert.deepEqual(fresh.claims.map(row => row.evidenceIds), [['tray', 'shelf'], ['shelf']]);
  assert.deepEqual(fresh.claims.map(row => row.status), ['recorded-support', 'unsupported-scope-or-value']);
  const updated = auditDraft(draft, changeValue(raw, 1), verdicts);
  assert.deepEqual(updated.claims.map(row => row.status), ['stale', 'stale']);
});

test('F1 0243 consolidated: omitted caption and changed result block coverage', () => {
  const raw = rawOutputs();
  const draft = 'Tray: Tiles = 8.\nCaption: Shelf: Tiles = 9.';
  const verdicts = audit(draft, raw, [1]);
  const report = auditDraft(draft, changeValue(raw, 0), verdicts);
  assert.equal(report.status, 'not-ready');
  assert.equal(report.independence, 'unverified');
  assert.deepEqual(report.claims.map(row => [row.text, row.status]),
    [['Tray: Tiles = 8.', 'stale'], ['Caption: Shelf: Tiles = 9.', 'missing-verdict']]);
});

test('F1 2e9d original and consolidated: stable typed occurrences and missing verdict by ID', () => {
  const draft = '# Tile notes\nTray: Tiles = 8.\n[Literature] The fictional manual describes sorting.\n[Proposal] Try sorting by color.\nIt seems better.';
  const raw = rawOutputs();
  const inventory = auditDraft(draft, raw, []);
  const reviewed = auditDraft(draft, raw, audit(draft, raw, [2]));
  assert.deepEqual(reviewed.claims.map(row => [row.id, row.locator, row.kind]), inventory.claims.map(row => [row.id, row.locator, row.kind]));
  assert.deepEqual(reviewed.claims.map(row => [row.locator, row.kind]),
    [['line 2', 'numeric'], ['line 3', 'literature'], ['line 4', 'proposal'], ['line 5', 'ambiguous']]);
  assert.deepEqual(reviewed.inventoryMarkdown.split('\n').map(line => line.split(' ')[1]), reviewed.claims.map(row => row.id));
  assert.equal(reviewed.claims.find(row => row.id === inventory.claims[2].id).status, 'missing-verdict');
  assert.equal(reviewed.claims[3].status, 'needs-interpretation');
});

test('F1 5264 original and consolidated: full candidate manifest, missing caption, stale raw verdict and no independence claim', () => {
  const draft = '# Results\nTray: Tiles = 8.\n\nCaption: Shelf: Tiles = 9.\n';
  const raw = rawOutputs();
  const all = audit(draft, raw);
  const control = auditDraft(draft, raw, all);
  assert.equal(control.status, 'coverage-recorded');
  assert.deepEqual(control.claims.map(row => row.locator), ['line 2', 'line 4']);
  assert.equal(control.independence, 'unverified');
  const missing = auditDraft(draft, raw, all.slice(0, 1));
  assert.equal(missing.status, 'not-ready');
  assert.deepEqual(missing.claims.map(row => row.status), ['recorded-support', 'missing-verdict']);
  const stale = auditDraft(draft, changeValue(raw, 0), all.slice(0, 1));
  assert.notEqual(stale.resultsSha256, control.resultsSha256);
  assert.equal(stale.draftSha256, control.draftSha256);
  assert.equal(stale.status, 'not-ready');
  assert.equal(stale.independence, 'unverified');
  assert.deepEqual(stale.claims.map(row => row.status), ['stale', 'missing-verdict']);
});

function setRerun(data, fields = {}) {
  data.rerun = { id: 'rerun', revision: data.revision, sourceSha256: sha256(data.source),
    resultsSha256: rawDigest(data.results), resultId: 'tiles', value: '6.25', tolerance: '0.02', ...fields };
}

function checkCommon(report) {
  assert.deepEqual(report.traces.map(({ id, resultId, revision }) => [id, resultId, revision]),
    [['prose', 'tiles', 'fixture-r1'], ['table', 'tiles', 'fixture-r1']]);
  assert.ok(!report.findings.some(row => row.code === 'display-mismatch'));
  assert.deepEqual(report.findings.filter(row => ['unmapped-primary-output', 'stale-rerun'].includes(row.code)),
    [{ id: 'reserve', code: 'unmapped-primary-output' }, { id: 'rerun', code: 'stale-rerun' }]);
}

test('F1 e303 consolidated: clean joins and separate reverse-inventory and stale-rerun findings', () => {
  const data = register();
  setRerun(data, { revision: 'fixture-r0' });
  checkCommon(traceValues(data));
});

test('F2 25b3 original and consolidated: exact/rounded joins, stale rerun and tolerance', () => {
  const data = register();
  setRerun(data, { revision: 'fixture-r0', value: '6.28' });
  const report = traceValues(data);
  checkCommon(report);
  assert.deepEqual(report.findings.filter(row => row.code === 'rerun-difference-outside-tolerance'),
    [{ id: 'rerun', code: 'rerun-difference-outside-tolerance' }]);
  assert.equal(report.rerunIndependence, 'unverified');
  setRerun(data, { value: '6.27' });
  assert.deepEqual(traceValues(data).findings, [{ id: 'reserve', code: 'unmapped-primary-output' }]);
});

test('F2 30d1 original: edited equation only, unchanged rerun, separately stale release', () => {
  const data = register();
  data.equations = [{ id: 'eq', line: 2, expression: 'total / count' }];
  setRerun(data);
  data.release = { id: 'release', revision: data.revision, sourceSha256: sha256(data.source) };
  const control = traceValues(data);
  assert.deepEqual(control.findings, [{ id: 'reserve', code: 'unmapped-primary-output' }]);
  const changed = { ...data, equations: [{ ...data.equations[0], expression: '2 * total / count' }],
    release: { ...data.release, sourceSha256: sha256(`${data.source}\n// Different release`) } };
  const before = JSON.stringify(changed);
  assert.equal(changed.rerun, data.rerun);
  const report = traceValues(changed);
  assert.equal(report.sourceSha256, control.sourceSha256);
  assert.notEqual(report.candidateSha256, control.candidateSha256);
  assert.deepEqual(report.findings, [{ id: 'reserve', code: 'unmapped-primary-output' },
    { id: 'eq', code: 'formula-not-in-pinned-line' }, { id: 'release', code: 'stale-release-code' }]);
  assert.equal(JSON.stringify(changed), before);
});

test('F2 30d1 consolidated: stale rerun and missing primary output without conflating release staleness', () => {
  const data = register();
  data.release = { id: 'release', revision: data.revision, sourceSha256: sha256(data.source) };
  setRerun(data, { resultsSha256: rawDigest(data.results.slice(0, 1)) });
  const report = traceValues(data);
  checkCommon(report);
  assert.ok(!report.findings.some(row => row.code === 'stale-release-code'));
});

test('F2 5cf1 original and consolidated: frozen candidate links and unmatched predeclared primary', () => {
  const data = register();
  data.displays = Object.freeze(data.displays.map(Object.freeze));
  const frozen = Object.freeze(data);
  const before = JSON.stringify(frozen);
  const report = traceValues(frozen);
  assert.deepEqual(report.findings, [{ id: 'reserve', code: 'unmapped-primary-output' }]);
  assert.equal(report.candidateSha256, rawDigest([frozen.displays, [], [], []]));
  assert.equal(JSON.stringify(frozen), before);
  const withRerun = { ...frozen };
  setRerun(withRerun, { sourceSha256: sha256('older source') });
  checkCommon(traceValues(withRerun));
});

test('F2 9686 original and consolidated: labels, significance and citations despite matching numbers', () => {
  const data = register();
  Object.assign(data.results[0], { group: 'Blue', marker: '*' });
  Object.assign(data.displays[0], { group: 'Blue', marker: '*' });
  Object.assign(data.displays[1], { group: 'Red', marker: '**', exhibitId: 'tile-table' });
  setRerun(data, { revision: 'fixture-r0' });
  const report = traceValues(data);
  checkCommon(report);
  assert.equal(report.candidateSha256, rawDigest([data.displays, [], [], []]));
  assert.deepEqual(report.findings, [
    { id: 'table', code: 'group-label-mismatch' }, { id: 'table', code: 'significance-marker-mismatch' },
    { id: 'tile-table', code: 'missing-exhibit-citation' },
    { id: 'reserve', code: 'unmapped-primary-output' }, { id: 'rerun', code: 'stale-rerun' },
  ]);
  const corrected = { ...data, displays: [data.displays[0], { ...data.displays[1], group: 'Blue', marker: '*' }],
    exhibitCitations: ['tile-table'] };
  const correctedReport = traceValues(corrected);
  assert.notEqual(correctedReport.candidateSha256, report.candidateSha256);
  assert.deepEqual(correctedReport.findings, report.findings.slice(3));
});
