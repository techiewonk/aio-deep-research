import { readFileSync } from "node:fs";
import { posix } from "node:path";

// Read the manifest emitted by npm pack from the repository checkout. This
// checks distribution boundaries, not copyright clearance or scientific quality.
const root = new URL("../", import.meta.url);
const [pack] = JSON.parse(readFileSync(0, "utf8"));
if (!Array.isArray(pack?.files) || !pack.files.length) {
  throw new Error("Expected the file list from npm pack --json.");
}
const files = new Set(pack.files.map(entry => entry.path));
const sourceOnly = /^(?:provenance\/|\.github\/|docs\/(?:ecc-crosswalk|research-references|acquisition-algorithms-engineering)\.md$|catalog\/ecc-sources\.json$)/;
const required = ["README.md", "AGENTS.md", "LICENSE", "NOTICE", "bin/aio-research.mjs", "catalog/skills.json"];
const ownRepo = new URL(JSON.parse(readFileSync(new URL("package.json", root), "utf8")).repository.url).pathname
  .replace(/\.git$/, "").slice(1).toLowerCase();
for (const path of required) {
  if (!files.has(path)) throw new Error(`Required package file missing: ${path}`);
}
for (const path of files) {
  if (typeof path !== "string" || path.split("/").some(part => !part || part === ".." || part === ".") || /[\\%?#:]/.test(path)) {
    throw new Error(`Invalid archive path: ${path}`);
  }
  const upstreamBrand = /\bECC\b|affaan-m|ecc-universal|AgentShield/i;
  if (sourceOnly.test(path) || upstreamBrand.test(path)) throw new Error(`Source-only file in package: ${path}`);
  if (!/\.(?:md|mjs|json|txt)$/i.test(path) && path !== "NOTICE") continue;
  const text = readFileSync(new URL(path, root), "utf8");
  if (upstreamBrand.test(text)) throw new Error(`Upstream branding in package content: ${path}`);
  for (const [, repo] of text.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)/gi)) {
    if (repo.replace(/\.git$/, "").toLowerCase() !== ownRepo) {
      throw new Error(`External GitHub repository reference in package doc or code: ${path} (${repo})`);
    }
  }
  if (!path.endsWith(".md")) continue;
  for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:#|[a-z][a-z0-9+.-]*:)/i.test(link)) continue;
    const target = posix.normalize(posix.join(posix.dirname(path), link.split("#")[0]));
    if (!files.has(target)) throw new Error(`Package link has no bundled target: ${path} → ${link}`);
  }
}
console.log(`Checked ${files.size} package paths, product references and bundled links.`);
