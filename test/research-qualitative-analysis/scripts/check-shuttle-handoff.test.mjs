import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const skill = new URL("../../../skills/research-qualitative-analysis/", import.meta.url);
const script = fileURLToPath(new URL("scripts/check-shuttle-handoff.mjs", skill));
const memoUrl = new URL("assets/shuttle-memo.json", skill);
const memoBytes = readFileSync(memoUrl);
const evidenceBytes = readFileSync(new URL("assets/shuttle-excerpts.json", skill));
const hash = value => createHash("sha256").update(value).digest("hex");

function run(args = [], input) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", input, timeout: 10000 });
  assert.ifError(result.error);
  return result;
}

function reject(input, message) {
  const result = run(["-"], input);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, message);
  assert.equal(result.stdout, "");
}

function changed(update) {
  const memo = JSON.parse(memoBytes);
  update(memo);
  return JSON.stringify(memo);
}

test("resolves both competing readings and the counterexample against the bundled excerpts", () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  const source = JSON.parse(evidenceBytes);
  assert.equal(receipt.status, "declared-links-checked");
  assert.equal(receipt.approach, "reflexive-thematic-analysis");
  assert.equal(receipt.evidenceRevision, source.revision);
  assert.equal(receipt.evidenceSha256, hash(evidenceBytes));
  assert.equal(receipt.memoSha256, hash(memoBytes));
  assert.deepEqual(receipt.readings.map(reading => reading.id), ["delay-frustration", "timetable-distrust"]);
  assert.notEqual(receipt.readings[0].interpretation, receipt.readings[1].interpretation);
  assert.notEqual(receipt.readings[0].position, receipt.readings[1].position);
  assert.deepEqual(receipt.negativeCases.map(row => row.id), ["successful-flexible-trip"]);
  assert.equal(receipt.theme.decision, "narrowed");
  assert.match(receipt.scope, /not the validity/);
  for (const [row, excerpt] of [
    [receipt.readings[0], source.excerpts[0]], [receipt.readings[1], source.excerpts[0]],
    [receipt.negativeCases[0], source.excerpts[1]],
  ]) {
    assert.deepEqual(row.evidence, { excerptId: excerpt.id, sourceId: excerpt.sourceId,
      locator: excerpt.locator, excerptSha256: hash(excerpt.text), excerpt: excerpt.text });
  }
});

test("accepts an explicitly selected synthetic memo and a revised theme via stdin", () => {
  const file = run([fileURLToPath(memoUrl)]);
  assert.equal(file.status, 0, file.stderr);
  const input = changed(memo => {
    memo.memoRevision = "shuttle-memo-v2";
    memo.theme.decision = "split";
    memo.theme.statement = 'Separate the experience of waiting from trusting the timetable: "flexible" riders could still travel.';
    memo.theme.rationale = "The same delay need not affect transfer planning and travel completion the same way.";
  });
  const result = run(["-"], input);
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.memoRevision, "shuttle-memo-v2");
  assert.equal(receipt.memoSha256, hash(input));
  assert.equal(receipt.theme.decision, "split");
});

test("rejects a stale revision or non-exact locator", () => {
  reject(changed(memo => { memo.evidenceRevision = "shuttle-excerpts-v0"; }), /name the bundled shuttle evidence revision exactly/);
  reject(changed(memo => { memo.readings[0].link.locator += " "; }), /delay-frustration: expected the exact excerpt ID and locator/);
});

test("rejects a dropped reading, a dropped counterexample or a wrong substitute", () => {
  reject(changed(memo => { memo.readings.pop(); }), /preserve both competing readings/);
  // Theme prose still mentions the flexible trip; an actual negative-case link is required.
  reject(changed(memo => { memo.negativeCases = []; }), /successful-flexible-trip: memo must retain the known counterexample/);
  reject(changed(memo => { memo.negativeCases[0].link = memo.readings[0].link; }),
    /successful-flexible-trip: expected the exact excerpt ID and locator/);
});

test("rejects duplicate JSON keys, including escaped equivalents in a nested link", () => {
  const input = memoBytes.toString("utf8");
  reject(input.replace('"schemaVersion": 1', '"schemaVersion": 2, "schemaVersion": 1'), /duplicate JSON key/);
  reject(input.replace('"locator": "interview 02', '"loc\\u0061tor": "stale", "locator": "interview 02'), /duplicate JSON key/);
});

test("rejects oversized or over-nested memo input", () => {
  reject(" ".repeat(32 * 1024 + 1), /exceeds 32 KiB/);
  reject("[".repeat(33) + "0" + "]".repeat(33), /nesting exceeds 32 levels/);
});
