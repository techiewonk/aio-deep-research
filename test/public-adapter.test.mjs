import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fetchPublicFile } from "../adapters/fetch-public-file.mjs";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");

test("public adapter requires opt-in, selects a fixed endpoint and pins bytes", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-public-adapter-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const bytes = "%PDF-1.7\nsynthetic mock body";
  const output = join(temp, "paper.pdf");
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(url, "https://arxiv.org/pdf/2401.00001v2");
    assert.equal(options.redirect, "error");
    return new Response(bytes, { headers: { "Content-Type": "application/pdf" } });
  };
  const request = { source: { provider: "arxiv", id: "2401.00001v2" }, expectedSha256: sha(bytes), output };
  await assert.rejects(fetchPublicFile(request, fetcher), /requires --allow-network/);
  await assert.rejects(fetchPublicFile({ ...request, source: { provider: "arxiv", id: "2401.00001" }, allowNetwork: true }, fetcher), /versioned/);
  assert.equal(calls, 0);
  await assert.rejects(fetchPublicFile({ ...request, expectedSha256: "0".repeat(64), allowNetwork: true }, fetcher), /do not match/);
  await assert.rejects(readFile(output), { code: "ENOENT" });
  const receipt = await fetchPublicFile({ ...request, allowNetwork: true }, fetcher);
  assert.equal(receipt.sha256, sha(bytes));
  assert.equal(await readFile(output, "utf8"), bytes);
  await assert.rejects(fetchPublicFile({ ...request, allowNetwork: true }, fetcher), /already exists/);
  assert.equal(calls, 2);
});

test("public adapter leaves no output after a redirect, oversize stream or invalid PDF", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-public-bounds-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const output = join(temp, "paper.pdf");
  const body = "not a PDF";
  const request = { source: { provider: "arxiv", id: "2401.00001v2" }, expectedSha256: sha(body), output, allowNetwork: true };
  const redirected = new Response(body, { headers: { "Content-Type": "application/pdf" } });
  Object.defineProperty(redirected, "redirected", { value: true });
  await assert.rejects(fetchPublicFile(request, async () => redirected), /expected bounded file/);
  const oversize = new ReadableStream({ start(controller) {
    const chunk = new Uint8Array(1024 * 1024);
    for (let i = 0; i < 26; i++) controller.enqueue(chunk);
    controller.close();
  } });
  await assert.rejects(fetchPublicFile(request, async () => new Response(oversize, { headers: { "Content-Type": "application/pdf" } })), /exceeded the 25 MiB limit/);
  await assert.rejects(fetchPublicFile(request, async () => new Response(body, { headers: { "Content-Type": "application/pdf" } })), /lacks a PDF header/);
  await assert.rejects(readFile(output), { code: "ENOENT" });
});

test("public dataset adapter refuses errors and only forms plain record file URLs", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-public-data-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const bytes = "a,b\n1,2\n";
  const output = join(temp, "data.csv");
  const request = { source: { provider: "zenodo", id: "12345", file: "sample.csv" }, expectedSha256: sha(bytes), output, allowNetwork: true };
  await assert.rejects(fetchPublicFile(request, async () => new Response("not available", { status: 404 })), /HTTP 404/);
  await assert.rejects(readFile(output), { code: "ENOENT" });
  await assert.rejects(fetchPublicFile({ ...request, source: { ...request.source, file: "../bad" } }, async () => assert.fail("must not fetch")), /plain filename/);
  const receipt = await fetchPublicFile(request, async url => {
    assert.equal(url, "https://zenodo.org/api/records/12345/files/sample.csv/content");
    return new Response(bytes);
  });
  assert.equal(receipt.revision, "12345");
  assert.equal(await readFile(output, "utf8"), bytes);
});
