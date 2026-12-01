import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';

try {
  const [path, expected, ...extra] = process.argv.slice(2);
  if (!path || !/^[a-f0-9]{64}$/.test(expected ?? '') || extra.length) throw new Error('Usage: randomization-plot.mjs VERIFIED-LEDGER EXPECTED-SHA256');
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
  const min = histogram[0].sum;
  const max = histogram.at(-1).sum;
  const peak = Math.max(...histogram.map(bin => bin.count));
  const left = 78, baseline = 220, right = 612, height = 133;
  const step = (right - left) / (max - min + 1);
  const x = sum => left + (sum - min + 0.5) * step;
  const width = Math.min(24, step * 0.7);
  const fmt = n => n.toFixed(2);
  const grid = [...new Set([0, Math.floor(peak / 2), peak])].map(count => {
    const y = fmt(baseline - height * count / peak);
    return `<path class="grid" d="M${left} ${y}H${right}"/><text x="${left - 8}" y="${y}" dy=".35em" text-anchor="end">${count}</text>`;
  }).join('\n');
  const bars = histogram.map(({ sum, count, inTail }, index) => {
    const h = height * count / peak;
    const center = x(sum);
    const label = histogram.length <= 13 || index % 3 === 0;
    return `<rect class="${inTail ? 'tail' : 'bar'}" data-sum="${sum}" data-count="${count}" x="${fmt(center - width / 2)}" y="${fmt(baseline - h)}" width="${fmt(width)}" height="${fmt(h)}" rx="2"><title>Paired sum ${sum}: ${count} assignments${inTail ? ', in the inclusive tail' : ''}</title></rect>${label ? `<text x="${fmt(center)}" y="241" text-anchor="middle">${sum}</text>` : ''}`;
  }).join('\n');
  console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 306" width="640" height="306" role="img" aria-labelledby="title desc" data-ledger-sha256="${expected}">
<title id="title">Exact paired randomization distribution</title>
<desc id="desc">Synthetic sharp-null demonstration. Observed paired sum ${observedSum}; hatched bars mark the inclusive tails, encompassing ${tailAssignments} of ${assignmentCount} assignments. See inference-table.csv for every count.</desc>
<style>
:root{--surface:#fff;--ink:#191919;--grid:#d8d8d8;--accent:#257de0}
@media(prefers-color-scheme:dark){:root{--surface:#191919;--ink:#efefef;--grid:#515151;--accent:#338ced}}
text{font:13px system-ui,sans-serif;fill:var(--ink)}.heading{font-weight:650;font-size:21px}.grid{stroke:var(--grid);fill:none}.surface{fill:var(--surface)}.bar{fill:var(--accent)}.tail{fill:url(#tail);stroke:var(--accent)}.stripe{stroke:var(--accent);stroke-width:2}
</style>
<defs><pattern id="tail" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="stripe" d="M0 0V6"/></pattern></defs>
<rect class="surface" width="640" height="306"/>
<text class="heading" x="24" y="31">Exact paired randomization distribution</text>
<text x="24" y="54">Synthetic example · observed sum ${observedSum} · two-sided p = ${tailAssignments}/${assignmentCount}</text>
<text x="${left}" y="78">Assignment count</text>
${grid}
${bars}
<text x="345" y="264" text-anchor="middle">Null paired sum (fixture units)</text>
<rect class="tail" x="24" y="278" width="15" height="13" rx="2"/><text x="47" y="290">Inclusive tail · exact counts in inference-table.csv</text>
</svg>`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
