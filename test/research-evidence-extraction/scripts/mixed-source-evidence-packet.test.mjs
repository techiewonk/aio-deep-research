import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../../skills/research-evidence-extraction/scripts/mixed-source-evidence-packet.mjs", import.meta.url));
const text = "Toy 🎈 guide\n";
const table = "color\tcount\r\nteal\t7\r\n";
// Original 1×1 PNG, one teal pixel (RGB 18, 93, 122).
const figure = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63108aad0200016e00ea3e828f0a0000000049454e44ae426082", "hex");
const checked = (decisionKey, sourceClass, path, sha256, locator) => ({
  decisionKey, sourceId: `toy-${decisionKey}`, sourceClass, captureState: "checked",
  metadata: { title: `Toy ${decisionKey}`, capturedOn: "2026-01-02", queryId: "toy-query" },
  held: { path, sha256, locator },
});
const items = [
  checked("text", "official-documentation", "guide.txt", "b214186705413a843e2667d8e877e6d7601cd920a51b4174d0ddfa27e8de0e7d", { type: "text-span", start: 4, end: 7 }),
  checked("table", "scholarly", "held/counts.tsv", "5e9733d5570158c8756bfa43be193368a8b8ab76cb6266ca1e2b3d980d763d03", { type: "tsv-cell", row: 2, column: 2 }),
  checked("figure", "practitioner-report", "pixel.png", "087aa9fb0a9bf0d239057d2e9a0ec5861eaba8923edafd164de5cfe5952c9dde", { type: "whole-figure" }),
];

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "mixed-evidence-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "held"));
  writeFileSync(join(root, items[0].held.path), text);
  writeFileSync(join(root, items[1].held.path), table);
  writeFileSync(join(root, items[2].held.path), figure);
  const manifest = join(root, "manifest.json");
  const invoke = () => spawnSync(process.execPath, [cli, manifest], { encoding: "utf8", timeout: 10_000 });
  return { root, manifest, invoke, run: (rows = items) => {
    writeFileSync(manifest, JSON.stringify({ schemaVersion: 1, items: rows }));
    return invoke();
  } };
}

function packet(run) {
  const result = run();
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.supportAssessment, "not-performed");
  return output.items;
}

function unresolved(item, reason) {
  assert.equal(item.status, "unresolved");
  assert.ok(item.limitations.includes(reason));
  assert.ok(!Object.hasOwn(item, "selection"));
}

test("pins exact bytes and locators for a mixed held packet without judging support", t => {
  const { run } = setup(t);
  const captures = [...items,
    { ...items[2], decisionKey: "snippet", captureState: "snippet-only" },
    { ...items[1], decisionKey: "truncated", captureState: "truncated" },
    { ...items[2], decisionKey: "similar", captureState: "similarity-only" },
    { ...items[0], decisionKey: "failed-query", captureState: "failed", held: null,
      metadata: { queryId: "toy-retrieval-failed", capturedOn: null } },
  ];
  const replay = () => run(captures);
  const rows = packet(replay);
  assert.deepEqual(packet(replay), rows);
  const available = rows.slice(0, 3);
  const sizes = [Buffer.byteLength(text), Buffer.byteLength(table), figure.length];
  assert.deepEqual(available.map(item => item.pinnedSnapshot), items.map(({ held }, i) => ({ ...held, byteLength: sizes[i] })));
  assert.deepEqual(available.map(item => item.sourceClass), ["official-documentation", "scholarly", "practitioner-report"]);
  assert.deepEqual(available.map(item => item.status), ["available", "available", "available"]);
  assert.deepEqual(available.map(item => item.selection), ["🎈 g", "7", undefined]);
  for (const [index, status] of ["snippet-only", "truncated", "similarity-only", "failed"].entries()) {
    unresolved(rows[index + 3], status);
  }
  assert.equal(rows.at(-1).metadata.queryId, "toy-retrieval-failed");
  assert.equal(rows.at(-1).pinnedSnapshot, null);
});

test("a changed item can't reuse its requested pin; a missing figure stays unresolved", t => {
  const { root, run } = setup(t);
  writeFileSync(join(root, items[1].held.path), table.replace("7", "8")); // same byte length
  rmSync(join(root, items[2].held.path));
  const [guide, counts, pixel] = packet(run);
  assert.equal(guide.status, "available");
  unresolved(counts, "digest-mismatch");
  unresolved(pixel, "missing-file");
  for (const [row, input] of [[counts, items[1]], [pixel, items[2]]]) {
    assert.deepEqual(row.requestedSnapshot, input.held);
    assert.equal(row.pinnedSnapshot, null);
  }
});

test("descriptive metadata and non-checked captures cannot become available evidence", t => {
  const { run } = setup(t);
  const states = ["unreviewed", "snippet-only", "truncated", "similarity-only"];
  const metadata = { title: "Toy pixel", publishedOn: null, queryId: "toy-query", seedRef: "https://example.invalid/toy-seed" };
  const rows = packet(() => run([
    ...states.map(captureState => ({ ...items[2], decisionKey: captureState, captureState, metadata })),
    { ...items[2], decisionKey: "metadata", captureState: "metadata-only", metadata, held: null },
    { ...items[2], decisionKey: "unavailable", captureState: "unavailable", held: null },
  ]));
  states.forEach((state, i) => {
    unresolved(rows[i], state);
    assert.equal(rows[i].pinnedSnapshot.sha256, items[2].held.sha256);
  });
  unresolved(rows[4], "metadata-only");
  assert.deepEqual(rows[4].metadata, metadata);
  assert.equal(rows[4].pinnedSnapshot, null);
  unresolved(rows[5], "unavailable");
});

test("rejects duplicate decision keys, traversal and malformed locators before emitting a packet", t => {
  const { run } = setup(t);
  for (const [input, message] of [
    [[items[0], { ...items[1], decisionKey: items[0].decisionKey }], /Duplicate decision key/],
    [[{ ...items[0], held: { ...items[0].held, path: "../guide.txt" } }], /Invalid evidence item/],
    [[{ ...items[0], held: { ...items[0].held, locator: { type: "page", page: 1 } } }], /Invalid evidence item/],
  ]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
    assert.equal(result.stdout, "");
  }
});

test("rejects unusable locators, oversized files and non-regular artifacts", t => {
  const { root, manifest, invoke, run } = setup(t);
  writeFileSync(join(root, items[1].held.path), Buffer.alloc(1024 * 1024 + 1));
  rmSync(join(root, items[2].held.path));
  mkdirSync(join(root, items[2].held.path));
  const [span, counts, pixel] = packet(() => run([
    { ...items[0], held: { ...items[0].held, locator: { type: "text-span", start: 1, end: 200 } } },
    ...items.slice(1),
  ]));
  unresolved(span, "locator-out-of-bounds");
  unresolved(counts, "file-too-large");
  unresolved(pixel, "not-regular-file");
  assert.ok([span, counts, pixel].every(row => row.pinnedSnapshot === null));
  writeFileSync(manifest, Buffer.alloc(64 * 1024 + 1));
  const result = invoke();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /file-too-large/);
  assert.equal(result.stdout, "");
});
