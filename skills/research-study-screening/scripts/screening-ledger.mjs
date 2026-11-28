import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: screening-ledger.mjs DECISIONS");
  const bytes = readFileSync(file);
  const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const { protocolRevision, records } = input ?? {};
  if (input?.schemaVersion !== 1 || typeof protocolRevision !== "string" || !protocolRevision.trim() || protocolRevision.length > 128 ||
      !Array.isArray(records) || !records.length || records.length > 10000) throw new Error("Expected a versioned protocol and a normalized screening worklist.");
  const counts = { include: 0, exclude: 0, pending: 0 };
  const ids = new Set();
  for (const row of records) {
    if (typeof row?.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(row.id) || ids.has(row.id) ||
        !["include", "exclude", "pending"].includes(row.decision) || typeof row.reason !== "string" || !row.reason.trim() || row.reason.length > 1024) {
      throw new Error("Require distinct record IDs, recognized decisions and reasons.");
    }
    ids.add(row.id);
    counts[row.decision]++;
  }
  const inputSha256 = createHash("sha256").update(bytes).digest("hex");
  const flow = counts.pending ? null : { schemaVersion: 1, inputSha256, stages: [{ label: "Records screened", received: records.length,
    removed: counts.exclude, continued: counts.include }] };
  console.log(JSON.stringify({ schemaVersion: 1, protocolRevision, inputSha256, counts, records, flow }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
