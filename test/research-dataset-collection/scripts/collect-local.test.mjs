import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../../../skills/research-dataset-collection/scripts/collect-local.mjs", import.meta.url));

test("local acquisition pins bytes and refuses mismatches and overwrites", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-acquisition-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const [source, spec, dest] = ["in.csv", "spec.json", "out.csv"].map(name => join(temp, name));
  const input = "id,value\n1,2\n";
  const digest = createHash("sha256").update(input).digest("hex");
  const base = { source: "synthetic-fixture", revision: "v1", accessTerms: "synthetic evaluation only", split: "unsplit" };
  const run = () => spawnSync(process.execPath, [script, source, spec, dest], { encoding: "utf8" });
  await writeFile(source, input);
  await writeFile(spec, JSON.stringify({ ...base, sha256: "0".repeat(64) }));
  const mismatch = run();
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /do not match/);
  await assert.rejects(readFile(dest), { code: "ENOENT" });
  await writeFile(spec, JSON.stringify({ ...base, sha256: digest }));
  const copied = run();
  assert.equal(copied.status, 0, copied.stderr);
  assert.equal(JSON.parse(copied.stdout).sha256, digest);
  assert.equal(await readFile(dest, "utf8"), input);
  await writeFile(dest, "existing contents");
  const collision = run();
  assert.equal(collision.status, 1);
  assert.match(collision.stderr, /EEXIST/);
  assert.equal(await readFile(dest, "utf8"), "existing contents");
});
