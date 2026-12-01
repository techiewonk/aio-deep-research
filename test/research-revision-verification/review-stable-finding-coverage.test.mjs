import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = new URL('../../skills/research-revision-verification/scripts/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;
const findingId = 'missing-count';
const artifacts = {
  'prior-source': '# Setup\nSamples was weighed.\n# Results\nOnly weights are reported.\n# Appendix\nSynthetic instrument log.\n',
  'current-source': '# Setup\n# Results\nSamples were weighed.\nOnly weights are reported.\n# Appendix\nSynthetic instrument log.\n',
  'prior-render': '[synthetic PDF snapshot, r1, page 2]\nSamples was weighed.\n',
  'current-render': '[synthetic PDF snapshot, r2, page 4]\nSamples were weighed.\n',
  criteria: 'Report the number of samples. Do not infer an improvement without data.\n',
  'author-response': 'I moved and edited the sentence; the count is still absent.\n',
};

function fixture(t, contents) {
  const root = mkdtempSync(join(realpathSync(process.env.CLAUDE_TEST_SCRATCHPAD || tmpdir()), 'stable-finding-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const paths = Object.fromEntries(Object.keys(contents).map(name => [name, join(root, name)]));
  const pins = Object.freeze(Object.fromEntries(Object.entries(contents).map(([name, bytes]) => [name, sha(bytes)])));
  for (const [name, bytes] of Object.entries(contents)) writeFileSync(paths[name], bytes);
  function verify() {
    for (const [name, path] of Object.entries(paths)) assert.equal(sha(readFileSync(path)), pins[name], `Frozen bytes: ${name}`);
  }
  return { root, paths, pins, verify };
}

function run(script, args, expected) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(`check-${script}.mjs`, scripts)), ...args], {
    encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, expected, result.stderr || result.stdout);
  return result;
}

function atCap(t, includeWording) {
  const prior = artifacts['prior-source'].split('# Appendix')[0];
  const current = artifacts['current-source'].split('# Appendix')[0];
  const finding = (id, concern, criterion) => ({ id, level: 'required', findingSha256: sha(concern), closureCriterionSha256: sha(criterion) });
  const concern = finding(findingId, 'Sample count is absent', 'Observe a reported sample count');
  const appendix = finding('appendix-unchecked', 'Appendix requires review', 'Read the current appendix');
  const wording = finding('subject-agreement', 'Singular verb for plural subject', 'Observe plural verb');
  const findings = [concern, appendix, ...(includeWording ? [wording] : [])];
  const ledger = { kind: 'bounded-review-round-ledger', schemaVersion: 1, runId: 'moved-paragraph', roundCap: 2, findings,
    rounds: [prior, current].map((bytes, index) => ({ number: index + 1, candidateSha256: sha(bytes),
      authorIds: ['synthetic-author'], receipts: [], evidence: [] })) };
  const declare = (round, { level, ...identity }, locator, verdict, observed) => {
    const keys = { ...identity, runId: ledger.runId, round: round.number, candidateSha256: round.candidateSha256 };
    const evidenceSha256 = observed ? sha(observed) : null;
    round.receipts.push({ ...keys, reviewerId: 'synthetic-reviewer', locator, verdict, evidenceSha256 });
    if (evidenceSha256) round.evidence.push({ ...keys, evidenceSha256 });
  };
  declare(ledger.rounds[0], concern, 'Setup:2', 'open');
  declare(ledger.rounds[1], concern, 'Results:3', 'open');
  if (includeWording) {
    declare(ledger.rounds[0], wording, 'Setup:2', 'open');
    declare(ledger.rounds[1], wording, 'Results:3', 'closed', 'Samples were weighed.\n');
  }
  const scope = { kind: 'scoped-review-evidence', schemaVersion: 1,
    batches: [{ id: 'full-text', lens: 'documentation', paths: ['current-source', 'appendix.txt'], required: true }],
    receipts: [{ id: 'full-text', verdict: 'findings', reads: [{ path: 'current-source', sha256: sha(current) }] }] };
  const frozen = fixture(t, { 'prior-source': prior, 'current-source': current, 'appendix.txt': 'Raw sample log (synthetic).\n',
    'ledger.json': json(ledger), 'scope.json': json(scope), ...(includeWording ? { 'wording.txt': 'Samples were weighed.\n' } : {}) });
  const { pins, paths } = frozen;
  frozen.verify();
  assert.equal(prior.split('\n')[1], 'Samples was weighed.');
  assert.equal(current.split('\n')[2], 'Samples were weighed.');
  const cap = JSON.parse(run('bounded-review-rounds', [paths['current-source'], paths['ledger.json']], 1).stdout);
  const coverage = JSON.parse(run('scoped-review-evidence', [frozen.root, paths['scope.json']], 1).stdout);
  frozen.verify();
  assert.equal(cap.ledgerSha256, pins['ledger.json']);
  assert.equal(coverage.recordSha256, pins['scope.json']);
  assert.deepEqual(cap.rounds.map(row => row.candidateSha256), [pins['prior-source'], pins['current-source']]);
  assert.equal(cap.rounds.length, cap.roundCap);
  assert.equal(cap.status, 'budget-exhausted');
  assert.deepEqual(cap.remainingRequiredIds, [findingId, 'appendix-unchecked']);
  const results = cap.rounds.map(round => round.results.find(row => row.id === findingId));
  assert.deepEqual(results.map(row => [row.id, row.status, row.receipt.locator]),
    [[findingId, 'open', 'Setup:2'], [findingId, 'open', 'Results:3']]);
  for (const { receipt } of results) {
    assert.equal(receipt.findingSha256, concern.findingSha256);
    assert.equal(receipt.closureCriterionSha256, concern.closureCriterionSha256);
  }
  assert.equal(cap.rounds[1].results.find(row => row.id === appendix.id).status, 'missing');
  assert.deepEqual(coverage.blockingBatchIds, ['full-text']);
  assert.equal(coverage.results[0].status, 'missing-path-batch');
  assert.deepEqual(coverage.results[0].uncitedPaths, ['appendix.txt']);
  assert.equal(coverage.results[0].reads[0].currentSha256, cap.candidateSha256);
  if (includeWording) {
    const closed = cap.rounds[1].results.find(row => row.id === wording.id);
    assert.equal(closed.status, 'declared-closed');
    assert.equal(closed.evidence.evidenceSha256, pins['wording.txt']);
  }
}

