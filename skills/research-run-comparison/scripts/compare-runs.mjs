import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

const label = value => typeof value === "string" && value.length > 0 && value.length <= 128 && value === value.trim() && !/[\p{Cc}\p{Cf}]/u.test(value);
const stepNumber = value => Number.isSafeInteger(value) && value >= 0;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

function parseRecord(text) {
  const data = JSON.parse(text, (key, value, context) => {
    if (key === "step" && typeof value === "number" && !/^(?:0|[1-9]\d*)$/.test(context.source)) {
      throw new Error("Steps require exact nonnegative decimal integer tokens.");
    }
    if (key === "value" && typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value)) {
      throw new Error("Unsafe integer-valued metric.");
    }
    return value;
  });
  const objects = [];
  let previous;
  // JSON.parse validated syntax. Scan key tokens before accepting its last-member-wins object.
  for (const [token] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (token === "{") objects.push(new Set());
    else if (token === "[") objects.push(null);
    else if (token === "}" || token === "]") objects.pop();
    else if (token === ":") {
      const name = JSON.parse(previous);
      const keys = objects.at(-1);
      if (keys.has(name)) throw new Error("Duplicate JSON object key.");
      keys.add(name);
    }
    previous = token;
  }
  return data;
}

function factorIsolation(input) {
  if (!Object.hasOwn(input, "factorPlan")) return { status: "not-checked" };
  const plan = input.factorPlan;
  if (!object(plan) || !label(plan.change) || !Array.isArray(plan.controlled) || !plan.controlled.length || plan.controlled.length > 128 ||
      !plan.controlled.every(label) || new Set(plan.controlled).size !== plan.controlled.length || plan.controlled.includes(plan.change)) {
    throw new Error("Expected one intended factor and a distinct nonempty list of controls.");
  }
  const keys = [plan.change, ...plan.controlled];
  const declared = new Set(keys);
  const observed = [input.baseline.factorDigests, input.candidate.factorDigests];
  if (observed.some(row => !object(row))) return { status: "unverified", reason: "factor-manifest-missing" };
  if (observed.some(row => Object.keys(row).some(key => !declared.has(key)))) {
    return { status: "unverified", reason: "undeclared-factor" };
  }
  const unverified = keys.filter(key => observed.some(row => !Object.hasOwn(row, key) || !digest(row[key])));
  if (unverified.length) return { status: "unverified", reason: "factor-digest-missing-or-invalid", factors: unverified };
  const changed = keys.filter(key => observed[0][key] !== observed[1][key]);
  return { status: changed.length === 1 && changed[0] === plan.change ? "declared-single-factor" : "not-isolated",
    intended: plan.change, changed, scope: "Declared factor digest comparison only; not scientific attribution." };
}

function readRun(run, name) {
  if (!object(run) || ![run.id, run.evaluationRevision, run.metricId, run.metricRevision, run.unit, run.axis].every(label) ||
      !["proxy", "downstream"].includes(run.metricRole) || !Array.isArray(run.points) || !run.points.length || run.points.length > 10000) {
    throw new Error(`Invalid ${name} run identity, metric metadata or point list.`);
  }
  const points = new Map();
  for (const point of run.points) {
    if (!object(point) || !stepNumber(point.step) || !Number.isFinite(point.value) || points.has(point.step)) {
      throw new Error(`${name} points require unique nonnegative integer steps and finite values.`);
    }
    points.set(point.step, point.value);
  }
  return points;
}

function compare(input, inputSha256) {
  if (!object(input) || input.schemaVersion !== 1 || !stepNumber(input.step) || !label(input.axis) || !object(input.metric) ||
      ![input.metric.id, input.metric.revision, input.metric.unit].every(label) || !["proxy", "downstream"].includes(input.metric.role)) {
    throw new Error("Expected a version 1 comparison with explicit step, axis and metric metadata.");
  }
  const { step, axis, baseline, candidate } = input;
  const metric = { id: input.metric.id, revision: input.metric.revision, unit: input.metric.unit, role: input.metric.role };
  const baselinePoints = readRun(baseline, "baseline");
  const candidatePoints = readRun(candidate, "candidate");
  if (baseline.id === candidate.id) throw new Error("Baseline and candidate must be distinct runs.");

  const factors = factorIsolation(input);
  const report = { schemaVersion: 1, inputSha256, axis, step, metric, baselineId: baseline.id, candidateId: candidate.id, factors,
    scope: metric.role === "proxy" ? "Aligned proxy observation only; not downstream evidence or a promotion decision." :
      "Aligned downstream observation only; not an inference or a promotion decision." };
  const reasons = [];
  if (baseline.evaluationRevision !== candidate.evaluationRevision) reasons.push("evaluation-revision-mismatch");
  for (const [name, run, points] of [["baseline", baseline, baselinePoints], ["candidate", candidate, candidatePoints]]) {
    if (run.metricId !== metric.id || run.metricRevision !== metric.revision || run.unit !== metric.unit) reasons.push(`${name}-metric-mismatch`);
    if (run.metricRole !== metric.role) reasons.push(`${name}-metric-role-mismatch`);
    if (run.axis !== axis) reasons.push(`${name}-axis-mismatch`);
    if (!points.has(step)) reasons.push(`${name}-step-missing`);
  }
  if (reasons.length) return { ...report, status: "incomparable", reasons };

  const baselineValue = baselinePoints.get(step);
  const candidateValue = candidatePoints.get(step);
  const delta = candidateValue - baselineValue;
  if (!Number.isFinite(delta)) return { ...report, status: "incomparable", reasons: ["delta-overflow"] };
  return { ...report, status: "comparable", evaluationRevision: baseline.evaluationRevision, baselineValue, candidateValue, delta };
}

try {
  const [path, ...extra] = process.argv.slice(2);
  if (!path || extra.length) throw new Error("Usage: compare-runs.mjs COMPARISON-RECORD");
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Expected a regular comparison file up to 2 MiB.");
  const bytes = readFileSync(path);
  const report = compare(parseRecord(new TextDecoder("utf-8", { fatal: true }).decode(bytes)), createHash("sha256").update(bytes).digest("hex"));
  console.log(JSON.stringify(report, null, 2));
  if (report.status === "incomparable" || !["not-checked", "declared-single-factor"].includes(report.factors.status)) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
