import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const packetCli = fileURLToPath(new URL("./mixed-source-evidence-packet.mjs", import.meta.url));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const isPin = value => typeof value === "string" && value.length === 64 && !/[^a-f0-9]/.test(value);
const isId = value => typeof value === "string" && value.startsWith("toy-") && value.length > 4 &&
  value.length <= 64 && !/[^a-z0-9-]/.test(value);
const isText = value => typeof value === "string" && value.length <= 512 && value.trim() === value && value.length > 0;
const isClaimNumber = value => Number.isSafeInteger(value) && value >= 1 && value <= 999;
const bounded = (value, max) => Array.isArray(value) && value.length >= 1 && value.length <= max;
const shape = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const decode = bytes => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);

function compactJson(raw) {
  const value = JSON.parse(raw);
  if (JSON.stringify(value) !== raw) throw new Error("Expected compact JSON.stringify bytes without duplicate keys.");
  return value;
}

async function readComparison(pin) {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 16 * 1024) throw new Error("Comparison exceeds 16 KiB.");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  if (sha256(bytes) !== pin) throw new Error("Comparison SHA-256 mismatch.");
  return compactJson(decode(bytes));
}

function publication(row) {
  const held = row.pinnedSnapshot;
  if (row.sourceClass !== "other" || row.captureState !== "checked" || row.status !== "available" ||
      held?.locator.type !== "text-span" || held.locator.start !== 0 || typeof row.selection !== "string" ||
      held.locator.end !== Array.from(row.selection).length || held.byteLength !== Buffer.byteLength(row.selection)) {
    throw new Error("Expected a checked, pinned whole-publication record.");
  }
  const doc = compactJson(row.selection);
  if (!shape(doc, ["publicationId", "title", "priorities", "claims"]) || !isId(doc.publicationId) ||
      doc.publicationId !== row.sourceId || !isText(doc.title) || !bounded(doc.priorities, 8) ||
      !doc.priorities.every(isId) || new Set(doc.priorities).size !== doc.priorities.length || !bounded(doc.claims, 32)) {
    throw new Error("Invalid synthetic publication or exact priority identifiers.");
  }
  const claims = new Map();
  for (const claim of doc.claims) {
    if (!shape(claim, ["number", "text"]) || !isClaimNumber(claim.number) || !isText(claim.text) || claims.has(claim.number)) {
      throw new Error("Invalid or duplicate numbered claim.");
    }
    claims.set(claim.number, claim.text);
  }
  const priorities = [...doc.priorities].sort();
  return { publicationId: doc.publicationId, title: doc.title, priorities, familyKey: JSON.stringify(priorities), claims, held };
}

function compare(packet, request) {
  if (!shape(request, ["schemaVersion", "focusPublicationId", "features"]) || request.schemaVersion !== 1 ||
      !isId(request.focusPublicationId) || !bounded(request.features, 16)) throw new Error("Invalid comparison request.");
  const publications = new Map();
  const groups = new Map();
  for (const row of packet.items) {
    const doc = publication(row);
    if (publications.has(doc.publicationId)) throw new Error("Duplicate publication ID.");
    publications.set(doc.publicationId, doc);
    if (!groups.has(doc.familyKey)) groups.set(doc.familyKey, { priorities: doc.priorities, members: [] });
    groups.get(doc.familyKey).members.push({ publicationId: doc.publicationId, title: doc.title, held: doc.held });
  }
  const focus = publications.get(request.focusPublicationId);
  if (!focus) throw new Error("Unknown focus publication.");
  const seen = new Set();
  const features = request.features.map(row => {
    if (!shape(row, ["feature", "locator"]) || !isText(row.feature) || seen.has(row.feature) ||
        !/^[a-z]+(?: [a-z]+)*$/.test(row.feature)) throw new Error("Invalid or duplicate feature phrase.");
    seen.add(row.feature);
    if (row.locator === null) return { feature: row.feature, status: "unresolved", locator: null };
    const locator = row.locator;
    if (!shape(locator, ["publicationId", "claimNumber"]) || !isId(locator.publicationId) || !isClaimNumber(locator.claimNumber)) {
      throw new Error("Invalid numbered-claim locator.");
    }
    const cited = publications.get(locator.publicationId);
    const claimText = cited?.claims.get(locator.claimNumber);
    if (!cited || cited.familyKey !== focus.familyKey || claimText === undefined ||
        !new RegExp(`(?:^|[^a-zA-Z0-9])${row.feature}(?:$|[^a-zA-Z0-9])`).test(claimText)) {
      throw new Error("Feature locator must point to the exact phrase in a numbered claim in the focus family.");
    }
    return { feature: row.feature, status: "located", locator, claimText, held: cited.held };
  });
  return { publicationCount: publications.size, familyCount: groups.size, families: [...groups.values()],
    focusPublicationId: request.focusPublicationId, features };
}

try {
  const [manifest, packetPin, comparisonPin, ...extra] = process.argv.slice(2);
  if (!manifest || !isPin(packetPin) || !isPin(comparisonPin) || extra.length) {
    throw new Error("Usage: check-held-priority-family-and-claim-locators.mjs MANIFEST PACKET_SHA256 COMPARISON_SHA256 < comparison.json");
  }
  const request = await readComparison(comparisonPin);
  const result = spawnSync(process.execPath, [packetCli, manifest], { timeout: 10_000, maxBuffer: 2 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Mixed-source packet rejected: ${result.stderr.toString().trim()}`);
  if (sha256(result.stdout) !== packetPin) throw new Error("Mixed-source packet SHA-256 mismatch.");
  console.log(JSON.stringify({ schemaVersion: 1, kind: "held-priority-family-and-claim-locators",
    packetSha256: packetPin, comparisonSha256: comparisonPin, search: "not-performed", legalAssessment: "not-performed",
    ...compare(JSON.parse(decode(result.stdout)), request) }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
