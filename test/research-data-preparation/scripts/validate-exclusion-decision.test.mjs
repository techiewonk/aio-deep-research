import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateExclusionDecision } from '../../../skills/research-data-preparation/scripts/validate-exclusion-decision.mjs';

const skill = relative => new URL(`../../../skills/${relative}`, import.meta.url);
const raw = readFileSync(skill('research-data-preparation/assets/synthetic-paired-raw.json'));
const decision = readFileSync(skill('research-data-preparation/assets/synthetic-pair-exclusions.json'));
const checker = skill('research-data-quality-audit/scripts/check-join-grain.mjs');
const runner = skill('research-experiment-execution/scripts/paired-run.mjs');
const summary = skill('research-statistical-analysis/scripts/paired-summary.mjs');
const encode = value => Buffer.from(JSON.stringify(value));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function node(script, args, input) {
  const result = spawnSync(process.execPath, [fileURLToPath(script), ...args], { input });
  if (result.error) throw result.error;
  return result;
}

// Deliberately specific to these synthetic tables; no deduplication or imputation.
function prepare(rawBytes, decisionBytes = decision) {
  const { observations, stations } = JSON.parse(rawBytes);
  const joined = observations.flatMap(row => {
    const matches = stations.filter(lookup => lookup.station === row.station);
    return matches.length ? matches.map(({ unit }) => ({ ...row, unit })) : [{ ...row, unit: null }];
  });
  const counts = new Map();
  for (const [side, rows] of [['left', observations], ['right', stations]]) {
    for (const { station } of rows) {
      if (!counts.has(station)) counts.set(station, { id: `group-${counts.size + 1}`, left: 0, right: 0 });
      counts.get(station)[side]++;
    }
  }
  const worklist = {
    kind: 'join-grain-worklist', schemaVersion: 1, join: 'left', cardinality: 'many-to-one',
    leftSha256: sha(encode(observations)), rightSha256: sha(encode(stations)), outputSha256: sha(encode(joined)),
    leftRows: observations.length, rightRows: stations.length, outputRows: joined.length, groups: [...counts.values()],
  };
  const worklistBytes = encode(worklist);
  const qc = node(checker, [], worklistBytes);
  assert.ok(qc.stdout.length, qc.stderr.toString());
  const report = JSON.parse(qc.stdout);
  assert.equal(report.inputSha256, sha(worklistBytes));
  if (qc.status !== 0 || report.status !== 'declared-join-counts-match' || report.issues.length || report.unmatchedLeftGroups) {
    return { worklist, report, handoff: null };
  }

  assert.equal(new Set(joined.map(row => row.id)).size, joined.length, 'expected one row per pair');
  for (const row of joined) {
    assert.equal(row.unit, 'fixture units');
    assert.ok(Number.isSafeInteger(row.baseline) && (row.candidate === null || Number.isSafeInteger(row.candidate)));
  }
  const exclusions = validateExclusionDecision(decisionBytes, joined.filter(row => row.candidate === null).map(row => row.id));
  const excludedIds = new Set(exclusions.map(row => row.id));
  const pairs = joined.filter(row => !excludedIds.has(row.id)).map(({ id, baseline, candidate }) => ({ id, baseline, candidate }));
  const prepared = encode({ schemaVersion: 1, pairs });
  return { worklist, report, handoff: { prepared, lineage: {
    rawSha256: sha(rawBytes), decisionSha256: sha(decisionBytes), joinedSha256: worklist.outputSha256,
    worklistSha256: sha(worklistBytes), preparedSha256: sha(prepared), exclusions,
    sourcePairs: observations.length, preparedPairs: pairs.length,
  } } };
}

test('a duplicate on the lookup side blocks the R25 handoff even with matching observed and predicted counts', () => {
  const broken = JSON.parse(raw);
  broken.stations.push({ ...broken.stations[0] });
  const { worklist, report, handoff } = prepare(encode(broken));
  assert.deepEqual(worklist.groups.map(({ left, right }) => [left, right]), [[2, 2], [2, 1]]);
  assert.deepEqual([worklist.leftRows, worklist.rightRows, worklist.outputRows], [4, 3, 6]);
  assert.equal(report.predictedOutputRows, '6');
  assert.equal(report.violatingGroups, 1);
  assert.deepEqual(report.issues, ['cardinality-violation']);
  assert.equal(handoff, null);
});

