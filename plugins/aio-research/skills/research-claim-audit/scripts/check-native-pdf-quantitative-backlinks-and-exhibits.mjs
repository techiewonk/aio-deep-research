import { createHash } from 'node:crypto';
import { sweepPages } from './check-manuscript-claim-coverage-and-withdrawal.mjs';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function summarize(pairs) {
  const differences = pairs.map(({ candidate, baseline }) => candidate - baseline);
  const totalDifference = differences.reduce((sum, difference) => sum + difference, 0);
  const pairCount = differences.length;
  const meanDifference = totalDifference / pairCount;
  const minDifference = Math.min(...differences);
  const maxDifference = Math.max(...differences);
  return { differences, totalDifference, pairCount, meanDifference, minDifference, maxDifference };
}

function earlierSummary(pairs) {
  const differences = pairs.map(row => row.candidate - row.baseline);
  let totalDifference = 0;
  for (const difference of differences) totalDifference += difference;
  return { differences, totalDifference, pairCount: pairs.length, meanDifference: totalDifference / pairs.length,
    minDifference: Math.min(...differences), maxDifference: Math.max(...differences) };
}

// Fixed monochrome, zero-baseline marks; v2 changes mark width, not data.
function earlierPlot(differences) {
  return differences.map((n, i) => `${190 + Math.min(n, 0) * 25} ${584 - i * 20} ${Math.abs(n) * 25} 8 re f`).join('\n');
}
function currentPlot(differences) {
  return differences.map((n, i) => `${190 + Math.min(n, 0) * 25} ${584 - i * 20} ${Math.abs(n) * 25} 6 re f`).join('\n');
}

export function fixtureRecords(pairs) {
  const inputBytes = JSON.stringify({ pairs });
  const inputRevision = sha(inputBytes);
  const source = summarize.toString();
  const result = { id: 'R1', inputRevision, codeRevision: sha(source), ...summarize(pairs) };
  const rerun = { id: 'R1', inputRevision, codeRevision: sha(earlierSummary.toString()), ...earlierSummary(pairs) };
  return {
    inputBytes, source, result, rerun,
    plot: { id: 'P1', generatorRevision: sha(earlierPlot.toString()), marks: earlierPlot(result.differences) },
    currentGeneratorRevision: sha(currentPlot.toString()),
  };
}

// Tiny first-party PDF fixture, no scripts, actions, external resources or external links.
export function makePdf({ result, plot }) {
  const text = (x, y, value, size = 12) => `BT /F1 ${size} Tf ${x} ${y} Td (${value}) Tj ET`;
  const streams = [
    [text(72, 740, 'Synthetic manuscript'), text(72, 700, 'C1 rounded mean: 1.3 fixture units'),
      text(72, 655, 'Metric'), text(295, 655, 'Exact value'),
      text(72, 630, 'T1 mean difference'), text(295, 630, '1.25'),
      text(72, 580, 'Formula F1: spread = maxDifference - minDifference')].join('\n'),
    [text(72, 740, `Result ${result.id}`), text(72, 725, `Ledger SHA-256: ${sha(JSON.stringify(result))}`, 9),
      text(72, 705, 'U1 primary result: 73%'),
      text(72, 650, `[Plot:${plot.id}] Paired differences in fixture units`),
      text(72, 625, `Plot generator: ${plot.generatorRevision}`, 9),
      'q 0 G 0 g 190 522 m 190 598 l S', plot.marks, 'Q',
      ...result.differences.map((n, i) => text(72, 584 - i * 20, `Pair ${i + 1}: ${n}`, 10)),
      text(187, 505, '0', 10)].join('\n'),
  ];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Names << /Dests << /Names [(result-R1) [4 0 R /Fit]] >> >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 5 0 R /Annots [8 0 R 9 0 R 10 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>',
    ...streams.map(s => `<< /Length ${Buffer.byteLength(`${s}\n`, 'ascii')} >>\nstream\n${s}\nendstream`),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Annot /Subtype /Link /NM (C1) /Rect [72 697 280 714] /Border [0 0 0] /Dest (result-R1) >>',
    '<< /Type /Annot /Subtype /Link /NM (T1) /Rect [295 627 330 644] /Border [0 0 0] /Dest (result-R1) >>',
    '<< /Type /Annot /Subtype /Link /NM (F1) /Rect [72 577 360 594] /Border [0 0 0] /Dest (result-absent) >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const start = pdf.length;
  return Buffer.from(`${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`, 'ascii');
}

// This is intentionally not a general PDF parser. Inspect only our flat named
// destination and annotation objects in the very bytes sent to the extractor.
function fixtureLinks(bytes) {
  const objects = new Map([...bytes.toString('ascii').matchAll(/^(\d+) 0 obj\n([\s\S]*?)\nendobj$/gm)]
    .map(([, id, body]) => [id, body]));
  const kids = objects.get('2').match(/\/Kids \[([^\]]+)\]/)[1];
  const pages = [...kids.matchAll(/(\d+) 0 R/g)].map(([, id]) => id);
  const destinations = new Map([...objects.get('1').matchAll(/\(([\w-]+)\) \[(\d+) 0 R \/Fit\]/g)]
    .map(([, name, target]) => [name, pages.includes(target) ? pages.indexOf(target) + 1 : null]));
  return pages.flatMap((id, i) => [...(objects.get(id).match(/\/Annots \[([^\]]+)\]/)?.[1] ?? '').matchAll(/(\d+) 0 R/g)]
    .map(([, ref]) => {
      const [, occurrenceId, destination] = objects.get(ref).match(/\/Subtype \/Link \/NM \(([A-Z]\d+)\).* \/Dest \(([\w-]+)\)/);
      return { occurrenceId, page: i + 1, object: Number(ref), destination, targetPage: destinations.get(destination) ?? null };
    }));
}

