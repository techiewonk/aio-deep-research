import { lstatSync, readFileSync } from "node:fs";
import { loadTaskReceipt } from "../scripts/check-task.mjs";

const decoder = new TextDecoder("utf-8", { fatal: true });
const read = path => {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 65536) throw new Error("Expected a regular record up to 64 KiB.");
  const bytes = readFileSync(path);
  if (bytes.length !== stat.size) throw new Error("Record changed during reading.");
  return bytes;
};
const actions = new Set(["external-retrieval", "live-data-collection", "manuscript-submission", "research-deposit", "npm-publication"]);
const id = value => typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,95}$/.test(value);
const revision = value => Number.isSafeInteger(value) && value > 0;

try {
  const [action, taskFile, decisionFile, ...extra] = process.argv.slice(2);
  if (!actions.has(action) || !taskFile || !decisionFile || extra.length) throw new Error("Usage: check-policy.mjs ACTION TASK-RECORD DECISION-RECORD");
  const { task, recordSha256 } = loadTaskReceipt(taskFile);
  const decision = JSON.parse(decoder.decode(read(decisionFile)));
  const keys = ["schemaVersion", "taskId", "taskRevision", "recordSha256", "action", "actor", "decision", "expiresAt"];
  if (decision?.schemaVersion !== 1 ||
      Object.keys(decision).length !== keys.length || keys.some(key => !Object.hasOwn(decision, key)) ||
      !id(decision.taskId) || !revision(decision.taskRevision) || !actions.has(decision.action) ||
      typeof decision.recordSha256 !== "string" || !/^[a-f0-9]{64}$/.test(decision.recordSha256) ||
      typeof decision.actor !== "string" || !decision.actor.trim() || [...decision.actor].length > 128 ||
      !["approved", "declined"].includes(decision.decision)) throw new Error("Invalid task or decision identity.");
  if (typeof decision.expiresAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(decision.expiresAt)) {
    throw new Error("Use a canonical UTC expiry with milliseconds.");
  }
  const expires = new Date(decision.expiresAt);
  if (!Number.isFinite(expires.getTime()) || expires.toISOString() !== decision.expiresAt) {
    throw new Error("Use a canonical UTC expiry with milliseconds.");
  }
  const reasons = [];
  if (decision.taskId !== task.id || decision.taskRevision !== task.revision) reasons.push("different-task-revision");
  if (decision.recordSha256 !== recordSha256) reasons.push("different-task-bytes");
  if (decision.action !== action) reasons.push("different-action");
  if (decision.decision !== "approved") reasons.push("not-approved-in-record");
  if (expires.getTime() <= Date.now()) reasons.push("expired-record");
  console.log(JSON.stringify({ status: reasons.length ? "blocked" : "record-matches", reasons, action,
    scope: "record consistency only; no actor authentication, authorization grant or action execution" }, null, 2));
  if (reasons.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