test('corrected lookup preserves the three-pair denominator, documented exclusion, and exact digest chain', t => {
  const { worklist, report, handoff } = prepare(raw);
  assert.equal(report.status, 'declared-join-counts-match');
  assert.deepEqual(worklist.groups.map(({ left, right }) => [left, right]), [[2, 1], [2, 1]]);
  const { observations, stations } = JSON.parse(raw);
  assert.equal(worklist.leftSha256, sha(encode(observations)));
  assert.equal(worklist.rightSha256, sha(encode(stations)));
  assert.equal(worklist.outputSha256, sha(encode(observations.map(row => ({ ...row, unit: 'fixture units' })))));
  const { prepared, lineage } = handoff;
  assert.deepEqual(JSON.parse(prepared).pairs.map(row => row.id), ['pair-01', 'pair-02', 'pair-04']);
  assert.deepEqual(lineage, {
    rawSha256: sha(raw), decisionSha256: sha(decision), joinedSha256: worklist.outputSha256,
    worklistSha256: report.inputSha256, preparedSha256: sha(prepared),
    exclusions: [{ id: 'pair-03', reason: 'missing-candidate' }], sourcePairs: 4, preparedPairs: 3,
  });
  assert.deepEqual(prepare(raw).handoff, handoff);

  const dir = mkdtempSync(join(tmpdir(), 'aio-prepared-handoff-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const inputPath = join(dir, 'prepared.json');
  const receiptPath = join(dir, 'run.json');
  writeFileSync(inputPath, prepared);
  const run = node(runner, ['run', inputPath]);
  assert.equal(run.status, 0, run.stderr.toString());
  const receipt = JSON.parse(run.stdout);
  assert.equal(receipt.status, 'completed');
  assert.equal(receipt.inputSha256, lineage.preparedSha256);
  assert.equal(receipt.runnerSha256, sha(readFileSync(runner)));
  assert.equal(receipt.protocolSha256, sha(readFileSync(new URL('../assets/protocol.md', runner))));
  assert.deepEqual(receipt.result, { pairCount: 3, totalDifference: 6, meanDifference: 2 });
  writeFileSync(receiptPath, run.stdout);
  const verification = node(runner, ['verify', inputPath, receiptPath]);
  assert.equal(verification.status, 0, verification.stderr.toString());
  assert.equal(JSON.parse(verification.stdout).status, 'verified');

  const analysis = node(summary, [inputPath, receiptPath]);
  assert.equal(analysis.status, 0, analysis.stderr.toString());
  const ledger = JSON.parse(analysis.stdout);
  assert.equal(ledger.inputSha256, lineage.preparedSha256);
  assert.equal(ledger.runSha256, sha(run.stdout));
  assert.equal(ledger.analysisSha256, sha(readFileSync(summary)));
  assert.deepEqual(ledger.differences, [3, -1, 4]);
  assert.equal(ledger.result.pairCount, 3);
  assert.equal(ledger.result.meanDifference, 2);
  assert.match(ledger.inference, /^none:/);

  // Identical values with different bytes are not the verified R25 input.
  writeFileSync(inputPath, Buffer.concat([prepared, Buffer.from('\n')]));
  const stale = node(summary, [inputPath, receiptPath]);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr.toString(), /exact fixture bytes/);
});

test('no handoff for duplicate decision JSON keys (including escaped nested aliases)', () => {
  const text = decision.toString('utf8');
  for (const ambiguous of [
    text.replace('"schemaVersion": 1', '"schemaVersion": 2, "schemaVersion": 1'),
    text.replace('"reason":', String.raw`"reason": "unexpected", "reason":`),
  ]) {
    assert.notEqual(ambiguous, text);
    assert.throws(() => prepare(raw, Buffer.from(ambiguous)), /Duplicate JSON object key/);
  }
});

test('the decision must account for exactly the rows with null candidates', () => {
  const input = JSON.parse(decision);
  assert.throws(() => prepare(raw, encode({ ...input, exclusions: [] })), /needs a documented exclusion/);
  assert.throws(() => prepare(raw, encode({ ...input, exclusions: [{ ...input.exclusions[0], id: 'pair-01' }] })),
    /distinct row with a missing candidate/);
  assert.throws(() => prepare(raw, encode({ ...input, exclusions: [...input.exclusions, ...input.exclusions] })),
    /distinct row with a missing candidate/);
});
