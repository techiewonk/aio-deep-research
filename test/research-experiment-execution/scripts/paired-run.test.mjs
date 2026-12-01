import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cli = fileURLToPath(new URL("../../../bin/aio-deep-research.mjs", import.meta.url));
const skill = "research-experiment-execution";
const run = (script, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

test("installed experiment verifies its result, rejects revisions and retains failures", async t => {
  const folder = await mkdtemp(join(tmpdir(), "aio-paired-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const installed = run(cli, "install", "--project", folder, skill);
  assert.equal(installed.status, 0, installed.stderr);
  const bundle = join(folder, ".agents", "skills", skill);
  const script = join(bundle, "scripts", "paired-run.mjs");
  const fixture = join(bundle, "assets", "paired-fixture.json");
  const manifest = join(folder, "run.json");
  const result = run(script, "run", fixture);
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(receipt.result, { pairCount: 3, totalDifference: 3, meanDifference: 1 });
  await writeFile(manifest, result.stdout);
  const verified = run(script, "verify", fixture, manifest);
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(JSON.parse(verified.stdout).status, "verified");

  const changed = join(folder, "changed.json");
  await writeFile(changed, (await readFile(fixture, "utf8")) + "\n");
  const stale = run(script, "verify", changed, manifest);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /differs/);
  receipt.result.meanDifference = 2;
  await writeFile(manifest, JSON.stringify(receipt));
  const mismatched = run(script, "verify", fixture, manifest);
  assert.equal(mismatched.status, 1);
  assert.match(mismatched.stderr, /differs/);

  await writeFile(changed, JSON.stringify({ schemaVersion: 1, pairs: [{ baseline: 4, candidate: 4 }] }));
  const zero = run(script, "run", changed);
  assert.equal(zero.status, 0, zero.stderr);
  assert.equal(JSON.parse(zero.stdout).result.meanDifference, 0);
  await writeFile(changed, JSON.stringify({ schemaVersion: 1, pairs: [{ baseline: 4, candidate: "bad" }] }));
  const failed = run(script, "run", changed);
  assert.equal(failed.status, 1);
  const failure = JSON.parse(failed.stdout);
  assert.equal(failure.status, "failed");
  assert.match(failure.reason, /safe integer/);
  assert.match(failure.inputSha256, /^[a-f0-9]{64}$/);
});
