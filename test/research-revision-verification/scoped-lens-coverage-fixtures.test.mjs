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
const batch = (id, lens, paths, required = true) => ({ id, lens, paths, required });
const skipped = (id, reason) => ({ id, verdict: 'skipped', reads: [], reason });
const statuses = output => Object.fromEntries(output.results.map(row => [row.id, row.status]));

function fixture(t, sources) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'scoped-lens-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  const put = (name, bytes) => writeFileSync(path(name), bytes);
  const bytes = name => readFileSync(path(name));
  for (const [name, text] of Object.entries(sources)) put(name, text);
  const pin = name => ({ path: name, sha256: sha(bytes(name)) });
  const receipt = ({ id, paths }, verdict, details = {}) => ({ id, verdict, reads: paths.map(pin), ...details });
  function run(checker, args, record, exit) {
    const raw = Buffer.from(`${JSON.stringify(record)}\n`);
    put('review.json', raw);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL(checker, scripts)), ...args, path('review.json')], {
      encoding: 'utf8', timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.equal(result.status, exit, result.stderr || result.stdout);
    assert.deepEqual(bytes('review.json'), raw);
    const output = JSON.parse(result.stdout);
    assert.equal(output.recordSha256, sha(raw));
    return output;
  }
  function scoped(batches, receipts, blockers) {
    const output = run('check-scoped-review-evidence.mjs', [root], {
      kind: 'scoped-review-evidence', schemaVersion: 1, batches, receipts,
    }, blockers.length ? 1 : 0);
    assert.equal(output.status, blockers.length ? 'blocked' : 'clean');
    assert.deepEqual(output.blockingBatchIds, blockers);
    const byId = new Map(receipts.map(row => [row.id, row]));
    assert.deepEqual(output.results.map(row => row.receipt), batches.map(row => byId.get(row.id) ?? null));
    return output;
  }
  function context(current, specs) {
    const prior = 'prior.txt';
    put(prior, 'Synthetic baseline before revision.\n');
    const runId = 'synthetic-lens-round';
    const priorSha256 = pin(prior).sha256;
    const candidateSha256 = pin(current).sha256;
    const requests = specs.map(([reviewerLabel, claimId, verdict, evidenceFile]) => {
      const binding = { runId, candidateSha256, reviewerLabel };
      const requestId = `request-${reviewerLabel}`;
      return { ...binding, id: requestId, claimIds: [claimId], response: {
        ...binding, requestId, recordedOn: '2025-01-01', state: verdict ? 'responded' : 'unavailable',
        observations: verdict ? [{ claimId, verdict, evidence: { ...binding, claimId, sha256: pin(evidenceFile).sha256 } }] : [],
      } };
    });
    const output = run('check-review-context-and-delivery.mjs', [path(prior), path(current)], {
      kind: 'review-context-and-delivery', schemaVersion: 1, runId, priorSha256, currentSha256: candidateSha256,
      requests, producerCheck: null, handback: null,
    }, 0);
    assert.equal(output.currentSha256, candidateSha256);
    assert.equal(output.priorSha256, priorSha256);
    assert.deepEqual(output.requests.map(row => row.request), requests);
    return output;
  }
  const lines = name => bytes(name).toString('utf8').replace(/\n$/, '').split('\n');
  const anchor = (name, line) => ({ ...pin(name), line, excerpt: lines(name)[line - 1] });
  return { put, pin, receipt, scoped, context, lines, anchor };
}

function changedHead(t, includeSkip) {
  const f = fixture(t, { 'filter.txt': 'Include flagged rows.\n', 'summary.txt': 'Rows retained: 3\n' });
  const changed = batch('filter-rules', 'diff', ['filter.txt']);
  const missing = batch('summary-check', 'documentation', ['summary.txt']);
  const optional = batch('glossary', 'documentation', ['glossary.txt'], false);
  const old = f.receipt(changed, 'pass');
  const batches = [changed, missing];
  const receipts = [old];
  const skipStatus = {};
  if (includeSkip) {
    batches.push(optional);
    receipts.push(skipped('glossary', 'No glossary is needed for this synthetic note.'));
    skipStatus.glossary = 'optional-skipped';
  }
  const before = f.scoped(batches, receipts, ['summary-check']);
  assert.deepEqual(statuses(before), { 'filter-rules': 'current', 'summary-check': 'missing-path-batch', ...skipStatus });
  f.put('filter.txt', 'Exclude flagged rows.\n');
  const after = f.scoped(batches, receipts, ['filter-rules', 'summary-check']);
  assert.equal(after.recordSha256, before.recordSha256);
  assert.deepEqual(statuses(after), { 'filter-rules': 'stale-read', 'summary-check': 'missing-path-batch', ...skipStatus });
  assert.deepEqual(after.results[0].reads, [{ path: 'filter.txt', citedSha256: old.reads[0].sha256,
    currentSha256: f.pin('filter.txt').sha256, status: 'stale-read' }]);
  assert.deepEqual(after.results[1].uncitedPaths, ['summary.txt']);
  assert.deepEqual(after.results.slice(1), before.results.slice(1));
  if (includeSkip) {
    // A fresh review of the two required batches leaves only the explicit optional skip.
    const checked = f.scoped(batches, [f.receipt(changed, 'pass'), f.receipt(missing, 'pass'), receipts[1]], []);
    assert.deepEqual(statuses(checked), { 'filter-rules': 'current', 'summary-check': 'current', ...skipStatus });
  }
}

