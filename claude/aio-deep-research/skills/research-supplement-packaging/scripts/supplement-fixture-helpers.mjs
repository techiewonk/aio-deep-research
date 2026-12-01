import { createHash } from 'node:crypto';

// Local bounded fixtures, never a production document, archive, workbook, or Markdown parser.
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = record => JSON.stringify(record, null, 2) + '\n';

function pinned(record) {
  if (typeof record?.text !== 'string' || Buffer.byteLength(record.text) > 65536 || sha(record.text) !== record.sha256) {
    throw new Error('Mismatched or oversized pinned record');
  }
  const data = JSON.parse(record.text);
  if (!data || typeof data !== 'object' || Array.isArray(data) || encode(data) !== record.text) throw new Error('Expected a canonical record');
  return data;
}

function index(rows) {
  const byId = new Map();
  for (const row of rows) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(row.id) || byId.has(row.id)) throw new Error('Invalid or duplicate fixture ID');
    byId.set(row.id, row);
  }
  return byId;
}

const issue = (code, ...locations) => ({ code, locations });
const relativeFile = name => typeof name === 'string' && name.length <= 100 &&
  /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.[a-z0-9]+$/.test(name);

export function reconcileReplication({ report, manifest, plan, deviations, rerun, files }) {
  const { cited } = pinned(report);
  const { inputs, results, entry } = pinned(manifest);
  const { criteria } = pinned(plan);
  const log = pinned(deviations);
  const run = pinned(rerun);
  const findings = [];
  const crosswalk = index(results);
  const citations = index(cited);
  const observed = index(run.receipts);
  const currentRun = run.manifestSha256 === manifest.sha256 && run.entry === entry && run.clean === true;
  if (!currentRun) findings.push(issue('rerun-not-current', 'package#/entry', 'rerun#/manifestSha256'));
  for (const [i, path] of inputs.entries()) {
    if (!relativeFile(path)) findings.push(issue('nonrelocatable-input', `package#/inputs/${i}`));
    else if (!Object.hasOwn(files, path)) findings.push(issue('missing-input', `package#/inputs/${i}`, path));
  }
  // Report references and delivered results both have to resolve through the crosswalk.
  for (const id of citations.keys()) {
    if (!crosswalk.has(id)) findings.push(issue('missing-crosswalk', `report#${id}`, `package#/results/${id}`));
  }
  const paths = new Set(results.map(row => row.path));
  for (const path of Object.keys(files)) {
    if (path.startsWith('results/') && !paths.has(path)) findings.push(issue('unmapped-delivered-result', path, 'package#/results'));
  }
  for (const row of results) {
    const receipt = observed.get(row.id);
    const ref = citations.get(row.id);
    const locators = [...(ref ? [`report#${row.id}`] : []), `package#/results/${row.id}`, row.path];
    const delivered = relativeFile(row.path) && Object.hasOwn(files, row.path) ? sha(files[row.path]) : null;
    if (!delivered || delivered !== row.sha256 || (ref && ref.sha256 !== delivered)) {
      findings.push(issue('report-package-mismatch', ...locators));
    }
    if (!receipt) findings.push(issue('missing-output-receipt', ...locators, `rerun#/receipts/${row.id}`));
    else if (!currentRun || receipt.result !== 'passed' || receipt.outputSha256 !== delivered || !delivered) {
      findings.push(issue('output-not-reproduced', ...locators, `rerun#/receipts/${row.id}`));
    }
  }
  for (const id of observed.keys()) {
    if (!crosswalk.has(id)) findings.push(issue('unexpected-output-receipt', `rerun#/receipts/${id}`, 'package#/results'));
  }
  const changes = index(log.entries);
  if (log.planSha256 !== plan.sha256) findings.push(issue('stale-deviation-log', 'plan#/criteria', 'deviations#/planSha256'));
  for (const [id, criterion] of index(criteria)) {
    const delivered = crosswalk.get(criterion.resultId);
    const change = changes.get(id);
    if (!delivered || !criterion.expectedSha256) {
      findings.push(issue('unresolved-plan-link', `plan#/criteria/${id}`, `package#/results/${criterion.resultId}`));
    } else if (delivered.sha256 !== criterion.expectedSha256 &&
      !(log.planSha256 === plan.sha256 && change?.outputSha256 === delivered.sha256 && typeof change.reason === 'string' && change.reason.trim())) {
      findings.push(issue('missing-deviation', `report#${criterion.resultId}`, `package#/results/${criterion.resultId}`,
        `plan#/criteria/${id}`, `deviations#/entries/${id}`));
    }
  }
  return { status: findings.length ? 'blocked' : 'recorded-evidence-current', findings,
    reportSha256: report.sha256, manifestSha256: manifest.sha256, planSha256: plan.sha256, rerunSha256: rerun.sha256 };
}

