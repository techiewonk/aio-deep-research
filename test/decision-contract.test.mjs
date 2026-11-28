import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../guardrails/check-policy.mjs", import.meta.url));
test("decision checks are bound to an exact revision, action, and expiry", async t => {
  const root = await mkdtemp(join(tmpdir(), "aio-decision-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const task = join(root, "task.json");
  const decision = join(root, "decision.json");
  const bytes = JSON.stringify({ schemaVersion: 1, id: "task-one", revision: 1, phase: "R08", route: "create", objective: "Acquire exact version",
    outputs: [{ name: "retrieval.json", sha256: "a".repeat(64) }], openFindings: [] });
  await writeFile(task, bytes);
  const record = { schemaVersion: 1, taskId: "task-one", taskRevision: 1, recordSha256: createHash("sha256").update(bytes).digest("hex"),
    action: "external-retrieval", actor: "fixture reviewer", decision: "approved", expiresAt: new Date(Date.now() + 600000).toISOString() };
  await writeFile(decision, JSON.stringify(record));
  const run = (action = "external-retrieval") => spawnSync(process.execPath, [script, action, task, decision], { encoding: "utf8" });
  const exact = run();
  assert.equal(exact.status, 0, exact.stderr);
  assert.equal(JSON.parse(exact.stdout).status, "record-matches");
  assert.match(JSON.parse(exact.stdout).scope, /no actor authentication/);
  const wrong = run("npm-publication");
  assert.equal(wrong.status, 1);
  assert.deepEqual(JSON.parse(wrong.stdout).reasons, ["different-action"]);
  await writeFile(task, bytes + "\n");
  record.expiresAt = "2000-01-01T00:00:00.000Z";
  await writeFile(decision, JSON.stringify(record));
  const stale = run();
  assert.equal(stale.status, 1);
  assert.deepEqual(JSON.parse(stale.stdout).reasons, ["different-task-bytes", "expired-record"]);
  await writeFile(task, bytes);
  await writeFile(decision, JSON.stringify({ ...record, expiresAt: "2030-01-01T00:00:00+00:00" }));
  assert.match(run().stderr, /canonical UTC expiry/);
  await writeFile(task, '{"schemaVersion":1,"id":"task-one","revision":1}');
  assert.match(run().stderr, /Invalid task record at task/);
});
