import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { test } from "node:test";
import { branch, buildMarketplace, directoryAllowed, directoryEdition, marketplaceName } from "../../scripts/build-marketplace.mjs";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const { version } = json(new URL("../../package.json", import.meta.url));

test("marketplace build serves Codex and Claude Code from one layout", async t => {
  const work = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), "aio-marketplace-test-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const output = join(work, "marketplace");
  const commit = "0123456789abcdef0123456789abcdef01234567";
  const result = await buildMarketplace(output, { commit });
  assert.deepEqual({ ...result, directory: undefined }, { output, version, commit, directory: undefined });
  assert.equal(result.directory.path, `directory/${directoryEdition.name}`);

  const codex = json(join(output, ".agents", "plugins", "marketplace.json"));
  assert.equal(codex.name, marketplaceName);
  assert.deepEqual(codex.plugins.map(plugin => [plugin.name, plugin.source]),
    [[marketplaceName, { source: "local", path: `./plugins/${marketplaceName}` }]]);
  assert.equal(json(join(output, "plugins", marketplaceName, ".codex-plugin", "plugin.json")).version, version);

  const claude = json(join(output, ".claude-plugin", "marketplace.json"));
  assert.equal(claude.name, marketplaceName);
  assert.ok(claude.description);
  assert.deepEqual(claude.plugins.map(plugin => [plugin.name, plugin.source, plugin.version]),
    [[marketplaceName, `./claude/${marketplaceName}`, version]]);
  assert.equal(json(join(output, "claude", marketplaceName, ".claude-plugin", "plugin.json")).version, version);

  const skills = dir => readdirSync(dir).filter(name => name.startsWith("research-")).length;
  assert.equal(skills(join(output, "plugins", marketplaceName, "skills")), 82);
  assert.equal(skills(join(output, "claude", marketplaceName, "skills")), 82);
  assert.equal(readdirSync(join(output, "claude", marketplaceName, "agents")).length, 21);

  const readme = readFileSync(join(output, "README.md"), "utf8");
  assert.match(readme, new RegExp(`--ref ${branch}`));
  assert.match(readme, new RegExp(commit.slice(0, 12)));

  // Guides-only directory edition: allowed file types only, no scripts, within directory size limits.
  const edition = join(output, "directory", directoryEdition.name);
  const manifest = json(join(edition, ".claude-plugin", "plugin.json"));
  assert.equal(manifest.name, directoryEdition.name);
  assert.equal(manifest.displayName, directoryEdition.displayName);
  assert.equal(manifest.version, version);
  assert.equal(manifest.license, "Apache-2.0");
  assert.equal(manifest.icon, ".claude-plugin/icon.png");
  const walk = dir => readdirSync(dir, { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? [join(dir, entry.name), ...walk(join(dir, entry.name))] : [join(dir, entry.name)]);
  const entries = walk(edition);
  const files = entries.filter(path => directoryAllowed.test(path) || path.endsWith(`${sep}LICENSE`));
  assert.ok(entries.length < 2000, `${entries.length} entries`);
  assert.deepEqual(entries.filter(path => !readdirSafe(path) && !files.includes(path)), []);
  assert.equal(skills(join(edition, "skills")), 82);
  assert.match(readFileSync(join(edition, "README.md"), "utf8"), /## Data it sends/);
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
