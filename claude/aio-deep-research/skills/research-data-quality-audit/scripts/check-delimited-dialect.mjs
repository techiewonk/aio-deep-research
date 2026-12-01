import { createHash } from 'node:crypto';
import { constants, fstatSync, lstatSync, openSync, readSync, closeSync } from 'node:fs';

const MAX_BYTES = 512 * 1024;
const MAX_PLAN = 8 * 1024;
const MAX_ROWS = 1000;
const MAX_COLS = 64;
const DELIMITERS = [['semicolon', ';'], ['comma', ','], ['tab', '\t'], ['pipe', '|']];

class Stop extends Error {}
const stop = code => { throw new Stop(code); };

function readPinned(path, pin, limit, role) {
  let fd;
  try {
    if (!lstatSync(path).isFile()) stop(`${role}-not-regular-file`);
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const stat = fstatSync(fd);
    if (!stat.isFile()) stop(`${role}-not-regular-file`);
    if (stat.size > limit) stop(`${role}-byte-limit`);
    const bytes = Buffer.alloc(limit + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size > limit) stop(`${role}-byte-limit`);
    const exact = bytes.subarray(0, size);
    if (createHash('sha256').update(exact).digest('hex') !== pin) stop(`${role}-pin-mismatch`);
    return exact;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function decode(bytes, code) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { stop(code); }
}

// Scan JSON structure before JSON.parse can overwrite duplicate decoded keys.
function parsePlan(text) {
  const token = /[ \r\n\t]*("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|[{}\[\]:,]|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/y;
  let end = 0;
  function next() {
    token.lastIndex = end;
    const match = token.exec(text);
    if (!match) stop('invalid-plan-json');
    end = token.lastIndex;
    return match[1];
  }
  function value(t, depth) {
    if (depth > 8) stop('plan-depth-limit');
    if (t === '{') {
      const seen = new Set();
      let key = next();
      if (key === '}') return;
      for (;;) {
        if (key[0] !== '"') stop('invalid-plan-json');
        const decoded = JSON.parse(key);
        if (seen.has(decoded)) stop('duplicate-plan-key');
        seen.add(decoded);
        if (next() !== ':') stop('invalid-plan-json');
        value(next(), depth + 1);
        const separator = next();
        if (separator === '}') return;
        if (separator !== ',') stop('invalid-plan-json');
        key = next();
      }
    }
    if (t === '[') {
      let item = next();
      if (item === ']') return;
      for (;;) {
        value(item, depth + 1);
        const separator = next();
        if (separator === ']') return;
        if (separator !== ',') stop('invalid-plan-json');
        item = next();
      }
    }
    if ('}],:'.includes(t)) stop('invalid-plan-json');
  }
  value(next(), 0);
  if (!/^[ \r\n\t]*$/.test(text.slice(end))) stop('invalid-plan-json');
  const plan = JSON.parse(text);
  const control = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u;
  const distinct = (items, max, valid) => Array.isArray(items) && items.length <= max &&
    items.every(valid) && new Set(items).size === items.length;
  if (!plan || Object.keys(plan).length !== 3 || plan.schemaVersion !== 1 ||
      !distinct(plan.idColumns, MAX_COLS, n => Number.isInteger(n) && n >= 1 && n <= MAX_COLS) ||
      !distinct(plan.suspectSentinels, 32, s => typeof s === 'string' && s.length <= 128 && s.trim() !== '' && !control.test(s))) {
    stop('invalid-plan');
  }
  return plan;
}

function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [], chars = [], state = 'start';
  let quotedFields = 0, quotedLineBreaks = 0;
  const quotedSeparatorCounts = { semicolon: 0, comma: 0, tab: 0, pipe: 0 };
  const endField = () => {
    if (row.length >= MAX_COLS) stop('column-limit');
    row.push(chars.join(''));
    chars = [];
    state = 'start';
  };
  const endRow = () => {
    if (rows.length > MAX_ROWS) stop('row-limit');
    endField();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (state === 'quoted') {
      if (c === '"') {
        if (text[i + 1] === '"') { chars.push(c); i++; }
        else state = 'closed';
      } else {
        if (c === ';') quotedSeparatorCounts.semicolon++;
        else if (c === ',') quotedSeparatorCounts.comma++;
        else if (c === '\t') quotedSeparatorCounts.tab++;
        else if (c === '|') quotedSeparatorCounts.pipe++;
        if (c === '\r' || (c === '\n' && text[i - 1] !== '\r')) quotedLineBreaks++;
        chars.push(c);
      }
    } else if (c === delimiter) endField();
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else if (c === '"' && state === 'start') {
      quotedFields++;
      state = 'quoted';
    } else {
      if (state === 'closed' || c === '"') stop('invalid-quoting');
      state = 'unquoted';
      chars.push(c);
    }
  }
  if (state === 'quoted') stop('invalid-quoting');
  if (row.length || state !== 'start') endRow();
  const width = rows[0]?.length ?? 0;
  if (rows.length < 2 || width < 2) stop('insufficient-table-evidence');
  if (rows.some(r => r.length !== width)) stop('inconsistent-width');
  return { rows, rowsCount: rows.length - 1, width, quotedFields, quotedSeparatorCounts, quotedLineBreaks };
}

function lexicalShape(text) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return 'yearFirstDate';
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) return 'yearLastDate';
  if (/^[+-]?\d+$/.test(text)) return 'integerLike';
  if (/^[+-]?\d{1,3}(?:[.,]\d{3}){2,}$/.test(text) ||
      /^[+-]?\d{1,3}(?:,\d{3})+\.\d+$/.test(text) ||
      /^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(text)) return 'groupedLike';
  if (/^[+-]?\d+[.,]\d+$/.test(text)) {
    if (/^[+-]?\d{1,3}[.,]\d{3}$/.test(text)) return 'decimalOrGrouping';
    return text.includes('.') ? 'decimalDot' : 'decimalComma';
  }
  return 'otherText';
}

