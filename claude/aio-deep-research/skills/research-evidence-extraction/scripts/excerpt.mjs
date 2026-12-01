import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

const decode = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
const text = value => typeof value === "string" && value.trim() && value.length <= 512;
try {
  const [source, request, ...extra] = process.argv.slice(2);
  if (!source || !request || extra.length) throw new Error("Usage: excerpt.mjs SOURCE REQUEST");
  const stat = lstatSync(source);
  if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error("Expected a regular source file up to 2 MiB.");
  const spec = JSON.parse(decode(readFileSync(request)));
  const { sourceId, locator, sha256, start, end } = spec ?? {};
  if (spec?.schemaVersion !== 1 || !text(sourceId) || !text(locator) || typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256) ||
      !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end - start > 4000) {
    throw new Error("Invalid evidence request or excerpt bounds.");
  }
  const bytes = readFileSync(source);
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) throw new Error("Source revision does not match the requested digest.");
  const points = Array.from(decode(bytes));
  if (end > points.length) throw new Error("Requested excerpt extends beyond the source.");
  console.log(JSON.stringify({ schemaVersion: 1, sourceId, locator, sourceSha256: sha256, start, end,
    offsetUnit: "Unicode code points", excerpt: points.slice(start, end).join(""), support: "not-reviewed" }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
