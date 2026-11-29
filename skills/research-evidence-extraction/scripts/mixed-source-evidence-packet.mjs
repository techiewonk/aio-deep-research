import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const MAX_REQUEST = 64 * 1024;
const MAX_ARTIFACT = 1024 * 1024;
const MAX_ITEMS = 16;
const MAX_SELECTION = 4000;
const PNG_SIGNATURE = Buffer.from("89504e470d0a1a0a", "hex");
const decode = bytes => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
const sourceClasses = ["scholarly", "official-documentation", "practitioner-report", "other"];
const captureStates = ["checked", "unreviewed", "snippet-only", "truncated", "similarity-only", "unavailable", "failed", "metadata-only"];
const metadataKeys = ["title", "sourceRef", "queryId", "capturedOn", "publishedOn", "seedRef"];
const isString = (value, max) => typeof value === "string" && value.length <= max && Boolean(value.trim());
const isIndex = (value, min) => Number.isSafeInteger(value) && value >= min && value <= MAX_ARTIFACT;
const hasOnly = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).every(key => keys.includes(key));

class FileIssue extends Error {}

// Snapshot only a regular file. The capped read also covers growth after the size check.
function snapshot(file, limit) {
  try {
    const before = lstatSync(file, { bigint: true });
    if (!before.isFile()) throw new FileIssue("not-regular-file");
    if (before.size > BigInt(limit)) throw new FileIssue("file-too-large");
    const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
      const opened = fstatSync(fd, { bigint: true });
      if (!opened.isFile()) throw new FileIssue("not-regular-file");
      if (before.dev !== opened.dev || before.ino !== opened.ino) throw new FileIssue("file-changed-during-read");
      if (opened.size > BigInt(limit)) throw new FileIssue("file-too-large");
      const buffer = Buffer.alloc(limit + 1);
      let size = 0;
      while (size < buffer.length) {
        const count = readSync(fd, buffer, size, buffer.length - size, size);
        if (!count) break;
        size += count;
      }
      if (size > limit) throw new FileIssue("file-too-large");
      const after = fstatSync(fd, { bigint: true });
      if (BigInt(size) !== opened.size || opened.size !== after.size ||
          opened.mtimeNs !== after.mtimeNs || opened.ctimeNs !== after.ctimeNs) {
        throw new FileIssue("file-changed-during-read");
      }
      return buffer.subarray(0, size);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    if (error instanceof FileIssue) throw error;
    if (!error.code) throw error;
    throw new FileIssue(error.code === "ENOENT" ? "missing-file" : "file-not-readable");
  }
}

function localPath(path) {
  return isString(path, 512) && path.split("/").every(part => /^[a-z0-9_-]/i.test(part) && !/[^a-z0-9_.-]/i.test(part) &&
    !part.endsWith(".") && !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));
}

function artifactPath(root, path) {
  const parts = path.split("/");
  const filename = parts.pop();
  for (const part of parts) {
    root = join(root, part);
    try {
      if (!lstatSync(root).isDirectory()) throw new FileIssue("not-regular-file");
    } catch (error) {
      if (error instanceof FileIssue || !error.code) throw error;
      throw new FileIssue(error.code === "ENOENT" ? "missing-file" : "file-not-readable");
    }
  }
  return join(root, filename);
}

function validLocator(locator) {
  switch (locator?.type) {
    case "text-span":
      return hasOnly(locator, ["type", "start", "end"]) && isIndex(locator.start, 0) &&
        isIndex(locator.end, 1) && locator.end > locator.start && locator.end - locator.start <= MAX_SELECTION;
    case "tsv-cell":
      return hasOnly(locator, ["type", "row", "column"]) && isIndex(locator.row, 1) && isIndex(locator.column, 1);
    case "whole-figure":
      return hasOnly(locator, ["type"]);
    default:
      return false;
  }
}