export function auditFixture(pdf, pages, { inputBytes, source, result, rerun, currentGeneratorRevision }) {
  const lines = source.split('\n');
  const sourceLine = fragment => {
    const index = lines.findIndex(line => line.includes(fragment));
    if (index === -1) throw new Error(`Pinned fixture source lacks ${fragment}`);
    return { line: index + 1, text: lines[index].trim() };
  };
  const difference = sourceLine('candidate - baseline');
  const sum = sourceLine('differences.reduce(');
  const count = sourceLine('pairCount = differences.length');
  const mean = sourceLine('totalDifference / pairCount');
  const min = sourceLine('minDifference = Math.min');
  const max = sourceLine('maxDifference = Math.max');
  const links = fixtureLinks(pdf);
  const resultSha256 = sha(JSON.stringify(result));
  const resultExcerpt = pages.find(row => /^Result R1$/m.test(row.text) && row.text.split('\n').includes(`Ledger SHA-256: ${resultSha256}`));
  const rows = [];
  const findings = [];
  const plots = [];
  for (const { page, text } of pages) {
    const plotRevision = /^Plot generator: ([a-f0-9]{64})$/m.exec(text)?.[1];
    for (const [, id] of text.matchAll(/\[Plot:([A-Za-z0-9-]+)\]/g)) plots.push({ id, generatorRevision: plotRevision });
    for (const match of text.matchAll(/^(C1 rounded mean:|T1 mean difference|Formula F1:|U1 primary result:) +(.+)$/gm)) {
      const [, label, value] = match;
      const id = /[A-Z]\d/.exec(label)[0];
      const locator = { page, offset: match.index, excerpt: match[0] };
      const link = links.find(row => row.occurrenceId === id && row.page === page);
      if (link && link.targetPage === null) findings.push({ code: 'broken-pdf-backlink', id, locator, link });
      if (id === 'U1') {
        findings.push({ code: 'unmapped-primary-output', id, locator });
      } else if (id === 'F1') {
        const expression = value.split(' = ')[1];
        if (!expression || !source.includes(expression)) findings.push({ code: 'formula-absent-from-pinned-code', id, locator, expression });
        rows.push({ id, locator, value, link, resultId: result.id, resultSha256,
          inputRevision: sha(inputBytes), inputPointer: '/pairs', codeRevision: sha(source), sourceLines: [difference, min, max],
          operandPointers: ['/maxDifference', '/minDifference'], lineage: 'operands-only' });
      } else {
        const display = value.split(' ')[0];
        const expected = id === 'C1' ? result.meanDifference.toFixed(1) : String(result.meanDifference);
        if (display !== expected) findings.push({ code: 'display-value-mismatch', id, locator, expected });
        if (link?.targetPage == null || link.targetPage !== resultExcerpt?.page) findings.push({ code: 'result-destination-not-located', id, locator });
        rows.push({ id, locator, value: display, link, resultId: result.id, resultSha256,
          inputRevision: sha(inputBytes), inputPointer: '/pairs', codeRevision: sha(source), sourceLines: [difference, sum, count, mean],
          resultPointer: '/meanDifference', lineage: id === 'C1' ? 'rounded-1dp' : 'exact' });
      }
    }
  }
  if (rerun.codeRevision !== result.codeRevision) findings.push({ code: 'stale-rerun', id: result.id,
    inputRevision: rerun.inputRevision, recorded: rerun.codeRevision, expected: result.codeRevision });
  const sweep = sweepPages({ pages, declarations: [], plots, currentGeneratorRevision });
  return { pdfSha256: sha(pdf), rows, findings, sweep: sweep.findings };
}
