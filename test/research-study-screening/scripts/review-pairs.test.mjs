import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const checker = fileURLToPath(new URL("../../../skills/research-study-screening/scripts/review-pairs.mjs", import.meta.url));
const jsonBytes = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

test("a protocol amendment reopens abstract screening until both judgments are current", async t => {
  const dir = await mkdtemp(join(tmpdir(), "aio-protocol-handoff-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const source = {
    id: "synthetic-kiosk-01",
    title: "Finding services at a library kiosk",
    abstract: "We analyzed archived kiosk-session logs to count completed searches. We did not directly observe patrons.",
  };
  const sourceRevision = sha256(jsonBytes(source));
  const stage = "title-abstract";
  const frozenProtocol = {
    schemaVersion: 1,
    frozenOn: "2025-01-10",
    question: "What evidence describes how patrons use public library kiosks?",
    eligibility: "Include reports documenting observed use of public library kiosks during patron sessions.",
    searchPlan: "Review only the frozen synthetic abstract inventory.",
    extractionPlan: "Record report ID, observation method and evidence locator.",
    synthesisPlan: "Summarize eligible observation methods without pooling counts.",
    adjudicationRule: "Route unresolved paired judgments to a distinct declared reviewer.",
  };
  const frozenRevision = sha256(jsonBytes(frozenProtocol));
  const amendedProtocol = {
    ...frozenProtocol,
    frozenOn: "2025-01-12",
    eligibility: "Include reports of public library kiosk use based on direct observation or archived kiosk-session logs.",
    amendment: {
      date: "2025-01-12",
      fromProtocolRevision: frozenRevision,
      previousEligibility: frozenProtocol.eligibility,
      reason: "Pilot screening exposed ambiguity about whether observed use includes archived session logs.",
      declaredDecisionOwner: "synthetic-protocol-owner",
      disposition: "accepted-for-exercise-only",
      reopen: [{ id: source.id, stage, sourceRevision }],
    },
  };
  const amendedRevision = sha256(jsonBytes(amendedProtocol));
  assert.notEqual(amendedRevision, frozenRevision);

  // Synthetic declarations, not authenticated judgments or automatic eligibility decisions.
  const judgment = (reviewerId, protocolRevision, decision, reason) =>
    ({ reviewerId, protocolRevision, stage, sourceRevision, decision, reason });
  const original = {
    first: judgment("reviewer-a", frozenRevision, "exclude", "There was no direct observation of patron sessions."),
    second: judgment("reviewer-b", frozenRevision, "include", "I interpret archived logs as observations of kiosk use; the criterion is ambiguous."),
  };
  const fresh = {
    first: judgment("reviewer-a", amendedRevision, "include", "The clarified criterion accepts archived kiosk-session logs."),
    second: judgment("reviewer-b", amendedRevision, "include", "The abstract reports kiosk use from session logs, which now qualify even without direct observation."),
  };

  const ordinaryCases = [
    { id: "synthetic-known-inclusion", abstract: "Observers recorded public library kiosk use during patron sessions.", decision: "include" },
    { id: "synthetic-known-exclusion", abstract: "We describe library lighting and report no kiosk use.", decision: "exclude" },
  ];
  const currentControls = protocolRevision => ordinaryCases.map(row => {
    const revision = sha256(jsonBytes({ id: row.id, abstract: row.abstract }));
    const review = reviewerId => ({ reviewerId, protocolRevision, stage, sourceRevision: revision, decision: row.decision,
      reason: row.decision === "include" ? "Reports direct observation of kiosk use" : "Does not report kiosk use" });
    return { id: row.id, sourceRevision: revision, first: review("reviewer-a"), second: review("reviewer-b") };
  });

  for (const [name, protocolRevision, pair, decision, code] of [
    ["original", frozenRevision, original, "pending", "adjudication-needed"],
    ["stale", amendedRevision, original, "pending", "review-context-stale"],
    ["mixed", amendedRevision, { first: fresh.first, second: original.second }, "pending", "review-context-stale"],
    ["fresh", amendedRevision, fresh, "include", "reviewers-agree"],
  ]) {
    const file = join(dir, `${name}.json`);
    const bytes = jsonBytes({
      schemaVersion: 1,
      kind: "dual-screening-worklist",
      protocolRevision,
      stage,
      records: [...currentControls(protocolRevision), { id: source.id, sourceRevision, ...pair }],
    });
    await writeFile(file, bytes);
    const run = spawnSync(process.execPath, [checker, file], { encoding: "utf8" });
    assert.ifError(run.error);
    assert.equal(run.status, 0, `${name}: ${run.stderr}`);
    const checked = JSON.parse(run.stdout);
    assert.equal(checked.inputSha256, sha256(bytes), name);
    assert.equal(checked.protocolRevision, protocolRevision, name);
    assert.equal(checked.stage, stage, name);
    assert.deepEqual(checked.records.map(({ id, decision }) => ({ id, decision })),
      [...ordinaryCases.map(({ id, decision }) => ({ id, decision })), { id: source.id, decision }], name);
    assert.deepEqual(checked.audit.map(({ id, code }) => ({ id, code })),
      [...ordinaryCases.map(({ id }) => ({ id, code: "reviewers-agree" })), { id: source.id, code }], name);
    if (code === "adjudication-needed") assert.match(checked.audit.at(-1).pairSha256, /^[a-f0-9]{64}$/);
  }
});
