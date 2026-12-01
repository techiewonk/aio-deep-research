import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const bundle = new URL("../../../skills/research-workflow-routing/", import.meta.url);
const cli = fileURLToPath(new URL("scripts/select-ready-unit.mjs", bundle));
const fixture = new URL("assets/unit-worklist.json", bundle);

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "aio-ready-unit-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = JSON.parse(await readFile(fixture, "utf8"));
  async function run(contents = JSON.stringify(input)) {
    const path = join(dir, "worklist.json");
    await writeFile(path, contents);
    return spawnSync(process.execPath, [cli, path], { encoding: "utf8" });
  }
  return { input, run };
}

test("selects one eligible unit and does not reuse approval or completion after revision changes", async t => {
  const { input, run } = await setup(t);
  const selected = async () => {
    const result = await run();
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const first = await selected();
  assert.equal(first.selectedUnit, "inventory");
  assert.deepEqual(first.units.map(unit => unit.state), ["approval-required", "waiting-for-dependency", "eligible"]);
  assert.match(first.scope, /no unit execution/);
  const unit = input.units[0];
  const exact = { workflowRevision: input.workflowRevision, unitRevision: unit.revision };
  unit.approval = { ...exact, decision: "approved" };
  assert.equal((await selected()).selectedUnit, "scope");
  unit.state = "complete";
  unit.completion = { ...exact, status: "checks-recorded", dependencies: [],
    receiptSha256: createHash("sha256").update("synthetic receipt").digest("hex") };
  assert.equal((await selected()).selectedUnit, "extract");
  const dependent = input.units[1];
  dependent.state = "complete";
  dependent.completion = { ...exact, unitRevision: dependent.revision, status: "checks-recorded",
    receiptSha256: createHash("sha256").update("dependent receipt").digest("hex"),
    dependencies: [{ id: "scope", revision: unit.revision, receiptSha256: unit.completion.receiptSha256 }] };
  assert.equal((await selected()).units[1].state, "complete");
  unit.revision = "scope-v2";
  const stale = await selected();
  assert.equal(stale.units[0].state, "stale-completion");
  assert.deepEqual(stale.units[1].waitingOn, ["scope"]);
  const current = { ...exact, unitRevision: unit.revision };
  unit.approval = { ...current, decision: "approved" };
  unit.completion = { ...current, status: "checks-recorded", dependencies: [],
    receiptSha256: createHash("sha256").update("new synthetic receipt").digest("hex") };
  const newDependency = await selected();
  assert.equal(newDependency.units[0].state, "complete");
  assert.equal(newDependency.units[1].state, "stale-completion");
  assert.equal(newDependency.selectedUnit, "inventory");
});

test("rejects unknown dependency IDs and cycles instead of proposing execution", async t => {
  const { input, run } = await setup(t);
  input.units[0].dependsOn = ["missing"];
  const missing = await run();
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Unknown dependency/);
  input.units[0].dependsOn = ["extract"];
  const cyclic = await run();
  assert.equal(cyclic.status, 1);
  assert.match(cyclic.stderr, /Dependency cycle/);
  assert.equal(cyclic.stdout, "");
  const bad = await run("untrusted-worklist-text");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /valid UTF-8 JSON/);
  assert.doesNotMatch(bad.stderr, /untrusted-worklist-text/);
});
