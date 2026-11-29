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
  const byCase = new Map();
  let planned = null;
  if (Object.hasOwn(cases, "plannedAttempts")) {
    if (!Array.isArray(cases.plannedAttempts) || !cases.plannedAttempts.length || cases.plannedAttempts.length > 5000) {
      throw new Error("Expected 1–5000 planned attempts.");
    }
    planned = new Set();
    for (const row of cases.plannedAttempts) {
      if (!text(row?.caseId) || !count(row.seed)) throw new Error("Invalid planned attempt.");
      const key = JSON.stringify([row.caseId, row.seed]);
      if (planned.has(key)) throw new Error("Duplicate planned case and seed.");
      planned.add(key);
    }
  }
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
    const kind = Object.hasOwn(row, "caseKind") ? row.caseKind : "unclassified";
    if (!["capability", "regression", "unclassified"].includes(kind)) throw new Error("Invalid evaluation case kind.");
    const group = byCase.get(row.caseId) ?? { kind, expectedActivation: row.expectedActivation, recordedAttempts: 0, baseline: 0, candidate: 0 };
    if (group.kind !== kind || group.expectedActivation !== row.expectedActivation) throw new Error("Inconsistent evaluation case metadata across seeds.");
    group.recordedAttempts++;
    byCase.set(row.caseId, group);
    if (row.expectedActivation) intendedCases++;
    else controlCases++;
    for (const [name, stats] of [["baseline", baseline], ["candidate", candidate]]) {
      const arm = row[name];
      if (typeof arm?.activated !== "boolean" || typeof arm.passed !== "boolean" || !count(arm.tokens) || !count(arm.milliseconds)) {
        throw new Error("Each paired arm needs activation, pass status, tokens and milliseconds.");
      }
      if (arm.activated && row.expectedActivation) stats.intendedActivations++;
      if (arm.activated && !row.expectedActivation) stats.unwantedActivations++;
      if (arm.passed) {
        stats.deliverablesPassing++;
        group[name]++;
      }
      stats.tokens += arm.tokens;
      stats.milliseconds += arm.milliseconds;
    }
  }
  if (!intendedCases || !controlCases) throw new Error("Include intended triggers and negative controls.");
  const repeatBuckets = new Map();
  for (const { kind, expectedActivation, recordedAttempts, baseline, candidate } of byCase.values()) {
    const key = JSON.stringify([kind, expectedActivation, recordedAttempts]);
    const bucket = repeatBuckets.get(key) ?? { kind, expectedActivation, recordedAttempts, cases: 0,
      baseline: { anyPass: 0, allPass: 0 }, candidate: { anyPass: 0, allPass: 0 } };
    bucket.cases++;
    for (const [name, passes] of [["baseline", baseline], ["candidate", candidate]]) {
      if (passes > 0) bucket[name].anyPass++;
      if (passes === recordedAttempts) bucket[name].allPass++;
    }
    repeatBuckets.set(key, bucket);
  }
  const planCoverage = planned ? {
    missing: [...planned].filter(key => !seen.has(key)).map(key => JSON.parse(key)),
    unexpected: [...seen].filter(key => !planned.has(key)).map(key => JSON.parse(key)),
  } : null;
  const incomplete = planCoverage && (planCoverage.missing.length || planCoverage.unexpected.length);
  if (planCoverage) planCoverage.status = incomplete ? "mismatch" : "declared-plan-matches";
  console.log(JSON.stringify({ schemaVersion: 1, model: cases.model, runtime: cases.runtime, rubricRevision: cases.rubricRevision,
    fixtureRevision: cases.fixtureRevision, baselineRevision: cases.baselineRevision, candidateRevision: cases.candidateRevision,
    intendedCases, controlCases, baseline, candidate, repeatReliability: [...repeatBuckets.values()], planCoverage,
    scope: "operator-recorded paired metrics; no plan authentication, model executions or promotion decision" }, null, 2));
  if (incomplete) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
