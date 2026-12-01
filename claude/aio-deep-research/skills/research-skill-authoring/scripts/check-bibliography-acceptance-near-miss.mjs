import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const asset = new URL("../assets/bibliography-acceptance-near-miss.md", import.meta.url);
const heading = "TOY-1 2 Undated inventory records";
const fragment = `#${heading.toLowerCase().replaceAll(" ", "-")}`;
const boundary = "Preview only; no lookup, year inference, export, or library write.";

function pinnedBlock(section, language, sha256) {
  const matches = [...section.matchAll(new RegExp(`^\x60{3}${language}\\n([\\s\\S]*?)^\x60{3}$`, "gm"))];
  if (matches.length !== 1 || createHash("sha256").update(matches[0][1]).digest("hex") !== sha256) {
    throw new Error(`Missing, ambiguous, or changed ${language} block`);
  }
  return matches[0][1];
}

export function readExample(markdown = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(asset))) {
  const sections = markdown.split(/^## /m);
  const references = sections.filter(section => section.startsWith(`${heading}\n`));
  if (references.length !== 1 || !markdown.includes(`[exact exception, TOY-1 §2](${fragment})`)) {
    throw new Error("Missing or ambiguous TOY-1 §2 reference link");
  }
  const clause = pinnedBlock(references[0], "text", "9e3fadb1ba3c7d59a95fb074eba781ebe40678880c99ac10475d0f4090296909").slice(0, -1);
  const fixtures = JSON.parse(pinnedBlock(markdown, "json", "66c15dc7b8ba716a7015c66fc9a9d0b0d24216e7f7ba28f50931970dac225926"));
  return { fixtures, reference: { fragment, clause } };
}

function expectedPreview(records, reference) {
  const entries = [];
  const heldForReview = [];
  for (const { key, title, publicationYear, yearStatus } of records) {
    if (Number.isInteger(publicationYear)) {
      entries.push({ key, title, year: publicationYear });
    } else if (publicationYear === null && yearStatus === "confirmed-unknown") {
      entries.push({ key, title, year: "n.d.", exception: { reference: reference.fragment, quote: reference.clause } });
    } else {
      heldForReview.push({ key, reason: "Publication year not confirmed unknown." });
    }
  }
  return { entries, heldForReview, boundary };
}

function scoreActivation(scenario) {
  return Number(scenario.activated === scenario.activationExpected);
}

export function scoreExample({ fixtures: { records, positive, nearMiss }, reference }) {
  return {
    positive: {
      activation: scoreActivation(positive),
      outputCorrectness: positive.activated
        ? Number(isDeepStrictEqual(positive.output, expectedPreview(records, reference)))
        : "not-observed",
    },
    nearMiss: { activation: scoreActivation(nearMiss), outputCorrectness: "not-applicable" },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const scores = scoreExample(readExample());
  console.log(JSON.stringify(scores));
  if (scores.positive.activation !== 1 || scores.nearMiss.activation !== 1 || scores.positive.outputCorrectness !== 1) process.exitCode = 1;
}
