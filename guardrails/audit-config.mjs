import { lstat, realpath } from "node:fs/promises";
import { join } from "node:path";

// Inventory known local configuration surfaces without opening any of them.
const surfaces = [
  [".agents/skills", "directory", false],
  [".claude/settings.json", "file", true],
  [".claude/settings.local.json", "file", true],
  [".mcp.json", "file", true],
  [".codex/config.toml", "file", true],
];

async function inspect(root, relative, kind) {
  const parts = relative.split("/");
  let path = root;
  for (const [index, part] of parts.entries()) {
    path = join(path, part);
    let entry;
    try { entry = await lstat(path); }
    catch (error) {
      if (error.code === "ENOENT") return "absent";
      throw error;
    }
    if (entry.isSymbolicLink()) return "redirected";
    const expected = index < parts.length - 1 ? "directory" : kind;
    if (expected === "directory" ? !entry.isDirectory() : !entry.isFile()) return "wrong-type";
  }
  return "present";
}

export async function auditProject(path) {
  const root = await realpath(path);
  if (!(await lstat(root)).isDirectory()) throw new Error("Audit requires an existing project directory.");
  const findings = [];
  for (const [surface, kind, review] of surfaces) {
    const state = await inspect(root, surface, kind);
    findings.push({ surface, state: state === "present" && review ? "manual-review-required" : state });
  }
  return {
    scope: "path metadata only; no configuration contents, permissions or runtime behavior checked",
    status: findings.some(item => ["redirected", "wrong-type"].includes(item.state)) ? "unsafe-path" : "inventoried",
    findings,
  };
}
