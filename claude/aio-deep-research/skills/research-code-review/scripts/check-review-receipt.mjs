import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = value => typeof value === "string" && Boolean(value.trim()) && value.length <= 1024;
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

function read(file, limit) {
  if (!lstatSync(file).isFile()) throw new Error("Select a regular input file.");
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error("Select a regular input file within the size limit.");
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size !== stat.size) throw new Error("Input size changed during reading.");
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function index(rows, valid, kind) {
  const collected = new Map();
  for (const row of rows) {
    if (!id(row?.id) || collected.has(row.id) || !valid(row)) throw new Error(`Invalid or duplicate ${kind} entry.`);
    collected.set(row.id, row);
  }
  return collected;
}

try {
  const [artifact, receiptPath, ...extra] = process.argv.slice(2);
  if (!artifact || !receiptPath || extra.length) throw new Error("Usage: check-review-receipt.mjs EXACT-SCOPE-FILE REVIEW-RECEIPT");
  const bytes = read(receiptPath, 256 * 1024);
  let receipt;
  try { receipt = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("Receipt must be valid UTF-8 JSON."); }
  const { scope, checks, findings } = receipt ?? {};
  if (receipt?.schemaVersion !== 1 || receipt.kind !== "code-review-receipt" || !id(scope?.id) ||
      !["diff", "file"].includes(scope.kind) || !sha(scope.sha256) || !Array.isArray(checks) || !checks.length || checks.length > 128 ||
      !Array.isArray(findings) || findings.length > 128) throw new Error("Expected a versioned receipt with a declared review scope.");
  const checkRows = index(checks, row => typeof row.required === "boolean" && sha(row.scopeSha256) &&
    ["passed", "failed", "not-run"].includes(row.status) && text(row.reason), "check");
  if (!checks.some(row => row.required)) throw new Error("At least one explicit check must be required.");
  const findingRows = index(findings, row => ["blocking", "advisory"].includes(row.severity) &&
    ["open", "resolved"].includes(row.status) && text(row.location) && text(row.evidence), "finding");
  const actualSha256 = hash(read(artifact, 4 * 1024 * 1024));
  const scopeMatches = scope.sha256 === actualSha256;
  const checkSummary = checks.map(row => ({ id: row.id, required: row.required,
    status: scopeMatches && row.scopeSha256 === actualSha256 ? row.status : "stale" }));
  const findingSummary = [...findingRows.values()].map(row => {
    const resolution = row.resolution;
    const check = checkRows.get(resolution?.checkId);
    const status = row.status === "open" ? "open" : scopeMatches && resolution?.scopeSha256 === actualSha256 &&
      check?.status === "passed" && check.scopeSha256 === actualSha256 && text(resolution?.evidence) ? "closure-recorded" : "closure-unverified";
    return { id: row.id, severity: row.severity, status };
  });
  const reasons = [];
  if (!scopeMatches) reasons.push("scope-changed");
  if (checkSummary.some(row => row.required && row.status !== "passed")) reasons.push("required-check-unfinished");
  if (findingSummary.some(row => row.severity === "blocking" && row.status !== "closure-recorded")) reasons.push("blocking-finding-unresolved");
  console.log(JSON.stringify({ schemaVersion: 1, status: reasons.length ? "not-ready" : "checks-recorded", scopeId: scope.id,
    expectedSha256: scope.sha256, observedSha256: actualSha256, receiptSha256: hash(bytes), reasons,
    checks: checkSummary, findings: findingSummary, limits: "Recorded review consistency only; no code execution, correctness, or release approval." }, null, 2));
  if (reasons.length) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? "Could not open or read the selected input." : error.message);
  process.exitCode = 1;
}
