import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const decode = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const runnerSha256 = sha256(readFileSync(new URL(import.meta.url)));
const protocolSha256 = sha256(readFileSync(new URL("../assets/protocol.md", import.meta.url)));
const base = { schemaVersion: 1, protocol: "paired-difference-v1", protocolSha256, runnerSha256 };

function run(input) {
  const receipt = { ...base, inputSha256: null };
  try {
    const bytes = readFileSync(input);
    receipt.inputSha256 = sha256(bytes);
    let fixture;
    try {
      fixture = JSON.parse(decode(bytes));
    } catch {
      throw new Error("Fixture is not valid UTF-8 JSON.");
    }
    const pairs = fixture?.pairs;
    if (fixture?.schemaVersion !== 1 || !Array.isArray(pairs) || !pairs.length || pairs.length > 10000) {
      throw new Error("Expected fixture version 1 with 1 to 10,000 paired rows.");
    }
    let total = 0;
    for (const [index, row] of pairs.entries()) {
      if (!Number.isSafeInteger(row?.baseline) || !Number.isSafeInteger(row?.candidate)) {
        throw new Error(`Pair ${index + 1} must supply safe integer baseline and candidate values.`);
      }
      const difference = row.candidate - row.baseline;
      if (!Number.isSafeInteger(difference) || !Number.isSafeInteger(total + difference)) {
        throw new Error(`Pair ${index + 1} exceeds safe integer arithmetic.`);
      }
      total += difference;
    }
    return { ...receipt, status: "completed", result: { pairCount: pairs.length, totalDifference: total, meanDifference: total / pairs.length } };
  } catch (error) {
    return { ...receipt, status: "failed", reason: error.code ? "Could not read the selected fixture." : error.message };
  }
}

function verify(input, manifest) {
  const expected = JSON.parse(decode(readFileSync(manifest)));
  const observed = run(input);
  if (observed.status !== "completed" || expected?.status !== "completed") {
    throw new Error("Verification requires a completed recorded run and completed rerun.");
  }
  if (!isDeepStrictEqual(expected, observed)) throw new Error("Recorded run differs in revision, input or result.");
  return { status: "verified", inputSha256: observed.inputSha256, runnerSha256, protocolSha256 };
}

const [mode, input, manifest, ...extra] = process.argv.slice(2);
try {
  let result;
  if (mode === "run" && input && manifest === undefined) result = run(input);
  else if (mode === "verify" && input && manifest && !extra.length) result = verify(input, manifest);
  else throw new Error("Usage: paired-run.mjs run INPUT | verify INPUT RUN-MANIFEST");
  console.log(JSON.stringify(result, null, 2));
  if (result.status === "failed") process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
