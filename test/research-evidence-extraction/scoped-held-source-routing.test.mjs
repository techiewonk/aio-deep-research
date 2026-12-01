import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const scripts = new URL("../../skills/research-evidence-extraction/scripts/", import.meta.url);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const packetBytes = packet => Buffer.from(`${JSON.stringify(packet, null, 2)}\n`);
const record = (decisionKey, sourceId, sourceClass, captureState, queryId, title, publishedOn = null,
  capturedOn = "2025-06-04") => ({
  decisionKey, sourceId, sourceClass, captureState,
  metadata: { title, sourceRef: `https://brindleglass.example.invalid/${sourceId}`, queryId, capturedOn, publishedOn },
  held: null,
});

const institution = "Brindleglass Institute";
const founded = "Founded: 1984-03-12";
const oldRule = "Visitors may borrow two lanterns.";
const newRule = "Visitors may borrow one lantern.";
const oldPage = `🔖 Profile\r\n${institution}\r\n${founded}\r\n${oldRule}\r\n`;
const updatedPage = `Borrowing notice\n${newRule}\n`;
const snippet = "The listing says visitors may borrow four lanterns.";
const doiLine = "doi:10.0000/brindleglass-lanterns";
const exportText = `Held catalogue export\n${doiLine}\n`;

function capture(input, path, bytes, start, end, selection) {
  return {
    input: { ...input, held: { path, sha256: sha(bytes), locator: { type: "text-span", start, end } } },
    bytes, selection,
  };
}
const absent = input => ({ input });

function fixture(pageQuery, missingQuery, missingSource, missingAssertion) {
  const page = capture(record("profile-page", "profile", "official-documentation", "checked", pageQuery,
    "Institute profile (May)", "2025-05-02", "2025-05-03"), "profile-may.txt", oldPage, 56, 89, oldRule);
  const hit = capture(record("profile-hit", "profile", "other", "snippet-only", pageQuery, "Borrowing snippet"),
    "profile-snippet.txt", `${snippet}\n`, 0, 51);
  const metadata = absent(record("missing-hit", missingSource, "other", "metadata-only", missingQuery, missingAssertion));
  const failed = absent(record("missing-fetch", missingSource, "other", "failed", missingQuery, "Failed fetch"));
  const rows = [page, hit, metadata, failed];
  const declarations = { schemaVersion: 1,
    snippetFact: { factId: "loan-limit", queryId: pageQuery, assertion: snippet, hitKey: "profile-hit", guideKey: "profile-page" },
    metadataFact: { factId: "uncaptured-detail", queryId: missingQuery, assertion: missingAssertion,
      hitKey: "missing-hit", failedFetchKey: "missing-fetch" },
  };
  return { rows, declarations, page };
}

function run(name, args, input) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(`${name}.mjs`, scripts)), ...args], {
    input, maxBuffer: 64 * 1024, timeout: 10_000,
  });
  assert.ifError(result.error);
  return result;
}

function successful(result) {
  assert.equal(result.status, 0, result.stderr.toString());
  assert.equal(result.stderr.length, 0);
  return result.stdout;
}

function expectedRow({ input, bytes, selection }) {
  const { held, ...identity } = input;
  return { ...identity, requestedSnapshot: held,
    pinnedSnapshot: held && { ...held, byteLength: Buffer.byteLength(bytes) },
    status: selection === undefined ? "unresolved" : "available",
    ...(selection === undefined ? {} : { selection }),
    limitations: selection !== undefined ? [] : held ? [input.captureState] : [input.captureState, "no-held-snapshot"],
  };
}

