import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = new URL("../../skills/research-evidence-extraction/scripts/", import.meta.url);
const handoff = fileURLToPath(new URL("evidence-coverage-stop-handoff.mjs", scripts));
const packet = fileURLToPath(new URL("mixed-source-evidence-packet.mjs", scripts));
const hash = data => createHash("sha256").update(data).digest("hex");
const json = value => Buffer.from(JSON.stringify(value));
const captures = [
  ["guide", "official-documentation", "checked", "guides", "Toy guide: fold once.", "9d265dd1d11540414ab74c1e29f5c443c91b53d680e0c2a7cf90a13e99486062"],
  ["trial", "scholarly", "checked", "trials", "Toy trial: paper squares.", "bb3eb38034b2e0e407d858808baed6ee543cfa5d5a384afca6e7518c725fc5c1"],
  ["diary", "practitioner-report", "snippet-only", "diaries", "Toy diary: folded twice.", "8c730133c3977297378e2a46a139e0b5e63cbb355be791f9ba30269ddbbc5a9c"],
];
const heldItems = captures.map(([decisionKey, sourceClass, captureState, queryId, text, sha256]) => ({
  decisionKey, sourceId: `toy-${decisionKey}`, sourceClass, captureState,
  metadata: { queryId, capturedOn: "2026-01-02" },
  held: { path: `${decisionKey}.txt`, sha256, locator: { type: "text-span", start: 0, end: text.length } },
}));
const failedItem = { decisionKey: "failed", sourceId: "toy-failure", sourceClass: "practitioner-report",
  captureState: "failed", metadata: { queryId: "unavailable-channel" }, held: null };
const items = [...heldItems, failedItem,
  { ...heldItems[0], decisionKey: "guide-snippet", captureState: "snippet-only" },
  { ...heldItems[2], decisionKey: "diary-truncated", captureState: "truncated" },
  { ...heldItems[2], decisionKey: "diary-related", captureState: "similarity-only" },
  { decisionKey: "guide-unavailable", sourceId: "toy-guide-unavailable", sourceClass: "official-documentation",
    captureState: "unavailable", metadata: { queryId: "guides" }, held: null },
];
const decisions = { schemaVersion: 1, officialDocumentSentinel: "guide", branches: [
  { queryId: "guides", outcome: "results", stopReason: "exhausted" },
  { queryId: "trials", outcome: "results", stopReason: "budget-stop" },
  { queryId: "diaries", outcome: "results", stopReason: "unknown" },
  { queryId: "unavailable-channel", outcome: "provider-failure", stopReason: "unknown" },
  { queryId: "empty-channel", outcome: "zero", stopReason: "exhausted" },
  { queryId: "unattempted-channel", outcome: "unknown", stopReason: "unknown" },
] };
const packetPin = "6c335172f9d0ea8c2b2f90e582aae15887eb4e5eec1ce7481e1713cbb4e15ad8";
const decisionsPin = "9f9c0fb139e7e5622c08f3d492e5870aba242f971a5ff0204efd65dc914c60f7";

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "coverage-stop-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [key, , , , text] of captures) writeFileSync(join(root, `${key}.txt`), text);
  const manifest = join(root, "manifest.json");
  const writeManifest = rows => writeFileSync(manifest, json({ schemaVersion: 1, items: rows }));
  writeManifest(items);
  return {
    root, writeManifest,
    replayPacket: () => {
      const result = spawnSync(process.execPath, [packet, manifest], { timeout: 10_000 });
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr.toString());
      return result.stdout;
    },
    run: ({ input = json(decisions), pinnedPacket = packetPin, pinnedDecisions = decisionsPin } = {}) =>
      spawnSync(process.execPath, [handoff, manifest, pinnedPacket, pinnedDecisions], { input, encoding: "utf8", timeout: 15_000 }),
  };
}

function reject(result, reason) {
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, reason);
  assert.equal(result.stdout, "");
}

function changedDecision(run, change) {
  const copy = structuredClone(decisions);
  change(copy);
  const input = json(copy);
  return run({ input, pinnedDecisions: hash(input) });
}

test("replays a pinned mixed-source handoff without claiming coverage or support", t => {
  const { run, replayPacket } = setup(t);
  const packetBytes = replayPacket();
  assert.deepEqual([hash(packetBytes), hash(json(decisions))], [packetPin, decisionsPin]);
  const first = run();
  assert.ifError(first.error);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(run().stdout, first.stdout);
  const output = JSON.parse(first.stdout);
  assert.equal(output.packetSha256, packetPin);
  assert.equal(output.decisionsSha256, decisionsPin);
  assert.equal(output.coverageAssessment, "not-performed");
  assert.equal(output.packet.supportAssessment, "not-performed");
  assert.equal(output.officialDocumentSentinel, "guide");
  const [guide, trial, diary, failure, snippet, truncated, related, unavailable] = output.packet.items;
  assert.deepEqual(output.packet, JSON.parse(packetBytes));
  assert.deepEqual([guide, trial, diary].map(row => row.sourceClass), captures.map(row => row[1]));
  assert.deepEqual(guide.pinnedSnapshot, { ...items[0].held, byteLength: 21 });
  assert.equal(guide.metadata.capturedOn, "2026-01-02");
  assert.equal(guide.selection, "Toy guide: fold once.");
  assert.equal(trial.status, "available");
  for (const row of [diary, failure, snippet, truncated, related, unavailable]) {
    assert.equal(row.status, "unresolved");
    assert.ok(row.limitations.includes(row.captureState));
    assert.ok(!Object.hasOwn(row, "selection"));
  }
  assert.equal(failure.metadata.queryId, "unavailable-channel");
  assert.equal(failure.pinnedSnapshot, null);
  assert.deepEqual(output.branches, decisions.branches);
});

test("requires the declared sentinel to resolve to exact checked documentation", t => {
  const { root, run, replayPacket, writeManifest } = setup(t);
  for (const key of ["absent", "trial", "guide-snippet", "guide-unavailable"]) {
    reject(changedDecision(run, input => { input.officialDocumentSentinel = key; }), /sentinel must identify checked/);
  }
  writeFileSync(join(root, "guide.txt"), "Toy guide: fold none."); // same length, different bytes
  reject(run(), /Mixed-source packet SHA-256 mismatch/);
  reject(run({ pinnedPacket: hash(replayPacket()) }), /sentinel must identify checked/);
  writeFileSync(join(root, "guide.txt"), captures[0][4]);
  const changed = structuredClone(items);
  changed[0].held.locator.end++;
  writeManifest(changed);
  reject(run({ pinnedPacket: hash(replayPacket()) }), /sentinel must identify checked/);
});

test("rejects changed decision bytes, duplicate keys and contradictory branch accounting", t => {
  const { run, writeManifest } = setup(t);
  reject(run({ input: Buffer.concat([json(decisions), Buffer.from("\n")]) }), /Coverage decisions SHA-256 mismatch/);
  for (const change of [
    input => { input.branches[3].outcome = "zero"; },
    input => { input.branches[3].stopReason = "exhausted"; },
    input => { input.branches[4].outcome = "provider-failure"; },
    input => { input.branches[5].stopReason = "exhausted"; },
  ]) reject(changedDecision(run, change), /Branch decision contradicts/);
  reject(changedDecision(run, input => input.branches.push(input.branches[0])), /Duplicate branch decision key/);
  reject(changedDecision(run, input => input.branches.splice(1, 1)), /Every packet item/);
  writeManifest([...items, { ...items[1], decisionKey: items[0].decisionKey }]);
  reject(run(), /Mixed-source packet rejected: Duplicate decision key/);
});
