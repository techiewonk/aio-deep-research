import { createHash } from "node:crypto";
import { closeSync, constants, createReadStream, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

const validName = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const hex = /^[a-f0-9]{64}$/;
const cleanName = name => typeof name === "string" && validName.test(name) && !name.endsWith(".") &&
  !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name);
const byteLimit = 32 * 1024 * 1024;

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
  if (!directory || !args.length || !["record", "check"].includes(mode) || (mode === "check" && args.length !== 1)) {
    throw new Error("Usage: checkpoint.mjs record WORKSPACE NAME... | check WORKSPACE CHECKPOINT");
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
    if (!lstatSync(args[0]).isFile() || lstatSync(args[0]).size > 16384) throw new Error("Expected a small checkpoint file.");
    const receipt = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(args[0])));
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
    console.log(JSON.stringify({ status: issues.length ? "stale" : "unchanged", issues }, null, 2));
    if (issues.length) process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
