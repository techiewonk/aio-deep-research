import { createHash } from "node:crypto";

const maxInput = 64 * 1024;
const maxDeclarations = 8 * 1024;
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
function decode(bytes) {
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error("Invalid UTF-8 brief input."); }
}
const pin = value => typeof value === "string" && value.length === 64 && !/[^a-f0-9]/.test(value);
const key = value => typeof value === "string" && value.length > 0 && value.length <= 128 && !/[^a-z0-9._:-]/i.test(value);
const text = (value, max = 512) => typeof value === "string" && value.length <= max && Boolean(value.trim());
const shape = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(name => Object.hasOwn(value, name));

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function date(value) {
  if (typeof value !== "string" || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

// One compact JSON declaration line, then the verbatim packet CLI stdout.
async function readInputs(packetPin, declarationsPin) {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= maxInput, "Brief input exceeds 64 KiB.");
    chunks.push(chunk);
  }
  const input = Buffer.concat(chunks, size);
  const split = input.indexOf(10);
  requireThat(split > 0 && split <= maxDeclarations && split < size - 1, "Expected one bounded declaration line followed by packet bytes.");
  const declarationBytes = input.subarray(0, split);
  const packetBytes = input.subarray(split + 1);
  requireThat(sha256(declarationBytes) === declarationsPin, "Declarations SHA-256 mismatch.");
  requireThat(sha256(packetBytes) === packetPin, "Packet SHA-256 mismatch.");
  const declarationText = decode(declarationBytes);
  const packetText = decode(packetBytes);
  const declarations = JSON.parse(declarationText);
  const packet = JSON.parse(packetText);
  // Round-trips reject duplicate members, alternative escapes, extra whitespace and BOMs.
  requireThat(JSON.stringify(declarations) === declarationText, "Expected compact JSON.stringify declarations.");
  requireThat(`${JSON.stringify(packet, null, 2)}\n` === packetText, "Expected exact packet CLI JSON serialization.");
  return { declarations, packet };
}

const rowKeys = ["decisionKey", "sourceId", "sourceClass", "captureState", "metadata", "requestedSnapshot", "pinnedSnapshot", "status", "limitations"];
const metadataKeys = ["title", "sourceRef", "queryId", "capturedOn", "publishedOn"];

function rowIndex(packet) {
  requireThat(shape(packet, ["schemaVersion", "kind", "supportAssessment", "items"]) && packet.schemaVersion === 1 &&
    packet.kind === "mixed-source-evidence-packet" && packet.supportAssessment === "not-performed" &&
    Array.isArray(packet.items) && packet.items.length === 4, "Expected a version 1 packet with four dedicated records.");
  const rows = new Map();
  for (const row of packet.items) {
    const keys = row?.captureState === "checked" && row.status === "available" ? [...rowKeys, "selection"] : rowKeys;
    requireThat(shape(row, keys) && key(row.decisionKey) && !rows.has(row.decisionKey) && text(row.sourceId) &&
      shape(row.metadata, metadataKeys) && text(row.metadata.title) && text(row.metadata.sourceRef) &&
      key(row.metadata.queryId) && date(row.metadata.capturedOn) &&
      (row.metadata.publishedOn === null || date(row.metadata.publishedOn)), "Invalid or duplicate packet record.");
    rows.set(row.decisionKey, row);
  }
  return rows;
}

function textSnapshot(row) {
  const requested = row.requestedSnapshot;
  const snapshot = row.pinnedSnapshot;
  return shape(requested, ["path", "sha256", "locator"]) && shape(snapshot, ["path", "sha256", "locator", "byteLength"]) &&
    text(snapshot.path) && requested.path === snapshot.path && pin(snapshot.sha256) && requested.sha256 === snapshot.sha256 &&
    Number.isSafeInteger(snapshot.byteLength) && snapshot.byteLength > 0 && snapshot.byteLength <= 1024 * 1024 &&
    [requested.locator, snapshot.locator].every(locator => shape(locator, ["type", "start", "end"]) && locator.type === "text-span" &&
      Number.isSafeInteger(locator.start) && Number.isSafeInteger(locator.end) && locator.start >= 0 && locator.end > locator.start &&
      locator.end <= snapshot.byteLength && locator.end - locator.start <= 4000) &&
    requested.locator.start === snapshot.locator.start && requested.locator.end === snapshot.locator.end;
}

