import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = name => fileURLToPath(new URL(`../../skills/research-evidence-extraction/scripts/${name}.mjs`, import.meta.url));
const replay = script("mixed-source-evidence-packet");
const checker = script("check-held-discussion-attribution");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const exact = value => Buffer.from(JSON.stringify(value));
// Independently retained pins, not computed by the checker invocation.
const packetPin = "7f5f8e23e742e1199165643e5e85217f43fbf76eb4108cb339afe0dcf4f21e43";
const declarationsPin = "bcc70697018d25f5d867432a5a95aaaf8357979bb12eb6b65cec6e3212087eb7";
const files = {
  "paper.txt": ["Toy paper: one labeled bin.\n", "36b596151dac0bd4316e969277a9e07f24f750eb9e4c3c6e25959d257df40ab2", 28],
  "guide.txt": ["Guide: amber is an optional label.\n", "f761576f600b6e61e92d81fbd685b15e76d97fdedcb70fd3c37d22b80b2413fd", 34],
  "related.txt": ["Similar toy: another label.\n", "007443f5ec79e1bd49ef6c57a1a1561e81f58dfb313ca8d7d158a5137899d78e", 27],
  "thread.txt": ["The guide requires amber labels.\n", "234424b94e8c714affa0d2fdcb2aa85142f046055a2d12e9b6c932839012469f", 32],
  "snippet.txt": ["Hint: a label was spotted.\n", "8cad32d3476d2dad8589778ae74a2f2d74ace537efd74b0362f9d2527c104cd8", 26],
};
const item = (decisionKey, sourceClass, captureState, metadata, path) => ({
  decisionKey, sourceId: `toy-${decisionKey}`, sourceClass, captureState, metadata,
  held: path ? { path, sha256: files[path][1], locator: { type: "text-span", start: 0, end: files[path][2] } } : null,
});
const ref = name => `https://example.invalid/toy/${name}`;
const metadata = (name, queryId, publishedOn = null) => ({ sourceRef: ref(name), queryId, capturedOn: "2026-01-02", publishedOn });
const manifest = { schemaVersion: 1, items: [
  item("paper", "scholarly", "checked", metadata("paper", "toy-scholarly"), "paper.txt"),
  item("guide", "official-documentation", "checked", metadata("guide", "toy-primary"), "guide.txt"),
  item("related", "scholarly", "similarity-only", { ...metadata("related", "toy-seeded"), seedRef: ref("paper") }, "related.txt"),
  item("thread", "practitioner-report", "truncated", metadata("thread", "toy-post-one", "2025-12-31"), "thread.txt"),
  item("posting-index", "practitioner-report", "metadata-only", metadata("posting-index", "toy-post-two")),
  item("snippet", "practitioner-report", "snippet-only", metadata("snippet", "toy-snippet"), "snippet.txt"),
  item("unavailable", "official-documentation", "unavailable", metadata("unavailable", "toy-unavailable")),
  item("failed", "scholarly", "failed", { queryId: "toy-failed", capturedOn: null }),
] };
const declarations = {
  schemaVersion: 1, platformWindow: "unobserved",
  similarityLinks: [{ seedKey: "paper", hitKey: "related", queryId: "toy-seeded" }],
  postings: [
    { postKey: "thread", queryId: "toy-post-one", assertion: "The guide requires amber labels.", unseenReplies: "unknown", primaryGuideKey: "guide" },
    { postKey: "posting-index", queryId: "toy-post-two", assertion: "Blue labels are mandatory.", unseenReplies: "unknown", primaryGuideKey: null },
  ],
};

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "held-discussion-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, [text]] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const path = join(dir, "manifest.json");
  const writeManifest = spec => writeFileSync(path, exact(spec));
  writeManifest(manifest);
  const run = (scriptPath, args, input) => spawnSync(process.execPath, [scriptPath, path, ...args], { input, timeout: 15_000 });
  return { dir, writeManifest, replay: () => run(replay, []), check: (bytes = exact(declarations), packet = packetPin, pin = declarationsPin) =>
    run(checker, [packet, pin], bytes) };
}

function success(result) {
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  return JSON.parse(result.stdout);
}

function fails(result, reason) {
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr.toString());
  assert.match(result.stderr.toString(), reason);
  assert.equal(result.stdout.length, 0);
}

