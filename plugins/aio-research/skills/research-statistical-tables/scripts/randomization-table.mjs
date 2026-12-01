import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';

try {
  const [path, expected, ...extra] = process.argv.slice(2);
  if (!path || !/^[a-f0-9]{64}$/.test(expected ?? '') || extra.length) throw new Error('Usage: randomization-table.mjs VERIFIED-LEDGER EXPECTED-SHA256');
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 65536) throw new Error('Expected a bounded regular ledger.');
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Inference ledger digest differs.');
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  const { pairCount, observedSum, tailAssignments, assignmentCount, histogram } = data;
  if (data.schemaVersion !== 1 || data.kind !== 'synthetic-paired-randomization' || !Number.isInteger(pairCount) || pairCount < 1 || pairCount > 16 ||
      !Number.isInteger(observedSum) || Math.abs(observedSum) > 16 || assignmentCount !== 2 ** pairCount ||
      !Number.isInteger(tailAssignments) || tailAssignments < 1 || tailAssignments > assignmentCount ||
      !Array.isArray(histogram) || !histogram.length || histogram.length > 33 ||
      histogram.some((bin, i) => !Number.isInteger(bin?.sum) || Math.abs(bin.sum) > 16 ||
        (i > 0 && bin.sum <= histogram[i - 1].sum) || !Number.isInteger(bin.count) || bin.count < 1 || bin.count > assignmentCount ||
        bin.inTail !== (Math.abs(bin.sum) >= Math.abs(observedSum))) ||
      histogram.reduce((acc, bin) => acc + bin.count, 0) !== assignmentCount ||
      histogram.reduce((acc, bin) => acc + (bin.inTail ? bin.count : 0), 0) !== tailAssignments) throw new Error('Invalid inference ledger.');
  const rows = histogram.map(bin => [bin.sum, bin.count, bin.inTail, observedSum, pairCount, tailAssignments, assignmentCount, expected].join(','));
  console.log(['null_paired_sum,assignment_count,inclusive_tail,observed_sum,pair_count,p_numerator,p_denominator,ledger_sha256', ...rows].join('\n'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
