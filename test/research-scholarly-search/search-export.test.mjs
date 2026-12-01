import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const bundle = new URL("../../skills/research-scholarly-search/", import.meta.url);
const cli = fileURLToPath(new URL("scripts/check-search-export.mjs", bundle));
const fixture = new URL("assets/search-export.json", bundle);

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "aio-search-export-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = JSON.parse(await readFile(fixture, "utf8"));
  async function run(expected) {
    const file = join(dir, "export.json");
    await writeFile(file, JSON.stringify(input));
    const result = spawnSync(process.execPath, [cli, file], { encoding: "utf8" });
    assert.equal(result.status, expected, result.stderr);
    assert.doesNotMatch(result.stdout, /synthetic no-match topic|known-fixture|expanded private tokens/);
    return JSON.parse(result.stdout);
  }
  return { input, run };
}

test("records a true empty search only after an exact total and terminal page", async t => {
  const { input, run } = await setup(t);
  const checked = await run(0);
  assert.equal(checked.status, "coverage-recorded");
  assert.deepEqual(checked.queries.map(row => row.confirmedEmpty), [false, true]);
  const empty = input.queries[1];
  empty.pages[0].hasMore = true;
  empty.totalKind = "estimate";
  const unverified = await run(1);
  assert.equal(unverified.queries[1].confirmedEmpty, false);
  assert.deepEqual(unverified.queries[1].issues, ["terminal-page-unverified", "exact-total-unknown"]);
});

test("keeps provider translation provenance separate from coverage and query text", async t => {
  const { input, run } = await setup(t);
  const baseline = await run(0);
  assert.equal(baseline.queries[0].providerTranslation, "not-recorded");
  input.queries[0].providerTranslation = { status: "captured", query: "expanded private tokens" };
  input.queries[1].providerTranslation = { status: "unavailable", query: null };
  const captured = await run(0);
  assert.deepEqual(captured.queries.map(row => row.providerTranslation), ["captured", "unavailable"]);
  assert.deepEqual(captured.queries.map(row => row.confirmedEmpty), [false, true]);
  assert.notEqual(captured.inputSha256, baseline.inputSha256);
});

test("retains failed and skipped attempts and rejects incomplete exports even when raw totals match", async t => {
  const { input, run } = await setup(t);
  const query = input.queries[0];
  query.pages[1].recordIds = ["known-fixture-a"];
  const base = { ...input.queries[1], totalKind: "unknown", reportedTotal: null, pages: [] };
  input.queries.push({ ...base, id: "failed", status: "failed", reason: "No usable response" },
    { ...base, id: "skipped", status: "skipped", executedOn: null, reason: "Access unavailable" },
    { ...input.queries[1], id: "partial", status: "partial", reason: "Export terminated early" });
  const blocked = await run(1);
  assert.equal(blocked.status, "not-complete");
  assert.deepEqual(blocked.queries[0].issues, ["duplicate-result-id", "expected-record-missing"]);
  assert.deepEqual(blocked.queries.slice(2).map(row => [row.status, row.retrieved, row.confirmedEmpty]),
    [["failed", null, false], ["skipped", null, false], ["incomplete", 0, false]]);
});
