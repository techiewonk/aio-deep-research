import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cli = fileURLToPath(new URL("../../../skills/research-data-quality-audit/scripts/probe-data.mjs", import.meta.url));
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), "aio-data-probe-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return async function run(format, contents, ...args) {
    const file = join(dir, "records.txt");
    await writeFile(file, contents);
    return spawnSync(process.execPath, [cli, format, file, ...args], { encoding: "utf8" });
  };
}

test("CSV handles quotes and line breaks while suppressing values and names by default", async t => {
  const run = await setup(t);
  const data = 'private-label,number,flag\r\n"secret,\nrow",01,true\r\n"another ""word""",,false';
  const result = await run("csv", data);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /secret|another|private-label/);
  const report = JSON.parse(result.stdout);
  assert.equal(report.inputSha256, createHash("sha256").update(data).digest("hex"));
  assert.equal(report.rows, 2);
  assert.deepEqual(report.columns, [
    { column: 1, missing: 0, types: { string: 2 } },
    { column: 2, missing: 1, types: { "number-like": 1 } },
    { column: 3, missing: 0, types: { "boolean-like": 2 } },
  ]);
  const withLabels = await run("csv", data, "--show-fields");
  assert.equal(JSON.parse(withLabels.stdout).columns[0].name, "private-label");
  assert.doesNotMatch(withLabels.stdout, /secret|another/);
});

test("NDJSON includes absent counts, hides nested content, and fails closed on malformed or oversized input", async t => {
  const run = await setup(t);
  const data = '{"choice":{"secret-value":17}}\n{"choice":null,"count":10}\n{"count":11}';
  const result = await run("ndjson", data);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /secret-value/);
  assert.deepEqual(JSON.parse(result.stdout).columns, [
    { column: 1, missing: 2, types: { object: 1 } },
    { column: 2, missing: 1, types: { number: 2 } },
  ]);
  const malformed = await run("ndjson", "secret-parse-text");
  assert.equal(malformed.status, 1);
  assert.match(malformed.stderr, /Invalid JSON on line 1/);
  assert.doesNotMatch(malformed.stderr, /secret-parse-text/);
  const duplicate = await run("ndjson", '{"nested":{"private-key":1,"private-\\u006bey":2}}');
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /Duplicate object key on line 1/);
  assert.doesNotMatch(duplicate.stderr, /private/);
  const nonJsonBlank = await run("ndjson", '{"count":1}\n ');
  assert.equal(nonJsonBlank.status, 1);
  assert.match(nonJsonBlank.stderr, /Invalid JSON on line 2/);
  const oversized = await run("csv", "a".repeat(512 * 1024 + 1));
  assert.equal(oversized.status, 1);
  assert.match(oversized.stderr, /512 KiB/);
});
