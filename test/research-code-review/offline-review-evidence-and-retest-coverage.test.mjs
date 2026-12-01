import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewSavedReports } from '../../skills/research-code-review/scripts/check-saved-defensive-report-intake.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = body => Buffer.from(JSON.stringify(body));

test('container lint checks the supplied pair and does not imply render or build', () => {
  const dockerfile = 'FROM node:22\nWORKDIR /office\n';
  const compose = 'services:\n  office:\n    build: .\n    environment:\n      LABEL: ${OFFICE_LABEL:?label required}\n';
  const bindings = {};
  const findings = [];
  for (const [i, line] of dockerfile.split('\n').entries()) {
    const match = /^FROM (\S+)$/.exec(line);
    if (match && !/@sha256:[a-f0-9]{64}$/.test(match[1])) findings.push(['mutable-base', `Dockerfile:${i + 1}`]);
  }
  for (const [i, line] of compose.split('\n').entries()) {
    for (const [, key, operator] of line.matchAll(/\$\{([A-Z_]+)(:\?|\?)[^}]*\}/g)) {
      if (!Object.hasOwn(bindings, key) || (operator === ':?' && bindings[key] === '')) {
        findings.push(['unresolved-required-variable', `compose.yaml:${i + 1}`]);
      }
    }
  }
  const receipt = { pins: [hash(dockerfile), hash(compose), hash(JSON.stringify(bindings))], findings,
    offlineLint: 'completed-with-findings', configRender: 'not-run', build: 'not-run' };
  assert.deepEqual(receipt.findings, [['mutable-base', 'Dockerfile:1'], ['unresolved-required-variable', 'compose.yaml:5']]);
  assert.deepEqual([receipt.offlineLint, receipt.configRender, receipt.build], ['completed-with-findings', 'not-run', 'not-run']);
});

test('defensive retest records one administrative control fix without clearing other coverage gaps', () => {
  const before = { title: 'Sample office notice', internalNote: 'fictional-note-do-not-repeat' };
  const { internalNote, ...after } = before;
  const control = row => Object.hasOwn(row, 'internalNote') ? 'failed' : 'passed';
  const coverage = [
    { id: 'fixture-export', path: 'fixtures/office/export.json', status: 'reviewed', required: true },
    { id: 'fixture-config', path: 'fixtures/office/profiles.json', status: 'reviewed', required: true },
    { id: 'dependencies', status: 'blocked', required: true, reason: 'Snapshot not supplied' },
    { id: 'alternate-format', status: 'not-run', required: true },
    { id: 'training-sample', status: 'excluded', required: false, reason: 'Outside agreed fixture scope' },
  ];
  const resolveProfile = profile => Object.hasOwn(profile, 'format') ? profile.format : 'summary';
  const profiles = [
    { id: 'production-like', effective: resolveProfile({}), source: 'absent-setting-default' },
    { id: 'isolated-test', effective: resolveProfile({ format: 'compact' }), source: 'test-only-override' },
    { id: 'alternate-profile', status: 'not-run' },
  ];
  const finding = { id: 'export-field-present', severity: 'blocking', location: coverage[0].path,
    reference: 'OFFICE-REDACTION-01', initial: control(before), retest: control(after),
    scopeSha256: hash(json(after)) };
  const blockers = (phase, status) => [
    ...(status !== 'passed' ? [finding.id] : []),
    ...coverage.filter(c => c.required && c.status !== 'reviewed').map(c => c.id),
  ].map(id => `${phase}:${id}`);
  const initialBlockers = blockers('initial', finding.initial);
  const remainingBlockers = blockers('retest', finding.retest);
  const readiness = reasons => reasons.length ? 'not-ready' : 'checks-recorded';
  const receipt = { coverage, profiles, finding, advisories: [{ id: 'caption-consistency', status: 'open' }],
    initialBlockers, remainingBlockers, initialStatus: readiness(initialBlockers), retestStatus: readiness(remainingBlockers) };
  assert.equal(finding.initial, 'failed');
  assert.equal(finding.retest, 'passed');
  assert.notEqual(hash(json(before)), finding.scopeSha256);
  assert.deepEqual(receipt.initialBlockers, ['initial:export-field-present', 'initial:dependencies', 'initial:alternate-format']);
  assert.deepEqual(receipt.remainingBlockers, ['retest:dependencies', 'retest:alternate-format']);
  assert.deepEqual([receipt.initialStatus, receipt.retestStatus], ['not-ready', 'not-ready']);
  assert.deepEqual(coverage.map(c => c.status), ['reviewed', 'reviewed', 'blocked', 'not-run', 'excluded']);
  assert.deepEqual(profiles.map(p => p.effective ?? p.status), ['summary', 'compact', 'not-run']);
  assert.equal(receipt.advisories[0].status, 'open');
  assert.ok(!JSON.stringify(receipt).includes(internalNote));
});

