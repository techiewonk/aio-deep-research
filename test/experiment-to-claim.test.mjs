import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../examples/synthetic-experiment/pilot.mjs", import.meta.url));
const invoke = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

test("reproduces the full paired pilot and detects tampered plot and claim", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-full-pilot-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const directory = join(temp, "run");
  const result = invoke("run", directory);
  assert.equal(result.status, 0, result.stderr);
  const execution = JSON.parse(result.stdout);
  const handoffs = [
    ["run.json", "research-experiment-execution", "paired-run.mjs"],
    ["results.json", "research-statistical-analysis", "paired-summary.mjs"],
    ["table.csv", "research-statistical-tables", "paired-table.mjs"],
    ["plot.svg", "research-statistical-plots", "paired-plot.mjs"],
    ["claim.json", "research-claim-audit", "paired-claim.mjs"],
  ].map(([artifact, skill, script]) => ({ artifact, skill, script }));
  assert.deepEqual(execution.skillRuns, handoffs);
  assert.deepEqual(execution.claimCheck, handoffs.at(-1));
  const get = name => readFile(join(directory, name), "utf8");
  const ledger = JSON.parse(await get("results.json"));
  assert.deepEqual(ledger.differences, [2, -1, 2]);
  assert.deepEqual(ledger.result, { pairCount: 3, totalDifference: 3, meanDifference: 1, sampleSD: Math.sqrt(3) });
  assert.match(await get("table.csv"), /^mean_difference,1,fixture units,[a-f0-9]{64}$/m);
  const plot = await get("plot.svg");
  assert.deepEqual([...plot.matchAll(/data-difference="(-?\d+)"/g)].map(match => Number(match[1])), [2, -1, 2]);
  const claim = await get("claim.json");
  assert.match(JSON.parse(claim).text, /difference was 1 fixture units/);
  const verified = invoke("verify", directory);
  assert.equal(verified.status, 0, verified.stderr);
  const replay = JSON.parse(verified.stdout);
  assert.equal(replay.artifacts.length, 5);
  assert.deepEqual(replay.skillRuns, execution.skillRuns);
  assert.deepEqual(replay.claimCheck, execution.claimCheck);
  assert.notEqual(invoke("run", directory).status, 0);

  await writeFile(join(directory, "plot.svg"), plot.replace('data-difference="2"', 'data-difference="9"'));
  assert.match(invoke("verify", directory).stderr, /Reproduction differs: plot\.svg/);
  await writeFile(join(directory, "plot.svg"), plot);
  await writeFile(join(directory, "claim.json"), claim.replace("No population inference is made", "The general population improves"));
  const changedClaim = invoke("verify", directory);
  assert.equal(changedClaim.status, 1);
  assert.match(changedClaim.stderr, /Reproduction differs: claim\.json/);
  const audit = fileURLToPath(new URL("../skills/research-claim-audit/scripts/paired-claim.mjs", import.meta.url));
  const direct = spawnSync(process.execPath, [audit, join(directory, "results.json"), join(directory, "claim.json")], { encoding: "utf8" });
  assert.equal(direct.status, 1);
  assert.match(direct.stderr, /Claim text, scope or evidence/);
});

test("failed pilot retains the runner receipt without producing results", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-pilot-failure-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const example = join(temp, "examples", "synthetic-experiment");
  await mkdir(example, { recursive: true });
  const copied = join(example, "pilot.mjs");
  await cp(script, copied);
  const bundle = join(temp, "skills", "research-experiment-execution");
  await cp(new URL("../skills/research-experiment-execution/", import.meta.url), bundle, { recursive: true });
  await writeFile(join(bundle, "assets", "paired-fixture.json"), '{"schemaVersion":1,"pairs":[]}');
  const directory = join(temp, "failed");
  const result = spawnSync(process.execPath, [copied, "run", directory], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Experiment failed: Expected fixture/);
  assert.equal(JSON.parse(await readFile(join(directory, "run.json"), "utf8")).status, "failed");
  await assert.rejects(readFile(join(directory, "results.json")), { code: "ENOENT" });
});

test("standalone renderers and claim audit reject unsafe intermediate sums", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-ledger-test-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const ledger = join(temp, "results.json");
  const max = Number.MAX_SAFE_INTEGER;
  await writeFile(ledger, JSON.stringify({
    schemaVersion: 1, kind: "synthetic-paired-summary", unit: "fixture units",
    differences: [max, 2, -max], result: { pairCount: 3, totalDifference: 1, meanDifference: 1 / 3 },
  }));
  for (const id of ["research-statistical-tables/scripts/paired-table.mjs", "research-statistical-plots/scripts/paired-plot.mjs", "research-claim-audit/scripts/paired-claim.mjs"]) {
    const executable = fileURLToPath(new URL(`../skills/${id}`, import.meta.url));
    const result = spawnSync(process.execPath, [executable, ledger], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unsafe intermediate sum/);
  }
});
