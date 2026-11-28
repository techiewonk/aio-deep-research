import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: paired-table.mjs RESULTS-LEDGER");
  const bytes = readFileSync(file);
  const ledger = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const result = ledger?.result;
  const differences = ledger?.differences;
  if (ledger?.schemaVersion !== 1 || ledger.kind !== "synthetic-paired-summary" || ledger.unit !== "fixture units" ||
      !Array.isArray(differences) || differences.length < 1 || differences.length > 10000 ||
      !differences.every(Number.isSafeInteger) || result?.pairCount !== differences.length) {
    throw new Error("Expected a supported synthetic results ledger.");
  }
  const count = differences.length;
  const sum = differences.reduce((total, value) => {
    const next = total + value;
    if (!Number.isSafeInteger(next)) throw new Error("Unsafe intermediate sum.");
    return next;
  }, 0);
  const mean = sum / count;
  const sd = count > 1 ? Math.sqrt(differences.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1)) : null;
  if (!Number.isSafeInteger(sum) || result.totalDifference !== sum || result.meanDifference !== mean || result.sampleSD !== sd) {
    throw new Error("Ledger metrics do not agree with the recorded differences.");
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  const rows = [["pair_count", count, "pairs"], ["total_difference", sum, "fixture units"],
    ["mean_difference", mean, "fixture units"], ["sample_sd", sd ?? "", "fixture units"]];
  console.log(["metric,value,unit,ledger_sha256", ...rows.map(row => [...row, digest].join(","))].join("\n"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