function snapshot(date, helperModule, dispatch) {
  const sources = {
    'cli.txt': 'CALL transform.txt\n' + dispatch + '\n',
    'transform.txt': `CALL ${helperModule}\n`,
    'office.test.txt': 'CALL cli.txt\n',
    'adapter.txt': 'DOCUMENTED ROLE: optional formatting adapter\n',
    [helperModule]: 'DOCUMENTED ROLE: summary helper\n',
  };
  const direct = Object.entries(sources).flatMap(([from, source]) => source.split('\n').flatMap((line, index) => {
    const target = /^CALL (\S+)$/.exec(line)?.[1];
    return target && Object.hasOwn(sources, target) ? [{ from, to: target, anchor: `${from}:${index + 1}` }] : [];
  }));
  return { date, sha256: hash(json(sources)), nodes: Object.keys(sources), direct,
    inferred: [{ from: 'cli.txt', to: 'adapter.txt', basis: 'documented role only', status: 'untested' }],
    unresolved: [{ anchor: 'cli.txt:2', target: null, status: 'unknown', check: 'not-run' }] };
}

test('dated map comparison preserves anchored links and invalidates only the moved helper annotation', () => {
  const left = snapshot('2025-01-15', 'summary.txt', 'DISPATCH selected-format');
  const right = snapshot('2025-01-16', 'formats.txt', 'DISPATCH profile-format');
  const key = edge => `${edge.from}->${edge.to}`;
  const rightByKey = new Map(right.direct.map(edge => [key(edge), edge]));
  const leftKeys = new Set(left.direct.map(key));
  const unchanged = left.direct.filter(edge => rightByKey.has(key(edge)))
    .map(edge => [key(edge), edge.anchor, rightByKey.get(key(edge)).anchor]);
  const stale = left.direct.filter(edge => !rightByKey.has(key(edge)))
    .map(edge => [key(edge), edge.anchor, left.sha256, 'stale']);
  const added = right.direct.filter(edge => !leftKeys.has(key(edge)));
  assert.notEqual(left.sha256, right.sha256);
  assert.ok(left.date < right.date && right.nodes.includes('cli.txt') && right.nodes.includes('transform.txt'));
  assert.deepEqual(unchanged, [['cli.txt->transform.txt', 'cli.txt:1', 'cli.txt:1'],
    ['office.test.txt->cli.txt', 'office.test.txt:1', 'office.test.txt:1']]);
  assert.deepEqual(stale, [['transform.txt->summary.txt', 'transform.txt:1', left.sha256, 'stale']]);
  assert.deepEqual(added, [{ from: 'transform.txt', to: 'formats.txt', anchor: 'transform.txt:1' }]);
  assert.equal(right.inferred[0].status, 'untested');
  assert.deepEqual(right.unresolved, [{ anchor: 'cli.txt:2', target: null, status: 'unknown', check: 'not-run' }]);
});

const file = 'fixtures/office/export.txt';
const span = { startLine: 3, startColumn: 2, endLine: 3, endColumn: 8 };
const sarifRow = uri => ({ ruleId: 'office-label', locations: [{ physicalLocation: {
  artifactLocation: { uri }, region: span,
} }] });
const sarif = (...runs) => ({ version: '2.1.0', runs: runs.map(results => ({ results })) });
const semgrepRow = path => ({ check_id: 'office-label', path, start: { line: 3, col: 2 }, end: { line: 3, col: 8 },
  extra: { message: 'fictional-raw-value-do-not-repeat' } });
const saved = (id, tool, body, settings = {}) => ({
  manifest: { id, tool, revision: 'office-rev-a', rules: 'rules-v1', scope: 'exports', status: 'complete', ...settings },
  bytes: body === null ? null : Buffer.isBuffer(body) ? body : json(body),
});

