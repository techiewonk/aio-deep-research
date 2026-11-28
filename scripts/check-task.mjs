import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const decoder = new TextDecoder("utf-8", { fatal: true });
const checksum = bytes => createHash("sha256").update(bytes).digest("hex");

function readRegular(path, maximum) {
  const listed = lstatSync(path);
  if (!listed.isFile()) throw new Error("Select a regular file, not a directory or link.");
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.dev !== listed.dev || stat.ino !== listed.ino || stat.size > maximum) throw new Error("File changed or exceeds the size limit.");
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const length = readSync(fd, buffer, offset, buffer.length - offset, null);
      if (!length) break;
      offset += length;
    }
    const after = fstatSync(fd);
    if (offset !== stat.size || stat.size !== after.size || stat.mtimeMs !== after.mtimeMs || stat.ctimeMs !== after.ctimeMs) {
      throw new Error("File changed while it was being read.");
    }
    return buffer.subarray(0, offset);
  } finally { closeSync(fd); }
}

// Deliberately limited to the keywords used by this bundled schema. This is
// not a general-purpose JSON Schema validator or a policy authentication tool.
function check(value, schema, location) {
  const invalid = () => { throw new Error(`Invalid task record at ${location}.`); };
  if (schema.const !== undefined && value !== schema.const) invalid();
  if (schema.enum && !schema.enum.includes(value)) invalid();
  if (schema.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value) || schema.required.some(key => !Object.hasOwn(value, key))) invalid();
    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(schema.properties, key)) invalid();
      check(value[key], schema.properties[key], `${location}.${key}`);
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value) || value.length < (schema.minItems ?? 0) || value.length > schema.maxItems ||
        (schema.uniqueItems && new Set(value).size !== value.length)) invalid();
    value.forEach((item, index) => check(item, schema.items, `${location}[${index}]`));
  } else if (schema.type === "string") {
    if (typeof value !== "string") invalid();
    const length = [...value].length;
    if ((schema.minLength && length < schema.minLength) ||
        (schema.maxLength && length > schema.maxLength) || (schema.pattern && !new RegExp(schema.pattern, "u").test(value))) invalid();
  } else if (schema.type === "integer" && (!Number.isSafeInteger(value) || value < schema.minimum || value > schema.maximum)) invalid();
}

export function loadTaskReceipt(record) {
  const schema = JSON.parse(decoder.decode(readRegular(fileURLToPath(new URL("../schemas/task.schema.json", import.meta.url)), 65536)));
  const bytes = readRegular(record, 65536);
  const task = JSON.parse(decoder.decode(bytes));
  check(task, schema, "task");
  if (new Set(task.outputs.map(row => row.name.toLowerCase())).size !== task.outputs.length) throw new Error("Output names must be distinct.");
  return { task, recordSha256: checksum(bytes) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) try {
  const [workspace, record, ...extra] = process.argv.slice(2);
  if (!workspace || !record || extra.length) throw new Error("Usage: check-task.mjs WORKSPACE TASK-RECORD");
  const root = realpathSync(workspace);
  if (!lstatSync(root).isDirectory()) throw new Error("Expected a workspace directory.");
  const { task, recordSha256 } = loadTaskReceipt(record);
  const checks = task.outputs.map(({ name, sha256 }) => {
    try {
      const digest = checksum(readRegular(join(root, name), 16 * 1024 * 1024));
      return { name, expectedSha256: sha256, observedSha256: digest, status: digest === sha256 ? "matches" : "changed" };
    } catch (error) {
      return { name, expectedSha256: sha256, observedSha256: null, status: error.code === "ENOENT" ? "missing" : "unreadable" };
    }
  });
  const ready = !task.openFindings.length && checks.every(item => item.status === "matches");
  console.log(JSON.stringify({ schemaVersion: 1, taskId: task.id, taskRevision: task.revision, recordSha256,
    status: ready ? "bytes-match-no-open-findings" : "not-ready", checks, openFindings: task.openFindings,
    scope: "local bytes and declared findings only; no scientific or release approval" }, null, 2));
  if (!ready) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