test('original: two declared batches retain separate missing and stale blockers', t => changedHead(t, false));
test('consolidated: missing batch, changed head and explicit optional skip stay distinct', t => changedHead(t, true));

test('original: keep an anchored calculation finding, dissent and a required lens not run', t => {
  const f = fixture(t, {
    'result.txt': 'Retained: 3 of 8\nRetention: 50%\n',
    'calculation.txt': '3 / 8 = 37.5%; the reported 50% is incorrect.\n',
    'counter.txt': 'I accept 50% on the assumption that the denominator is six.\n',
  });
  const numerical = batch('calculation', 'diff', ['result.txt', 'calculation.txt']);
  const secondLook = batch('counter-reading', 'diff', ['result.txt', 'counter.txt']);
  const unavailable = batch('protocol', 'documentation', ['result.txt']);
  const [counts, reported] = f.lines('result.txt');
  const [retained, total] = counts.match(/\d+/g).map(Number);
  const recomputed = `${retained / total * 100}%`;
  assert.equal(recomputed, '37.5%');
  assert.notEqual(reported, `Retention: ${recomputed}`);
  const finding = { id: 'retention-rate', observed: f.anchor('result.txt', 2), check: f.anchor('calculation.txt', 1) };
  const disagreement = { findingId: finding.id, observation: f.anchor('counter.txt', 1) };
  const scope = f.scoped([numerical, secondLook, unavailable], [f.receipt(numerical, 'findings', { finding }),
    f.receipt(secondLook, 'pass', { disagreement })], ['calculation', 'protocol']);
  assert.equal(scope.results[0].receipt.finding.id, scope.results[1].receipt.disagreement.findingId);
  assert.deepEqual(statuses(scope), { calculation: 'findings', 'counter-reading': 'current', protocol: 'missing-path-batch' });
  const context = f.context('result.txt', [['arithmetic', finding.id, 'rejected', 'calculation.txt'],
    ['counter-reading', finding.id, 'accepted', 'counter.txt'], ['protocol', finding.id]]);
  assert.deepEqual(context.requests.map(row => row.claims[0].status), ['rejected', 'accepted', 'unavailable']);
  assert.deepEqual(context.restartPoints.map(row => row.reason), ['rejected', 'unavailable']);
});

test('original: accessibility omission does not erase a positively checked numerical lens', t => {
  const f = fixture(t, { 'display.txt': 'Summary image\nAlternative text: \n', 'totals.txt': 'Rows by group: 2, 3\nRows in total: 5\n' });
  const accessibility = batch('accessibility', 'documentation', ['display.txt']);
  const numerical = batch('numerical', 'diff', ['totals.txt']);
  const methods = batch('methods', 'documentation', ['totals.txt']);
  assert.equal(f.lines('display.txt')[1]?.trimEnd(), 'Alternative text:');
  const [groups, total] = f.lines('totals.txt').map(line => line.match(/\d+/g).map(Number));
  assert.equal(groups.reduce((a, b) => a + b, 0), total[0]);
  const omission = f.anchor('display.txt', 2);
  const check = [f.anchor('totals.txt', 1), f.anchor('totals.txt', 2)];
  const output = f.scoped([accessibility, numerical, methods], [f.receipt(accessibility, 'findings', { omission }),
    f.receipt(numerical, 'pass', { check })], ['accessibility', 'methods']);
  assert.deepEqual(statuses(output), { accessibility: 'findings', numerical: 'current', methods: 'missing-path-batch' });
  assert.deepEqual(output.results[1].reads.map(row => row.status), ['current-read']);
  const context = f.context('totals.txt', [['methods', 'grouping-rule']]);
  assert.deepEqual(context.requests.map(row => row.status), ['unavailable']);
});

