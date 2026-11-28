import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: serial-flow.mjs SCREENING-LEDGER");
  const bytes = readFileSync(file);
  const ledger = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const stages = ledger?.stages;
  if (ledger?.schemaVersion !== 1 || !Array.isArray(stages) || stages.length < 1 || stages.length > 24) {
    throw new Error("Expected a version 1 ledger with 1 to 24 serial stages.");
  }
  const lines = [`%% Ledger SHA-256: ${createHash("sha256").update(bytes).digest("hex")}`, "flowchart TD"];
  let previous;
  for (const [index, stage] of stages.entries()) {
    const { label, received, removed, continued } = stage ?? {};
    if (typeof label !== "string" || !/^[A-Za-z0-9][A-Za-z0-9 ,./():_-]{0,59}$/.test(label) ||
        ![received, removed, continued].every(value => Number.isSafeInteger(value) && value >= 0) ||
        removed > received || received - removed !== continued) {
      throw new Error(`Stage ${index + 1}: expected safe counts with received = removed + continued and a plain label.`);
    }
    if (index && previous !== received) throw new Error(`Stage ${index + 1} does not reconcile with the preceding stage.`);
    lines.push(`  stage${index}["${label}: ${received}"]`);
    if (index) lines.push(`  stage${index - 1} -->|${received} continued| stage${index}`);
    if (removed) lines.push(`  stage${index} --> removed${index}["Removed: ${removed}"]`);
    previous = continued;
  }
  lines.push(`  stage${stages.length - 1} --> included["Continued: ${previous}"]`);
  console.log(lines.join("\n"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
