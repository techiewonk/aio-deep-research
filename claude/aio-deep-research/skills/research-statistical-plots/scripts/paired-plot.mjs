import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: paired-plot.mjs RESULTS-LEDGER");
  const bytes = readFileSync(file);
  const ledger = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const rows = ledger?.differences;
  if (ledger?.schemaVersion !== 1 || ledger.kind !== "synthetic-paired-summary" || ledger.unit !== "fixture units" ||
      !Array.isArray(rows) || rows.length < 1 || rows.length > 32 ||
      !rows.every(Number.isSafeInteger) || ledger.result?.pairCount !== rows.length) {
    throw new Error("Expected a synthetic ledger with 1–32 paired differences in fixture units.");
  }
  const sum = rows.reduce((total, value) => {
    const next = total + value;
    if (!Number.isSafeInteger(next)) throw new Error("Unsafe intermediate sum.");
    return next;
  }, 0);
  if (!Number.isSafeInteger(sum) || ledger.result.totalDifference !== sum || ledger.result.meanDifference !== sum / rows.length) {
    throw new Error("Ledger metrics do not agree with the recorded differences.");
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  const limit = Math.max(1, ...rows.map(Math.abs));
  const height = 119 + rows.length * 24;
  const x = value => 278 + (value / limit) * 154;
  const marks = rows.map((value, index) => {
    const y = 60 + index * 24;
    return `<text x="18" y="${y + 4}">Pair ${index + 1}</text><circle cx="${x(value)}" cy="${y}" r="5" fill="#111" data-difference="${value}"><title>Pair ${index + 1}: ${value} fixture units</title></circle>`;
  });
  const axis = height - 55;
  console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 ${height}" role="img" aria-labelledby="title desc">
<title id="title">Paired differences in the synthetic run</title>
<desc id="desc">Candidate minus baseline, in fixture units. One dot per pair. Dashed line marks zero. Descriptive only. Ledger SHA-256: ${digest}.</desc>
<rect width="480" height="${height}" fill="#fff"/>
<g font-family="system-ui, sans-serif" font-size="13" fill="#111">
<text x="18" y="26" font-size="17" font-weight="600">Paired differences in the synthetic run</text>
<path d="M278 43 V${axis}" stroke="#666" stroke-dasharray="3 4"/>
${marks.join("\n")}
<path d="M124 ${axis} H432" stroke="#666"/>
<g text-anchor="middle">
<text x="124" y="${axis + 18}">${-limit}</text><text x="278" y="${axis + 18}">0</text><text x="432" y="${axis + 18}">${limit}</text>
<text x="278" y="${axis + 40}">Candidate − baseline (fixture units)</text>
</g>
</g>
</svg>`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
