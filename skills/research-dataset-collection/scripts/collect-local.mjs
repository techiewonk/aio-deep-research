import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

function readRegular(path, limit) {
  if (!lstatSync(path).isFile()) throw new Error("Select a regular file, not a link or directory.");
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > limit) throw new Error("File is not regular or exceeds the size limit.");
    const bytes = Buffer.alloc(stat.size + 1);
    let total = 0;
    while (total < bytes.length) {
      const next = readSync(fd, bytes, total, bytes.length - total, null);
      if (!next) break;
      total += next;
    }
    if (total !== stat.size) throw new Error("File size changed during acquisition.");
    return bytes.subarray(0, total);
  } finally { closeSync(fd); }
}

try {
  const [input, metadata, output, ...extra] = process.argv.slice(2);
  if (!input || !metadata || !output || extra.length) throw new Error("Usage: collect-local.mjs INPUT METADATA NEW-OUTPUT");
  const spec = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(readRegular(metadata, 65536)));
  const { source, revision, accessTerms, split, sha256: expected } = spec ?? {};
  if (![source, revision, accessTerms, split].every(value => typeof value === "string" && value.trim() && value.length <= 1024) ||
      typeof expected !== "string" || !/^[0-9a-f]{64}$/.test(expected)) {
    throw new Error("Metadata must identify source, revision, access terms, split and expected lowercase SHA-256.");
  }
  const bytes = readRegular(input, 10 * 1024 * 1024);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== expected) throw new Error("Input bytes do not match the selected dataset revision.");
  writeFileSync(output, bytes, { flag: "wx" });
  console.log(JSON.stringify({ schemaVersion: 1, kind: "local-dataset-acquisition", status: "collected", source, revision,
    accessTerms, split, sha256, bytes: bytes.length, file: basename(output) }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
