import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { loadReplayFixture, replayScreening } from "../../../skills/research-study-screening/scripts/check-criterion-linked-screening-replay.mjs";

const protocol = "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a";
const abstractA = "762a764faa083c6d32fcc48efeeb63c686d6c3cae9e2f21e945d7da073310a4d";
const abstractB = "53f6cb7d3349c4737d2c8484ed8b512abe41c9a2fdd048ff2ff923d204341b46";
const fullA = "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2";
const fullB = "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04";
const sha = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function checkEligibility(replay) {
  assert.equal(replay.protocolRevision, protocol);
  const { reports } = replay;
  const locator = (criterionId, judgment, revision, page, quote) => ({ criterionId, judgment, revision, page, quote });
  assert.deepEqual(reports.map(({ id, eligibility }) => [id, eligibility]), [
    ["FOLD-A", { decision: "include", reason: "all-criteria-met", assessments: [
      locator("C-POP", "met", fullA, 1, "Volunteers were all at least 18 years old."),
      locator("C-MEASURE", "met", fullA, 2, "A stopwatch recorded each task completion time."),
    ] }],
    ["FOLD-B", { decision: "exclude", reason: "not-met: C-POP", assessments: [
      locator("C-POP", "not-met", fullB, 1, "All participants were aged 12 to 15."),
      locator("C-MEASURE", "met", fullB, 2, "A stopwatch recorded each task completion time."),
    ] }],
    ["FOLD-C", { decision: "pending", reason: "full-text-unavailable", assessments: [] }],
  ]);
}

// The two exact acceptance cases share the original and consolidated criteria.
test("original acceptance: score two exact abstracts for triage only, then replay full-text eligibility", () => {
  const fixture = loadReplayFixture();
  const replay = replayScreening(fixture);
  assert.deepEqual(replay.reports.map(({ id, triage }) => [id, triage]), [
    ["FOLD-A", { revision: abstractA, score: 1, action: "advance" }],
    ["FOLD-B", { revision: abstractB, score: 2, action: "advance" }],
    ["FOLD-C", null],
  ]);
  checkEligibility(replay);

  // A lower score leaves B's pinned eligibility evidence and exclusion unchanged.
  fixture.reports[1].abstract.signals.pop();
  const rescored = replayScreening(fixture);
  assert.equal(rescored.reports[1].triage.score, 1);
  checkEligibility(rescored);

  fixture.reports[0].abstract.text += " Edited.";
  assert.throws(() => replayScreening(fixture), /FOLD-A: abstract revision mismatch/);
});

test("consolidated acceptance: bind each full-text criterion to its exact page and revision; keep metadata pending", () => {
  const fixture = loadReplayFixture();
  checkEligibility(replayScreening(fixture));

  // Page 2's quote is shared by A and B, so quote matching alone must not accept a locator borrowed from B.
  fixture.reports[0].review.assessments[1].revision = fullB;
  assert.throws(() => replayScreening(fixture), /stale locator revision for C-MEASURE/);
  fixture.reports[0].review.assessments[1].revision = fullA;
  fixture.reports[0].review.assessments[1].page = 1;
  assert.throws(() => replayScreening(fixture), /invalid page or quote for C-MEASURE/);
});

test("full-text edits invalidate old locators even after a report revision is updated", () => {
  const fixture = loadReplayFixture();
  const { fullText } = fixture.reports[0];
  fullText.pages[0] += " Edited.";
  assert.throws(() => replayScreening(fixture), /full-text revision mismatch/);
  fullText.revision = sha(fullText.pages);
  assert.throws(() => replayScreening(fixture), /stale locator revision for C-POP/);
});

test("missing evidence never converts triage or metadata into an eligibility decision", () => {
  const fixture = loadReplayFixture();
  const [, b, c] = fixture.reports;
  assert.deepEqual(c, { id: "FOLD-C", title: "A paper-folding guide for children", abstract: null, fullText: null, review: null });
  b.review.assessments.shift();
  const [replayedB, replayedC] = replayScreening(fixture).reports.slice(1);
  assert.equal(replayedB.triage.score, 2);
  assert.equal(replayedB.eligibility.decision, "pending");
  assert.equal(replayedB.eligibility.reason, "criteria-unassessed");
  assert.equal(replayedC.eligibility.decision, "pending");
  c.review = structuredClone(b.review);
  c.review.assessments[0].quote = c.title;
  assert.throws(() => replayScreening(fixture), /FOLD-C: eligibility assessments require full text/);
});