function replay(t, { rows, declarations }, extras = []) {
  const root = mkdtempSync(join(tmpdir(), "scoped-held-sources-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = new Map();
  for (const { input, bytes } of [...rows, ...extras]) {
    if (!input.held) continue;
    const { path } = input.held;
    if (files.has(path)) assert.equal(files.get(path), bytes);
    else writeFileSync(join(root, path), bytes);
    files.set(path, bytes);
  }
  const manifest = join(root, "manifest.json");
  function packet(records) {
    writeFileSync(manifest, JSON.stringify({ schemaVersion: 1, items: records.map(row => row.input) }));
    const expected = { schemaVersion: 1, kind: "mixed-source-evidence-packet", supportAssessment: "not-performed",
      items: records.map(expectedRow) };
    const receipt = successful(run("mixed-source-evidence-packet", [manifest]));
    // Pin the expected serialization, not the bytes returned by the program under test.
    assert.equal(receipt.toString(), packetBytes(expected).toString());
    return { receipt, pin: sha(packetBytes(expected)), items: JSON.parse(receipt).items };
  }
  const full = packet([...rows, ...extras]);
  // The brief accepts exactly four rows. Replay the explicit join subset from identical held bytes.
  const dedicated = extras.length ? packet(rows) : full;
  assert.deepEqual(dedicated.items, full.items.slice(0, 4));
  const declared = Buffer.from(JSON.stringify(declarations));
  const pins = [dedicated.pin, sha(declared)];
  const invoke = (receipt = dedicated.receipt, declaration = declared, trustedPins = pins) =>
    run("check-query-linked-evidence-brief", trustedPins, Buffer.concat([declaration, Buffer.from("\n"), receipt]));
  const [guide, hit, listing, failure] = dedicated.items;
  const ref = row => ({ decisionKey: row.decisionKey, sourceId: row.sourceId, ...row.metadata });
  const fact = ({ factId, queryId, assertion }) => ({ factId, queryId, assertion });
  const brief = JSON.parse(successful(invoke()));
  assert.deepEqual(brief, {
    schemaVersion: 1, kind: "query-linked-evidence-brief", search: "not-performed", supportAssessment: "not-performed",
    packetSha256: pins[0], declarationsSha256: pins[1],
    facts: [
      { ...fact(declarations.snippetFact), attribution: ref(hit), verification: "not-performed", hitState: "snippet-only",
        hitSnapshot: hit.pinnedSnapshot, citationKey: guide.decisionKey },
      { ...fact(declarations.metadataFact), attribution: ref(listing), verification: "unverified", hitState: "metadata-only",
        hitSnapshot: null, citationKey: null, publicationDateVerification: "unverified",
        failedFetch: { ...ref(failure), status: "failed", limitations: ["failed", "no-held-snapshot"] } },
    ],
    citations: [{ factId: "loan-limit", basis: "checked-held-guide-selection", ...ref(guide),
      snapshot: guide.pinnedSnapshot, selection: oldRule }],
  });
  return { full, dedicated, brief, invoke, declared, pins };
}

const scholarlyExport = query => capture(record("doi-export", "catalogue", "scholarly", "checked", query,
  "Lantern catalogue", "2025-01-07"), "catalogue.txt", exportText, 22, 55, doiLine);
const unavailable = (key, source, kind, query) => absent(record(key, source, kind, "unavailable", query, "Unavailable page"));

test("DOI export and institution policy snapshot retain separate route failures", t => {
  const route = { scholarly: "q-DOI", policy: "q-Policy" };
  const scope = fixture(route.policy, route.scholarly, "doi-supplement", "Listing suggests an appendix exists.");
  scope.rows[2].input.sourceClass = scope.rows[3].input.sourceClass = "scholarly";
  const policyFailure = absent(record("policy-fetch-failed", "policy-annex", "official-documentation", "failed",
    route.policy, "Policy annex fetch"));
  const { full } = replay(t, scope, [scholarlyExport(route.scholarly), policyFailure]);
  const [page, , , doiFailure, doi, policy] = full.items;
  assert.deepEqual([doi, page].map(row => [row.sourceClass, row.metadata.queryId, row.metadata.capturedOn, row.selection]), [
    ["scholarly", "q-DOI", "2025-06-04", doiLine],
    ["official-documentation", "q-Policy", "2025-05-03", oldRule],
  ]);
  assert.deepEqual([doiFailure, policy].map(row => [row.decisionKey, row.metadata.queryId, row.status, row.pinnedSnapshot]), [
    ["missing-fetch", "q-DOI", "unresolved", null], ["policy-fetch-failed", "q-Policy", "unresolved", null],
  ]);
});

test("fictional institution name and founding date have separate spans; uncaptured field is unknown", t => {
  const scope = fixture("q-Profile", "q-Director", "staff-page", "Listing suggests a director was appointed.");
  const field = (key, start, end, value) => capture({ ...scope.page.input, decisionKey: key },
    "profile-may.txt", oldPage, start, end, value);
  const { full, brief } = replay(t, scope, [field("name", 11, 33, institution), field("founding-date", 35, 54, founded)]);
  const [name, date] = full.items.slice(-2);
  assert.deepEqual([name.selection, date.selection], [institution, founded]);
  assert.equal(name.pinnedSnapshot.sha256, date.pinnedSnapshot.sha256); // same bytes, distinct locators
  assert.deepEqual([name.pinnedSnapshot.locator, date.pinnedSnapshot.locator], [
    { type: "text-span", start: 11, end: 33 }, { type: "text-span", start: 35, end: 54 },
  ]);
  assert.equal(brief.facts[1].queryId, "q-Director");
  assert.equal(brief.facts[1].verification, "unverified");
  assert.equal(brief.facts[1].citationKey, null);
});

test("two supplied pages and one unavailable page; cite the known-page excerpt, not the snippet", t => {
  const scope = fixture("q-KnownPage", "q-MissingPage", "missing-page", "Listing suggests an audio guide.");
  const hours = capture(record("hours-page", "hours", "official-documentation", "checked", "q-KnownPage",
    "Hours page", "2025-05-05"), "hours.txt", "Hours: 09:00–11:00\n", 0, 18, "Hours: 09:00–11:00");
  const { full, brief } = replay(t, scope, [hours, unavailable("missing-page", "missing-page", "other", "q-MissingPage")]);
  assert.deepEqual(full.items.filter(row => row.status === "available").map(row => row.decisionKey), ["profile-page", "hours-page"]);
  assert.deepEqual(full.items.at(-1).limitations, ["unavailable", "no-held-snapshot"]);
  assert.equal(brief.facts[0].assertion, snippet);
  assert.equal(brief.facts[0].verification, "not-performed");
  assert.notEqual(brief.facts[0].hitSnapshot.sha256, brief.citations[0].snapshot.sha256);
  assert.equal(brief.citations[0].selection, oldRule);
});

test("conflicting dated versions stay attributable and a single inaccessible link stays unresolved", t => {
  const scope = fixture("q-LoanLimit", "q-AfterHours", "after-hours", "Listing suggests exceptions after closing.");
  const newer = capture(record("profile-june", "profile", "official-documentation", "checked", "q-LoanLimit",
    "Institute profile (June)", "2025-06-02", "2025-06-03"), "profile-june.txt", updatedPage, 17, 49, newRule);
  const { full, brief } = replay(t, scope, [newer]);
  const [older] = full.items;
  const later = full.items.at(-1);
  assert.equal(older.metadata.sourceRef, later.metadata.sourceRef);
  assert.notEqual(older.pinnedSnapshot.sha256, later.pinnedSnapshot.sha256);
  assert.deepEqual([older, later].map(row => [row.metadata.publishedOn, row.metadata.capturedOn, row.selection]), [
    ["2025-05-02", "2025-05-03", oldRule], ["2025-06-02", "2025-06-03", newRule],
  ]);
  const inaccessible = full.items.filter(row => row.metadata.queryId === "q-AfterHours");
  assert.equal(new Set(inaccessible.map(row => row.metadata.sourceRef)).size, 1);
  assert.ok(inaccessible.every(row => row.status === "unresolved" && row.pinnedSnapshot === null));
  assert.equal(brief.facts[1].verification, "unverified");
});

test("mixed questions reuse the exact held snapshot and keep an incomplete branch separate", t => {
  const scope = fixture("q-MixedGeneral", "q-MixedUnavailable", "annex", "Listing suggests a separate loan desk.");
  const { full, brief, dedicated, invoke, declared, pins } = replay(t, scope, [scholarlyExport("q-MixedScholarly"),
    unavailable("annex-unavailable", "annex", "other", "q-MixedUnavailable")]);
  assert.deepEqual(full.items.filter(row => row.status === "available").map(row => [row.metadata.queryId, row.sourceClass]), [
    ["q-MixedGeneral", "official-documentation"], ["q-MixedScholarly", "scholarly"],
  ]);
  assert.deepEqual(brief.citations[0].snapshot, full.items[0].pinnedSnapshot);
  assert.deepEqual(full.items.filter(row => row.metadata.queryId === "q-MixedUnavailable").map(row => row.status),
    ["unresolved", "unresolved", "unresolved"]);
  const altered = Buffer.from(declared.toString().replace('"queryId":"q-MixedGeneral"', '"queryId":"q-MixedScholarly"'));
  const duplicate = Buffer.from(declared.toString().replace('"schemaVersion":1', '"schemaVersion":0,"schemaVersion":1'));
  for (const [result, reason] of [
    [invoke(dedicated.receipt, declared, [...pins].reverse()), /SHA-256 mismatch/],
    [invoke(dedicated.receipt, altered, [pins[0], sha(altered)]), /exact query ID/],
    [invoke(dedicated.receipt, duplicate, [pins[0], sha(duplicate)]), /Expected compact JSON.stringify/],
    [invoke(full.receipt, declared, [full.pin, pins[1]]), /four dedicated records/],
  ]) {
    assert.equal(result.status, 1);
    assert.match(result.stderr.toString(), reason);
    assert.equal(result.stdout.length, 0);
  }
});