test('saved report intake keeps original locators and treats each coverage gap separately', () => {
  const skipped = 'fixtures/office/archive.txt';
  const paths = new Map([['exports', new Set([file, skipped])], ['profiles', new Set(['fixtures/office/profile.txt'])]]);
  const aliases = new Map([['sarif:rules-v1:office-label', 'office-label'], ['semgrep:rules-v1:office-label', 'office-label']]);
  const inputs = [
    saved('sarif-a', 'sarif', sarif([sarifRow(file)])),
    saved('sarif-b', 'sarif', sarif([], [sarifRow(`./${file}`), { ruleId: 'office-label' }])),
    saved('semgrep-a', 'semgrep', { results: [semgrepRow(file), semgrepRow('fixtures/./office/export.txt'),
      semgrepRow('../other.txt')] }, { skipped: [skipped] }),
    saved('codeql-zero', 'codeql', sarif([]), { rules: 'query-pack-v2' }),
    saved('codeql-interrupted', 'codeql', sarif([]), { rules: 'query-pack-v2', status: 'interrupted' }),
    saved('malformed', 'semgrep', Buffer.from('{'), { scope: 'profiles' }),
    saved('unavailable', 'semgrep', null, { scope: 'profiles', status: 'unavailable' }),
  ];
  const requiredIds = inputs.map(input => input.manifest.id);
  const receipt = reviewSavedReports(inputs, paths, aliases, requiredIds);
  assert.equal(receipt.coverage, 'incomplete');
  assert.deepEqual(receipt.findings, [{ revision: 'office-rev-a', identity: 'office-label', path: file,
    span: [3, 2, 3, 8], origins: [
      { reportId: 'sarif-a', locator: 'runs[0].results[0]' },
      { reportId: 'sarif-b', locator: 'runs[1].results[0]' },
      { reportId: 'semgrep-a', locator: 'results[0]' },
      { reportId: 'semgrep-a', locator: 'results[1]' },
    ] }]);
  assert.deepEqual(receipt.locationGaps, [
    { reportId: 'sarif-b', locator: 'runs[1].results[1]', status: 'unknown-location' },
    { reportId: 'semgrep-a', locator: 'results[2]', status: 'rejected-path' },
  ]);
  const [first, , semgrep, zero, interrupted, malformed, unavailable] = receipt.reports;
  assert.equal(first.reportSha256, hash(inputs[0].bytes));
  assert.deepEqual(semgrep.skipped, [skipped]);
  assert.equal(zero.rules, 'query-pack-v2');
  assert.equal(zero.revision, 'office-rev-a');
  assert.deepEqual([zero.status, zero.resultCount], ['complete', 0]);
  assert.deepEqual([interrupted.status, interrupted.resultCount], ['interrupted', 0]);
  assert.equal(zero.reportSha256, hash(inputs[3].bytes));
  assert.notEqual(zero.fixtureManifestSha256, interrupted.fixtureManifestSha256);
  assert.deepEqual([malformed.scope, malformed.status, malformed.resultCount], ['profiles', 'malformed', null]);
  assert.deepEqual([unavailable.status, unavailable.reportSha256], ['unavailable', null]);
  assert.ok(!JSON.stringify(receipt).includes('fictional-raw-value-do-not-repeat'));
  assert.equal(reviewSavedReports([inputs[3]], paths, aliases, ['codeql-zero']).coverage, 'complete-for-supplied-scope');
  assert.deepEqual(reviewSavedReports([inputs[3]], paths, aliases, ['codeql-zero', 'missing']).missingReportIds, ['missing']);
  assert.equal(reviewSavedReports([inputs[3]], paths, aliases, ['codeql-zero', 'missing']).coverage, 'incomplete');
});

test('source-level label retest leaves keyboard focus behavior and actual announcements unobserved', () => {
  const before = '<span>Office</span><input id="office">\n<span>Shelf</span><input id="shelf">\n' +
    '<div id="filter" onclick="applyFilter()">Filter</div>\n<dialog id="details"></dialog>\n';
  const after = before.replace('<span>Office</span>', '<label for="office">Office</label>');
  // Only these known fixture name sources are modeled. No HTML or browser is executed.
  const unassociated = markup => [...markup.matchAll(/<input id="(\w+)">/g)].map(([, id]) => id)
    .filter(id => !new RegExp(`<label for="${id}">[^<]+</label>`).test(markup));
  const clickOnly = [...after.matchAll(/<div id="(\w+)" onclick="[^"]+">/g)].map(([, id]) => id);
  const receipt = { method: 'source-only', missingNamesBefore: unassociated(before), missingNamesAfter: unassociated(after),
    keyboardFindings: clickOnly, revisionSha256: hash(after),
    assistiveTechnology: 'not-run', modalFocus: { id: 'details', entry: 'not-run', exit: 'not-run', return: 'not-run', status: 'open' } };
  assert.deepEqual(receipt.missingNamesBefore, ['office', 'shelf']);
  assert.deepEqual(receipt.missingNamesAfter, ['shelf']);
  assert.deepEqual(receipt.keyboardFindings, ['filter']);
  assert.equal(receipt.assistiveTechnology, 'not-run');
  assert.deepEqual(receipt.modalFocus, { id: 'details', entry: 'not-run', exit: 'not-run', return: 'not-run', status: 'open' });
});

test('checkout companion distinguishes bounded evidence from unperformed checks', () => {
  const text = readFileSync(new URL('../../skills/research-code-review/assets/offline-review-evidence-and-retest-coverage.md', import.meta.url), 'utf8');
  for (const heading of ['Container reproducibility receipt', 'Defensive coverage and retest',
    'Revision-pinned source dependency map', 'Saved defensive report intake', 'Interface source review']) {
    assert.ok(text.includes(`\n## ${heading}\n`));
  }
  assert.ok(text.includes('node --test test/research-code-review/offline-review-evidence-and-retest-coverage.test.mjs'));
});
