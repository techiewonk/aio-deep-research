import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/.test(value);
const text = (value, max) => typeof value === "string" && Boolean(value.trim()) && value.length <= max;
const sha = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const origins = ["original", "reused", "adapted"];

function read(file) {
  if (!lstatSync(file).isFile()) throw new Error("Select a regular figure rights worklist.");
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const status = fstatSync(fd);
    if (!status.isFile() || status.size > 1024 * 1024) throw new Error("Expected a regular rights worklist up to 1 MiB.");
    const bytes = Buffer.alloc(status.size + 1);
    let n = 0;
    while (n < bytes.length) {
      const got = readSync(fd, bytes, n, bytes.length - n, null);
      if (got === 0) break;
      n += got;
    }
    if (n !== status.size) throw new Error("Worklist changed while reading.");
    return bytes.subarray(0, n);
  } finally { closeSync(fd); }
}

function componentStatus(component, figureSha256, releaseRevision) {
  if (!id(component?.id) || !origins.includes(component.origin) ||
      !text(component.sourceRevision, 128) || !sha(component.sourceSha256)) throw new Error("Invalid figure component identity.");
  const { rights } = component;
  if (rights == null) return "review-missing";
  if (!["cleared", "denied", "unknown"].includes(rights.decision)) throw new Error("Invalid rights decision.");
  if (rights.decision !== "cleared") return `rights-${rights.decision}`;
  if (rights.figureSha256 !== figureSha256 || rights.releaseRevision !== releaseRevision || rights.origin !== component.origin ||
      rights.sourceRevision !== component.sourceRevision || rights.sourceSha256 !== component.sourceSha256) return "review-stale";
  if (!text(rights.evidenceRef, 1024) || !text(rights.reviewerId, 128)) return "review-evidence-missing";
  if (component.origin !== "original" && !text(rights.creditLine, 1024)) return "credit-record-missing";
  return "clearance-recorded";
}

try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: check-figure-rights.mjs FIGURE-RIGHTS-WORKLIST");
  const bytes = read(file);
  let data;
  try { data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("Worklist must be valid UTF-8 JSON."); }
  if (data?.schemaVersion !== 1 || data.kind !== "figure-rights-worklist" || !text(data.releaseRevision, 128) ||
      !Array.isArray(data.figures) || !data.figures.length || data.figures.length > 128) throw new Error("Expected a versioned rights worklist.");
  const ids = new Set();
  const figures = data.figures.map(figure => {
    if (!id(figure?.id) || ids.has(figure.id) || !sha(figure.figureSha256) || !Array.isArray(figure.components) ||
        !figure.components.length || figure.components.length > 64) throw new Error("Invalid or duplicate figure record.");
    ids.add(figure.id);
    const components = figure.components.map(component => {
      const status = componentStatus(component, figure.figureSha256, data.releaseRevision);
      return { id: component.id, origin: component.origin, status };
    });
    if (new Set(components.map(component => component.id)).size !== components.length) throw new Error("Component IDs must be distinct within a figure.");
    return { id: figure.id, components };
  });
  const complete = figures.every(figure => figure.components.every(component => component.status === "clearance-recorded"));
  console.log(JSON.stringify({ schemaVersion: 1, status: complete ? "rights-recorded" : "not-ready", releaseRevision: data.releaseRevision,
    inputSha256: createHash("sha256").update(bytes).digest("hex"), figures,
    limits: "Checks supplied rights records only; no legal interpretation, authenticity, file-byte comparison, or release approval." }, null, 2));
  if (!complete) process.exitCode = 1;
} catch (error) {
  console.error(error.code ? "Could not open or read the selected worklist." : error.message);
  process.exitCode = 1;
}
