import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
try {
  const [path, expectedSha256, ...extra] = process.argv.slice(2);
  if (!path || !/^[a-f0-9]{64}$/.test(expectedSha256 ?? '') || extra.length) throw new Error('Usage: paired-randomization.mjs VERIFIED-SUMMARY EXPECTED-SHA256');
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 65536) throw new Error('Expected a bounded regular summary file.');
  const bytes = readFileSync(path);
  if (sha(bytes) !== expectedSha256) throw new Error('Paired summary digest differs.');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const differences = input?.differences;
  if (input?.schemaVersion !== 1 || input.kind !== 'synthetic-paired-summary' || !Array.isArray(differences) ||
      differences.length < 1 || differences.length > 16 || !differences.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 16) ||
      differences.reduce((sum, n) => sum + Math.abs(n), 0) > 16) throw new Error('Expected 1–16 integer differences with total absolute magnitude at most 16.');
  const observed = differences.reduce((a, b) => a + b, 0);
  const pairCount = differences.length;
  if (input.result?.totalDifference !== observed || input.result?.pairCount !== pairCount || input.result?.meanDifference !== observed / pairCount) {
    throw new Error('Recorded paired results disagree with the differences.');
  }
  // Each pair allows two independently equiprobable assignments under the assumed design.
  // Build exact assignment multiplicities; tied statistics are not collapsed to one assignment.
  let counts = new Map([[0, 1]]);
  for (const delta of differences) {
    const next = new Map();
    for (const [sum, n] of counts) {
      for (const value of [sum + delta, sum - delta]) next.set(value, (next.get(value) ?? 0) + n);
    }
    counts = next;
  }
  const histogram = [...counts].sort(([a], [b]) => a - b)
    .map(([sum, count]) => ({ sum, count, inTail: Math.abs(sum) >= Math.abs(observed) }));
  const tailAssignments = histogram.reduce((total, row) => total + (row.inTail ? row.count : 0), 0);
  const assignmentCount = 2 ** pairCount;
  console.log(JSON.stringify({ schemaVersion: 1, kind: 'synthetic-paired-randomization', summarySha256: expectedSha256,
    analysisSha256: sha(readFileSync(new URL(import.meta.url))), method: 'two-sided absolute paired sum',
    assumption: 'Illustrative sharp-null test under hypothetical independent fair assignment within each pair; the fixture does not establish actual randomization.',
    pairCount, observedSum: observed, meanDifference: observed / pairCount, tailAssignments, assignmentCount,
    pValue: tailAssignments / assignmentCount, histogram }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
