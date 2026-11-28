import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const limit = 32 * 1024 * 1024;
const safe = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(value) && !value.endsWith(".") &&
  !/^(?:con|aux|prn|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
try {
  const [workspace, manifest, target, ...extra] = process.argv.slice(2);
  if (!workspace || !manifest || !target || extra.length) throw new Error("Usage: stage-supplement.mjs WORKSPACE MANIFEST NEW-DIRECTORY");
  const root = realpathSync(workspace);
  if (!lstatSync(root).isDirectory()) throw new Error("Expected a workspace directory.");
  const manifestBytes = readFileSync(manifest);
  const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(manifestBytes));
  const { requirementsRevision, files } = input ?? {};
  if (input?.schemaVersion !== 1 || typeof requirementsRevision !== "string" || !requirementsRevision.trim() ||
      requirementsRevision.length > 128 || !Array.isArray(files) || files.length < 1 || files.length > 64) {
    throw new Error("Expected a versioned requirements revision and 1 to 64 reviewed files.");
  }
  const seen = new Set(["receipt.json"]);
  let total = 0;
  const copies = files.map(entry => {
    if (!safe(entry?.name) || seen.has(entry.name.toLowerCase()) || typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error("Invalid, reserved or duplicate manifest filename or digest.");
    }
    seen.add(entry.name.toLowerCase());
    const path = join(root, entry.name);
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size > limit - total) throw new Error("Only regular inputs totaling at most 32 MiB are supported.");
    const bytes = readFileSync(path);
    if (bytes.length !== stat.size || hash(bytes) !== entry.sha256) throw new Error(`Digest or length mismatch: ${entry.name}.`);
    total += bytes.length;
    return { name: entry.name, sha256: entry.sha256, bytes };
  });
  const destination = resolve(target);
  mkdirSync(destination);
  for (const { name, bytes } of copies) writeFileSync(join(destination, name), bytes, { flag: "wx" });
  const receipt = { schemaVersion: 1, status: "staged-not-submitted", requirementsRevision, manifestSha256: hash(manifestBytes),
    files: copies.map(({ name, sha256, bytes }) => ({ name, sha256, size: bytes.length })) };
  writeFileSync(join(destination, "receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx" });
  console.log(JSON.stringify(receipt, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
