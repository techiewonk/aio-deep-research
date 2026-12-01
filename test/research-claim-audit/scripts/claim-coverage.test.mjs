import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const bundle = new URL("../../../skills/research-claim-audit/", import.meta.url);
const cli = fileURLToPath(new URL("scripts/claim-coverage.mjs", bundle));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "aio-claim-coverage-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = JSON.parse(await readFile(new URL("assets/claim-worklist.json", bundle), "utf8"));
  async function run(status) {
    const file = join(dir, "claims.json");
    await writeFile(file, JSON.stringify(input));
    const result = spawnSync(process.execPath, [cli, file], { encoding: "utf8" });
    assert.equal(result.status, status, result.stderr);
    return JSON.parse(result.stdout);
  }
  return { input, run };
}

const judgment = (report, claimId, evidenceId, value = "supports", reviewerId = "reviewer-a") => ({
  claimId, evidenceId, reviewerId, judgment: value,
  claimSha256: report.claims.find(row => row.id === claimId).claimSha256,
  evidenceSha256: report.evidenceDigests.find(row => row.id === evidenceId).sha256,
});

test("metadata and plans do not count as support for a manuscript's result claims", async t => {
  const { input, run } = await setup(t);
  assert.equal(input.evidence[0].contentSha256, sha(await readFile(new URL("assets/synthetic-result.json", bundle))));
  input.evidence.push({ id: "plan-a", kind: "plan", locator: "planned total", sourceRevision: "plan-v1", access: "available", contentSha256: sha("plan") });
  const template = await run(1);
  input.reviews = [judgment(template, "claim-a", "plan-a"), judgment(template, "claim-b", "source-b")];
  const blocked = await run(1);
  assert.equal(blocked.status, "not-ready");
  assert.deepEqual(blocked.claims.map(row => row.reviews[0].status), ["ineligible-evidence", "ineligible-evidence"]);
});

test("current support cannot hide a contradiction or survive an edited claim", async t => {
  const { input, run } = await setup(t);
  input.evidence[1] = { ...input.evidence[1], access: "available", contentSha256: sha("synthetic held passage") };
  const template = await run(1);
  input.reviews = [judgment(template, "claim-a", "result-a"), judgment(template, "claim-b", "source-b")];
  assert.equal((await run(0)).status, "coverage-recorded");

  input.reviews.push(judgment(template, "claim-a", "result-a", "contradicts", "reviewer-b"));
  assert.equal((await run(1)).claims[0].status, "review-finding-open");
  input.claims[0].text = "The synthetic total was four.";
  const stale = await run(1);
  assert.equal(stale.claims[0].status, "review-needed");
  assert.ok(stale.claims[0].reviews.every(row => row.status === "stale"));
});
