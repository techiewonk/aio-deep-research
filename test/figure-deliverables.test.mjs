import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const run = (relative, ...args) => spawnSync(process.execPath, [fileURLToPath(new URL(`../skills/${relative}`, import.meta.url)), ...args], { encoding: "utf8" });
async function workspace(t) {
  const temp = await mkdtemp(join(tmpdir(), "aio-visuals-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  return temp;
}

test("schematic binds its source and rejects a missing component; illustration discloses origin", async t => {
  const temp = await workspace(t);
  const method = join(temp, "method.json");
  const graph = { schemaVersion: 1, sourceRevision: "method-v2", nodes: [{ id: "input", label: "Frozen input" }, { id: "output", label: "Run receipt" }], edges: [{ from: "input", to: "output", label: "computes" }] };
  await writeFile(method, JSON.stringify(graph));
  const schematic = run("research-scientific-schematics/scripts/method-graph.mjs", method);
  assert.equal(schematic.status, 0, schematic.stderr);
  assert.match(schematic.stdout, /component0 -->\|computes\| component1/);
  assert.ok(schematic.stdout.includes(sha(await readFile(method))));
  graph.edges[0].to = "missing";
  await writeFile(method, JSON.stringify(graph));
  assert.equal(run("research-scientific-schematics/scripts/method-graph.mjs", method).status, 1);

  const brief = join(temp, "brief.json");
  const input = { schemaVersion: 1, kind: "conceptual", title: "Inputs & outcomes", briefRevision: "brief-v1",
    panels: [{ label: "Known inputs", icon: "inputs" }, { label: "Compare", icon: "comparison" }, { label: "Record", icon: "record" }] };
  await writeFile(brief, JSON.stringify(input));
  const illustration = run("research-conceptual-illustrations/scripts/concept-panels.mjs", brief);
  assert.equal(illustration.status, 0, illustration.stderr);
  assert.match(illustration.stdout, /Inputs &amp; outcomes/);
  assert.match(illustration.stdout, /not empirical imagery/);
  assert.ok(illustration.stdout.includes(sha(await readFile(brief))));
  await writeFile(brief, JSON.stringify({ ...input, kind: "empirical" }));
  assert.equal(run("research-conceptual-illustrations/scripts/concept-panels.mjs", brief).status, 1);
});

test("audit and supplement staging bind exact files and detect changed exports", async t => {
  const temp = await workspace(t);
  const filenames = ["figure.svg", "results.json", "caption.txt"];
  const texts = ["<svg/>", '{"value":5}', "Synthetic results in fixture units."];
  const files = [];
  for (const [index, name] of filenames.entries()) {
    await writeFile(join(temp, name), texts[index]);
    files.push({ name, sha256: sha(texts[index]) });
  }
  const worklist = join(temp, "worklist.json");
  const manifest = join(temp, "manifest.json");
  await writeFile(worklist, JSON.stringify({ schemaVersion: 1, figures: [{ id: "figure1", export: files[0], source: files[1], caption: files[2] }] }));
  await writeFile(manifest, JSON.stringify({ schemaVersion: 1, requirementsRevision: "venue-draft-v1", files }));
  const audit = () => run("research-figure-audit/scripts/audit-figures.mjs", temp, worklist);
  const stage = name => run("research-supplement-packaging/scripts/stage-supplement.mjs", temp, manifest, join(temp, name));
  const audited = audit();
  assert.equal(audited.status, 0, audited.stderr);
  assert.equal(JSON.parse(audited.stdout).status, "files-match");
  assert.ok(JSON.parse(audited.stdout).manualReview.includes("accessibility"));
  const staged = stage("supplement");
  assert.equal(staged.status, 0, staged.stderr);
  assert.equal(JSON.parse(await readFile(join(temp, "supplement", "receipt.json"), "utf8")).status, "staged-not-submitted");
  assert.equal(await readFile(join(temp, "supplement", "figure.svg"), "utf8"), texts[0]);
  assert.equal(stage("supplement").status, 1);
  await writeFile(join(temp, filenames[0]), "changed");
  assert.equal(JSON.parse(audit().stdout).findings[0].status, "digest-mismatch");
  assert.equal(stage("stale").status, 1);
  await assert.rejects(readFile(join(temp, "stale", "receipt.json")), { code: "ENOENT" });
});
