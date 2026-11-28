import { lstatSync, readFileSync } from "node:fs";

const text = value => typeof value === "string" && value.trim() && value.length <= 256;
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 1e9;
try {
  const [path, ...extra] = process.argv.slice(2);
  if (!path || extra.length) throw new Error("Usage: compare-evaluations.mjs SCORED-TRIALS");
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024) throw new Error("Expected a regular trial record up to 4 MiB.");
  const cases = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path)));
  if (cases?.schemaVersion !== 1 || !text(cases.model) || !text(cases.runtime) || !text(cases.rubricRevision) || !text(cases.fixtureRevision) ||
      !text(cases.baselineRevision) || !text(cases.candidateRevision) || cases.baselineRevision === cases.candidateRevision ||
      !Array.isArray(cases.trials) || !cases.trials.length || cases.trials.length > 5000) throw new Error("Expected pinned evaluation metadata and 1–5000 paired trials.");
  const seen = new Set();
  const metrics = () => ({ intendedActivations: 0, unwantedActivations: 0, deliverablesPassing: 0, tokens: 0, milliseconds: 0 });
  const baseline = metrics();
  const candidate = metrics();
  let intendedCases = 0;
  let controlCases = 0;
  for (const row of cases.trials) {
    if (!text(row?.caseId) || !count(row.seed) || typeof row.expectedActivation !== "boolean") throw new Error("Invalid trial identity.");
    const key = JSON.stringify([row.caseId, row.seed]);
    if (seen.has(key)) throw new Error("Duplicate case and seed.");
    seen.add(key);
    if (row.expectedActivation) intendedCases++;
    else controlCases++;
    for (const [arm, stats] of [[row.baseline, baseline], [row.candidate, candidate]]) {
      if (typeof arm?.activated !== "boolean" || typeof arm.passed !== "boolean" || !count(arm.tokens) || !count(arm.milliseconds)) {
        throw new Error("Each paired arm needs activation, pass status, tokens and milliseconds.");
      }
      if (arm.activated && row.expectedActivation) stats.intendedActivations++;
      if (arm.activated && !row.expectedActivation) stats.unwantedActivations++;
      if (arm.passed) stats.deliverablesPassing++;
      stats.tokens += arm.tokens;
      stats.milliseconds += arm.milliseconds;
    }
  }
  if (!intendedCases || !controlCases) throw new Error("Include intended triggers and negative controls.");
  console.log(JSON.stringify({ schemaVersion: 1, model: cases.model, runtime: cases.runtime, rubricRevision: cases.rubricRevision,
    fixtureRevision: cases.fixtureRevision, baselineRevision: cases.baselineRevision, candidateRevision: cases.candidateRevision,
    intendedCases, controlCases, baseline, candidate, scope: "operator-recorded paired metrics; no model executions or promotion decision" }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
