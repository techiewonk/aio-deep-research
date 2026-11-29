import { createHash } from "node:crypto";
import { closeSync, constants, createReadStream, fstatSync, lstatSync, openSync, readSync, realpathSync } from "node:fs";
import { join } from "node:path";

const validName = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const hex = /^[a-f0-9]{64}$/;
const cleanName = name => typeof name === "string" && validName.test(name) && !name.endsWith(".") &&
  !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
const byteLimit = 32 * 1024 * 1024;
const token = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const hashBytes = bytes => createHash("sha256").update(bytes).digest("hex");

function parseRecord(path, limit) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > limit) throw new Error("Expected a bounded regular record file.");
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  let bytes;
  try {
    const before = fstatSync(fd);
    if (!before.isFile() || before.size !== stat.size || before.size > limit) throw new Error("Record changed before reading.");
    const buffer = Buffer.alloc(before.size + 1);
    let size = 0;
    while (size < buffer.length) {
      const n = readSync(fd, buffer, size, buffer.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size !== before.size) throw new Error("Record size changed while reading.");
    bytes = buffer.subarray(0, size);
  } finally { closeSync(fd); }
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const data = JSON.parse(text);
  const objects = [];
  let previous;
  for (const [value] of text.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:]/gs)) {
    if (value === "{") objects.push(new Set());
    else if (value === "[") objects.push(null);
    else if (value === "}" || value === "]") objects.pop();
    else if (value === ":") {
      const name = JSON.parse(previous);
      const keys = objects.at(-1);
      if (keys.has(name)) throw new Error("Duplicate JSON object key.");
      keys.add(name);
    }
    previous = value;
  }
  return { data, sha256: hashBytes(bytes) };
}

function checkResume(input, checkpointSha256, files, issues) {
  if (input?.schemaVersion !== 1 || input.kind !== "research-resume-worklist" || input.checkpointSha256 !== checkpointSha256 ||
      !Array.isArray(input.tasks) || !input.tasks.length || input.tasks.length > 64) {
    throw new Error("Expected a resume worklist bound to the exact checkpoint bytes.");
  }
  const entries = new Map(files.map(row => [row.name, row.sha256]));
  const failures = new Map(issues.map(row => [row.name, row.reason]));
  const seen = new Set();
  const tasks = input.tasks.map(task => {
    if (!token(task?.id) || seen.has(task.id) || !token(task.owner) || typeof task.phase !== "string" || !/^R(?:[0-3]\d|4[0-4])$/.test(task.phase) ||
        !token(task.deliverable) || !["pending", "completed"].includes(task.state) ||
        !Array.isArray(task.dependencies) || !task.dependencies.length || task.dependencies.length > 64 ||
        new Set(task.dependencies.map(row => row?.name)).size !== task.dependencies.length ||
        task.dependencies.some(row => !cleanName(row?.name) || typeof row.sha256 !== "string" || !hex.test(row.sha256))) {
      throw new Error("Invalid resume task or dependency record.");
    }
    seen.add(task.id);
    const blockers = task.dependencies.flatMap(({ name, sha256 }) => {
      const reason = !entries.has(name) ? "not-checkpointed" : entries.get(name) !== sha256 ? "checkpoint-pointer-stale" : failures.get(name);
      return reason ? [{ name, reason }] : [];
    });
    return { id: task.id, owner: task.owner, phase: task.phase, deliverable: task.deliverable, priorState: task.state,
      status: blockers.length ? "revalidate" : task.state === "completed" ? "recorded-completion-unchanged" : "eligible-for-review", blockers };
  });
  const next = tasks.find(task => task.status === "eligible-for-review") ?? null;
  const blocked = tasks.some(task => task.blockers.length);
  return { status: blocked ? "revalidation-required" : "resume-worklist-checked", checkpointSha256, tasks, next,
    limits: "Reports an eligible handoff for human review. Does not execute work, grant approval, or alter earlier records." };
}

async function digest(root, name) {
  if (!cleanName(name)) throw new Error("Checkpoint accepts plain file names only.");
  const path = join(root, name);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > byteLimit) throw new Error(`${name}: expected a regular file up to 32 MiB.`);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const before = fstatSync(fd);
    const identity = entry => [entry.dev, entry.ino, entry.size, entry.mtimeMs, entry.ctimeMs].join(":");
    if (!before.isFile() || identity(stat) !== identity(before)) throw new Error(`${name}: file changed before reading.`);
    const hash = createHash("sha256");
    let size = 0;
    for await (const bytes of createReadStream(path, { fd, autoClose: false })) {
      size += bytes.length;
      if (size > byteLimit) throw new Error(`${name}: exceeded the size limit while reading.`);
      hash.update(bytes);
    }
    if (size !== before.size || identity(fstatSync(fd)) !== identity(before) || identity(lstatSync(path)) !== identity(before)) {
      throw new Error(`${name}: file changed while reading.`);
    }
    return hash.digest("hex");
  } finally { closeSync(fd); }
}

try {
  const [mode, directory, ...args] = process.argv.slice(2);
  if (!directory || !args.length || !["record", "check", "resume"].includes(mode) ||
      (mode === "check" && args.length !== 1) || (mode === "resume" && args.length !== 2)) {
    throw new Error("Usage: checkpoint.mjs record WORKSPACE NAME... | check WORKSPACE CHECKPOINT | resume WORKSPACE CHECKPOINT WORKLIST");
  }
  const root = realpathSync(directory);
  if (!lstatSync(root).isDirectory()) throw new Error("Expected a workspace directory.");
  if (mode === "record") {
    if (args.length > 64 || new Set(args.map(name => name.toLowerCase())).size !== args.length) {
      throw new Error("Provide up to 64 distinct names.");
    }
    const files = [];
    for (const name of args) files.push({ name, sha256: await digest(root, name) });
    console.log(JSON.stringify({ schemaVersion: 1, kind: "artifact-checkpoint", files }, null, 2));
  } else {
    const frozen = parseRecord(args[0], 16384);
    const receipt = frozen.data;
    const files = receipt?.files;
    if (receipt?.schemaVersion !== 1 || receipt?.kind !== "artifact-checkpoint" || !Array.isArray(files) ||
        files.length < 1 || files.length > 64 || files.some(row => !cleanName(row?.name) || typeof row?.sha256 !== "string" || !hex.test(row.sha256)) ||
        new Set(files.map(row => row.name.toLowerCase())).size !== files.length) {
      throw new Error("Invalid checkpoint record.");
    }
    const issues = [];
    for (const { name, sha256 } of files) {
      try {
        if (await digest(root, name) !== sha256) issues.push({ name, reason: "changed" });
      } catch (error) {
        issues.push({ name, reason: error.code === "ENOENT" ? "missing" : "unreadable" });
      }
    }
    if (mode === "resume") {
      const worklist = parseRecord(args[1], 1024 * 1024);
      const report = checkResume(worklist.data, frozen.sha256, files, issues);
      console.log(JSON.stringify({ ...report, worklistSha256: worklist.sha256 }, null, 2));
      if (report.status === "revalidation-required") process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ status: issues.length ? "stale" : "unchanged", issues }, null, 2));
      if (issues.length) process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
