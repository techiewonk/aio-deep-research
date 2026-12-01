import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const dimensions = ["code", "inputs", "procedure", "environment", "evaluation"];
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = (value, limit) => typeof value === "string" && Boolean(value.trim()) && value.length <= limit;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const roles = ["proxy", "downstream", "descriptive"];

function read(file) {
  if (!lstatSync(file).isFile()) throw new Error("Select a regular reproduction worklist file.");
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("Expected a regular worklist up to 1 MiB.");
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const next = readSync(fd, bytes, size, bytes.length - size, null);
      if (!next) break;
      size += next;
    }
    if (size !== stat.size) throw new Error("Worklist size changed while reading.");
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}

function metricRows(rows, valid, label, allowEmpty = false) {
  if (!Array.isArray(rows) || (!allowEmpty && !rows.length) || rows.length > 256) throw new Error(`Invalid ${label} list.`);
  const map = new Map();
  for (const item of rows) {
    if (!id(item?.id) || map.has(item.id) || !text(item.definitionRevision, 128) || !text(item.unit, 128) ||
        !roles.includes(item.role) || !valid(item)) throw new Error(`Invalid or duplicate ${label} item.`);
    map.set(item.id, item);
  }
  return map;
}

function run(value, name) {
  if (!id(value?.id) || !object(value.identities) || Object.keys(value.identities).length !== dimensions.length ||
      !dimensions.every(key => Object.hasOwn(value.identities, key) && (value.identities[key] === null || sha(value.identities[key])))) {
    throw new Error(`Invalid ${name} run identity record.`);
  }
  return { ...value, metrics: metricRows(value.metrics, item => Number.isFinite(item.value), `${name} metrics`, true) };
}

function fidelity(input, inputSha256) {
  if (input?.schemaVersion !== 1 || input.kind !== "reproduction-worklist" || !Array.isArray(input.substitutions) ||
      input.substitutions.length > dimensions.length) throw new Error("Expected a version 1 reproduction worklist.");
  const reference = run(input.reference, "reference");
  const rerun = run(input.rerun, "rerun");
  if (reference.id === rerun.id) throw new Error("Reference and rerun must be distinct records.");
  const criteria = metricRows(input.criteria, item => Number.isFinite(item.absoluteTolerance) && item.absoluteTolerance >= 0, "criteria");
  const substitutions = new Map();
  for (const item of input.substitutions) {
    if (!dimensions.includes(item?.dimension) || substitutions.has(item.dimension) || !text(item.reason, 1000) ||
        !sha(item.referenceSha256) || !sha(item.rerunSha256) || item.referenceSha256 === item.rerunSha256 ||
        reference.identities[item.dimension] !== item.referenceSha256 || rerun.identities[item.dimension] !== item.rerunSha256) {
      throw new Error("Substitution must bind a distinct, current digest pair and a reason.");
    }
    substitutions.set(item.dimension, item);
  }
  const identities = dimensions.map(dimension => ({ dimension,
    status: reference.identities[dimension] === null || rerun.identities[dimension] === null ? "unknown" :
      reference.identities[dimension] === rerun.identities[dimension] ? "matches" :
        substitutions.has(dimension) ? "declared-substitution" : "undeclared-difference" }));
  const identityStatus = identities.some(item => ["unknown", "undeclared-difference"].includes(item.status)) ? "identity-unverified" :
    substitutions.size ? "substituted-identities" : "identities-match";
  const metrics = [...criteria.values()].map(item => {
    const old = reference.metrics.get(item.id);
    const next = rerun.metrics.get(item.id);
    const report = { id: item.id, unit: item.unit, role: item.role, absoluteTolerance: item.absoluteTolerance };
    if (!old || !next) return { ...report, status: "missing-measurement" };
    if (![old, next].every(row => row.unit === item.unit && row.role === item.role && row.definitionRevision === item.definitionRevision)) {
      return { ...report, status: "metric-context-mismatch" };
    }
    const delta = next.value - old.value;
    if (!Number.isFinite(delta)) return { ...report, status: "delta-unrepresentable" };
    return { ...report, referenceValue: old.value, rerunValue: next.value, delta,
      status: Math.abs(delta) <= item.absoluteTolerance ? "within-tolerance" : "outside-tolerance" };
  });
  const matches = metrics.every(item => item.status === "within-tolerance");
  const status = identityStatus === "identity-unverified" ? "not-verified" : !matches ? "metric-checks-incomplete-or-discrepant" :
    identityStatus === "identities-match" ? "recorded-exact-match" : "recorded-substituted-match";
  return { schemaVersion: 1, inputSha256, referenceId: reference.id, rerunId: rerun.id, status, identityStatus, identities, metrics,
    limits: "Comparison of declared records only; no rerun execution, identity authentication, or independent scientific verification." };
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: check-reproduction.mjs REPRODUCTION-WORKLIST");
  const bytes = read(file);
  let input;
  try { input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("Worklist must be valid UTF-8 JSON."); }
  const report = fidelity(input, createHash("sha256").update(bytes).digest("hex"));
  console.log(JSON.stringify(report, null, 2));
  if (!["recorded-exact-match", "recorded-substituted-match"].includes(report.status)) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? "Could not open or read the selected worklist." : error.message);
  process.exitCode = 1;
}
