import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const byteLimit = 512 * 1024;
const rowLimit = 1000;
const fieldLimit = 64;
const fieldName = name => typeof name === "string" && name.length > 0 && name.length <= 128 &&
  name === name.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name);

function readBounded(file) {
  if (!lstatSync(file).isFile()) throw new Error("Select a regular dataset file, not a link or directory.");
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > byteLimit) throw new Error("Probe accepts regular files up to 512 KiB.");
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const read = readSync(fd, bytes, length, bytes.length - length, null);
      if (!read) break;
      length += read;
    }
    if (length !== stat.size) throw new Error("Dataset size changed during the probe.");
    return bytes.subarray(0, length);
  } finally {
    closeSync(fd);
  }
}

function csvRows(text) {
  const rows = [];
  let cells = [];
  let field = "";
  let state = "bare";
  function addField() {
    cells.push(field);
    if (cells.length > fieldLimit) throw new Error("CSV exceeds 64 fields.");
    field = "";
    state = "bare";
  }
  function addRow() {
    addField();
    rows.push(cells);
    if (rows.length > rowLimit + 1) throw new Error("CSV exceeds 1000 data rows.");
    cells = [];
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (state === "quoted") {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else state = "closed";
      } else field += char;
    } else if (char === ",") addField();
    else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      addRow();
    } else if (state === "closed") throw new Error(`Unexpected text after a quoted field in CSV row ${rows.length + 1}.`);
    else if (char === '"') {
      if (field) throw new Error(`Unexpected quote in CSV row ${rows.length + 1}.`);
      state = "quoted";
    } else field += char;
  }
  if (state === "quoted") throw new Error("Unclosed quoted CSV field.");
  if (cells.length || field || state === "closed") addRow();
  const [header, ...data] = rows;
  if (!header?.every(fieldName) || new Set(header).size !== header.length || !data.length) {
    throw new Error("CSV needs distinct nonblank header names and at least one data row.");
  }
  return data.map((row, index) => {
    if (row.length !== header.length) throw new Error(`CSV row ${index + 2} does not match the header width.`);
    return header.map((name, fieldIndex) => [name, row[fieldIndex]]);
  });
}

function checkDuplicateKeys(line, number) {
  // Syntax has already been checked by JSON.parse. Walk just the strings and
  // container delimiters to distinguish object keys from string values.
  const containers = [];
  let previous;
  for (const [token] of line.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]:]/g)) {
    if (token === "{") containers.push(new Set());
    else if (token === "[") containers.push(null);
    else if (token === "}" || token === "]") containers.pop();
    else if (token === ":") {
      const keys = containers.at(-1);
      const key = JSON.parse(previous);
      if (keys.has(key)) throw new Error(`Duplicate object key on line ${number}.`);
      keys.add(key);
    }
    previous = token;
  }
}

function ndjsonRows(text) {
  const rows = [];
  for (const [index, line] of text.split(/\r?\n/u).entries()) {
    if (/^[\t \r]*$/u.test(line)) continue;
    let value;
    try { value = JSON.parse(line); } catch { throw new Error(`Invalid JSON on line ${index + 1}.`); }
    checkDuplicateKeys(line, index + 1);
    if (value === null || typeof value !== "object" || Array.isArray(value) || !Object.keys(value).every(fieldName)) {
      throw new Error(`Expected an object with valid field names on line ${index + 1}.`);
    }
    rows.push(Object.entries(value));
    if (rows.length > rowLimit) throw new Error("NDJSON exceeds 1000 data rows.");
  }
  if (!rows.length) throw new Error("Expected at least one NDJSON object.");
  return rows;
}

function kind(value, format) {
  if (value == null || (typeof value === "string" && !value.trim())) return "missing";
  if (Array.isArray(value)) return "array";
  if (typeof value !== "string" || format === "ndjson") return typeof value;
  const token = value.trim();
  if (/^(?:true|false)$/i.test(token)) return "boolean-like";
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token) && Number.isFinite(Number(token))) return "number-like";
  return "string";
}

try {
  const [format, file, flag, ...extra] = process.argv.slice(2);
  if (!["csv", "ndjson"].includes(format) || !file || extra.length || (flag !== undefined && flag !== "--show-fields")) {
    throw new Error("Usage: probe-data.mjs csv|ndjson DATASET [--show-fields]");
  }
  const bytes = readBounded(file);
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new Error("Dataset is not valid UTF-8."); }
  const rows = format === "csv" ? csvRows(text) : ndjsonRows(text);
  const fields = new Map();
  for (const row of rows) {
    for (const [name, value] of row) {
      if (!fields.has(name)) fields.set(name, { nonmissing: 0, types: {} });
      if (fields.size > fieldLimit) throw new Error("Dataset exceeds 64 distinct fields.");
      const type = kind(value, format);
      if (type === "missing") continue;
      const field = fields.get(name);
      field.nonmissing++;
      field.types[type] = (field.types[type] ?? 0) + 1;
    }
  }
  if (!fields.size) throw new Error("No fields found in the selected file.");
  const columns = [...fields].map(([name, field], index) => ({ column: index + 1,
    ...(flag === "--show-fields" && { name }), missing: rows.length - field.nonmissing, types: field.types }));
  console.log(JSON.stringify({ schemaVersion: 1, format, inputSha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length,
    rows: rows.length, columns, scope: "Bounded local shape probe; no row values, semantic validation, or inference." }, null, 2));
} catch (error) {
  // Do not echo operating-system paths or parse diagnostics that include raw input.
  console.error(error.code ? "Could not open or read the selected dataset." : error.message);
  process.exitCode = 1;
}