const limited = (row, ...expected) => row.status === "unresolved" && Array.isArray(row.limitations) &&
  row.limitations.length === expected.length && expected.every((state, index) => row.limitations[index] === state);
const noCapture = (row, state) => row.captureState === state && limited(row, state, "no-held-snapshot") &&
  row.requestedSnapshot === null && row.pinnedSnapshot === null && row.metadata.publishedOn === null;
const sameSource = (left, right) => left.sourceId === right.sourceId && left.metadata.sourceRef === right.metadata.sourceRef;
const reference = row => ({ decisionKey: row.decisionKey, sourceId: row.sourceId, ...row.metadata });

function brief(declarations, packet) {
  requireThat(shape(declarations, ["schemaVersion", "snippetFact", "metadataFact"]) && declarations.schemaVersion === 1,
    "Expected version 1 declarations for one snippet fact and one metadata fact.");
  const rows = rowIndex(packet);
  const used = new Set();
  const queries = new Set();
  const facts = [];
  const citations = [];
  for (const [fact, role, companion] of [[declarations.snippetFact, "snippet-only", "guideKey"],
    [declarations.metadataFact, "metadata-only", "failedFetchKey"]]) {
    requireThat(shape(fact, ["factId", "queryId", "assertion", "hitKey", companion]) &&
      [fact.factId, fact.queryId, fact.hitKey, fact[companion]].every(key) && text(fact.assertion) &&
      !queries.has(fact.queryId) && !facts.some(previous => previous.factId === fact.factId), "Invalid fact or duplicate fact/query ID.");
    queries.add(fact.queryId);
    const [hit, linked] = [fact.hitKey, fact[companion]].map(decisionKey => {
      const row = rows.get(decisionKey);
      requireThat(row && row.metadata.queryId === fact.queryId && !used.has(decisionKey), "Record must link once to the exact query ID.");
      used.add(decisionKey);
      return row;
    });
    requireThat(sameSource(hit, linked), "Companion record must identify the same recorded source as the hit.");
    const candidate = { factId: fact.factId, queryId: fact.queryId, assertion: fact.assertion, attribution: reference(hit),
      verification: "not-performed", hitState: role, hitSnapshot: hit.pinnedSnapshot, citationKey: null };
    if (role === "snippet-only") {
      requireThat(hit.captureState === role && limited(hit, role) && textSnapshot(hit), "Expected a pinned snippet-only hit.");
      requireThat(linked.sourceClass === "official-documentation" && linked.captureState === "checked" && linked.status === "available" &&
        Array.isArray(linked.limitations) && linked.limitations.length === 0 && textSnapshot(linked) &&
        date(linked.metadata.publishedOn) && text(linked.selection, 8000) &&
        Array.from(linked.selection).length === linked.pinnedSnapshot.locator.end - linked.pinnedSnapshot.locator.start &&
        Buffer.byteLength(linked.selection) <= linked.pinnedSnapshot.byteLength &&
        hit.pinnedSnapshot.path !== linked.pinnedSnapshot.path && hit.pinnedSnapshot.sha256 !== linked.pinnedSnapshot.sha256,
      "Expected a dated, checked guide text selection separately pinned from the snippet.");
      candidate.citationKey = linked.decisionKey;
      citations.push({ factId: fact.factId, basis: "checked-held-guide-selection", ...reference(linked),
        snapshot: linked.pinnedSnapshot, selection: linked.selection });
    } else {
      requireThat(noCapture(hit, role) && noCapture(linked, "failed"), "Expected an undated metadata-only hit and a separate failed fetch.");
      candidate.verification = "unverified";
      candidate.publicationDateVerification = "unverified";
      candidate.failedFetch = { ...reference(linked), status: "failed", limitations: linked.limitations };
    }
    facts.push(candidate);
  }
  return { facts, citations };
}

try {
  const [packetPin, declarationsPin, ...extra] = process.argv.slice(2);
  requireThat(pin(packetPin) && pin(declarationsPin) && !extra.length,
    "Usage: check-query-linked-evidence-brief.mjs PACKET_SHA256 DECLARATIONS_SHA256 < brief-input.bin");
  const { declarations, packet } = await readInputs(packetPin, declarationsPin);
  const result = brief(declarations, packet);
  console.log(JSON.stringify({ schemaVersion: 1, kind: "query-linked-evidence-brief", search: "not-performed",
    supportAssessment: "not-performed", packetSha256: packetPin, declarationsSha256: declarationsPin, ...result }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
