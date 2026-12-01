import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const label = value => typeof value === "string" && value.length > 0 && value.length <= 128 && value === value.trim() && !/[\p{Cc}\p{Cf}]/u.test(value);
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const stages = ["title-abstract", "full-text"];
const reason = value => typeof value === "string" && Boolean(value.trim()) && value.length <= 1000;

function review(value, name) {
  if (!isRecord(value) || !id(value.reviewerId) || !label(value.protocolRevision) || !label(value.sourceRevision) ||
      !stages.includes(value.stage) || !["include", "exclude"].includes(value.decision) || !reason(value.reason)) {
    throw new Error(`Invalid ${name} review metadata or decision.`);
  }
  return value;
}

function screen(row, protocolRevision, stage) {
  const pending = (code, extras = {}) => ({ outcome: { id: row.id, decision: "pending", reason: code }, audit: { id: row.id, code, ...extras } });
  const current = value => value.protocolRevision === protocolRevision && value.stage === stage && value.sourceRevision === row.sourceRevision;
  if (row.first == null || row.second == null) return pending("review-missing");
  const first = review(row.first, "first");
  const second = review(row.second, "second");
  if (!current(first) || !current(second)) return pending("review-context-stale");
  const reviewerIds = [first.reviewerId.toLowerCase(), second.reviewerId.toLowerCase()];
  if (reviewerIds[0] === reviewerIds[1]) return pending("reviewer-not-distinct");
  if (first.decision === second.decision) {
    return { outcome: { id: row.id, decision: first.decision, reason: "Two current reviewers agree; see original reasons." },
      audit: { id: row.id, code: "reviewers-agree", reviewerIds } };
  }
  const pairSha256 = hash(JSON.stringify([row.id, protocolRevision, stage, row.sourceRevision,
    ...[first, second].map(value => [value.reviewerId, value.decision, value.reason])]));
  if (row.adjudication == null) return pending("adjudication-needed", { pairSha256, reviewerIds });
  const adjudication = review(row.adjudication, "adjudication");
  if (!current(adjudication) || adjudication.pairSha256 !== pairSha256) return pending("adjudication-context-stale", { pairSha256, reviewerIds });
  if (reviewerIds.includes(adjudication.reviewerId.toLowerCase())) return pending("adjudicator-not-distinct", { pairSha256, reviewerIds });
  return { outcome: { id: row.id, decision: adjudication.decision, reason: adjudication.reason },
    audit: { id: row.id, code: "adjudicated", pairSha256, reviewerIds, adjudicatorId: adjudication.reviewerId } };
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: review-pairs.mjs DUAL-SCREENING-WORKLIST");
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Expected a regular worklist file up to 2 MiB.");
  const bytes = readFileSync(file);
  if (bytes.length > 2 * 1024 * 1024) throw new Error("Worklist grew beyond the size limit.");
  const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const { protocolRevision, stage, records } = input ?? {};
  if (input?.schemaVersion !== 1 || input.kind !== "dual-screening-worklist" || !label(protocolRevision) || !stages.includes(stage) ||
      !Array.isArray(records) || !records.length || records.length > 10000) throw new Error("Expected a versioned dual-screening worklist.");
  const seen = new Set();
  const pairs = records.map(row => {
    if (!id(row?.id) || seen.has(row.id) || !label(row.sourceRevision)) throw new Error("Expected distinct record IDs and source revisions.");
    seen.add(row.id);
    return screen(row, protocolRevision, stage);
  });
  console.log(JSON.stringify({ schemaVersion: 1, protocolRevision, stage, inputSha256: hash(bytes),
    records: pairs.map(item => item.outcome), audit: pairs.map(item => item.audit),
    scope: "Declared review record consistency only; no eligibility judgment, authentication, or approval." }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
