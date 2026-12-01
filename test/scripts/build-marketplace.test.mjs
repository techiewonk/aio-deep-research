import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { test } from "node:test";
import { branch, buildMarketplace, codexInterface, directoryAllowed, referencePartBytes, directoryEditions, marketplaceName } from "../../scripts/build-marketplace.mjs";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const { version } = json(new URL("../../package.json", import.meta.url));

test("marketplace build serves Codex and Claude Code from one layout", async t => {
  const work = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), "aio-marketplace-test-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const output = join(work, "marketplace");
  const commit = "0123456789abcdef0123456789abcdef01234567";
  const result = await buildMarketplace(output, { commit });
  assert.deepEqual({ ...result, directory: undefined }, { output, version, commit, directory: undefined });
  assert.deepEqual(result.directory.map(edition => edition.path), directoryEditions.map(edition => `directory/${edition.name}`));

  const codex = json(join(output, ".agents", "plugins", "marketplace.json"));
  assert.equal(codex.name, marketplaceName);
  assert.deepEqual(codex.plugins.map(plugin => [plugin.name, plugin.source]),
    [[marketplaceName, { source: "local", path: `./plugins/${marketplaceName}` }]]);
  const codexManifest = json(join(output, "plugins", marketplaceName, ".codex-plugin", "plugin.json"));
  assert.equal(codexManifest.version, version);
  assert.deepEqual(codexManifest.interface, codexInterface);
  assert.ok(codexInterface.displayName.length <= 30 && codexInterface.shortDescription.length <= 30);
  assert.ok(codexInterface.defaultPrompt.length <= 3 && codexInterface.defaultPrompt.every(prompt => prompt.length <= 128));
  assert.ok(readFileSync(join(output, "plugins", marketplaceName, "assets", "icon.png")).length > 0);

  const claude = json(join(output, ".claude-plugin", "marketplace.json"));
  assert.equal(claude.name, marketplaceName);
  assert.ok(claude.description);
  assert.deepEqual(claude.plugins.map(plugin => [plugin.name, plugin.source, plugin.version]),
    [[marketplaceName, `./claude/${marketplaceName}`, version]]);
  assert.equal(json(join(output, "claude", marketplaceName, ".claude-plugin", "plugin.json")).version, version);

  const skills = dir => readdirSync(dir).filter(name => name.startsWith("research-")).length;
  assert.equal(skills(join(output, "plugins", marketplaceName, "skills")), 85);
  assert.equal(skills(join(output, "claude", marketplaceName, "skills")), 85);
  assert.equal(readdirSync(join(output, "claude", marketplaceName, "agents")).length, 21);

  const readme = readFileSync(join(output, "README.md"), "utf8");
  assert.match(readme, new RegExp(`--ref ${branch}`));
  assert.match(readme, new RegExp(commit.slice(0, 12)));

  // Guides-only directory editions: allowed file types only, no scripts, under the 512-file content screen,
  // and together every skill exactly once.
  const walk = dir => readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? [join(dir, entry.name), ...walk(join(dir, entry.name))] : [join(dir, entry.name)]);
  const seen = [];
  for (const { name, displayName } of directoryEditions) {
    const edition = join(output, "directory", name);
    const manifest = json(join(edition, ".claude-plugin", "plugin.json"));
    assert.deepEqual([manifest.name, manifest.displayName, manifest.version, manifest.license, manifest.icon],
      [name, displayName, version, "Apache-2.0", ".claude-plugin/icon.png"]);
    const entries = walk(edition);
    const files = entries.filter(path => !readdirSafe(path));
    assert.ok(files.length < 512, `${name}: ${files.length} files`);
    assert.deepEqual(files.filter(path => !directoryAllowed.test(path) && !path.endsWith(`${sep}LICENSE`)), []);
    assert.match(readFileSync(join(edition, "README.md"), "utf8"), /## Data it sends/);
    // Guides are combined into a few references files per skill, each within the part size,
    // and every relative link still points at a file in the edition.
    const markdown = files.filter(path => path.endsWith(".md") && path.includes(`${sep}skills${sep}`));
    assert.deepEqual(markdown.filter(path => !/(SKILL|references(-\d+)?)\.md$/.test(path)), []);
    assert.ok(files.length < 200, `${name}: ${files.length} files after combining guides`);
    for (const path of markdown) {
      const text = readFileSync(path, "utf8");
      if (/references(-\d+)?\.md$/.test(path)) assert.ok(Buffer.byteLength(text) < referencePartBytes * 2, path);
      for (const [, link] of text.replace(/```[\s\S]*?```/g, "").matchAll(/\]\(([^)\s#]+)(?:#[^)\s]*)?\)/g)) {
        if (/^[a-z][a-z0-9+.-]*:|^\//i.test(link)) continue;
        const resolved = join(path, "..", decodeURIComponent(link));
        if (resolved.startsWith(join(edition, "skills"))) assert.ok(readdirSafe(join(resolved, "..")) && readdirSync(join(resolved, "..")).includes(resolved.split(sep).pop()), `${path} -> ${link}`);
      }
    }
    seen.push(...readdirSync(join(edition, "skills")));
  }
  assert.equal(seen.length, 85);
  assert.equal(new Set(seen).size, 85);
});

function readdirSafe(path) {
  try { readdirSync(path); return true; } catch { return false; }
}

test("marketplace build refuses an existing output and a malformed commit", async t => {
  const work = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), "aio-marketplace-test-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  await assert.rejects(buildMarketplace(work), /Output already exists/);
  await assert.rejects(buildMarketplace(join(work, "new"), { commit: "abc" }), /full 40-character SHA/);
});
