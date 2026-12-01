import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const bundle = new URL("../../../skills/research-study-screening/", import.meta.url);
const fixture = new URL("assets/dual-worklist.json", bundle);
const run = (script, file) => spawnSync(process.execPath, [fileURLToPath(new URL(`scripts/${script}`, bundle)), file], { encoding: "utf8" });

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "aio-screen-pairs-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = JSON.parse(await readFile(fixture, "utf8"));
  async function review() {
    const file = join(dir, "worklist.json");
    await writeFile(file, JSON.stringify(input));
    const result = run("review-pairs.mjs", file);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  async function ledger(result) {
    const file = join(dir, "decisions.json");
    await writeFile(file, JSON.stringify(result));
    const counted = run("screening-ledger.mjs", file);
    assert.equal(counted.status, 0, counted.stderr);
    return JSON.parse(counted.stdout);
  }
  return { input, review, ledger };
}

test("pending disagreements suppress flow until adjudicated by a different reviewer", async t => {
  const { input, review, ledger } = await setup(t);
  const draft = await review();
  assert.deepEqual(draft.records.map(row => row.decision), ["include", "pending"]);
  assert.equal(draft.audit[1].code, "adjudication-needed");
  assert.match(draft.audit[1].pairSha256, /^[a-f0-9]{64}$/);
  assert.equal((await ledger(draft)).flow, null);

  const row = input.records[1];
  row.adjudication = { ...row.first, reviewerId: "ReviewER-A", pairSha256: draft.audit[1].pairSha256 };
  assert.equal((await review()).audit[1].code, "adjudicator-not-distinct");
  row.adjudication.reviewerId = "reviewer-c";
  const resolved = await review();
  assert.deepEqual(resolved.records.map(item => item.decision), ["include", "exclude"]);
  const counted = await ledger(resolved);
  assert.deepEqual(counted.counts, { include: 1, exclude: 1, pending: 0 });
  assert.deepEqual(counted.flow.stages.map(item => [item.received, item.removed, item.continued]), [[2, 1, 1]]);

  row.second.reason += " Revised evidence.";
  const stale = await review();
  assert.equal(stale.audit[1].code, "adjudication-context-stale");
  assert.equal((await ledger(stale)).flow, null);
});

test("stale review context and duplicate reviewer IDs stay pending", async t => {
  const { input, review } = await setup(t);
  input.records[0].second.reviewerId = "REVIEWER-A";
  input.records[1].second.protocolRevision = "protocol-old";
  let checked = await review();
  assert.deepEqual(checked.audit.map(row => row.code), ["reviewer-not-distinct", "review-context-stale"]);
  input.stage = "full-text";
  checked = await review();
  assert.deepEqual(checked.records.map(row => row.decision), ["pending", "pending"]);
  assert.ok(checked.audit.every(row => row.code === "review-context-stale"));
  input.records[1].second = null;
  checked = await review();
  assert.equal(checked.audit[1].code, "review-missing");
});
