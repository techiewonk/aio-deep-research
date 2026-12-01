import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const bundle = new URL("../../../skills/research-bibliography-management/", import.meta.url);
const script = fileURLToPath(new URL("scripts/reconcile-identities.mjs", bundle));
const fixture = new URL("assets/identity-fixture.json", bundle);
const run = file => spawnSync(process.execPath, [script, fileURLToPath(file)], { encoding: "utf8" });

test("reconciles strong duplicate identities and preserves conflicting or weak matches", async () => {
  const result = run(fixture);
  assert.equal(result.status, 0, result.stderr);
  const checked = JSON.parse(result.stdout);
  assert.equal(checked.inputSha256, createHash("sha256").update(await readFile(fixture)).digest("hex"));
  assert.deepEqual(checked.counts, { input: 7, retained: 6, duplicate: 1 });
  assert.equal(checked.merged.length, 1);
  assert.equal(checked.merged[0].keptId, "export-a");
  assert.deepEqual(checked.merged[0].duplicateIds, ["export-b"]);
  assert.deepEqual(checked.unresolved, [
    { recordIds: ["conflict-a", "conflict-b"], reasons: ["conflicting-doi"] },
    { recordIds: ["draft", "update"], reasons: ["different-or-unverified-version"] },
  ]);
  assert.ok(checked.titleYearCandidates.some(group => group.includes("title-only") && group.includes("conflict-a")));
});

test("a transitive identifier bridge cannot hide conflicts", async t => {
  const dir = await mkdtemp(join(tmpdir(), "aio-identities-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "bridge.json");
  const common = { title: "Synthetic findings", year: 2023, version: "v1" };
  await writeFile(file, JSON.stringify({ schemaVersion: 1, records: [
    { ...common, id: "first", doi: "10.99999/one" },
    { ...common, id: "bridge", doi: "10.99999/one", pmid: "123" },
    { ...common, id: "last", doi: "10.99999/two", pmid: "123" },
  ] }));
  const result = spawnSync(process.execPath, [script, file], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const checked = JSON.parse(result.stdout);
  assert.deepEqual(checked.counts, { input: 3, retained: 3, duplicate: 0 });
  assert.deepEqual(checked.unresolved, [{ recordIds: ["first", "bridge", "last"], reasons: ["conflicting-doi"] }]);
});
