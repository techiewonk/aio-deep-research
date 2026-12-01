import { createHash } from 'node:crypto';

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

// Serialize only data returned by openToyWorkbook; do not normalize formula/cache values.
function saveToyWorkbook({ hasStyles, sheets }) {
  let xml = bookStart + (hasStyles ? styles : '');
  for (const [name, rows] of sheets) {
    xml += `<Worksheet ss:Name="${name}"><Table>\n`;
    for (const row of rows) {
      xml += '<Row>';
      for (const { style, formula, number } of row) {
        xml += `<Cell${style ? ` ss:StyleID="${style}"` : ''}${formula ? ` ss:Formula="${formula}"` : ''}>`;
        if (number !== null) xml += `<Data ss:Type="Number">${number}</Data>`;
        xml += '</Cell>';
      }
      xml += '</Row>\n';
    }
    xml += '</Table></Worksheet>\n';
  }
  return xml + bookEnd;
}

export function copyToyWorkbook(xml) {
  return saveToyWorkbook(openToyWorkbook(xml));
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

const token = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
const isToken = value => typeof value === 'string' && token.test(value);

function decodeTinyPgm(bytes) {
  // Latin-1 is used only to inspect the canonical ASCII header, without masking high bits.
  const header = /^P5\n([1-8]) ([1-8])\n255\n/.exec(bytes.subarray(0, 11).toString('latin1'));
  return Boolean(header && bytes.length === header[0].length + Number(header[1]) * Number(header[2]));
}

export function preflightToyImages(rows) {
  if (!Array.isArray(rows) || rows.length > 64) throw new Error('unsupported image manifest');
  const ids = new Set();
  const byDigest = new Map();
  const train = new Set();
  const test = new Map();
  const blockers = [];
  const counts = { checked: 0, decoded: 0 };
  for (const row of rows) {
    const { id, split, classId, bytes } = row ?? {};
    if (!isToken(id) || ids.has(id) || !['train', 'test'].includes(split) ||
        !Number.isSafeInteger(classId) || classId < 0 || !Buffer.isBuffer(bytes) || bytes.length > 128) {
      throw new Error('invalid image manifest entry');
    }
    ids.add(id);
    counts.checked++;
    // Label coverage is about declared manifest IDs, not about decoded pixels.
    if (split === 'train') train.add(classId);
    else test.set(classId, [...(test.get(classId) ?? []), id]);
    if (!decodeTinyPgm(bytes)) {
      blockers.push({ code: 'corrupt-image', id });
      continue;
    }
    counts.decoded++;
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const hits = byDigest.get(sha256) ?? { train: [], test: [] };
    hits[split].push(id);
    byDigest.set(sha256, hits);
  }
  for (const [sha256, hits] of byDigest) {
    if (hits.train.length && hits.test.length) blockers.push({ code: 'cross-split-digest', sha256, ...hits });
  }
  const coverage = train.size === 0 || test.size === 0 ? 'unknown' : 'checked';
  if (coverage === 'checked') {
    for (const [classId, hits] of test) {
      if (!train.has(classId)) blockers.push({ code: 'test-only-class', classId, ids: hits });
    }
  }
  return { status: blockers.length ? 'failed' : coverage === 'unknown' ? 'unknown' : 'verified', coverage, counts, blockers };
}

function parseArchiveLine(line) {
  try {
    // Reject noncanonical JSON (including duplicate keys) rather than normalizing silently.
    const row = JSON.parse(line);
    if (!row || JSON.stringify(row) !== line || !isToken(row.id) || !isToken(row.title) ||
        Object.keys(row).length !== 3 || !row.metadata || Object.getPrototypeOf(row.metadata) !== Object.prototype ||
        Object.entries(row.metadata).length > 16 || Object.entries(row.metadata).some(([key, value]) => !isToken(key) || !isToken(value))) {
      return null;
    }
    return row;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

export function convertToyArchive(text) {
  if (typeof text !== 'string' || text.length > 16384) throw new Error('unsupported archive export');
  const content = text.endsWith('\n') ? text.slice(0, -1) : text;
  const lines = content === '' && text === '' ? [] : content.split('\n');
  if (lines.length > 64) throw new Error('too many archival records');
  const malformedLines = [];
  const byId = new Map();
  const records = [];
  lines.forEach((line, index) => {
    const row = parseArchiveLine(line);
    const ordinal = index + 1;
    if (!row) {
      malformedLines.push(ordinal);
      return;
    }
    const hits = byId.get(row.id) ?? [];
    hits.push(ordinal);
    byId.set(row.id, hits);
    records.push(row);
  });
  const duplicates = [...byId].filter(([, ordinals]) => ordinals.length > 1).map(([id, ordinals]) => ({ id, ordinals }));
  const valid = records.filter(row => byId.get(row.id).length === 1);
  const exported = JSON.stringify(valid.map(({ id, title }) => ({ id, title })));
  const reopened = JSON.parse(exported);
  const acceptedIds = valid.map(row => row.id);
  const outputIds = reopened.map(row => row.id);
  const reconciled = acceptedIds.length === outputIds.length && acceptedIds.every((id, index) => id === outputIds[index]);
  const lost = valid.flatMap((row, index) => Object.keys(row.metadata)
    .filter(field => !Object.hasOwn(reopened[index].metadata ?? {}, field)).sort()
    .map(field => ({ id: row.id, field: `metadata.${field}` })));
  return { status: malformedLines.length || duplicates.length || !reconciled ? 'failed' : 'verified', exported, acceptedIds, outputIds, reconciled, malformedLines, duplicates, lost };
}
