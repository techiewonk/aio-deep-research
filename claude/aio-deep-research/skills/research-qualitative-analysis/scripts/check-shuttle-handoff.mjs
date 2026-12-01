import { createHash } from "node:crypto";
import { createReadStream, lstatSync } from "node:fs";

const assets = new URL("../assets/", import.meta.url);
const maxBytes = 32 * 1024;
const caseId = "synthetic-campus-shuttle";
const approach = "reflexive-thematic-analysis";
const sha256 = value => createHash("sha256").update(value).digest("hex");
const text = value => typeof value === "string" && value.trim().length > 0 && value.length <= 2000;
const hasFields = (value, ...fields) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));

async function readInput(file) {
  if (file !== "-") {
    const info = lstatSync(file);
    if (!info.isFile() || info.size > maxBytes) throw new Error("Expected a regular JSON file up to 32 KiB.");
  }
  const parts = [];
  let length = 0;
  for await (const part of file === "-" ? process.stdin : createReadStream(file)) {
    length += part.length;
    if (length > maxBytes) throw new Error("JSON exceeds 32 KiB.");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

function parseRecord(bytes, label) {
  let source, value;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    value = JSON.parse(source);
  } catch {
    throw new Error(`${label}: expected valid UTF-8 JSON.`);
  }
  // JSON.parse checks syntax. Scan the valid token stream before using any values,
  // keeping one set of decoded property names per object (including nested objects).
  const containers = [];
  for (const [token, colon] of source.matchAll(/"(?:[^"\\]|\\[\s\S])*"([ \t\r\n]*:)?|[{}\[\]]/g)) {
    if (token === "{" || token === "[") {
      containers.push(token === "{" ? new Set() : null);
      if (containers.length > 32) throw new Error(`${label}: JSON nesting exceeds 32 levels.`);
    } else if (token === "}" || token === "]") {
      containers.pop();
    } else if (colon) {
      const key = JSON.parse(token.slice(0, -colon.length));
      const keys = containers.at(-1);
      if (keys.has(key)) throw new Error(`${label}: duplicate JSON key.`);
      keys.add(key);
    }
  }
  return value;
}

function review(memo, evidence) {
  if (!hasFields(memo, "schemaVersion", "caseId", "evidenceRevision", "memoRevision", "approach", "readings", "negativeCases", "theme") ||
      memo.schemaVersion !== 1 || memo.caseId !== caseId || memo.approach !== approach ||
      typeof memo.memoRevision !== "string" || !/^[a-z0-9][a-z0-9.-]{0,79}$/.test(memo.memoRevision)) {
    throw new Error("Expected a versioned reflexive memo for the synthetic shuttle case.");
  }
  if (evidence.schemaVersion !== 1 || evidence.caseId !== caseId || memo.evidenceRevision !== evidence.revision) {
    throw new Error("Memo must name the bundled shuttle evidence revision exactly.");
  }

  const excerpts = new Map(evidence.excerpts.map(excerpt => [excerpt.id, excerpt]));
  function resolve(link, expected) {
    const excerpt = excerpts.get(expected.excerptId);
    if (!excerpt || !hasFields(link, "excerptId", "locator") ||
        link.excerptId !== excerpt.id || link.locator !== excerpt.locator) {
      throw new Error(`${expected.id}: expected the exact excerpt ID and locator from the bundled evidence.`);
    }
    return { excerptId: excerpt.id, sourceId: excerpt.sourceId, locator: excerpt.locator,
      excerptSha256: sha256(excerpt.text), excerpt: excerpt.text };
  }

  if (!Array.isArray(memo.readings) || memo.readings.length !== evidence.readings.length) {
    throw new Error("Memo must preserve both competing readings as separate records.");
  }
  const readings = evidence.readings.map(expected => {
    const record = memo.readings.find(row => row?.id === expected.id);
    if (!hasFields(record, "id", "position", "link") || !text(record.position)) {
      throw new Error(`${expected.id}: missing reading or analyst position.`);
    }
    return { id: expected.id, interpretation: expected.interpretation, position: record.position,
      evidence: resolve(record.link, expected) };
  });

  const known = evidence.counterexample;
  const negative = Array.isArray(memo.negativeCases) && memo.negativeCases.length === 1 ? memo.negativeCases[0] : null;
  if (!hasFields(negative, "id", "implication", "link") || negative.id !== known.id || !text(negative.implication)) {
    throw new Error(`${known.id}: memo must retain the known counterexample with its implication for the theme.`);
  }
  const counterexample = { id: known.id, observation: known.observation, implication: negative.implication,
    evidence: resolve(negative.link, known) };

  const { theme } = memo;
  if (!hasFields(theme, "decision", "statement", "rationale") || !["narrowed", "split", "retained"].includes(theme.decision) ||
      !text(theme.statement) || !text(theme.rationale)) {
    throw new Error("Memo must record a theme decision, statement and rationale.");
  }
  return { readings, negativeCases: [counterexample], theme };
}

try {
  const [file = new URL("shuttle-memo.json", assets), ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error("Usage: check-shuttle-handoff.mjs [MEMO.json | -]");
  const evidenceBytes = await readInput(new URL("shuttle-excerpts.json", assets));
  const memoBytes = await readInput(file);
  const evidence = parseRecord(evidenceBytes, "Evidence");
  const memo = parseRecord(memoBytes, "Memo");
  const links = review(memo, evidence);
  console.log(JSON.stringify({ schemaVersion: 1, status: "declared-links-checked", caseId, approach,
    evidenceRevision: evidence.revision, evidenceSha256: sha256(evidenceBytes),
    memoRevision: memo.memoRevision, memoSha256: sha256(memoBytes), ...links,
    scope: "Synthetic case only. Checks declared evidence links and retention, not the validity of interpretations or theme decisions." }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