test('original: schema and package lenses retain their observations and share one owned blocker', t => {
  const f = fixture(t, {
    'schema.txt': 'sample_id,observation_count\n',
    'reader-contract.txt': 'Required column: count\n',
    'package-index.txt': 'Current table: schema.txt\nBundled reader contract: reader-contract.txt\n',
  });
  const compatibility = batch('schema-compatibility', 'architecture', ['schema.txt', 'reader-contract.txt']);
  const packaging = batch('package-contents', 'diff', ['package-index.txt', 'schema.txt', 'reader-contract.txt']);
  const optional = batch('cover-note', 'documentation', ['cover-note.txt'], false);
  const requiredColumn = f.lines('reader-contract.txt')[0].split(': ')[1];
  assert.equal(requiredColumn, 'count');
  assert.ok(!f.lines('schema.txt')[0].split(',').includes(requiredColumn));
  assert.deepEqual(f.lines('package-index.txt'), ['Current table: schema.txt', 'Bundled reader contract: reader-contract.txt']);
  const issue = { id: 'missing-count-column', owner: 'table-maintainer' };
  const output = f.scoped([compatibility, packaging, optional], [
    f.receipt(compatibility, 'findings', { issue, anchors: [f.anchor('schema.txt', 1), f.anchor('reader-contract.txt', 1)] }),
    f.receipt(packaging, 'findings', { issue, anchors: [f.anchor('package-index.txt', 2), f.anchor('reader-contract.txt', 1)] }),
    skipped(optional.id, 'Cover note is out of scope.'),
  ], [compatibility.id, packaging.id]);
  assert.deepEqual(statuses(output), { 'schema-compatibility': 'findings', 'package-contents': 'findings', 'cover-note': 'optional-skipped' });
  const plan = new Map();
  for (const row of output.results.filter(row => row.status === 'findings')) {
    const { id, owner } = row.receipt.issue;
    const entry = plan.get(id) ?? { id, owner, batches: [] };
    assert.equal(entry.owner, owner);
    entry.batches.push(row.id);
    plan.set(id, entry);
  }
  assert.deepEqual([...plan.values()], [{ ...issue, batches: [compatibility.id, packaging.id] }]);
});

test('original: one recorded analysis and unavailable methods leave the round incomplete', t => {
  const f = fixture(t, { 'analysis.txt': 'Observed mean: 6\n', 'analysis-review.txt': 'The mean is reported without a denominator.\n' });
  const analysis = batch('analysis', 'diff', ['analysis.txt', 'analysis-review.txt']);
  const methods = batch('methods', 'documentation', ['analysis.txt']);
  const output = f.scoped([analysis, methods], [f.receipt(analysis, 'findings', { dissent: f.anchor('analysis-review.txt', 1) })],
    ['analysis', 'methods']);
  assert.deepEqual(statuses(output), { analysis: 'findings', methods: 'missing-path-batch' });
  const context = f.context('analysis.txt', [['analysis', 'mean-supported', 'rejected', 'analysis-review.txt'],
    ['methods', 'mean-supported']]);
  assert.deepEqual(context.requests.map(row => row.claims[0].status), ['rejected', 'unavailable']);
  assert.deepEqual(context.requests.filter(row => row.status === 'responded').map(row => row.request.reviewerLabel), ['analysis']);
  assert.equal(context.restartPoints.find(row => row.reviewerLabel === 'methods').reason, 'unavailable');
});

test('original: cross-file verified regression is distinct from speculation and unavailable replay', t => {
  const f = fixture(t, {
    'baseline.txt': 'Included: 4\n', 'summary.txt': 'Included: 7\n', 'row-tally.txt': 'Counts: 1, 3\n',
    'limitations.txt': 'Representativeness has not been assessed.\n',
  });
  const primary = batch('count-reconciliation', 'diff', ['baseline.txt', 'summary.txt', 'row-tally.txt', 'limitations.txt']);
  const independent = batch('independent-replay', 'diff', ['summary.txt', 'row-tally.txt']);
  const tally = f.lines('row-tally.txt')[0].match(/\d+/g).map(Number).reduce((a, b) => a + b, 0);
  assert.equal(f.lines('baseline.txt')[0], `Included: ${tally}`);
  assert.equal(f.lines('summary.txt')[0], 'Included: 7');
  assert.notEqual(f.lines('summary.txt')[0], `Included: ${tally}`);
  const regression = { id: 'incorrect-count', impact: 'critical', confidence: 'verified',
    anchors: [f.anchor('summary.txt', 1), f.anchor('row-tally.txt', 1)], baseline: f.anchor('baseline.txt', 1) };
  const concern = { id: 'sampling-bias', impact: 'high', confidence: 'speculative',
    limitation: f.anchor('limitations.txt', 1) };
  const output = f.scoped([primary, independent], [f.receipt(primary, 'findings', { regression, concern })],
    ['count-reconciliation', 'independent-replay']);
  assert.deepEqual(statuses(output), { 'count-reconciliation': 'findings', 'independent-replay': 'missing-path-batch' });
  const context = f.context('summary.txt', [['independent', regression.id]]);
  assert.deepEqual(context.requests.map(row => row.claims[0].status), ['unavailable']);
  assert.deepEqual(context.requests[0].request.response.observations, []);
});
