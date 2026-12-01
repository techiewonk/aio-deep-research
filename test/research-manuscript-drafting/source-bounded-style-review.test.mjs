import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sampleFact = 'The trial used glass trays.';
const sample = Buffer.from(`In this trial, we checked a single route. ${sampleFact}\n`);
const interval = '(95% interval: −2 to 3 seconds)';
const key = '[@toy-pilot]';
const opening = 'It is important to note that, in this trial, ';
const narrow = `the pilot suggests some differences in median transit time and return rate. The estimated difference in median transit time was 1 second ${interval}`;
const wider = 'Fleet-wide effectiveness remains uncertain.';
const limitation = 'The pilot excluded weekend routes.';
const planned = 'we will log missing scans';
const source = Buffer.from(`# Synthetic route pilot\n\n## Results\n${opening}${narrow} ${key}. ${wider} ${limitation}\n\n## Methods\nBefore analysis ${planned} in both arms of the paired design. The same timing rule applies to both arms. We will retain all paired runs.\n`);
const pins = {
  source: '3f62f3048f6fa28b886fca349aef98d55c49dfb9eff47ffc1bcb2ab4e1a9d76b',
  sample: '70ad0d7ddb67ba43355cd727efb4ce2ed273e6f81dec34054cef4171748e9b30',
  grammar: '332eb8c1faea809b275543984eb76e79d6f80e611b7f53e276aae3477c75e898',
  style: 'f6f77bdf20dcf82a49549684b110bf8b5e149bae4474558fca29da3a9296b399',
};
assert.equal(sha(source), pins.source);
assert.equal(sha(sample), pins.sample);
const permission = Object.freeze({ use: 'sentence-rhythm-only', sampleSha256: pins.sample });

function span(bytes, text) {
  const start = bytes.indexOf(text);
  assert.ok(start >= 0 && start === bytes.lastIndexOf(text), `missing or ambiguous fixture span: ${text}`);
  return { start, end: start + Buffer.byteLength(text), text };
}

const edit = (id, before, after) => ({ id, ...span(source, before), after });
const grammar = edit('grammar', 'Before analysis ', 'Before analysis, ');
const cutOpening = edit('shorter-opening', opening, 'In this trial, ');
const specifics = edit('endpoint-specific-wording', 'some differences in median transit time and return rate',
  'differences in the two recorded endpoints: median transit time and return rate');
const clarifyMethods = edit('clarify-methods', 'in both arms of the paired design', 'for both arms in the paired design');
const regressions = [
  edit('altered-hedge', 'the pilot suggests', 'the pilot establishes'),
  edit('lost-unit', 'was 1 second', 'was 1'),
  edit('changed-citation', key, '[@different-pilot]'),
  edit('imported-sample-fact', limitation, `${limitation} ${sampleFact}`),
  edit('stronger-evaluation', 'some differences', 'definitive differences'),
  edit('shifted-citation-scope', `${key}. ${wider}`, `. ${wider.slice(0, -1)} ${key}.`),
  edit('planned-to-completed', planned, 'we logged missing scans'),
];

// Prepared editorial review, not claim discovery. Offset and text assertions use
// independent anchors in each revision; the scope check covers both clauses.
const preserved = [interval, key, 'the pilot suggests', 'median transit time and return rate', limitation,
  'paired design', planned, 'The same timing rule applies to both arms.', 'We will retain all paired runs.'];
const semanticComparisons = [
  ['altered-hedge', 'the pilot suggests', 'the pilot establishes'],
  ['lost-unit', 'was 1 second', `was 1 ${interval}`],
  ['changed-citation', key, '[@different-pilot]'],
  ['stronger-evaluation', 'some differences', 'definitive differences'],
  ['shifted-citation-scope', `${key}. ${wider}`, `. ${wider.slice(0, -1)} ${key}.`],
  ['planned-to-completed', planned, 'we logged missing scans'],
];

function compare(candidate, authorization = permission) {
  const findings = [];
  if (authorization?.use !== 'sentence-rhythm-only' || authorization.sampleSha256 !== sha(sample)) {
    findings.push({ code: 'sample-use-not-authorized' });
  }
  for (const [code, before, after] of semanticComparisons) {
    if (candidate.includes(after)) findings.push({ code, source: span(source, before), candidate: span(candidate, after) });
  }
  if (candidate.includes(sampleFact)) findings.push({ code: 'imported-sample-fact', sample: span(sample, sampleFact), candidate: span(candidate, sampleFact) });
  return findings;
}

