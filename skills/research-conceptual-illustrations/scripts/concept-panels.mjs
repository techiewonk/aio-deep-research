import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const icons = new Map([
  ["inputs", '<rect x="-24" y="-15" width="48" height="32" rx="4"/><path d="M-17 -5 H17 M-17 5 H17"/>'],
  ["comparison", '<circle cx="-15" cy="0" r="7"/><circle cx="15" cy="0" r="7"/><path d="M-8 0 H8"/>'],
  ["record", '<rect x="-19" y="-22" width="38" height="44" rx="4"/><path d="M-11 -10 H11 M-11 0 H11 M-11 10 H5"/>'],
]);
try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: concept-panels.mjs APPROVED-BRIEF");
  const bytes = readFileSync(file);
  const brief = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (brief?.schemaVersion !== 1 || brief.kind !== "conceptual" || !text(brief.title, 48) || !text(brief.briefRevision, 80) ||
      !Array.isArray(brief.panels) || brief.panels.length !== 3 || !brief.panels.every(panel => text(panel?.label, 22) && icons.has(panel.icon))) {
    throw new Error("Expected a version 1 conceptual brief with three valid panels.");
  }
  const title = escape(brief.title);
  const provenance = { kind: "conceptual", generator: "aio-deep-research/concept-panels-v1", briefRevision: brief.briefRevision,
    briefSha256: sha(bytes), rendererSha256: sha(readFileSync(new URL(import.meta.url))) };
  const panels = brief.panels.map(({ label, icon }, index) => `<g transform="translate(${120 + 210 * index} 112)">
<rect x="-94" y="-58" width="188" height="118" rx="10" fill="#f6f6f6"/>
<g fill="none" stroke="#222" stroke-width="2">${icons.get(icon)}</g>
<text y="42" text-anchor="middle" font-size="13">${escape(label)}</text></g>`);
  console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 216" role="img" aria-labelledby="title desc">
<title id="title">${title}</title><desc id="desc">Conceptual illustration, not empirical imagery. ${brief.panels.map(panel => escape(panel.label)).join("; ")}.</desc>
<metadata>${escape(JSON.stringify(provenance))}</metadata><rect width="660" height="216" fill="#fff"/>
<g font-family="system-ui, sans-serif" fill="#222"><text x="26" y="34" font-size="20" font-weight="600">${title}</text>
${panels.join("\n")}
<text x="26" y="199" font-size="12">Conceptual illustration — not empirical imagery</text></g></svg>`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
