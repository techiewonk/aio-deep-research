import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../../scripts/check-task.mjs", import.meta.url));

test("task check rejects stale files and open findings without granting approval", async t => {
  const root = await mkdtemp(join(tmpdir(), "aio-task-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const artifact = join(root, "result.json");
  const record = join(root, "task.json");
  const content = '{"value":1}';
  await writeFile(artifact, content);
  const task = { schemaVersion: 1, id: "paired-study", revision: 2, phase: "R25", route: "review", objective: "Check the local result",
    outputs: [{ name: "result.json", sha256: createHash("sha256").update(content).digest("hex") }], openFindings: [] };
  const write = () => writeFile(record, JSON.stringify(task));
  const run = () => spawnSync(process.execPath, [script, root, record], { encoding: "utf8" });
  await write();
  const clean = run();
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(JSON.parse(clean.stdout).status, "bytes-match-no-open-findings");
  assert.match(JSON.parse(clean.stdout).scope, /no scientific or release approval/);
  task.objective = "🧪".repeat(1024);
  await write();
  assert.equal(run().status, 0);
  task.objective += "!";
  await write();
  assert.match(run().stderr, /task\.objective/);
  task.objective = "Check the local result";
  task.openFindings = ["F1: reviewer has not verified units"];
  await write();
  assert.equal(run().status, 1);
  await writeFile(artifact, '{"value":2}');
  assert.equal(JSON.parse(run().stdout).checks[0].status, "changed");
  task.outputs[0].name = "../outside";
  await write();
  const invalid = run();
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /outputs\[0\]\.name/);
});
