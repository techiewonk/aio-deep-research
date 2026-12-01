import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const packetCli = fileURLToPath(new URL("./mixed-source-evidence-packet.mjs", import.meta.url));
const maxDecisions = 16 * 1024;
const isPin = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value) && value.length === 64;
const isKey = value => typeof value === "string" && value.length <= 128 && /^[a-zA-Z0-9._:-]+$/.test(value) && !/\s/.test(value);
const hasOnly = (record, keys) => record !== null && typeof record === "object" && !Array.isArray(record) &&
  Object.keys(record).every(key => keys.includes(key));

function readPinned(bytes, pin, label) {
  if (createHash("sha256").update(bytes).digest("hex") !== pin) throw new Error(`${label} SHA-256 mismatch.`);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
}

async function readDecisions() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxDecisions) throw new Error("Coverage decisions exceed 16 KiB.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

function checkDecisions(decisions, packet) {
  if (!hasOnly(decisions, ["schemaVersion", "officialDocumentSentinel", "branches"]) || decisions.schemaVersion !== 1 ||
      !isKey(decisions.officialDocumentSentinel) || !Array.isArray(decisions.branches) ||
      decisions.branches.length < 1 || decisions.branches.length > 16) {
    throw new Error("Expected version 1 coverage decisions with one sentinel key and 1–16 branches.");
  }
  const sentinel = packet.items.find(row => row.decisionKey === decisions.officialDocumentSentinel);
  if (sentinel?.sourceClass !== "official-documentation" || sentinel.captureState !== "checked" ||
      sentinel.status !== "available" || !sentinel.pinnedSnapshot) {
    throw new Error("Official-document sentinel must identify checked, available held official documentation.");
  }

  const seen = new Set();
  for (const branch of decisions.branches) {
    if (!hasOnly(branch, ["queryId", "outcome", "stopReason"]) || !isKey(branch.queryId) ||
        !["results", "zero", "provider-failure", "unknown"].includes(branch.outcome) ||
        !["exhausted", "budget-stop", "unknown"].includes(branch.stopReason)) {
      throw new Error("Invalid branch decision.");
    }
    if (seen.has(branch.queryId)) throw new Error(`Duplicate branch decision key: ${branch.queryId}`);
    seen.add(branch.queryId);
    const rows = packet.items.filter(row => row.metadata.queryId === branch.queryId);
    const failed = rows.some(row => row.captureState === "failed");
    if (failed !== (branch.outcome === "provider-failure") || (branch.outcome === "zero" && rows.length) ||
        (branch.outcome === "results" && !rows.length) ||
        (branch.stopReason === "exhausted" && !["results", "zero"].includes(branch.outcome))) {
      throw new Error(`Branch decision contradicts held packet or recorded outcome: ${branch.queryId}`);
    }
  }
  if (packet.items.some(row => !seen.has(row.metadata.queryId))) {
    throw new Error("Every packet item must identify a declared branch queryId.");
  }
}

try {
  const [manifest, packetSha256, decisionsSha256, ...extra] = process.argv.slice(2);
  if (!manifest || !isPin(packetSha256) || !isPin(decisionsSha256) || extra.length) {
    throw new Error("Usage: evidence-coverage-stop-handoff.mjs MANIFEST PACKET_SHA256 DECISIONS_SHA256 < decisions.json");
  }
  const decisions = readPinned(await readDecisions(), decisionsSha256, "Coverage decisions");
  const result = spawnSync(process.execPath, [packetCli, manifest], { timeout: 10_000, maxBuffer: 2 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Mixed-source packet rejected: ${result.stderr.toString().trim()}`);
  const packet = readPinned(result.stdout, packetSha256, "Mixed-source packet");
  checkDecisions(decisions, packet);
  console.log(JSON.stringify({
    schemaVersion: 1, kind: "evidence-coverage-stop-handoff", coverageAssessment: "not-performed",
    packetSha256, decisionsSha256, officialDocumentSentinel: decisions.officialDocumentSentinel,
    branches: decisions.branches, packet,
  }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