function profile({ rows, width }, plan) {
  const sentinels = new Set(plan.suspectSentinels);
  const missingIdColumn = plan.idColumns.some(n => n > width);
  const fields = [];
  for (let i = 0; i < width; i++) {
    const counts = { blank: 0, unresolvedSentinel: 0, padded: 0, integerLike: 0, decimalDot: 0, decimalComma: 0,
      decimalOrGrouping: 0, groupedLike: 0, yearFirstDate: 0, yearLastDate: 0, otherText: 0 };
    for (let j = 1; j < rows.length; j++) {
      const cell = rows[j][i];
      if (sentinels.has(cell)) counts.unresolvedSentinel++;
      else if (cell.trim() === '') counts.blank++;
      else {
        if (/^0\d+$/.test(cell)) counts.padded++;
        counts[lexicalShape(cell)]++;
      }
    }
    const retainAsText = counts.padded > 0 || plan.idColumns.includes(i + 1);
    const seen = new Set();
    let duplicateOccurrences = 0;
    if (retainAsText) {
      for (let j = 1; j < rows.length; j++) {
        const cell = rows[j][i];
        if (cell.trim() === '' || sentinels.has(cell)) continue;
        if (seen.has(cell)) duplicateOccurrences++;
        else seen.add(cell);
      }
    }
    const issues = [];
    if (counts.unresolvedSentinel) issues.push('unresolved-sentinel');
    if (duplicateOccurrences) issues.push('duplicate-id-text');
    if (!retainAsText) {
      const numeric = counts.integerLike + counts.decimalDot + counts.decimalComma + counts.groupedLike + counts.decimalOrGrouping;
      const dates = counts.yearFirstDate + counts.yearLastDate;
      if (counts.decimalOrGrouping || counts.groupedLike || (counts.decimalComma && counts.decimalDot)) issues.push('ambiguous-numeric-format');
      if (counts.yearFirstDate && counts.yearLastDate) issues.push('mixed-date-formats');
      if ((numeric && (dates || counts.otherText)) || (dates && counts.otherText)) issues.push('mixed-type-shapes');
    }
    fields.push({ column: i + 1, retainAsText, counts, duplicateOccurrences, issues });
  }
  return { fields, issues: missingIdColumn ? ['id-column-out-of-range'] : [] };
}

function check(dataPath, dataPin, planPath, planPin) {
  if (!dataPath || !planPath || ![dataPin, planPin].every(pin => /^[a-f0-9]{64}$/.test(pin ?? ''))) stop('invalid-arguments');
  const plan = parsePlan(decode(readPinned(planPath, planPin, MAX_PLAN, 'plan'), 'invalid-plan-encoding'));
  const text = decode(readPinned(dataPath, dataPin, MAX_BYTES, 'data'), 'unsupported-binary-or-encoding');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(text) || /^(?:%PDF-|GIF8[79]a)/.test(text)) {
    stop('unsupported-binary-or-encoding');
  }
  const candidates = DELIMITERS.map(([delimiter, char]) => {
    let parsed;
    try { parsed = parseDelimited(text, char); }
    catch (error) {
      if (!(error instanceof Stop)) throw error;
      return { delimiter, plausible: false, reason: error.message };
    }
    const { rowsCount, width, quotedFields, quotedSeparatorCounts, quotedLineBreaks } = parsed;
    return { delimiter, plausible: true, dataRows: rowsCount, width, quotedFields, quotedSeparatorCounts, quotedLineBreaks,
      ...profile(parsed, plan) };
  });
  const plausible = candidates.filter(c => c.plausible);
  const issues = [];
  if (!plausible.length) issues.push('no-plausible-dialect');
  if (plausible.length > 1) issues.push('dialect-conflict');
  if (candidates.some(c => ['row-limit', 'column-limit'].includes(c.reason))) issues.push('candidate-limit');
  if (plausible.some(c => c.issues.length || c.fields.some(f => f.issues.length))) issues.push('column-review-required');
  const status = !plausible.length ? 'rejected' : issues.length ? 'review-required' : 'profile-only';
  return { status, candidateDialect: plausible.length === 1 ? plausible[0].delimiter : null, issues, candidates };
}

try {
  const [flag, ...args] = process.argv.slice(2);
  if (flag !== '--profile' || args.length !== 4) stop('opt-in-required');
  const result = check(...args);
  console.log(JSON.stringify({ schemaVersion: 1, ...result }));
  if (result.status !== 'profile-only') process.exitCode = result.status === 'review-required' ? 1 : 2;
} catch (error) {
  console.log(JSON.stringify({ schemaVersion: 1, status: 'rejected', issues: [error instanceof Stop ? error.message : 'could-not-profile'] }));
  process.exitCode = 2;
}
