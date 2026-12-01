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
const checker = script("check-held-priority-family-and-claim-locators");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const exact = value => Buffer.from(JSON.stringify(value));
const packetPin = "96dc11d0aed1c7727337a685d3adf1af3ef7764803793c80df89eff87b5c4d0c";
const comparisonPin = "efd1a7862bb2e893d94b70cb74e85ae947edea126f150b4ed497c3457927e443";
const doc = (publicationId, priorities, claims) => ({ publicationId, title: "Desk tray", priorities,
  claims: claims.map(([number, text]) => ({ number, text })) });
const fixtures = [
  [doc("toy-b", ["toy-p2", "toy-p1"], [[1, "A tray with a flat base."], [7, "A tray with a sliding divider."]]),
    "fcb7f12befecfc37b2a036395a40e3666a460df3fe203295c5e8e28fc5b6a808", 189],
  [doc("toy-c", ["toy-p1"], [[1, "A tray with a rubber foot."]]),
    "6e11402b333f06a4be7366c899a55e1ea324acfe5d28576d153c89e1a8040e98", 129],
  [doc("toy-a", ["toy-p1", "toy-p2"], [[1, "A tray with a raised rim."]]),
    "c1ca0aeeb479b079a7ccff090f9f29d93aad1111798ab7063620c49b387c552a", 137],
];
const request = { schemaVersion: 1, focusPublicationId: "toy-a", features: [
  { feature: "raised rim", locator: { publicationId: "toy-a", claimNumber: 1 } },
  { feature: "sliding divider", locator: { publicationId: "toy-b", claimNumber: 7 } },
  { feature: "rubber foot", locator: null },
] };

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "held-priority-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const manifestPath = join(dir, "manifest.json");
  const items = fixtures.map(([record, sha256, end]) => {
    const sourceId = record.publicationId;
    const path = `${sourceId}.txt`;
    writeFileSync(join(dir, path), exact(record));
    return { decisionKey: sourceId, sourceId, sourceClass: "other", captureState: "checked",
      held: { path, sha256, locator: { type: "text-span", start: 0, end } } };
  });
  const writeManifest = () => writeFileSync(manifestPath, exact({ schemaVersion: 1, items }));
  writeManifest();
  const run = (path, args, input) => spawnSync(process.execPath, [path, manifestPath, ...args], { input, timeout: 15_000 });
  return { dir, items, writeManifest, replay: () => run(replay, []),
    check: (bytes = exact(request), packet = packetPin, pin = comparisonPin) => run(checker, [packet, pin], bytes) };
}

function success(result) {
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  return JSON.parse(result.stdout);
}
function rejected(result, reason) {
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr.toString());
  assert.match(result.stderr.toString(), reason);
  assert.equal(result.stdout.length, 0);
}

test("groups exact priority sets and locates two claims without promoting an outsider hit", t => {
  const { replay, check } = setup(t);
  const raw = replay();
  const packet = success(raw);
  assert.equal(sha(raw.stdout), packetPin);
  assert.equal(sha(exact(request)), comparisonPin);
  const result = check();
  const report = success(result);
  assert.deepEqual(check().stdout, result.stdout);
  const [b, c, a] = packet.items;
  const member = row => ({ publicationId: row.sourceId, title: "Desk tray", held: row.pinnedSnapshot });
  assert.deepEqual(report, {
    schemaVersion: 1, kind: "held-priority-family-and-claim-locators", packetSha256: packetPin,
    comparisonSha256: comparisonPin, search: "not-performed", legalAssessment: "not-performed",
    publicationCount: 3, familyCount: 2, families: [
      { priorities: ["toy-p1", "toy-p2"], members: [member(b), member(a)] },
      { priorities: ["toy-p1"], members: [member(c)] },
    ], focusPublicationId: "toy-a", features: [
      { ...request.features[0], status: "located", claimText: "A tray with a raised rim.", held: a.pinnedSnapshot },
      { ...request.features[1], status: "located", claimText: "A tray with a sliding divider.", held: b.pinnedSnapshot },
      { ...request.features[2], status: "unresolved" },
    ],
  });
});

test("rejects changed same-length held and comparison bytes against fixed pins", t => {
  const { dir, check } = setup(t);
  const changed = Buffer.from(exact(request).toString().replace("raised rim", "raised lip"));
  assert.equal(changed.length, exact(request).length);
  rejected(check(changed), /Comparison SHA-256 mismatch/);
  writeFileSync(join(dir, "toy-a.txt"), exact(fixtures[2][0]).toString().replace("raised rim", "raised lip"));
  rejected(check(), /packet SHA-256 mismatch/);
});

test("re-pinning cannot excuse malformed comparison input or an incorrect locator", t => {
  const { check } = setup(t);
  const verify = (bytes, reason) => rejected(check(bytes, packetPin, sha(bytes)), reason);
  verify(Buffer.from('{"schemaVersion":1,"schemaVersion":1}'), /duplicate keys/);
  verify(Buffer.from([0xc3, 0x28]), /encoded data/);
  verify(Buffer.alloc(16 * 1024 + 1), /exceeds 16 KiB/);
  for (const [mutate, reason] of [
    [r => { r.features[0].locator.publicationId = "toy-b"; }, /exact phrase/],
    [r => { r.features[1].locator.claimNumber = 8; }, /exact phrase/],
    [r => { r.features[2].locator = { publicationId: "toy-c", claimNumber: 1 }; }, /focus family/],
    [r => { r.features[0].feature = "aised rim"; }, /exact phrase/],
    [r => { r.features[0].locator.claimNumber = "1"; }, /Invalid numbered-claim locator/],
    [r => { r.features.push(r.features[0]); }, /duplicate feature/],
    [r => { r.clearance = true; }, /Invalid comparison request/],
  ]) {
    const changed = structuredClone(request);
    mutate(changed);
    verify(exact(changed), reason);
  }
});

test("fails closed on ambiguous claims, priorities and partial records even with matching pins", t => {
  const { dir, items, writeManifest, replay, check } = setup(t);
  const original = exact(fixtures[2][0]);
  function verify(bytes, end, reason) {
    writeFileSync(join(dir, "toy-a.txt"), bytes);
    items[2].held.sha256 = sha(bytes);
    items[2].held.locator.end = end;
    writeManifest();
    const raw = replay();
    success(raw);
    rejected(check(exact(request), sha(raw.stdout)), reason);
  }
  verify(original, original.length - 1, /whole-publication record/);
  for (const [mutate, reason] of [
    [d => { d.claims.push(d.claims[0]); }, /duplicate numbered claim/],
    [d => { d.priorities.push(d.priorities[0]); }, /exact priority identifiers/],
  ]) {
    const changed = structuredClone(fixtures[2][0]);
    mutate(changed);
    const bytes = exact(changed);
    verify(bytes, bytes.length, reason);
  }
  const duplicateTitle = Buffer.from(original.toString().replace('"title":', '"title":"Desk tray","title":'));
  verify(duplicateTitle, duplicateTitle.length, /duplicate keys/);
});
