import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

const safe = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(value) && !value.endsWith(".") &&
  !/^(?:con|aux|prn|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value);
try {
  const [workspace, spec, ...extra] = process.argv.slice(2);
  if (!workspace || !spec || extra.length) throw new Error("Usage: audit-figures.mjs WORKSPACE WORKLIST");
  const root = realpathSync(workspace);
  if (!lstatSync(root).isDirectory()) throw new Error("Expected a workspace directory.");
  const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(spec)));
  const figures = input?.figures;
  if (input?.schemaVersion !== 1 || !Array.isArray(figures) || !figures.length || figures.length > 32) throw new Error("Invalid figure worklist.");
  const ids = new Set();
  const findings = [];
  for (const figure of figures) {
    if (!safe(figure?.id) || ids.has(figure.id)) throw new Error("Expected distinct figure IDs.");
    ids.add(figure.id);
    for (const role of ["export", "source", "caption"]) {
      const entry = figure[role];
      if (!safe(entry?.name) || typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
        throw new Error(`Invalid ${role} entry for ${figure.id}.`);
      }
      const path = join(root, entry.name);
      let status;
      try {
        const stat = lstatSync(path);
        if (!stat.isFile() || stat.size > 20 * 1024 * 1024) status = "unreadable";
        else status = createHash("sha256").update(readFileSync(path)).digest("hex") === entry.sha256 ? "matches" : "digest-mismatch";
      } catch (error) { status = error.code === "ENOENT" ? "missing" : "unreadable"; }
      findings.push({ id: figure.id, role, name: entry.name, status });
    }
  }
  const ok = findings.every(item => item.status === "matches");
  console.log(JSON.stringify({ schemaVersion: 1, status: ok ? "files-match" : "discrepancy", findings,
    manualReview: ["scientific accuracy", "rendered labels", "accessibility", "disclosure", "submission approval"] }, null, 2));
  if (!ok) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
