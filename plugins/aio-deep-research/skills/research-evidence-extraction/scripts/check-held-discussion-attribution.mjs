import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const packetCli = fileURLToPath(new URL("./mixed-source-evidence-packet.mjs", import.meta.url));
const maxDeclarations = 16 * 1024;
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const isPin = value => typeof value === "string" && value.length === 64 && /^[a-f0-9]+$/.test(value);
const isKey = value => typeof value === "string" && value.length <= 128 && !/[^a-zA-Z0-9._:-]/.test(value) && value.length > 0;
const isText = value => typeof value === "string" && value.length <= 512 && Boolean(value.trim());
const shape = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const boundedList = value => Array.isArray(value) && value.length >= 1 && value.length <= 16;

async function readDeclarations(pin) {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxDeclarations) throw new Error("Attribution declarations exceed 16 KiB.");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  if (sha256(bytes) !== pin) throw new Error("Attribution declarations SHA-256 mismatch.");
  const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  const declarations = JSON.parse(raw);
  // Accept exactly JSON.stringify output, without an optional newline. In particular,
  // the parser must not silently choose the last value of a repeated member.
  if (JSON.stringify(declarations) !== raw) throw new Error("Expected compact JSON.stringify attribution declarations.");
  return declarations;
}

function isPublicationDate(value) {
  if (value === null) return true;
  if (typeof value !== "string" || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function attribute(declarations, packet) {
  if (!shape(declarations, ["schemaVersion", "platformWindow", "similarityLinks", "postings"]) ||
      declarations.schemaVersion !== 1 || declarations.platformWindow !== "unobserved" ||
      !boundedList(declarations.similarityLinks) || !boundedList(declarations.postings)) {
    throw new Error("Expected version 1 declarations with an unobserved platform window and 1–16 links and postings each.");
  }
  const items = new Map(packet.items.map(row => [row.decisionKey, row]));
  const seenHits = new Set();
  for (const link of declarations.similarityLinks) {
    if (!shape(link, ["seedKey", "hitKey", "queryId"]) || !Object.values(link).every(isKey) || seenHits.has(link.hitKey)) {
      throw new Error("Invalid or duplicate similarity link.");
    }
    seenHits.add(link.hitKey);
    const seed = items.get(link.seedKey);
    const hit = items.get(link.hitKey);
    if (!seed || !hit || seed === hit || hit.captureState !== "similarity-only" || hit.status !== "unresolved" ||
        !hit.pinnedSnapshot || Object.hasOwn(hit, "selection") || hit.metadata.queryId !== link.queryId ||
        !isText(seed.metadata.sourceRef) || !isText(hit.metadata.sourceRef) ||
        seed.metadata.sourceRef === hit.metadata.sourceRef || hit.metadata.seedRef !== seed.metadata.sourceRef) {
      throw new Error("Similarity link must connect the recorded seed locator to a dedicated pinned similarity-only hit.");
    }
  }

  const seenPosts = new Set();
  return declarations.postings.map(posting => {
    if (!shape(posting, ["postKey", "queryId", "assertion", "unseenReplies", "primaryGuideKey"]) ||
        !isKey(posting.postKey) || !isKey(posting.queryId) || !isText(posting.assertion) ||
        posting.unseenReplies !== "unknown" || (posting.primaryGuideKey !== null && !isKey(posting.primaryGuideKey)) ||
        seenPosts.has(posting.postKey)) throw new Error("Invalid or duplicate posting attribution.");
    seenPosts.add(posting.postKey);
    const row = items.get(posting.postKey);
    if (row?.sourceClass !== "practitioner-report" || !["truncated", "metadata-only"].includes(row.captureState) ||
        row.status !== "unresolved" || Object.hasOwn(row, "selection") || row.metadata.queryId !== posting.queryId ||
        !isText(row.metadata.sourceRef) || !isPublicationDate(row.metadata.publishedOn) ||
        (row.captureState === "truncated" && !row.pinnedSnapshot)) {
      throw new Error("Posting must identify a held truncated or metadata-only practitioner report with explicit publication metadata.");
    }
    if (posting.primaryGuideKey !== null) {
      const guide = items.get(posting.primaryGuideKey);
      if (row.captureState === "metadata-only" || guide?.sourceClass !== "official-documentation" ||
          guide.captureState !== "checked" || guide.status !== "available" || !guide.pinnedSnapshot ||
          typeof guide.selection !== "string" || !guide.selection.trim() || !isText(guide.metadata.sourceRef)) {
        throw new Error("A primary guide declaration must link a truncated post to a checked, pinned official excerpt.");
      }
    }
    return { ...posting, captureState: row.captureState, publishedOn: row.metadata.publishedOn,
      attribution: "declared", verification: "not-performed" };
  });
}

try {
  const [manifest, packetPin, declarationsPin, ...extra] = process.argv.slice(2);
  if (!manifest || !isPin(packetPin) || !isPin(declarationsPin) || extra.length) {
    throw new Error("Usage: check-held-discussion-attribution.mjs MANIFEST PACKET_SHA256 DECLARATIONS_SHA256 < declarations.json");
  }
  const declarations = await readDeclarations(declarationsPin);
  const result = spawnSync(process.execPath, [packetCli, manifest], { timeout: 10_000, maxBuffer: 2 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Mixed-source packet rejected: ${result.stderr.toString().trim()}`);
  if (sha256(result.stdout) !== packetPin) throw new Error("Mixed-source packet SHA-256 mismatch.");
  const packet = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(result.stdout));
  const postings = attribute(declarations, packet);
  console.log(JSON.stringify({ schemaVersion: 1, kind: "held-discussion-attribution", attributionAssessment: "declared-only",
    supportAssessment: "not-performed", packetSha256: packetPin, declarationsSha256: declarationsPin,
    platformWindow: declarations.platformWindow, similarityLinks: declarations.similarityLinks, postings, packet }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