test('consolidated: a moved finding and an unchecked appendix block the cap despite a wording closure', t => atCap(t, true));
test('original: moving the open paragraph at cap leaves the same issue and appendix unchecked', t => atCap(t, false));

function reviewRecord(files = artifacts, concern = findingId) {
  const pins = Object.fromEntries(Object.entries(files).map(([role, bytes]) => [role, sha(bytes)]));
  const assessment = (reviewerId, modelId, lens, completedAt) => ({ reviewerId, modelId, lens, completedAt,
    findingId: concern, execution: 'separate-session', artifact: 'current-source', artifactSha256: pins['current-source'],
    criteriaSha256: pins.criteria, responseSeenAt: null, declaredBlind: true, covered: ['body', 'appendix'], verdict: 'open' });
  return { kind: 'synthetic-stable-finding-coverage', schemaVersion: 1, pins, findingId: concern, frozenAt: 1, responseRevealedAt: 4, reconciledAt: 5,
    assessments: [assessment('first', 'fixture-a', 'methods', 2), assessment('second', 'fixture-b', 'presentation', 3)],
    revisions: [{ sourceSha256: pins['prior-source'], wording: 'open', unsupportedClaim: false, score: 61 },
      { sourceSha256: pins['current-source'], wording: 'fixed', unsupportedClaim: false, score: 96 }] };
}

function replay(t, record, { files = artifacts, expected = 0, pinOverride } = {}) {
  const frozen = fixture(t, { ...files, 'record.json': json(record) });
  frozen.verify();
  const result = run('review-stable-finding-coverage', [frozen.paths['record.json'], pinOverride ?? frozen.pins['record.json'],
    ...Object.keys(files).map(key => frozen.paths[key])], expected);
  frozen.verify();
  if (expected !== 0) return result.stderr;
  const output = JSON.parse(result.stdout);
  assert.equal(output.recordSha256, frozen.pins['record.json']);
  assert.deepEqual(output.pins, record.pins);
  assert.equal(output.independence, 'not-established');
  assert.equal(Object.hasOwn(output, 'ready'), false);
  return output;
}

test('original: second pass fixes wording but a higher score cannot erase unsupported regression or dissent', t => {
  const files = { ...artifacts, 'current-source': `${artifacts['current-source']}The change doubled yield.\n` };
  const record = reviewRecord(files, 'unsupported-yield-claim');
  record.revisions[1].unsupportedClaim = true;
  record.assessments[0].verdict = 'closed';
  const out = replay(t, record, { files });
  assert.deepEqual(out.revisions, record.revisions);
  assert.equal(out.unsupportedRegression, true);
  assert.equal(out.retainedEarlierSourceSha256, sha(files['prior-source']));
  assert.equal(out.finding.dissent, true);
  assert.deepEqual(out.finding.assessments.map(row => row.verdict), ['closed', 'open']);

  const noRegression = replay(t, reviewRecord());
  assert.equal(noRegression.unsupportedRegression, false);
  assert.equal(noRegression.retainedEarlierSourceSha256, null);
});