test("replays separately pinned source classes, locators and capture limits; checks declared attribution only", t => {
  const { replay, check } = setup(t);
  const direct = replay();
  const packet = success(direct);
  assert.equal(sha(direct.stdout), packetPin);
  assert.equal(sha(exact(declarations)), declarationsPin);
  const result = check();
  const summary = success(result);
  assert.deepEqual(check().stdout, result.stdout);
  assert.deepEqual(summary.packet, packet);
  assert.equal(summary.packetSha256, packetPin);
  assert.equal(summary.declarationsSha256, declarationsPin);
  assert.equal(summary.supportAssessment, "not-performed");
  assert.equal(summary.attributionAssessment, "declared-only");
  assert.equal(summary.platformWindow, "unobserved");
  assert.deepEqual(summary.postings, declarations.postings.map((post, i) => ({ ...post,
    captureState: ["truncated", "metadata-only"][i], publishedOn: ["2025-12-31", null][i],
    attribution: "declared", verification: "not-performed",
  })));
  assert.deepEqual(summary.similarityLinks, declarations.similarityLinks);
  const [paper, guide, related, thread, index, snippet, unavailable, failed] = packet.items;
  assert.deepEqual([paper.sourceClass, guide.sourceClass, thread.sourceClass], ["scholarly", "official-documentation", "practitioner-report"]);
  assert.equal(related.metadata.seedRef, paper.metadata.sourceRef);
  assert.equal(related.metadata.sourceRef, ref("related"));
  assert.equal(related.metadata.queryId, "toy-seeded");
  for (const [i, row] of packet.items.entries()) {
    const input = manifest.items[i];
    assert.deepEqual(row.metadata, input.metadata);
    assert.deepEqual(row.requestedSnapshot, input.held);
    assert.deepEqual(row.pinnedSnapshot, input.held && { ...input.held, byteLength: Buffer.byteLength(files[input.held.path][0]) });
  }
  assert.equal(paper.selection, "Toy paper: one labeled bin.\n");
  assert.equal(guide.status, "available");
  assert.equal(guide.selection, "Guide: amber is an optional label.");
  assert.notEqual(guide.selection, summary.postings[0].assertion);
  for (const [row, state] of [[related, "similarity-only"], [thread, "truncated"], [index, "metadata-only"],
    [snippet, "snippet-only"], [unavailable, "unavailable"], [failed, "failed"]]) {
    assert.equal(row.captureState, state);
    assert.equal(row.status, "unresolved");
    assert.deepEqual(row.limitations, row.pinnedSnapshot ? [state] : [state, "no-held-snapshot"]);
    assert.ok(!Object.hasOwn(row, "selection"));
  }
  assert.equal(failed.metadata.queryId, "toy-failed");
});

test("rejects same-length capture and declaration changes against independently retained pins", t => {
  const { dir, check } = setup(t);
  const changed = Buffer.from(exact(declarations).toString().replace("requires", "endorses"));
  assert.equal(changed.length, exact(declarations).length);
  fails(check(changed), /declarations SHA-256 mismatch/);
  writeFileSync(join(dir, "guide.txt"), files["guide.txt"][0].replace("amber", "green"));
  fails(check(), /packet SHA-256 mismatch/);
});

test("rejects malformed, ambiguous and contradictory declarations even when re-pinned", t => {
  const { check } = setup(t);
  const declarationCheck = (bytes, reason) => fails(check(bytes, packetPin, sha(bytes)), reason);
  declarationCheck(Buffer.from('{"schemaVersion":1,"schemaVersion":1}'), /compact JSON.stringify/);
  declarationCheck(Buffer.from([0xc3, 0x28]), /encoded data/);
  declarationCheck(Buffer.alloc(16 * 1024 + 1), /exceed 16 KiB/);
  for (const [mutate, reason] of [
    [d => { d.platformWindow = "covered"; }, /unobserved platform window/],
    [d => { d.similarityLinks[0].seedKey = "guide"; }, /recorded seed locator/],
    [d => { d.similarityLinks[0].hitKey = "paper"; }, /dedicated pinned similarity-only hit/],
    [d => { d.similarityLinks.push(d.similarityLinks[0]); }, /duplicate similarity link/],
    [d => { d.postings[0].queryId = "toy-post-two"; }, /Posting must identify/],
    [d => { d.postings[0].unseenReplies = "none"; }, /Invalid or duplicate posting/],
    [d => { d.postings[0].primaryGuideKey = "unavailable"; }, /checked, pinned official excerpt/],
    [d => { d.postings[1].primaryGuideKey = "guide"; }, /checked, pinned official excerpt/],
    [d => { d.postings[0].verification = "verified"; }, /Invalid or duplicate posting/],
  ]) {
    const changed = structuredClone(declarations);
    mutate(changed);
    declarationCheck(exact(changed), reason);
  }
});

test("rejects omitted or invalid publication metadata even for re-pinned exact packet replay", t => {
  const { writeManifest, replay, check } = setup(t);
  for (const publishedOn of [undefined, "2025-02-29"]) {
    const changed = structuredClone(manifest);
    changed.items[4].metadata.publishedOn = publishedOn;
    writeManifest(changed);
    const raw = replay();
    success(raw);
    fails(check(exact(declarations), sha(raw.stdout)), /explicit publication metadata/);
  }
});
