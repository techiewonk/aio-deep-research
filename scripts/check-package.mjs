import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { checkRepositoryLinks, sourceText } from "./check-repo-links.mjs";

// Read the manifest emitted by npm pack from the repository checkout. This
// checks distribution boundaries, not copyright clearance or scientific quality.
const root = new URL("../", import.meta.url);
const [pack] = JSON.parse(readFileSync(0, "utf8"));
if (!Array.isArray(pack?.files) || !pack.files.length) {
  throw new Error("Expected the file list from npm pack --json.");
}
const files = new Set(pack.files.map(entry => entry.path));
const required = ["README.md", "AGENTS.md", "LICENSE", "NOTICE", "bin/aio-deep-research.mjs", "catalog/skills.json"];
const manifest = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const standard = new Set(["package.json", "README.md", "LICENSE"]);
const declarations = manifest.files;
if (!Array.isArray(declarations) || declarations.some(path => typeof path !== "string" || /[!*[\]{}]/.test(path))) {
  throw new Error("The package must declare explicit files or directory prefixes.");
}
const inScope = path => standard.has(path) || declarations.some(rule => rule.endsWith("/") ? path.startsWith(rule) : path === rule);
for (const path of required) {
  if (!files.has(path)) throw new Error(`Required package file missing: ${path}`);
}
for (const path of files) {
  if (typeof path !== "string" || path.split("/").some(part => !part || part === ".." || part === ".") || /[\\%?#:]/.test(path)) {
    throw new Error(`Invalid archive path: ${path}`);
  }
  if (!inScope(path) || /^(?:provenance|\.github)\//.test(path)) throw new Error(`File outside the package scope: ${path}`);
  if (!sourceText(path)) continue;
  const text = readFileSync(new URL(path, root), "utf8");
  checkRepositoryLinks(text, path);
  if (!path.endsWith(".md")) continue;
  const inline = text.matchAll(/\]\((?:<([^>\r\n]+)>|([^\s)\r\n]+))/g);
  const definitions = text.matchAll(/^ {0,3}\[[^\]\r\n]+\]:[ \t]*(?:<([^>\r\n]+)>|([^\s]+))/gm);
  for (const [, angle, bare] of [...inline, ...definitions]) {
    const link = angle ?? bare;
    if (/^(?:#|\/\/|[a-z][a-z0-9+.-]*:)/i.test(link)) continue;
    const local = decodeURIComponent(link.split(/[?#]/)[0]);
    const target = local.startsWith("/") ? local.slice(1) : posix.normalize(posix.join(posix.dirname(path), local));
    if (!files.has(target)) throw new Error(`Package link has no bundled target: ${path} → ${link}`);
  }
}
console.log(`Checked ${files.size} package paths, product references and bundled links.`);