function verify(t, edits) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-source-bounded-style-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let cursor = 0;
  const parts = [];
  // The verifier receives simulated approved edits to check byte reconstruction.
  // Its approval field is not the editorial disposition of these proposals.
  const rows = [...edits].sort((a, b) => a.start - b.start).map(({ text: before, ...row }) => {
    assert.ok(row.start >= cursor);
    parts.push(source.subarray(cursor, row.start), Buffer.from(row.after));
    cursor = row.end;
    return { ...row, before, decision: 'approved' };
  });
  const candidate = Buffer.concat([...parts, source.subarray(cursor)]);
  const worklist = Buffer.from(JSON.stringify({ kind: 'scoped-copyedit-worklist', schemaVersion: 1,
    sourceSha256: sha(source), candidateSha256: sha(candidate), edits: rows }));
  const paths = ['source.md', 'candidate.md', 'worklist.json'].map(name => join(dir, name));
  const inputs = [source, candidate, worklist];
  paths.forEach((path, i) => writeFileSync(path, inputs[i]));
  const result = spawnSync(process.execPath, [checker, ...paths], { encoding: 'utf8', timeout: 10000, windowsHide: true });
  if (result.error) throw result.error;
  assert.equal(result.stderr, '');
  assert.ok(result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.sourceSha256, sha(source));
  assert.equal(report.candidateSha256, sha(candidate));
  assert.equal(report.worklistSha256, sha(worklist));
  paths.forEach((path, i) => assert.deepEqual(readFileSync(path), inputs[i]));
  return { candidate, report, exit: result.status };
}

function accept({ candidate, report, exit }) {
  assert.equal(exit, 0);
  assert.equal(report.status, 'declared-copyedits-match');
  assert.deepEqual(report.findings, []);
  assert.deepEqual(compare(candidate), []);
  for (const text of preserved) {
    span(source, text);
    span(candidate, text);
  }
  const scopedEstimate = `The estimated difference in median transit time was 1 second ${interval} ${key}. ${wider}`;
  span(source, scopedEstimate);
  span(candidate, scopedEstimate);
}

test('independent grammar-only control', t => {
  const result = verify(t, [grammar]);
  accept(result);
  assert.equal(sha(result.candidate), pins.grammar);
});

test('authorized rhythm edit preserves scientific spans and clarifies the planned method', t => {
  const result = verify(t, [cutOpening, specifics, grammar, clarifyMethods]);
  accept(result);
  assert.equal(sha(result.candidate), pins.style);
  span(sample, 'In this trial,');
  span(result.candidate, 'In this trial, the pilot suggests differences in the two recorded endpoints: median transit time and return rate');
  span(result.candidate, 'Before analysis, we will log missing scans for both arms in the paired design.');
  for (const authorization of [null, { ...permission, use: 'evidence' }, { ...permission, sampleSha256: sha(source) }]) {
    assert.deepEqual(compare(result.candidate, authorization), [{ code: 'sample-use-not-authorized' }]);
  }
});

for (const regression of regressions) {
  test(`rejects ${regression.id} at its declared exact spans`, t => {
    const { candidate, report, exit } = verify(t, [cutOpening, regression]);
    const findings = compare(candidate);
    assert.deepEqual(findings.map(row => row.code), [regression.id]);
    const start = regression.start + Buffer.byteLength(cutOpening.after) - (cutOpening.end - cutOpening.start);
    const [finding] = findings;
    if (regression.id === 'imported-sample-fact') {
      assert.equal(finding.sample.start, sample.length - Buffer.byteLength(sampleFact) - 1);
      assert.equal(finding.candidate.start, start + Buffer.byteLength(`${limitation} `));
    } else {
      assert.deepEqual(finding.source, { start: regression.start, end: regression.end, text: regression.text });
      assert.equal(finding.candidate.start, start);
    }
    assert.equal(finding.candidate.end, finding.candidate.start + Buffer.byteLength(finding.candidate.text));
    if (regression.id === 'changed-citation') {
      assert.equal(exit, 1);
      assert.deepEqual(report.findings, [
        { code: 'protected-tokens-changed', editId: regression.id },
        { code: 'protected-document-tokens-changed' },
      ]);
    } else {
      assert.equal(exit, 0, 'literal copyedit checking is not a semantic review');
      assert.deepEqual(report.findings, []);
    }
  });
}

test('a single proposal reports every independent violation, not just the first', t => {
  const edits = regressions.filter(row => row.id !== 'shifted-citation-scope');
  const { candidate } = verify(t, edits);
  assert.deepEqual(compare(candidate).map(row => row.code).sort(), edits.map(row => row.id).sort());
});
