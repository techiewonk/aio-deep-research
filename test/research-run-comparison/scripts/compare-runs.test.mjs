import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../../../skills/research-run-comparison/scripts/compare-runs.mjs", import.meta.url));
const fixture = new URL("../../../skills/research-run-comparison/assets/recorded-runs.json", import.meta.url);

async function setup(t) {
  const temp = await mkdtemp(join(tmpdir(), "aio-run-comparison-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const input = JSON.parse(await readFile(fixture, "utf8"));
  async function run(bytes = JSON.stringify(input)) {
    const path = join(temp, "history.json");
    await writeFile(path, bytes);
    return { ...spawnSync(process.execPath, [script, path], { encoding: "utf8" }), digest: createHash("sha256").update(bytes).digest("hex") };
  }
  return { input, run };
}

test("uses only the exact requested shared step, and does not rank a proxy", async t => {
  const { input, run } = await setup(t);
  const match = await run();
  assert.equal(match.status, 0, match.stderr);
  const report = JSON.parse(match.stdout);
  assert.equal(report.inputSha256, match.digest);
  assert.equal(report.status, "comparable");
  assert.deepEqual([report.step, report.baselineValue, report.candidateValue, report.delta], [20, 78, 82, 4]);
  assert.equal(report.metric.role, "proxy");
  assert.match(report.scope, /not downstream evidence or a promotion decision/);
  assert.equal(Object.hasOwn(report, "winner"), false);
  input.metric.role = "downstream";
  const relabeled = await run();
  assert.equal(relabeled.status, 1);
  assert.deepEqual(JSON.parse(relabeled.stdout).reasons, ["baseline-metric-role-mismatch", "candidate-metric-role-mismatch"]);
  input.metric.role = "proxy";
  input.step = 30;
  const missing = await run();
  assert.equal(missing.status, 1);
  const unavailable = JSON.parse(missing.stdout);
  assert.equal(unavailable.status, "incomparable");
  assert.deepEqual(unavailable.reasons, ["candidate-step-missing"]);
  assert.equal(Object.hasOwn(unavailable, "delta"), false);
});

test("rejects incompatible definitions, duplicate steps, and unsafe metrics", async t => {
  const { input, run } = await setup(t);
  const original = structuredClone(input.candidate);
  input.candidate.evaluationRevision = "fixture-v2";
  input.candidate.unit = "proportion";
  input.candidate.axis = "epoch";
  const mismatch = await run();
  assert.equal(mismatch.status, 1);
  const declined = JSON.parse(mismatch.stdout);
  assert.deepEqual(declined.reasons, ["evaluation-revision-mismatch", "candidate-metric-mismatch", "candidate-axis-mismatch"]);
  assert.equal(Object.hasOwn(declined, "delta"), false);
  input.candidate = structuredClone(original);
  input.candidate.points.push({ step: 20, value: 87 });
  const duplicate = await run();
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /unique/);
  input.candidate = structuredClone(original);
  input.baseline.points[1].value = -Number.MAX_VALUE;
  input.candidate.points[0].value = Number.MAX_VALUE;
  const overflow = await run();
  assert.equal(overflow.status, 1);
  assert.match(overflow.stderr, /Unsafe integer-valued metric/);
});

test("rejects rounded steps, unsafe integer observations, and conflicting JSON keys", async t => {
  const { input, run } = await setup(t);
  const bytes = JSON.stringify(input);
  for (const [raw, diagnostic] of [
    [bytes.replace('"step":20', '"step":20.000000000000001'), /exact nonnegative decimal integer/],
    [bytes.replace('"value":78', '"value":9007199254740993'), /Unsafe integer-valued metric/],
    [bytes.replace('"step":20', String.raw`"step":30,"step":20`), /Duplicate JSON object key/],
  ]) {
    assert.notEqual(raw, bytes);
    const checked = await run(raw);
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, diagnostic);
  }
});

test("single-factor review refuses a second change, missing controls, and no actual change", async t => {
  const { input, run } = await setup(t);
  input.factorPlan = { change: "method", controlled: ["workload", "evaluator"] };
  input.baseline.factorDigests = { method: "a".repeat(64), workload: "b".repeat(64), evaluator: "c".repeat(64) };
  input.candidate.factorDigests = { ...input.baseline.factorDigests, method: "d".repeat(64) };
  const match = await run();
  assert.equal(match.status, 0, match.stderr);
  assert.equal(JSON.parse(match.stdout).factors.status, "declared-single-factor");
  input.candidate.factorDigests.evaluator = "e".repeat(64);
  const conflict = await run();
  assert.equal(conflict.status, 1);
  assert.deepEqual(JSON.parse(conflict.stdout).factors.changed, ["method", "evaluator"]);
  assert.equal(JSON.parse(conflict.stdout).delta, 4);
  delete input.candidate.factorDigests.evaluator;
  const missing = await run();
  assert.equal(missing.status, 1);
  assert.equal(JSON.parse(missing.stdout).factors.status, "unverified");
  input.candidate.factorDigests = { ...input.baseline.factorDigests };
  const noChange = await run();
  assert.equal(noChange.status, 1);
  assert.deepEqual(JSON.parse(noChange.stdout).factors.changed, []);
});
