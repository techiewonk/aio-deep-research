import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../memory/checkpoint.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

test("checkpoint distinguishes current and stale artifacts with no implicit execution", async t => {
  const workspace = await mkdtemp(join(tmpdir(), "aio-checkpoint-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const artifact = join(workspace, "results.json");
  const path = join(workspace, "checkpoint.json");
  await writeFile(artifact, '{"result":1}\n');
  const record = run("record", workspace, "results.json");
  assert.equal(record.status, 0, record.stderr);
  await writeFile(path, record.stdout);
  const check = run("check", workspace, path);
  assert.equal(check.status, 0, check.stderr);
  assert.equal(JSON.parse(check.stdout).status, "unchanged");
  await writeFile(artifact, '{"result":2}\n');
  const stale = run("check", workspace, path);
  assert.equal(stale.status, 1, stale.stderr);
  assert.deepEqual(JSON.parse(stale.stdout).issues, [{ name: "results.json", reason: "changed" }]);
  assert.equal(run("record", workspace, "../outside.json").status, 1);
});
