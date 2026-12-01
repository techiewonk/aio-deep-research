import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const text = value => typeof value === "string" && value.length <= 8192 && Boolean(value.trim());
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const list = (value, min, max) => Array.isArray(value) && value.length >= min && value.length <= max;
const requireThat = (condition, reason) => { if (!condition) throw new Error(reason); };
const cites = (source, quote) => text(quote) && source.includes(quote);

export function loadReplayFixture() {
  const asset = readFileSync(new URL("../assets/criterion-linked-screening-replay.md", import.meta.url), "utf8");
  const blocks = [...asset.matchAll(/^```json\r?\n([\s\S]*?)\r?\n```\r?$/gm)];
  requireThat(blocks.length === 1, "Expected one replay fixture block.");
  return JSON.parse(blocks[0][1]);
}

function declaredCriteria(entries, criteria, label) {
  requireThat(list(entries, 0, criteria.size), `${label}: invalid criterion list.`);
  const seen = new Set();
  for (const entry of entries) {
    requireThat(criteria.has(entry?.criterionId) && !seen.has(entry.criterionId),
      `${label}: unknown or duplicate criterion ID.`);
    seen.add(entry.criterionId);
  }
}

export function replayScreening(input) {
  const { protocol, reports } = input ?? {};
  requireThat(input?.schemaVersion === 1 && list(protocol?.criteria, 1, 16) && list(reports, 1, 16),
    "Expected a bounded version 1 screening replay.");
  const criteria = new Set();
  for (const criterion of protocol.criteria) {
    requireThat(id(criterion?.id) && text(criterion.rule) && !criteria.has(criterion.id),
      "Expected distinct, named protocol criteria.");
    criteria.add(criterion.id);
  }
  requireThat(protocol.revision === digest(protocol.criteria), "Protocol revision mismatch.");

  const reportIds = new Set();
  const replayed = reports.map(report => {
    requireThat(id(report?.id) && !reportIds.has(report.id), "Expected distinct report IDs.");
    const { id: reportId, abstract, fullText, review } = report;
    reportIds.add(reportId);
    let triage = null;
    if (abstract !== null) {
      requireThat(text(abstract?.text) && abstract.revision === digest(abstract.text),
        `${reportId}: abstract revision mismatch.`);
      declaredCriteria(abstract.signals, criteria, `${reportId} abstract`);
      requireThat(abstract.signals.every(signal => cites(abstract.text, signal.quote)),
        `${reportId}: abstract signal quote not found.`);
      const score = abstract.signals.length;
      triage = { revision: abstract.revision, score, action: score > 0 ? "advance" : "hold" };
    }

    const eligibility = { decision: "pending", reason: "full-text-unavailable", assessments: [] };
    if (fullText === null) {
      requireThat(review === null, `${reportId}: eligibility assessments require full text.`);
    } else {
      requireThat(list(fullText?.pages, 1, 32) && fullText.pages.every(text) &&
        fullText.revision === digest(fullText.pages), `${reportId}: full-text revision mismatch.`);
      if (review !== null) {
        requireThat(review?.protocolRevision === protocol.revision, `${reportId}: stale review protocol.`);
        declaredCriteria(review.assessments, criteria, `${reportId} full text`);
        eligibility.assessments = review.assessments.map(({ criterionId, judgment, revision, page, quote }) => {
          requireThat(["met", "not-met"].includes(judgment), `${reportId}: invalid judgment for ${criterionId}.`);
          requireThat(revision === fullText.revision, `${reportId}: stale locator revision for ${criterionId}.`);
          requireThat(Number.isInteger(page) && page >= 1 && page <= fullText.pages.length &&
            cites(fullText.pages[page - 1], quote), `${reportId}: invalid page or quote for ${criterionId}.`);
          return { criterionId, judgment, revision, page, quote };
        });
      }
      eligibility.reason = "criteria-unassessed";
      if (eligibility.assessments.length === criteria.size) {
        const failed = eligibility.assessments.filter(row => row.judgment === "not-met");
        eligibility.decision = failed.length ? "exclude" : "include";
        eligibility.reason = failed.length ? `not-met: ${failed.map(row => row.criterionId).join(", ")}` : "all-criteria-met";
      }
    }
    return { id: reportId, triage, eligibility };
  });
  return { schemaVersion: 1, protocolRevision: protocol.revision, reports: replayed };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    requireThat(process.argv.length === 2, "Usage: node scripts/check-criterion-linked-screening-replay.mjs");
    console.log(JSON.stringify(replayScreening(loadReplayFixture()), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
