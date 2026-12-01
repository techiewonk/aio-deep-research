import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = new URL("../../skills/research-evidence-extraction/scripts/", import.meta.url);
const cli = name => fileURLToPath(new URL(`${name}.mjs`, scripts));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const guideSelection = "On 2025-10-06 the west desk opened at 09:00.";
const guide = `🧭 Lantern Hall\r\n${guideSelection}\r\nStaff copy.\r\n`;
const snippet = "Lantern Hall guide result: west desk opens at 09:00.\n";
const guidePin = "95bc64907fb6ac468cb9996d6bd1d771f912682d9d97a996a964fcbcae2d0283";
const snippetPin = "eb7f4a7e9239897acb44c568a313d1eb6c187473b8d3808520747f94d53e981e";
const packetPin = "e3fa7503ca2bbb7b1cfd9e4d1d6d77c1d64f082543d2fa951334270dca3ea7eb";
const declarationsPin = "8f1f0d69369f479917b4a501f3b1860abb1b2000206a816e96edfb40c0b5ad79";
const guideLocator = { type: "text-span", start: 16, end: 60 };
const snippetLocator = { type: "text-span", start: 0, end: 52 };
const metadata = (title, slug, queryId, publishedOn = null) => ({
  title, sourceRef: `https://lantern.example.invalid/${slug}`, queryId, capturedOn: "2025-10-10", publishedOn,
});
const items = [
  { decisionKey: "guide-note", sourceId: "hall-guide", sourceClass: "official-documentation", captureState: "checked",
    metadata: metadata("Lantern Hall desk guide", "hall", "q-WestDesk", "2025-10-06"),
    held: { path: "guide.txt", sha256: guidePin, locator: guideLocator } },
  { decisionKey: "west-hit", sourceId: "hall-guide", sourceClass: "other", captureState: "snippet-only",
    metadata: metadata("West desk result snippet", "hall", "q-WestDesk"),
    held: { path: "snippet.txt", sha256: snippetPin, locator: snippetLocator } },
  { decisionKey: "annex-hit", sourceId: "annex-listing", sourceClass: "other", captureState: "metadata-only",
    metadata: metadata("Annex opening hours: 10:00", "annex", "q-AnnexHours"), held: null },
  { decisionKey: "annex-fetch", sourceId: "annex-listing", sourceClass: "other", captureState: "failed",
    metadata: metadata("Annex fetch attempt", "annex", "q-AnnexHours"), held: null },
];
const declarations = { schemaVersion: 1,
  snippetFact: { factId: "west-desk", queryId: "q-WestDesk", assertion: "The result snippet records a 09:00 west desk opening.",
    hitKey: "west-hit", guideKey: "guide-note" },
  metadataFact: { factId: "annex-hours", queryId: "q-AnnexHours", assertion: "The listing suggests the annex opens at 10:00.",
    hitKey: "annex-hit", failedFetchKey: "annex-fetch" },
};
const declarationBytes = Buffer.from(JSON.stringify(declarations));
const packetBytes = packet => Buffer.from(`${JSON.stringify(packet, null, 2)}\n`);

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "query-brief-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = join(root, "manifest.json");
  writeFileSync(join(root, "guide.txt"), guide);
  writeFileSync(join(root, "snippet.txt"), snippet);
  return { root, replay: (rows = items) => {
    writeFileSync(manifest, JSON.stringify({ schemaVersion: 1, items: rows }));
    const replay = spawnSync(process.execPath, [cli("mixed-source-evidence-packet"), manifest], { timeout: 10_000 });
    assert.ifError(replay.error);
    assert.equal(replay.status, 0, replay.stderr.toString());
    return replay.stdout;
  } };
}

function invoke(packet, declared = declarationBytes, pins = [packetPin, declarationsPin]) {
  const result = spawnSync(process.execPath, [cli("check-query-linked-evidence-brief"), ...pins], {
    input: Buffer.concat([declared, Buffer.from("\n"), packet]), encoding: "utf8", timeout: 10_000,
  });
  assert.ifError(result.error);
  return result;
}

function rejected(result, message) {
  assert.equal(result.status, 1);
  assert.match(result.stderr, message);
  assert.equal(result.stdout, "");
}

const reference = ({ decisionKey, sourceId, metadata }) => ({ decisionKey, sourceId, ...metadata });
const snapshot = ({ held }, byteLength) => ({ ...held, byteLength });

