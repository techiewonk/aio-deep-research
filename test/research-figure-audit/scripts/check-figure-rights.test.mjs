import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const bundle = new URL("../../../skills/research-figure-audit/", import.meta.url);
const cli = fileURLToPath(new URL("scripts/check-figure-rights.mjs", bundle));

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "aio-figure-rights-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = JSON.parse(await readFile(new URL("assets/rights-worklist.json", bundle), "utf8"));
  async function run(expected) {
    const file = join(dir, "rights.json");
    await writeFile(file, JSON.stringify(input));
    const result = spawnSync(process.execPath, [cli, file], { encoding: "utf8" });
    assert.equal(result.status, expected, result.stderr);
    return JSON.parse(result.stdout);
  }
  return { input, run };
}

test("changed export, release, and reuse intent cannot reuse a clearance record", async t => {
  const { input, run } = await setup(t);
  const original = await run(0);
  assert.equal(original.status, "rights-recorded");
  assert.match(original.limits, /no legal interpretation/);
  input.figures[0].figureSha256 = "c".repeat(64);
  assert.equal((await run(1)).figures[0].components[0].status, "review-stale");
  input.figures[0].figureSha256 = "a".repeat(64);
  input.releaseRevision = "synthetic-release-v2";
  assert.equal((await run(1)).figures[0].components[0].status, "review-stale");
  input.releaseRevision = "synthetic-release-v1";
  input.figures[0].components[0].origin = "reused";
  assert.equal((await run(1)).figures[0].components[0].status, "review-stale");
});

test("refuses a denied, undocumented or uncredited adaptation", async t => {
  const { input, run } = await setup(t);
  const component = input.figures[0].components[0];
  component.rights.decision = "denied";
  assert.equal((await run(1)).figures[0].components[0].status, "rights-denied");
  component.rights.decision = "cleared";
  component.rights.creditLine = "";
  assert.equal((await run(1)).figures[0].components[0].status, "credit-record-missing");
  component.rights = null;
  assert.equal((await run(1)).figures[0].components[0].status, "review-missing");
});
