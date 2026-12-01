import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = new URL("../../skills/research-code-review/", import.meta.url);
const program = fileURLToPath(new URL("scripts/check-review-receipt.mjs", root));
const exact = new URL("assets/synthetic.diff", root);
const expected = new URL("assets/synthetic-receipt.json", root);
const work = (artifact, receipt) => spawnSync(process.execPath, [program, artifact, receipt], { encoding: "utf8" });

test("code review receipt separates consistent records from approval and leaves advisory findings visible", () => {
  const result = work(fileURLToPath(exact), fileURLToPath(expected));
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "checks-recorded");
  assert.match(report.limits, /no code execution, correctness, or release approval/);
  assert.deepEqual(report.findings.map(row => [row.severity, row.status]), [["blocking", "closure-recorded"], ["advisory", "open"]]);
});

test("changed scope, a skipped required check and stale closure never become ready", async t => {
  const dir = await mkdtemp(join(tmpdir(), "aio-code-receipt-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const artifact = join(dir, "change.diff");
  const receipt = join(dir, "review.json");
  const fixture = JSON.parse(await readFile(expected, "utf8"));
  await writeFile(artifact, await readFile(exact));
  fixture.checks[0].status = "not-run";
  await writeFile(receipt, JSON.stringify(fixture));
  const partial = work(artifact, receipt);
  assert.equal(partial.status, 1, partial.stderr);
  assert.deepEqual(JSON.parse(partial.stdout).reasons, ["required-check-unfinished", "blocking-finding-unresolved"]);
  fixture.checks[0].status = "passed";
  fixture.findings[0].resolution.scopeSha256 = "0".repeat(64);
  await writeFile(receipt, JSON.stringify(fixture));
  assert.deepEqual(JSON.parse(work(artifact, receipt).stdout).reasons, ["blocking-finding-unresolved"]);
  const newBytes = "changed diff bytes\n";
  await writeFile(artifact, newBytes);
  const stale = work(artifact, receipt);
  assert.equal(stale.status, 1, stale.stderr);
  assert.ok(JSON.parse(stale.stdout).reasons.includes("scope-changed"));
  const newDigest = createHash("sha256").update(newBytes).digest("hex");
  fixture.scope.sha256 = newDigest;
  fixture.findings[0].resolution.scopeSha256 = newDigest;
  await writeFile(receipt, JSON.stringify(fixture));
  const reheadered = JSON.parse(work(artifact, receipt).stdout);
  assert.equal(reheadered.checks[0].status, "stale");
  assert.deepEqual(reheadered.reasons, ["required-check-unfinished", "blocking-finding-unresolved"]);
  await writeFile(receipt, "raw-receipt-diagnostic-marker");
  const malformed = work(artifact, receipt);
  assert.match(malformed.stderr, /valid UTF-8 JSON/);
  assert.doesNotMatch(malformed.stderr, /raw-receipt-diagnostic-marker/);
});
