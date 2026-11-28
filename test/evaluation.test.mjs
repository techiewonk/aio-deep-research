import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../scripts/compare-evaluations.mjs", import.meta.url));
test("evaluation comparator separates activation, delivery and cost", async t => {
  const dir = await mkdtemp(join(tmpdir(), "aio-eval-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "paired.json");
  const arm = (activated, passed, tokens) => ({ activated, passed, tokens, milliseconds: 10 });
  const input = { schemaVersion: 1, model: "synthetic", runtime: "fixture", rubricRevision: "r1", fixtureRevision: "f1",
    baselineRevision: "without-skill", candidateRevision: "candidate-v2", trials: [
      { caseId: "retrieval", seed: 1, expectedActivation: true, baseline: arm(false, false, 20), candidate: arm(true, true, 22) },
      { caseId: "unrelated", seed: 1, expectedActivation: false, baseline: arm(false, true, 9), candidate: arm(true, true, 13) },
    ] };
  const run = () => spawnSync(process.execPath, [script, file], { encoding: "utf8" });
  await writeFile(file, JSON.stringify(input));
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).candidate, { intendedActivations: 1, unwantedActivations: 1, deliverablesPassing: 2, tokens: 35, milliseconds: 20 });
  input.trials.push(input.trials[0]);
  await writeFile(file, JSON.stringify(input));
  const duplicate = run();
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /Duplicate/);
});
