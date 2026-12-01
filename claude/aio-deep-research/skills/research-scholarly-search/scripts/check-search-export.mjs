import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = (value, limit) => typeof value === "string" && Boolean(value.trim()) && value.length <= limit;
const count = value => Number.isSafeInteger(value) && value >= 0;
const states = ["complete", "partial", "failed", "skipped"];
const totalKinds = ["exact", "estimate", "unknown"];

function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function read(file) {
  if (!lstatSync(file).isFile()) throw new Error("Select a regular search export record.");
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Expected a regular search record up to 2 MiB.");
    const buffer = Buffer.alloc(stat.size + 1);
    let n = 0;
    while (n < buffer.length) {
      const got = readSync(fd, buffer, n, buffer.length - n, null);
      if (!got) break;
      n += got;
    }
    if (n !== stat.size) throw new Error("Search record changed during reading.");
    return buffer.subarray(0, n);
  } finally { closeSync(fd); }
}

function translation(row) {
  if (!Object.hasOwn(row, "providerTranslation")) return "not-recorded";
  const record = row.providerTranslation;
  if (record?.status === "captured" && row.status !== "skipped" && text(record.query, 8000)) return "captured";
  if (["not-reported", "unavailable", "not-applicable"].includes(record?.status) && record.query === null) return record.status;
  throw new Error("Invalid provider translation record.");
}

function check(row) {
  if (!id(row?.id) || !text(row.provider, 128) || !text(row.query, 4000) || typeof row.filters !== "string" ||
      row.filters.length > 2000 || !states.includes(row.status) ||
      !totalKinds.includes(row.totalKind) || (row.totalKind === "unknown" ? row.reportedTotal != null : !count(row.reportedTotal)) ||
      (row.status === "skipped" ? row.executedOn != null : !date(row.executedOn)) ||
      (row.status !== "complete" && !text(row.reason, 1024)) || !Array.isArray(row.pages) || row.pages.length > 128 ||
      !Array.isArray(row.expectedIds) || row.expectedIds.length > 128 || !row.expectedIds.every(id) ||
      new Set(row.expectedIds).size !== row.expectedIds.length) throw new Error("Invalid query execution record.");
  if (row.status === "failed" || row.status === "skipped") {
    if (row.pages.length || row.totalKind !== "unknown") throw new Error("Failed/skipped records cannot claim a completed result page or total.");
    return { id: row.id, declaredStatus: row.status, status: row.status, confirmedEmpty: false,
      retrieved: null, missingSentinelCount: null, issues: ["query-not-completed"] };
  }
  const seen = new Set();
  const issues = new Set();
  let retrieved = 0;
  for (const [index, page] of row.pages.entries()) {
    if (typeof page?.hasMore !== "boolean" || !Number.isSafeInteger(page.number) || page.number <= 0 ||
        !Array.isArray(page.recordIds) || page.recordIds.length > 1000 || !page.recordIds.every(id)) throw new Error("Invalid recorded result page.");
    if (page.number !== index + 1 || (index < row.pages.length - 1 && !page.hasMore)) issues.add("page-chain-break");
    for (const record of page.recordIds) {
      if (seen.has(record)) issues.add("duplicate-result-id");
      seen.add(record);
      retrieved++;
    }
  }
  if (row.status === "partial") issues.add("declared-partial");
  if (!row.pages.length || row.pages.at(-1).hasMore) issues.add("terminal-page-unverified");
  if (row.totalKind !== "exact") issues.add("exact-total-unknown");
  else if (retrieved !== row.reportedTotal) issues.add("reported-total-mismatch");
  const missingSentinelCount = row.expectedIds.filter(record => !seen.has(record)).length;
  if (missingSentinelCount) issues.add("expected-record-missing");
  const complete = !issues.size;
  return { id: row.id, declaredStatus: row.status, status: complete ? "complete-recorded" : "incomplete",
    confirmedEmpty: complete && retrieved === 0, retrieved, missingSentinelCount, issues: [...issues] };
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: check-search-export.mjs SEARCH-EXPORT");
  const bytes = read(file);
  let data;
  try { data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("Search export must be valid UTF-8 JSON."); }
  if (data?.schemaVersion !== 1 || data.kind !== "search-export" || !text(data.protocolRevision, 128) ||
      !Array.isArray(data.queries) || !data.queries.length || data.queries.length > 128) throw new Error("Expected a versioned search export.");
  const queries = data.queries.map(row => ({ ...check(row), providerTranslation: translation(row) }));
  if (new Set(queries.map(row => row.id)).size !== queries.length) throw new Error("Search query IDs must be distinct.");
  const complete = queries.every(row => row.status === "complete-recorded");
  console.log(JSON.stringify({ schemaVersion: 1, protocolRevision: data.protocolRevision,
    inputSha256: createHash("sha256").update(bytes).digest("hex"), status: complete ? "coverage-recorded" : "not-complete",
    queries, limits: "Checks supplied export records only; no network calls or proof of search quality or exhaustiveness." }, null, 2));
  if (!complete) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? "Could not open or read the search export." : error.message);
  process.exitCode = 1;
}
