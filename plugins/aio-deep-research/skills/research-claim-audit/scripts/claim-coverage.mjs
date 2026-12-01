import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

const digest = data => createHash("sha256").update(data).digest("hex");
const hash = value => digest(JSON.stringify(value));
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = (value, limit) => typeof value === "string" && Boolean(value.trim()) && value.length <= limit;
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const requiredEvidence = { measured: "measured-result", literature: "source-passage", proposal: "plan" };

function collect(rows, validate, kind) {
  const result = new Map();
  for (const row of rows) {
    if (!id(row?.id) || result.has(row.id) || !validate(row)) throw new Error(`Invalid or duplicate ${kind} record.`);
    result.set(row.id, row);
  }
  return result;
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: claim-coverage.mjs CLAIM-WORKLIST");
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Expected a regular worklist file up to 2 MiB.");
  const bytes = readFileSync(file);
  if (bytes.length > 2 * 1024 * 1024) throw new Error("Worklist grew beyond the size limit.");
  const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const { manuscriptRevision, claims, evidence, reviews } = input ?? {};
  if (input?.schemaVersion !== 1 || input.kind !== "claim-worklist" || !text(manuscriptRevision, 128) ||
      ![claims, evidence, reviews].every(rows => Array.isArray(rows) && rows.length <= 10000) || !claims.length) {
    throw new Error("Expected a versioned claim worklist.");
  }
  const claimRows = collect(claims, row => Object.keys(requiredEvidence).includes(row.kind) && text(row.text, 4000), "claim");
  const evidenceRows = collect(evidence, row => Object.values(requiredEvidence).includes(row.kind) && text(row.sourceRevision, 128) &&
    text(row.locator, 256) && ["available", "metadata-only", "unavailable"].includes(row.access) &&
    (row.access === "available" ? sha(row.contentSha256) : row.contentSha256 == null), "evidence");
  const claimDigests = new Map(claims.map(row => [row.id, hash([row.id, manuscriptRevision, row.kind, row.text])]));
  const evidenceDigests = new Map(evidence.map(row => [row.id, hash([row.id, row.kind, row.sourceRevision, row.locator, row.access, row.contentSha256 ?? null])]));
  const links = new Map(claims.map(row => [row.id, []]));
  for (const item of reviews) {
    if (!claimRows.has(item?.claimId) || !evidenceRows.has(item.evidenceId) || !id(item.reviewerId) ||
        !sha(item.claimSha256) || !sha(item.evidenceSha256) || !["supports", "partial", "contradicts", "uncertain"].includes(item.judgment)) {
      throw new Error("Review must name existing claim and evidence IDs, exact digests, reviewer ID and judgment.");
    }
    const target = evidenceRows.get(item.evidenceId);
    const claim = claimRows.get(item.claimId);
    const status = item.claimSha256 !== claimDigests.get(item.claimId) || item.evidenceSha256 !== evidenceDigests.get(item.evidenceId)
      ? "stale" : target.access !== "available" || target.kind !== requiredEvidence[claim.kind] ? "ineligible-evidence" : "current";
    links.get(item.claimId).push({ evidenceId: item.evidenceId, reviewerId: item.reviewerId, judgment: item.judgment, status });
  }
  const results = claims.map(claim => {
    const found = links.get(claim.id);
    const current = found.filter(item => item.status === "current");
    const hasSupport = current.some(item => item.judgment === "supports");
    const status = current.some(item => item.judgment !== "supports") ? "review-finding-open" : hasSupport ? "recorded-support" : "review-needed";
    return { id: claim.id, claimSha256: claimDigests.get(claim.id), kind: claim.kind, status, reviews: found };
  });
  const complete = results.every(item => item.status === "recorded-support");
  console.log(JSON.stringify({ schemaVersion: 1, manuscriptRevision, inputSha256: digest(bytes),
    status: complete ? "coverage-recorded" : "not-ready", claims: results,
    evidenceDigests: evidence.map(item => ({ id: item.id, sha256: evidenceDigests.get(item.id) })),
    scope: "Recorded review consistency only; no independent entailment, authority or submission check." }, null, 2));
  if (!complete) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