const boundedAscii = text => {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 65536 || /[^\x20-\x7e\n]/.test(text)) throw new Error('Outside the bounded ASCII fixture format');
  return text;
};

// Generate a real, uncompressed PDF with a sparse feature set. The parser below
// only accepts this writer's layout and never extracts embedded-file streams.
export function makeFixturePdf(pages, { title = 'Tray audit', author = '', x = 40, attachment = false } = {}) {
  const literal = text => {
    if (!/^[ -~]*$/.test(text) || /[()\\]/.test(text)) throw new Error('Unsupported fixture PDF literal');
    return `(${text})`;
  };
  if (!pages.length || pages.length > 8 || !Number.isInteger(x) || x < 0 || x > 300) throw new Error('Unsupported fixture page geometry');
  const kids = pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ');
  const embedded = 5 + 2 * pages.length;
  const names = attachment ? ` /Names << /EmbeddedFiles << /Names [(note.txt) << /Type /Filespec /F (note.txt) /EF << /F ${embedded} 0 R >> >>] >> >>` : '';
  const objects = [`<< /Type /Catalog /Pages 2 0 R${names} >>`, `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Title ${literal(title)} /Author ${literal(author)} >>`];
  pages.forEach((page, i) => {
    if (page.length > 12) throw new Error('Too many fixture lines');
    const stream = page.map((text, j) => `BT /F1 12 Tf ${x} ${168 - 12 * j} Td ${literal(text)} Tj ET\n`).join('');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  if (attachment) objects.push('<< /Type /EmbeddedFile /Length 5 >>\nstream\nnote\nendstream');
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  const start = pdf.length;
  return `${pdf}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${start}\n%%EOF\n`;
}

export function inspectFixturePdf(pdf) {
  // Hash the whole file, but only read object slices needed for these checks.
  if (typeof pdf !== 'string' || Buffer.byteLength(pdf) > 65536 || !pdf.startsWith('%PDF-1.4\n')) throw new Error('Not a bounded fixture PDF');
  const start = Number(/\nstartxref\n(\d+)\n%%EOF\n$/.exec(pdf)?.[1]);
  const xref = pdf.slice(start).split('\n');
  const n = Number(/^0 (\d+)$/.exec(xref[1])?.[1]);
  if (xref[0] !== 'xref' || !(n >= 7 && n <= 22) || xref[2] !== '0000000000 65535 f ' ||
      xref[n + 2] !== 'trailer' || xref[n + 3] !== `<< /Size ${n} /Root 1 0 R /Info 4 0 R >>`) throw new Error('Unsupported fixture xref');
  const offsets = xref.slice(3, n + 2).map(row => Number(/^(\d{10}) 00000 n $/.exec(row)?.[1]));
  if (offsets.some((offset, i) => !Number.isInteger(offset) || offset < 9 || offset >= (offsets[i + 1] ?? start))) throw new Error('Invalid fixture offsets');
  const object = id => {
    const text = boundedAscii(pdf.slice(offsets[id - 1], offsets[id] ?? start));
    const prefix = `${id} 0 obj\n`;
    if (!text.startsWith(prefix) || !text.endsWith('\nendobj\n')) throw new Error('Invalid fixture object');
    return text.slice(prefix.length, -8);
  };
  const catalog = /^<< \/Type \/Catalog \/Pages 2 0 R( \/Names << \/EmbeddedFiles << \/Names \[\(note\.txt\) << \/Type \/Filespec \/F \(note\.txt\) \/EF << \/F (\d+) 0 R >> >>\] >> >>)? >>$/.exec(object(1));
  const tree = /^<< \/Type \/Pages \/Kids \[((?:\d+ 0 R ?)+)\] \/Count (\d+) >>$/.exec(object(2));
  const meta = /^<< \/Title \(([^()]*)\) \/Author \(([^()]*)\) >>$/.exec(object(4));
  if (!catalog || !tree || !meta || object(3) !== '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>') throw new Error('Unsupported fixture PDF dictionaries');
  const ids = [...tree[1].matchAll(/(\d+) 0 R/g)].map(match => Number(match[1]));
  if (ids.length !== Number(tree[2]) || ids.some((id, i) => id !== 5 + i * 2) ||
      n !== 5 + ids.length * 2 + Number(Boolean(catalog[2])) || (catalog[2] && Number(catalog[2]) !== n - 1)) throw new Error('Unsupported fixture page tree');
  const draw = ids.map(id => {
    if (object(id) !== `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`) throw new Error('Unsupported fixture page');
    const stream = /^<< \/Length (\d+) >>\nstream\n([\s\S]*)endstream$/.exec(object(id + 1));
    if (!stream || stream[2].length !== Number(stream[1]) || (stream[2] && !stream[2].endsWith('\n'))) throw new Error('Invalid fixture content stream');
    return stream[2].split('\n').slice(0, -1).map(line => {
      const match = /^BT \/F1 12 Tf (\d+) (\d+) Td \(([^()]*)\) Tj ET$/.exec(line);
      if (!match) throw new Error('Unsupported fixture text operator');
      return { x: Number(match[1]), y: Number(match[2]), text: match[3] };
    });
  });
  return { candidateSha256: sha(pdf), title: meta[1], author: meta[2], attachmentPresent: Boolean(catalog[2]),
    attachmentsOpened: false, fonts: [{ name: 'Helvetica', embedded: false }], draw };
}

const bookStart = '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
const bookEnd = '</Workbook>\n';
const styles = '<Styles><Style ss:ID="whole"><NumberFormat ss:Format="0"/></Style></Styles>\n';
const sheetPattern = /<Worksheet ss:Name="([A-Za-z][A-Za-z0-9]{0,15})"><Table>\n((?:<Row>.*<\/Row>\n)+)<\/Table><\/Worksheet>\n/y;
const cellPattern = /<Cell(?: ss:StyleID="(whole)")?(?: ss:Formula="(=[A-Za-z0-9!#+():,]+)")?>(?:<Data ss:Type="Number">(-?(?:0|[1-9][0-9]*))<\/Data>)?<\/Cell>/y;

// Only the canonical fixture subset is accepted. No general-purpose XML parsing.
export function openToyWorkbook(xml) {
  if (typeof xml !== 'string' || xml.length > 8192 || !xml.startsWith(bookStart) || !xml.endsWith(bookEnd)) {
    throw new Error('unsupported workbook envelope');
  }
  let body = xml.slice(bookStart.length, -bookEnd.length);
  const hasStyles = body.startsWith(styles);
  if (hasStyles) body = body.slice(styles.length);
  const sheets = new Map();
  let offset = 0;
  while (offset < body.length) {
    sheetPattern.lastIndex = offset;
    const match = sheetPattern.exec(body);
    if (!match || sheets.has(match[1]) || sheets.size >= 4) throw new Error('unsupported worksheet');
    offset = sheetPattern.lastIndex;
    const rows = match[2].slice(0, -1).split('\n').map(row => {
      const contents = row.slice(5, -6);
      const cells = [];
      let pos = 0;
      while (pos < contents.length) {
        cellPattern.lastIndex = pos;
        const cell = cellPattern.exec(contents);
        if (!cell || cells.length >= 8 || (cell[1] && !hasStyles)) throw new Error('unsupported cell');
        pos = cellPattern.lastIndex;
        const number = cell[3] === undefined ? null : Number(cell[3]);
        if (number !== null && (!Number.isSafeInteger(number) || Object.is(number, -0))) throw new Error('unsupported number');
        cells.push({ style: cell[1] ?? null, formula: cell[2] ?? null, number });
      }
      if (!cells.length) throw new Error('empty row');
      return cells;
    });
    if (rows.length > 8) throw new Error('too many rows');
    sheets.set(match[1], rows);
  }
  if (!sheets.size) throw new Error('no worksheets');
  return { hasStyles, sheets };
}

export function auditToyWorkbook(xml) {
  const { sheets } = openToyWorkbook(xml);
  const results = [];
  for (const [sheet, rows] of sheets) {
    rows.forEach((row, r) => row.forEach(({ formula, number: cached }, c) => {
      if (formula === null) return;
      const cell = `${sheet}!R${r + 1}C${c + 1}`;
      const link = /^=([A-Za-z][A-Za-z0-9]{0,15})!R([1-9][0-9]?)C([1-9][0-9]?)\+([0-9])$/.exec(formula);
      const report = (status, detail = {}) => results.push({ cell, status, cached, ...detail });
      if (formula === '=#REF!') return report('broken-reference');
      if (!link || link[1] === sheet) return report('unsupported');
      const [, source, rr, cc, addend] = link;
      const dependency = `${source}!R${rr}C${cc}`;
      const input = sheets.get(source)?.[Number(rr) - 1]?.[Number(cc) - 1];
      if (!input) return report('broken-reference', { dependency });
      if (input.formula !== null) return report('unsupported', { dependency });
      if (input.number === null) return report('missing-input', { dependency });
      const expected = input.number + Number(addend);
      if (!Number.isSafeInteger(expected)) return report('unsupported', { dependency });
      return report(cached === null ? 'absent-cache' : cached === expected ? 'verified' : 'stale-cache', { dependency, expected });
    }));
  }
  return results;
}