function validate(spec) {
  if (!hasOnly(spec, ["schemaVersion", "items"]) || spec.schemaVersion !== 1 ||
      !Array.isArray(spec.items) || spec.items.length < 1 || spec.items.length > MAX_ITEMS) {
    throw new Error("Expected a version 1 manifest with 1–16 items.");
  }
  const keys = new Set();
  for (const item of spec.items) {
    if (!hasOnly(item, ["decisionKey", "sourceId", "sourceClass", "captureState", "metadata", "held"]) ||
        !isString(item.decisionKey, 128) || /[^a-zA-Z0-9._:-]/.test(item.decisionKey) ||
        !isString(item.sourceId, 512) || !sourceClasses.includes(item.sourceClass) ||
        !captureStates.includes(item.captureState) ||
        (item.metadata !== undefined && (!hasOnly(item.metadata, metadataKeys) ||
          !Object.values(item.metadata).every(value => value === null || isString(value, 512)))) ||
        (item.held == null ? item.captureState === "checked" :
          ["metadata-only", "failed"].includes(item.captureState) || !hasOnly(item.held, ["path", "sha256", "locator"]) ||
          !localPath(item.held.path) || typeof item.held.sha256 !== "string" || item.held.sha256.length !== 64 ||
          !/^[a-f0-9]{64}$/.test(item.held.sha256) || !validLocator(item.held.locator))) {
      throw new Error("Invalid evidence item, held snapshot, or locator.");
    }
    if (keys.has(item.decisionKey)) throw new Error(`Duplicate decision key: ${item.decisionKey}`);
    keys.add(item.decisionKey);
  }
}

function select(bytes, locator) {
  if (locator.type === "whole-figure") {
    // Check the PNG signature only; do not render or interpret the image.
    if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) throw new FileIssue("not-a-png-capture");
    return null;
  }
  let text;
  try { text = decode(bytes); }
  catch { throw new FileIssue("invalid-utf8"); }
  if (locator.type === "text-span") {
    const points = Array.from(text);
    if (locator.end > points.length) throw new FileIssue("locator-out-of-bounds");
    return points.slice(locator.start, locator.end).join("");
  }
  // Plain TSV: no unescaping or semantic interpretation. Quoted multiline cells are out of scope.
  const rows = text.split(/\r?\n/);
  if (rows.at(-1) === "") rows.pop();
  const value = rows[locator.row - 1]?.split("\t")[locator.column - 1];
  if (value === undefined) throw new FileIssue("locator-out-of-bounds");
  if (Array.from(value).length > MAX_SELECTION) throw new FileIssue("selection-too-large");
  return value;
}

function record(root, { held, metadata = {}, captureState, ...identity }) {
  const row = { ...identity, captureState, metadata, requestedSnapshot: held ?? null,
    pinnedSnapshot: null, status: "unresolved" };
  const limitations = captureState === "checked" ? [] : [captureState];
  if (!held) return { ...row, limitations: [...limitations, "no-held-snapshot"] };
  try {
    const bytes = snapshot(artifactPath(root, held.path), MAX_ARTIFACT);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (sha256 !== held.sha256) throw new FileIssue("digest-mismatch");
    const selection = select(bytes, held.locator);
    row.pinnedSnapshot = { ...held, sha256, byteLength: bytes.length };
    if (captureState === "checked") {
      row.status = "available";
      if (selection !== null) row.selection = selection;
    }
  } catch (error) {
    if (!(error instanceof FileIssue)) throw error;
    limitations.push(error.message);
  }
  return { ...row, limitations };
}

try {
  const [manifest, ...extra] = process.argv.slice(2);
  if (!manifest || extra.length) throw new Error("Usage: mixed-source-evidence-packet.mjs MANIFEST");
  const file = resolve(manifest);
  if (/^[\\/]{2}/.test(file)) throw new Error("Use a local manifest, not a network share.");
  const spec = JSON.parse(decode(snapshot(file, MAX_REQUEST)));
  validate(spec);
  const items = spec.items.map(item => record(dirname(file), item));
  console.log(JSON.stringify({ schemaVersion: 1, kind: "mixed-source-evidence-packet", supportAssessment: "not-performed", items }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
