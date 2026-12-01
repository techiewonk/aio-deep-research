import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const revision = value => typeof value === "string" && value === value.trim() && value.length > 0 && value.length <= 128;
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const modes = ["pending", "complete", "blocked", "skipped"];

function read(file) {
  if (!lstatSync(file).isFile()) throw new Error("Select a regular worklist file.");
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 512 * 1024) throw new Error("Expected a regular worklist file up to 512 KiB.");
    const bytes = Buffer.alloc(stat.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length !== stat.size) throw new Error("Worklist size changed while reading.");
    return bytes.subarray(0, length);
  } finally { closeSync(fd); }
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: select-ready-unit.mjs WORKLIST");
  const bytes = read(file);
  let input;
  try { input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("Worklist must be valid UTF-8 JSON."); }
  const { workflowRevision, units } = input ?? {};
  if (input?.schemaVersion !== 1 || input.kind !== "unit-worklist" || !revision(workflowRevision) ||
      !Array.isArray(units) || !units.length || units.length > 128) throw new Error("Expected a versioned unit worklist.");
  const index = new Map();
  for (const unit of units) {
    if (!id(unit?.id) || index.has(unit.id) || !revision(unit.revision) || !modes.includes(unit.state) ||
        typeof unit.requiresApproval !== "boolean" || !Array.isArray(unit.dependsOn) || !unit.dependsOn.every(id) ||
        new Set(unit.dependsOn).size !== unit.dependsOn.length) throw new Error("Invalid or duplicate workflow unit.");
    index.set(unit.id, unit);
  }
  for (const unit of units) for (const dep of unit.dependsOn) {
    if (!index.has(dep)) throw new Error(`Unknown dependency for ${unit.id}.`);
  }
  const states = new Map();
  const checking = new Set();
  const current = (record, unit) => record?.workflowRevision === workflowRevision && record?.unitRevision === unit.revision;
  function visit(unit) {
    if (states.has(unit.id)) return states.get(unit.id);
    if (checking.has(unit.id)) throw new Error("Dependency cycle in unit worklist.");
    checking.add(unit.id);
    const waitingOn = unit.dependsOn.filter(dep => visit(index.get(dep)).state !== "complete");
    const approvalMatches = !unit.requiresApproval || (current(unit.approval, unit) && unit.approval.decision === "approved");
    let state;
    if (unit.state === "complete") {
      const pins = unit.completion?.dependencies;
      const dependenciesMatch = Array.isArray(pins) && pins.length === unit.dependsOn.length &&
        unit.dependsOn.every((dep, i) => pins[i]?.id === dep && pins[i].revision === index.get(dep).revision &&
          sha(pins[i].receiptSha256) && pins[i].receiptSha256 === index.get(dep).completion?.receiptSha256);
      state = !waitingOn.length && approvalMatches && current(unit.completion, unit) && dependenciesMatch &&
        unit.completion.status === "checks-recorded" && sha(unit.completion.receiptSha256) ? "complete" : "stale-completion";
    } else if (unit.state === "blocked" || unit.state === "skipped") state = unit.state;
    else if (waitingOn.length) state = "waiting-for-dependency";
    else if (!approvalMatches) state = "approval-required";
    else state = "eligible";
    checking.delete(unit.id);
    const result = { id: unit.id, state, waitingOn };
    states.set(unit.id, result);
    return result;
  }
  const results = units.map(visit);
  const selectedUnit = results.find(unit => unit.state === "eligible")?.id ?? null;
  console.log(JSON.stringify({ schemaVersion: 1, workflowRevision, inputSha256: createHash("sha256").update(bytes).digest("hex"),
    selectedUnit, units: results, scope: "Proposed selection only; no unit execution, receipt authentication, or authorization." }, null, 2));
} catch (error) {
  console.error(error.code ? "Could not open or read the selected worklist." : error.message);
  process.exitCode = 1;
}
