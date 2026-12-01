import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("../../../skills/research-flow-diagrams/scripts/serial-flow.mjs", import.meta.url));

test("flow renders conserved counts and refuses a broken handoff", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-flow-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const file = join(temp, "screening.json");
  const evaluate = async stages => {
    await writeFile(file, JSON.stringify({ schemaVersion: 1, stages }));
    return spawnSync(process.execPath, [script, file], { encoding: "utf8" });
  };
  const initial = { label: "Records screened", received: 8, removed: 3, continued: 5 };
  const next = { label: "Full texts assessed", received: 5, removed: 2, continued: 3 };
  const rendered = await evaluate([initial, next]);
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.match(rendered.stdout, /stage0 -->\|5 continued\| stage1/);
  assert.match(rendered.stdout, /Continued: 3/);
  const conflict = await evaluate([initial, { ...next, received: 6, continued: 4 }]);
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /does not reconcile/);
  assert.equal(conflict.stdout, "");
  const bad = await evaluate([{ ...initial, continued: 4 }]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /received = removed \+ continued/);
});
