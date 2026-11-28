import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const run = (file, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../skills/${file}`, import.meta.url)), ...args], { encoding: "utf8" });
async function workspace(t) {
  const temp = await mkdtemp(join(tmpdir(), "aio-methods-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  return temp;
}

test("screening preserves pending decisions and hands resolved counts to the flow skill", async t => {
  const temp = await workspace(t);
  const path = join(temp, "decisions.json");
  const flowPath = join(temp, "flow.json");
  const records = [{ id: "1", decision: "include", reason: "Meets P1" }, { id: "2", decision: "pending", reason: "Awaiting full text" }];
  const screen = "research-study-screening/scripts/screening-ledger.mjs";
  const write = () => writeFile(path, JSON.stringify({ schemaVersion: 1, protocolRevision: "P1", records }));
  await write();
  const first = run(screen, path);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(JSON.parse(first.stdout).flow, null);
  records[1] = { id: "2", decision: "exclude", reason: "Outside P1 population" };
  await write();
  const complete = run(screen, path);
  assert.equal(complete.status, 0, complete.stderr);
  await writeFile(flowPath, JSON.stringify(JSON.parse(complete.stdout).flow));
  const graph = run("research-flow-diagrams/scripts/serial-flow.mjs", flowPath);
  assert.equal(graph.status, 0, graph.stderr);
  assert.match(graph.stdout, /Removed: 1/);
  assert.match(graph.stdout, /Continued: 1/);
});

test("excerpt verifies exact bytes including Unicode and does not assert support", async t => {
  const temp = await workspace(t);
  const source = join(temp, "text.txt");
  const request = join(temp, "request.json");
  const text = "A😀B";
  await writeFile(source, text);
  await writeFile(request, JSON.stringify({ schemaVersion: 1, sha256: createHash("sha256").update(text).digest("hex"), sourceId: "fixture", locator: "section 1", start: 1, end: 2 }));
  const script = "research-evidence-extraction/scripts/excerpt.mjs";
  const matched = run(script, source, request);
  assert.equal(matched.status, 0, matched.stderr);
  assert.equal(JSON.parse(matched.stdout).excerpt, "😀");
  assert.equal(JSON.parse(matched.stdout).support, "not-reviewed");
  await writeFile(source, text + "\n");
  assert.equal(run(script, source, request).status, 1);
});

test("baseline trains from frozen splits and rejects a shared group", async t => {
  const temp = await workspace(t);
  const file = join(temp, "split.json");
  const row = (id, group, label, value) => ({ id, group, label, features: [value] });
  const data = { schemaVersion: 1, training: [row("1", "train", "near", 0), row("2", "train", "far", 10)],
    evaluation: [row("3", "holdout", "far", 9), row("4", "holdout", "near", 1)] };
  const train = "research-model-training/scripts/train-centroids.mjs";
  await writeFile(file, JSON.stringify(data));
  const result = run(train, file);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).accuracy, 1);
  assert.equal(run(train, file).stdout, result.stdout);
  data.evaluation[0].group = "train";
  await writeFile(file, JSON.stringify(data));
  const stopped = run(train, file);
  assert.equal(stopped.status, 1);
  assert.match(stopped.stderr, /shared between splits/);
});