test('original: frozen criteria and draft, two judgments before reveal, one assessor exposed early', t => {
  const record = reviewRecord();
  const control = replay(t, record);
  assert.equal(control.twoCurrentSourceJudgmentsBeforeReveal, true);
  assert.deepEqual(control.finding.assessments.map(row => row.blinding), ['declared-blind', 'declared-blind']);
  record.assessments[1].responseSeenAt = 1;
  const out = replay(t, record);
  assert.equal(out.twoCurrentSourceJudgmentsBeforeReveal, true);
  assert.deepEqual(out.finding.assessments.map(row => [row.declaredBlind, row.blinding]), [[true, 'declared-blind'], [true, 'unblinded']]);
  assert.equal(out.finding.assessments[1].responseSeenAt, 1);
  assert.equal(out.frozenAt, 1);
  assert.equal(out.responseRevealedAt, 4);
  for (const row of out.finding.assessments) {
    assert.ok(row.completedAt > out.frozenAt && row.completedAt < out.responseRevealedAt);
    assert.equal(row.artifactSha256, sha(artifacts['current-source']));
    assert.equal(row.criteriaSha256, sha(artifacts.criteria));
  }
  const stale = structuredClone(record);
  stale.assessments[1].criteriaSha256 = sha('Changed criteria\n');
  assert.match(replay(t, stale, { expected: 2 }), /exact-artifact judgments/);
});

test('original: distinct lenses agree on one stable issue but one did not read the appendix', t => {
  const record = reviewRecord();
  record.assessments[1].covered = ['body'];
  const out = replay(t, record);
  assert.equal(out.finding.id, findingId);
  assert.equal(out.finding.sameArtifactAgreement, true);
  assert.deepEqual(out.finding.assessments.map(row => [row.findingId, row.lens, row.covered, row.unchecked]), [
    [findingId, 'methods', ['body', 'appendix'], []], [findingId, 'presentation', ['body'], ['appendix']],
  ]);
  assert.equal(out.finding.assessments[1].verdict, 'open');
  record.assessments[1].findingId = 'different-concern';
  assert.match(replay(t, record, { expected: 2 }), /exact-artifact judgments/);
});

test('original: prior PDF snapshot and current source self-check leave current-render coverage unmet', t => {
  const record = reviewRecord();
  Object.assign(record.assessments[0], { artifact: 'prior-render', artifactSha256: record.pins['prior-render'], covered: ['body'] });
  Object.assign(record.assessments[1], { execution: 'self-check', verdict: 'closed' });
  const out = replay(t, record);
  assert.deepEqual(out.finding.assessments.map(row => [row.artifact, row.artifactSha256, row.execution, row.covered]), [
    ['prior-render', sha(artifacts['prior-render']), 'separate-session', ['body']],
    ['current-source', sha(artifacts['current-source']), 'self-check', ['body', 'appendix']],
  ]);
  assert.deepEqual(out.uncheckedCurrentRenderScopes, ['body', 'appendix']);
  assert.equal(out.twoCurrentSourceJudgmentsBeforeReveal, false);
  Object.assign(record.assessments[0], { artifact: 'current-render', artifactSha256: record.pins['current-render'] });
  assert.deepEqual(replay(t, record).uncheckedCurrentRenderScopes, ['appendix']);
});

test('original: same-model fallback is declared separately, retaining both exact judgments and dissent', t => {
  const record = reviewRecord();
  Object.assign(record.assessments[1], { modelId: 'fixture-a', execution: 'same-model-fallback', verdict: 'closed' });
  const out = replay(t, record);
  assert.equal(out.sameModel, true);
  assert.equal(out.finding.dissent, true);
  assert.equal(out.finding.sameArtifactAgreement, false);
  assert.deepEqual(out.finding.assessments.map(row => [row.reviewerId, row.modelId, row.execution, row.completedAt, row.artifactSha256, row.verdict]), [
    ['first', 'fixture-a', 'separate-session', 2, sha(artifacts['current-source']), 'open'],
    ['second', 'fixture-a', 'same-model-fallback', 3, sha(artifacts['current-source']), 'closed'],
  ]);
  assert.equal(out.reconciledAt, 5);
  record.assessments[1].completedAt = record.reconciledAt;
  assert.match(replay(t, record, { expected: 2 }), /before reconciliation/);
  record.assessments[1].completedAt = 3;
  record.assessments[1].modelId = 'fixture-b';
  assert.match(replay(t, record, { expected: 2 }), /fallback model/);
  Object.assign(record.assessments[1], { modelId: 'fixture-a', artifact: 'prior-source', artifactSha256: record.pins['prior-source'] });
  assert.match(replay(t, record, { expected: 2 }), /sequence, artifact/);
});

test('separate exact-byte pins reject a rewritten record and changed artifact bytes', t => {
  const base = reviewRecord();
  const original = sha(json(base));
  base.revisions[1].score++;
  assert.match(replay(t, base, { expected: 2, pinOverride: original }), /separately frozen SHA-256/);
  assert.match(replay(t, reviewRecord(), { expected: 2, files: { ...artifacts, criteria: `${artifacts.criteria}\n` } }),
    /synthetic artifact pins/);
});
