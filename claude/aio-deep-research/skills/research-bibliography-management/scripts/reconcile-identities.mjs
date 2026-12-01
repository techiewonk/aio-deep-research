import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value, limit) => typeof value === "string" && Boolean(value.trim()) && value.length <= limit;
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);

function doi(value) {
  if (value == null) return null;
  if (!text(value, 512)) throw new Error("Invalid DOI text.");
  const normalized = value.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "").toLowerCase();
  if (!/^10\.\d{4,9}\/[^\s\p{Cc}\p{Cf}]+$/u.test(normalized)) throw new Error("Invalid DOI shape.");
  return normalized;
}

function pmid(value) {
  if (value == null) return null;
  if (typeof value !== "string" || !/^[1-9]\d{0,15}$/.test(value)) throw new Error("Expected a PMID as positive digit text.");
  return value;
}

function normalize(row, seen) {
  if (!object(row) || !id(row.id) || seen.has(row.id) || !text(row.title, 1024) ||
      !Number.isInteger(row.year) || row.year < 1000 || row.year > 9999 || !text(row.version, 128)) {
    throw new Error("Each record needs a distinct ID, title, four digit year, and declared version.");
  }
  seen.add(row.id);
  return { id: row.id, title: row.title, year: row.year, version: row.version.trim(), doi: doi(row.doi), pmid: pmid(row.pmid) };
}

function group(records) {
  const parent = records.map((_, index) => index);
  const find = index => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };
  const seen = new Map();
  for (const [index, record] of records.entries()) {
    for (const key of [record.doi && `doi:${record.doi}`, record.pmid && `pmid:${record.pmid}`]) {
      if (!key) continue;
      if (seen.has(key)) parent[find(index)] = find(seen.get(key));
      else seen.set(key, index);
    }
  }
  const components = new Map();
  for (const [index, record] of records.entries()) {
    const root = find(index);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(record);
  }
  const merged = [];
  const unresolved = [];
  const duplicates = new Set();
  for (const component of components.values()) {
    if (component.length < 2) continue;
    const reasons = [];
    for (const field of ["doi", "pmid"]) {
      if (new Set(component.map(record => record[field]).filter(Boolean)).size > 1) reasons.push(`conflicting-${field}`);
    }
    if (new Set(component.map(record => record.version)).size > 1 || component.some(record => record.version.toLowerCase() === "unspecified")) {
      reasons.push("different-or-unverified-version");
    }
    const recordIds = component.map(record => record.id);
    if (reasons.length) unresolved.push({ recordIds, reasons });
    else {
      const [keptId, ...duplicateIds] = recordIds;
      duplicateIds.forEach(value => duplicates.add(value));
      merged.push({ keptId, duplicateIds, reason: "shared exact identifier without conflicting identifier or version" });
    }
  }
  const retained = records.filter(record => !duplicates.has(record.id));
  const titleYear = new Map();
  for (const record of retained) {
    const key = `${record.year}:${record.title.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " ")}`;
    if (!titleYear.has(key)) titleYear.set(key, []);
    titleYear.get(key).push(record.id);
  }
  return { merged, unresolved, titleYearCandidates: [...titleYear.values()].filter(ids => ids.length > 1),
    counts: { input: records.length, retained: retained.length, duplicate: duplicates.size } };
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: reconcile-identities.mjs BIBLIOGRAPHY-WORKLIST");
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Expected a regular worklist up to 2 MiB.");
  const bytes = readFileSync(file);
  if (bytes.length > 2 * 1024 * 1024) throw new Error("Worklist grew beyond the size limit.");
  const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (input?.schemaVersion !== 1 || !Array.isArray(input.records) || !input.records.length || input.records.length > 10000) {
    throw new Error("Expected 1–10000 versioned bibliographic records.");
  }
  const seen = new Set();
  const records = input.records.map(row => normalize(row, seen));
  console.log(JSON.stringify({ schemaVersion: 1, inputSha256: createHash("sha256").update(bytes).digest("hex"),
    ...group(records), scope: "Local identity reconciliation only; no resolver, permissions, citation support or eligibility check." }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
