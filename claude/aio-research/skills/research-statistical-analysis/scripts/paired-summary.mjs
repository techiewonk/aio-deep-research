import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const parse = bytes => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

function summarize(inputBytes, receiptBytes) {
  const input = parse(inputBytes);
  const run = parse(receiptBytes);
  const inputSha256 = hash(inputBytes);
  if (run?.schemaVersion !== 1 || run.protocol !== "paired-difference-v1" || run.status !== "completed" ||
      !digest(run.runnerSha256) || !digest(run.protocolSha256) || run.inputSha256 !== inputSha256) {
    throw new Error("Expected a completed paired run for the exact fixture bytes.");
  }
  const pairs = input?.pairs;
  if (input?.schemaVersion !== 1 || !Array.isArray(pairs) || pairs.length < 1 || pairs.length > 10000) {
    throw new Error("Expected 1 to 10,000 paired observations.");
  }
  let sum = 0;
  const differences = pairs.map(row => {
    if (!Number.isSafeInteger(row?.baseline) || !Number.isSafeInteger(row?.candidate)) throw new Error("Invalid paired value.");
    const difference = row.candidate - row.baseline;
    if (!Number.isSafeInteger(difference) || !Number.isSafeInteger(sum + difference)) throw new Error("Unsafe paired arithmetic.");
    sum += difference;
    return difference;
  });
  const count = differences.length;
  const mean = sum / count;
  if (run.result?.pairCount !== count || run.result.totalDifference !== sum || run.result.meanDifference !== mean) {
    throw new Error("Recalculation disagrees with the recorded run.");
  }
  const sampleSD = count > 1 ? Math.sqrt(differences.reduce((total, value) => total + (value - mean) ** 2, 0) / (count - 1)) : null;
  return {
    schemaVersion: 1,
    kind: "synthetic-paired-summary",
    runSha256: hash(receiptBytes),
    inputSha256,
    analysisSha256: hash(readFileSync(new URL(import.meta.url))),
    method: "candidate-minus-baseline; sample dispersion with n-1 denominator",
    unit: "fixture units",
    differences,
    result: { pairCount: count, totalDifference: sum, meanDifference: mean, sampleSD },
    inference: "none: synthetic descriptive fixture, not an inferential sample",
  };
}

try {
  const [input, receipt, ...extra] = process.argv.slice(2);
  if (!input || !receipt || extra.length) throw new Error("Usage: paired-summary.mjs INPUT RUN-MANIFEST");
  console.log(JSON.stringify(summarize(readFileSync(input), readFileSync(receipt)), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
