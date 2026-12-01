import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../../memory/checkpoint.mjs", import.meta.url));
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

async function setupResume(t) {
  const workspace = await mkdtemp(join(tmpdir(), "aio-resume-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  await writeFile(join(workspace, "protocol.json"), '{"revision":2}\n');
  await writeFile(join(workspace, "requirements.json"), '{"revision":1}\n');
  await writeFile(join(workspace, "unrelated.md"), "Already verified locally\n");
  const record = run("record", workspace, "protocol.json", "requirements.json", "unrelated.md");
  assert.equal(record.status, 0, record.stderr);
  const checkpoint = join(workspace, "checkpoint.json");
  const work = join(workspace, "worklist.json");
  await writeFile(checkpoint, record.stdout);
  const checkpointSha256 = createHash("sha256").update(record.stdout).digest("hex");
  async function resume(tasks) {
    await writeFile(work, JSON.stringify({ schemaVersion: 1, kind: "research-resume-worklist", checkpointSha256, tasks }));
    const checked = run("resume", workspace, checkpoint, work);
    assert.ok(checked.stdout, checked.stderr);
    return { status: checked.status, receipt: JSON.parse(checked.stdout) };
  }
  return { workspace, files: JSON.parse(record.stdout).files, resume };
}

test("resume intake with a superseded protocol pointer withholds the dependent handoff", async t => {
  const { files, resume } = await setupResume(t);
  const task = { id: "protocol-review", phase: "R05", owner: "method-reviewer", deliverable: "protocol-pilot", state: "pending",
    dependencies: [{ name: "protocol.json", sha256: "a".repeat(64) }] };
  const held = await resume([task]);
  assert.equal(held.status, 1);
  assert.deepEqual(held.receipt.tasks[0].blockers, [{ name: "protocol.json", reason: "checkpoint-pointer-stale" }]);
  assert.equal(held.receipt.tasks[0].owner, "method-reviewer");
  assert.equal(held.receipt.next, null);
  const checked = await resume([{ ...task, dependencies: files.slice(0, 1) }]);
  assert.equal(checked.status, 0);
  assert.deepEqual([checked.receipt.next.phase, checked.receipt.next.deliverable], ["R05", "protocol-pilot"]);
  assert.match(checked.receipt.limits, /Does not execute work, grant approval/);
});

test("a changed requirement reopens only its dependent milestone and preserves prior states", async t => {
  const { workspace, files, resume } = await setupResume(t);
  const tasks = [
    { id: "milestone", phase: "R01", owner: "study-owner", deliverable: "requirements-review", state: "completed", dependencies: files.slice(1, 2) },
    { id: "other", phase: "R01", owner: "study-owner", deliverable: "unrelated-review", state: "completed", dependencies: files.slice(2, 3) },
  ];
  await writeFile(join(workspace, "requirements.json"), '{"revision":2}\n');
  const checked = await resume(tasks);
  assert.equal(checked.status, 1);
  assert.deepEqual(checked.receipt.tasks.map(row => [row.id, row.priorState, row.status]),
    [["milestone", "completed", "revalidate"], ["other", "completed", "recorded-completion-unchanged"]]);
  assert.equal(checked.receipt.next, null);
});
