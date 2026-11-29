import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const project = new URL(JSON.parse(readFileSync(new URL("package.json", root), "utf8")).repository.url.replace(/^git\+/, ""));
const ownPath = project.pathname.toLowerCase().replace(/\.git$/, "");
const hosts = /^(?:github\.com|gitlab\.com|bitbucket\.org|codeberg\.org|sourcehut\.org|sr\.ht|raw\.githubusercontent\.com|gist\.github(?:usercontent)?\.com)$/i;
const shortcuts = { github: "github.com", gitlab: "gitlab.com", bitbucket: "bitbucket.org", codeberg: "codeberg.org" };

export function checkRepositoryLinks(text, path) {
  for (const [match] of text.matchAll(/(?:(?:https?|git|ssh):)?\/\/[^\s<>'"`()\[\]{}]+|git@[\w.-]+:[\w./-]+|\b(?:github|gitlab|bitbucket|codeberg):[\w.-]+\/[\w.-]+/gi)) {
    let link;
    try {
      const normalized = match.replace(/^git@([\w.-]+):/i, "https://$1/")
        .replace(/^(github|gitlab|bitbucket|codeberg):/i, (_, name) => `https://${shortcuts[name.toLowerCase()]}/`)
        .replace(/^\/\//, "https://").replace(/[.,;]+$/, "");
      link = new URL(normalized);
    } catch { continue; }
    const host = link.hostname.toLowerCase();
    if (!hosts.test(host)) continue;
    const repo = link.pathname.toLowerCase().split("/").slice(0, 3).join("/").replace(/\.git$/, "");
    const origin = host === "raw.githubusercontent.com" ? "github.com" : host;
    if (origin !== project.hostname.toLowerCase() || repo !== ownPath) {
      throw new Error(`External repository reference in ${path}: ${link.hostname}${link.pathname}`);
    }
  }
}

export function sourceText(path) {
  return /\.(?:md|mjs|py|json|ya?ml|txt)$/i.test(path) || /(?:^|\/)(?:LICENSE|NOTICE)$/.test(path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const refs = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const paths = refs.filter(sourceText);
  for (const path of paths) checkRepositoryLinks(readFileSync(new URL(path, root), "utf8"), path);
  console.log(`Checked ${paths.length} tracked text files for repository links.`);
}