test("links each attributed fact to its exact query, citing only the dated held guide span", t => {
  const { replay } = setup(t);
  const packet = replay();
  assert.deepEqual([sha(packet), sha(declarationBytes)], [packetPin, declarationsPin]);
  const first = invoke(packet);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(invoke(replay()).stdout, first.stdout);
  assert.deepEqual(JSON.parse(first.stdout), {
    schemaVersion: 1, kind: "query-linked-evidence-brief", search: "not-performed", supportAssessment: "not-performed",
    packetSha256: packetPin, declarationsSha256: declarationsPin,
    facts: [
      { factId: "west-desk", queryId: "q-WestDesk", assertion: declarations.snippetFact.assertion,
        attribution: reference(items[1]), verification: "not-performed", hitState: "snippet-only", hitSnapshot: snapshot(items[1], 53),
        citationKey: "guide-note" },
      { factId: "annex-hours", queryId: "q-AnnexHours", assertion: declarations.metadataFact.assertion,
        attribution: reference(items[2]), verification: "unverified", hitState: "metadata-only", hitSnapshot: null,
        citationKey: null, publicationDateVerification: "unverified", failedFetch: { ...reference(items[3]), status: "failed",
          limitations: ["failed", "no-held-snapshot"] } },
    ],
    citations: [{ factId: "west-desk", basis: "checked-held-guide-selection", ...reference(items[0]),
      snapshot: snapshot(items[0], 78), selection: guideSelection }],
  });
});

test("withdraws the whole brief on independent input drift or stale capture bytes", t => {
  const { root, replay } = setup(t);
  const original = replay();
  const changedDeclaration = Buffer.from(JSON.stringify({ ...declarations,
    snippetFact: { ...declarations.snippetFact, assertion: "Different candidate text." } }));
  rejected(invoke(original, changedDeclaration), /Declarations SHA-256 mismatch/);
  rejected(invoke(Buffer.concat([original, Buffer.from("\n")])), /Packet SHA-256 mismatch/);
  writeFileSync(join(root, "guide.txt"), guide.replace("09:00", "08:00"));
  const staleGuide = replay();
  assert.ok(JSON.parse(staleGuide).items[0].limitations.includes("digest-mismatch"));
  rejected(invoke(staleGuide), /Packet SHA-256 mismatch/);
  rejected(invoke(staleGuide, declarationBytes, [sha(staleGuide), declarationsPin]), /dated, checked guide/);
  writeFileSync(join(root, "guide.txt"), guide);
  writeFileSync(join(root, "snippet.txt"), snippet.replace("09:00", "08:00"));
  const staleSnippet = replay();
  assert.ok(JSON.parse(staleSnippet).items[1].limitations.includes("digest-mismatch"));
  rejected(invoke(staleSnippet, declarationBytes, [sha(staleSnippet), declarationsPin]), /pinned snippet-only/);
});

test("rejects mismatched query IDs, reassigned roles, and fabricated dates even with new pins", t => {
  const { replay } = setup(t);
  const packet = replay();
  for (const [change, error] of [
    [d => { d.snippetFact.queryId = "q-westdesk"; }, /exact query ID/],
    [d => { d.metadataFact.queryId = "q-WestDesk"; }, /duplicate fact\/query ID/],
    [d => { d.metadataFact.failedFetchKey = "annex-hit"; }, /link once/],
    [d => { d.metadataFact.guideKey = "guide-note"; }, /Invalid fact/],
  ]) {
    const altered = structuredClone(declarations);
    change(altered);
    const bytes = Buffer.from(JSON.stringify(altered));
    rejected(invoke(packet, bytes, [packetPin, sha(bytes)]), error);
  }
  for (const [change, error] of [
    [p => { p.items[3].sourceId = "other-annex"; }, /same recorded source/],
    [p => { p.items[2].metadata.publishedOn = "2025-10-06"; }, /undated metadata-only/],
    [p => { p.items[0].metadata.publishedOn = "2025-02-29"; }, /Invalid or duplicate packet record/],
    [p => { p.items[2].selection = "Annex opens at 10:00"; }, /Invalid or duplicate packet record/],
    [p => { p.items[3].captureState = "metadata-only"; }, /separate failed fetch/],
    [p => { p.items[0].requestedSnapshot.sha256 = snippetPin; }, /separately pinned/],
  ]) {
    const altered = JSON.parse(packet);
    change(altered);
    const bytes = packetBytes(altered);
    rejected(invoke(bytes, declarationBytes, [sha(bytes), declarationsPin]), error);
  }
});

test("rejects noncanonical, malformed UTF-8 and oversized input even with matching pins", t => {
  const { replay } = setup(t);
  const packet = replay();
  const duplicate = Buffer.from(declarationBytes.toString().replace('"schemaVersion":1', '"schemaVersion":0,"schemaVersion":1'));
  rejected(invoke(packet, duplicate, [packetPin, sha(duplicate)]), /Expected compact JSON.stringify/);
  const duplicatePacket = Buffer.from(packet.toString().replace('"status": "available"', '"status": "unresolved",\n      "status": "available"'));
  rejected(invoke(duplicatePacket, declarationBytes, [sha(duplicatePacket), declarationsPin]), /exact packet CLI JSON/);
  const invalid = Buffer.concat([Buffer.from([0xff]), declarationBytes]);
  rejected(invoke(packet, invalid, [packetPin, sha(invalid)]), /UTF-8/);
  const long = Buffer.alloc(64 * 1024, 0x20);
  rejected(invoke(packet, long, [packetPin, sha(long)]), /exceeds 64 KiB/);
});
