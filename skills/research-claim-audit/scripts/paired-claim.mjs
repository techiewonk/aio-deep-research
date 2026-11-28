import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const parse = bytes => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
try {
  const [file, claimPath, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: paired-claim.mjs RESULTS-LEDGER [CLAIM-RECORD]");
  const bytes = readFileSync(file);
  const ledger = parse(bytes);
  const rows = ledger?.differences;
  const result = ledger?.result;
  if (ledger?.schemaVersion !== 1 || ledger.kind !== "synthetic-paired-summary" || ledger.unit !== "fixture units" ||
      !Array.isArray(rows) || !rows.length || rows.length > 10000 ||
      !rows.every(Number.isSafeInteger) || result?.pairCount !== rows.length) {
    throw new Error("Expected a supported synthetic results ledger.");
  }
  const sum = rows.reduce((total, value) => {
    const next = total + value;
    if (!Number.isSafeInteger(next)) throw new Error("Unsafe intermediate sum.");
    return next;
  }, 0);
  const mean = sum / rows.length;
  if (!Number.isSafeInteger(sum) || result.totalDifference !== sum || result.meanDifference !== mean) {
    throw new Error("Ledger metrics do not agree with the recorded differences.");
  }
  const claim = {
    schemaVersion: 1,
    scope: "synthetic-descriptive-only",
    evidence: {
      ledgerSha256: createHash("sha256").update(bytes).digest("hex"),
      locators: ["/result/meanDifference", "/result/pairCount", "/unit"],
    },
    text: `For the ${rows.length} synthetic pairs, the mean candidate-minus-baseline difference was ${mean} fixture units. No population inference is made.`,
  };
  if (!claimPath) console.log(JSON.stringify(claim, null, 2));
  else {
    const observed = parse(readFileSync(claimPath));
    if (!isDeepStrictEqual(observed, claim)) throw new Error("Claim text, scope or evidence does not match the exact results ledger.");
    console.log(JSON.stringify({ status: "verified", evidence: claim.evidence }, null, 2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
