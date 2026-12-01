import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { replaySyntheticSettings, syntheticSettings } from "../../../skills/research-package-release-review/scripts/check-redacted-config-precedence-replay.mjs";

const program = fileURLToPath(new URL("../../../skills/research-package-release-review/scripts/check-redacted-config-precedence-replay.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [program, ...args], { encoding: "utf8" });

const expected = {
  scope: "Fictional settings only; no host settings inspected or changed; runtime state not assessed.",
  counts: { "precedence-conflict": 1, "shadowed-instruction": 1, "unapproved-component": 1 },
  findings: [
    { code: "precedence-conflict", location: { layer: "project", line: 1 }, related: { layer: "global", line: 1 } },
    { code: "shadowed-instruction", location: { layer: "global", line: 2 }, related: { layer: "project", line: 2 } },
    { code: "unapproved-component", location: { layer: "project", line: 3 } },
  ],
};

test("fixed fictional settings yield exactly three located redacted findings", () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout, `${JSON.stringify(expected, null, 2)}\n`);
  assert.deepEqual(replaySyntheticSettings(), expected);
});

test("either layer rejects a same-size byte change before replay without echoing bytes", () => {
  const global = Buffer.from(syntheticSettings.global);
  const project = Buffer.from(syntheticSettings.project);
  assert.deepEqual(replaySyntheticSettings(global, project), expected);
  const changed = bytes => {
    const copy = Buffer.from(bytes);
    copy[0] = 0x21;
    return copy;
  };
  assert.throws(() => replaySyntheticSettings(changed(global), project), { message: "Synthetic fixture pin mismatch (global)." });
  assert.throws(() => replaySyntheticSettings(global, changed(project)), { message: "Synthetic fixture pin mismatch (project)." });
});

test("noncanonical fixture size and non-buffer input are rejected", () => {
  assert.throws(() => replaySyntheticSettings(Buffer.concat([Buffer.from(syntheticSettings.global), Buffer.from("\n")])), {
    message: "Synthetic fixture pin mismatch (global).",
  });
  assert.throws(() => replaySyntheticSettings(syntheticSettings.global), { message: "Synthetic fixture pin mismatch (global)." });
});

test("CLI rejects arguments without reading or echoing them", () => {
  const result = run("fictional-argument-marker");
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "This replay accepts no arguments; it uses fixed fictional settings only.\n");
});
