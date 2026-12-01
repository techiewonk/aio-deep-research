import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const skills = new URL('../../skills/', import.meta.url);
const skillPath = path => fileURLToPath(new URL(path, skills));
const draftName = 'synthetic-subsection.md';
const asset = name => skillPath(`research-manuscript-drafting/assets/${name}`);
const fixture = skillPath('research-experiment-execution/assets/paired-fixture.json');
const coverage = 'research-claim-audit/scripts/claim-coverage.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const rowSha = fields => sha(JSON.stringify(fields));
const serialize = value => `${JSON.stringify(value, null, 2)}\n`;

function invoke(script, expectedExit, ...args) {
  const result = spawnSync(process.execPath, [skillPath(script), ...args], { timeout: 15_000 });
  assert.ifError(result.error);
  assert.equal(result.status, expectedExit, result.stderr.toString());
  assert.equal(result.stderr.toString(), '');
  return result.stdout;
}

test('R32 anchors a retained description and keeps a population overclaim open', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'aio-manuscript-handoff-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const receipt = join(dir, 'run.json');
  const ledger = join(dir, 'results.json');
  const draft = await readFile(asset(draftName));
  const source = await readFile(fixture);
  const manuscriptRevision = `sha256:${sha(draft)}`;
  const sourceSha256 = sha(source);

  const runBytes = invoke('research-experiment-execution/scripts/paired-run.mjs', 0, 'run', fixture);
  await writeFile(receipt, runBytes);
  const resultBytes = invoke('research-statistical-analysis/scripts/paired-summary.mjs', 0, fixture, receipt);
  await writeFile(ledger, resultBytes);
  const result = JSON.parse(resultBytes);
  assert.equal(result.inputSha256, sourceSha256);
  assert.match(result.inference, /^none:/);
  const pairedClaim = JSON.parse(invoke('research-claim-audit/scripts/paired-claim.mjs', 0, ledger));
  assert.equal(pairedClaim.scope, 'synthetic-descriptive-only');
  assert.deepEqual(pairedClaim.evidence, {
    ledgerSha256: sha(resultBytes), locators: ['/result/meanDifference', '/result/pairCount', '/unit'],
  });

  // This fixture has two declared claim lines. No sentence discovery or Markdown parsing.
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(draft).split('\n');
  const claimAt = (id, line) => ({ id, kind: 'measured', text: lines[line - 1], draftLocator: `${draftName}#L${line}` });
  const retained = claimAt('paired-description', 5);
  const open = claimAt('population-overclaim', 7);
  assert.equal(`${retained.text} No population inference is made.`, pairedClaim.text);
  assert.equal(open.text, 'The candidate improves outcomes in the broader population.');
  assert.equal(lines[2], 'This subsection describes a synthetic fixture, not an inferential sample.');

  const evidence = {
    id: 'paired-input', kind: 'measured-result', sourceRevision: `paired-fixture.json@sha256:${sourceSha256}`,
    locator: '/pairs', access: 'available', contentSha256: sourceSha256,
  };
  const evidenceSha256 = rowSha([evidence.id, evidence.kind, evidence.sourceRevision, evidence.locator, evidence.access, evidence.contentSha256]);
  const review = (claim, judgment) => ({
    claimId: claim.id, evidenceId: evidence.id, reviewerId: 'synthetic-reviewer', judgment,
    claimSha256: rowSha([claim.id, manuscriptRevision, claim.kind, claim.text]), evidenceSha256,
  });
  const worklist = {
    schemaVersion: 1, kind: 'claim-worklist', manuscriptRevision,
    claims: [retained, open], evidence: [evidence], reviews: [review(retained, 'supports'), review(open, 'partial')],
  };
  const worklistPath = asset('synthetic-subsection-worklist.json');
  const actualBytes = await readFile(worklistPath);
  // Only the exact generated JSON is accepted for this fixture. In particular,
  // duplicate keys (including alternate escape spellings) cannot reach the checker.
  assert.ok(actualBytes.equals(Buffer.from(serialize(worklist))), 'Worklist differs from the exact draft and source crosswalk.');
  const report = JSON.parse(invoke(coverage, 1, worklistPath));
  assert.equal(report.inputSha256, sha(actualBytes));
  assert.equal(report.manuscriptRevision, manuscriptRevision);
  assert.equal(report.status, 'not-ready');
  assert.deepEqual(report.claims.map(row => [row.id, row.status, row.reviews[0].status]), [
    [retained.id, 'recorded-support', 'current'],
    [open.id, 'review-finding-open', 'current'],
  ]);

  await t.test('edited draft wording stales its recorded support', async () => {
    const changed = structuredClone(worklist);
    changed.claims[0].text = retained.text.replace('1 fixture units', '2 fixture units');
    const path = join(dir, 'changed-worklist.json');
    await writeFile(path, serialize(changed));
    const stale = JSON.parse(invoke(coverage, 1, path));
    assert.equal(stale.claims[0].status, 'review-needed');
    assert.equal(stale.claims[0].reviews[0].status, 'stale');
    assert.equal(stale.claims[1].status, 'review-finding-open');
  });

  await t.test('a different source digest requires fresh review', async () => {
    const changed = structuredClone(worklist);
    const changedSourceSha256 = sha(Buffer.concat([source, Buffer.from('\n')]));
    changed.evidence[0].contentSha256 = changedSourceSha256;
    changed.evidence[0].sourceRevision = `paired-fixture.json@sha256:${changedSourceSha256}`;
    const path = join(dir, 'changed-source-worklist.json');
    await writeFile(path, serialize(changed));
    const stale = JSON.parse(invoke(coverage, 1, path));
    assert.equal(stale.status, 'not-ready');
    assert.deepEqual(stale.claims.map(row => [row.status, row.reviews[0].status]), [
      ['review-needed', 'stale'], ['review-needed', 'stale'],
    ]);
  });
});
