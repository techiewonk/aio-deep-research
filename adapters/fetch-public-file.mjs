import { createHash } from "node:crypto";
import { link, lstat, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const limit = 25 * 1024 * 1024;
const fail = message => { throw new Error(message); };

function sourceUrl(source) {
  if (source?.provider === "arxiv" && typeof source.id === "string" && /^\d{4}\.\d{4,5}v[1-9]\d{0,2}$/.test(source.id)) {
    return `https://arxiv.org/pdf/${source.id}`;
  }
  if (source?.provider === "zenodo" && typeof source.id === "string" && /^[1-9]\d{0,11}$/.test(source.id) &&
      typeof source.file === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(source.file)) {
    // Published record metadata advertises this API content link for each file.
    return `https://zenodo.org/api/records/${source.id}/files/${encodeURIComponent(source.file)}/content`;
  }
  return fail("Use a versioned modern arXiv ID or a Zenodo record ID and plain filename.");
}

export async function fetchPublicFile({ source, expectedSha256, output, allowNetwork }, fetcher = fetch) {
  if (allowNetwork !== true) fail("Network retrieval requires --allow-network.");
  if (typeof expectedSha256 !== "string" || !/^[0-9a-f]{64}$/.test(expectedSha256)) fail("Expected a previously recorded lowercase SHA-256 digest.");
  if (typeof output !== "string" || !output.trim()) fail("Select a new output file.");
  const url = sourceUrl(source);
  try {
    await lstat(output);
    fail("The selected destination already exists.");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  const response = await fetcher(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const length = Number(response.headers.get("content-length"));
  if (!response.ok || response.redirected || !response.body || length > limit ||
      (source.provider === "arxiv" && type !== "application/pdf")) {
    await response.body?.cancel();
    fail(`Source did not return the expected bounded file (HTTP ${response.status}).`);
  }
  const digest = createHash("sha256");
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) fail("Response exceeded the 25 MiB limit.");
    digest.update(chunk);
    chunks.push(chunk);
  }
  const hash = digest.digest("hex");
  if (hash !== expectedSha256) fail("Downloaded bytes do not match the selected revision digest.");
  const bytes = Buffer.concat(chunks, size);
  if (source.provider === "arxiv" && bytes.subarray(0, 5).toString("ascii") !== "%PDF-") fail("Response lacks a PDF header.");
  const target = resolve(output);
  const staged = await mkdtemp(join(dirname(target), ".aio-download-"));
  try {
    const temporary = join(staged, "verified");
    await writeFile(temporary, bytes, { flag: "wx" });
    await link(temporary, target); // Publish complete bytes without replacing a destination.
  } finally {
    await rm(staged, { recursive: true, force: true });
  }
  return { schemaVersion: 1, status: "collected", provider: source.provider, sourceUrl: url, revision: source.id,
    sha256: hash, bytes: size, mediaType: type ?? null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const [provider, id, ...args] = process.argv.slice(2);
    const file = provider === "zenodo" ? args.shift() : undefined;
    const [expectedSha256, output, flag, ...extra] = args;
    if (!id || !output || flag !== "--allow-network" || extra.length) {
      fail("Usage: fetch-public-file.mjs arxiv IDvVERSION SHA256 NEW-FILE --allow-network | zenodo RECORD FILE SHA256 NEW-FILE --allow-network");
    }
    console.log(JSON.stringify(await fetchPublicFile({ source: { provider, id, file }, expectedSha256, output, allowNetwork: true }), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
