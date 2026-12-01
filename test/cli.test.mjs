import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";

const cli = fileURLToPath(new URL("../bin/aio-deep-research.mjs", import.meta.url));
const skill = "research-paper-retrieval";
const starter = [skill, "research-statistical-analysis", "research-figure-planning"];
const engineering = ["research-software-selection", "research-code-testing", "research-code-verification"];

function run(...args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
}

async function workspace(t) {
  const folder = await mkdtemp(join(tmpdir(), "aio-deep-research-test-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

test("catalog lists and validates shipped skills", () => {
  const listed = run("list", "--json");
  assert.equal(listed.status, 0, listed.stderr);
  const entries = JSON.parse(listed.stdout);
  assert.deepEqual(entries.slice(0, 19).map(item => item.id), [
    ...starter, ...engineering, "research-experiment-execution", "research-statistical-tables", "research-statistical-plots", "research-claim-audit",
    "research-dataset-collection", "research-flow-diagrams", "research-scientific-schematics", "research-conceptual-illustrations",
    "research-figure-audit", "research-supplement-packaging", "research-study-screening", "research-evidence-extraction", "research-model-training",
  ]);
  assert.deepEqual([...new Set(entries.map(item => item.phase))].sort(), Array.from({ length: 45 }, (_, i) => `R${String(i).padStart(2, "0")}`));
  assert.equal(entries.length, 85);
  assert.ok(entries.some(entry => entry.id === "research-run-comparison" && entry.phase === "R27"));
  assert.equal(entries.find(entry => entry.id === "research-deck-assembly")?.phase, "R33");
  const evidenceIndex = entries.at(-1);
  assert.equal(evidenceIndex.id, "research-evidence-index");
  assert.equal(evidenceIndex.phase, "R44");
  const agents = run("list", "--agents", "--json");
  assert.equal(agents.status, 0, agents.stderr);
  assert.equal(JSON.parse(agents.stdout).length, 21);
  assert.equal(run("list", "--agents", "--packs").status, 1);
  const check = run("validate");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /85 skill bundles and 21 role definitions/);
});

test("lists exact pack membership in both formats", () => {
  const result = run("list", "--packs", "--json");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).map(({ id, skills }) => [id, skills]), [
    ["starter", starter], ["research-engineering", engineering],
  ]);
  const text = run("list", "--packs");
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /research-engineering/);
});

test("default install remains the three starter skills", async t => {
  const project = await workspace(t);
  const result = run("install", "--project", project);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(await readdir(join(project, ".agents", "skills")), [...starter].sort());
});

test("engineering pack previews, installs only replacement skill files, and refuses collisions", async t => {
  const project = await workspace(t);
  const args = ["install", "--project", project, "--pack", "research-engineering"];
  const preview = run(...args, "--dry-run");
  assert.equal(preview.status, 0, preview.stderr);
  for (const id of engineering) assert.ok(preview.stdout.includes(id));
  assert.deepEqual(await readdir(project), []);
  const installed = run(...args);
  assert.equal(installed.status, 0, installed.stderr);
  const directory = join(project, ".agents", "skills");
  assert.deepEqual(await readdir(directory), [...engineering].sort());
  const engineeringFiles = {
    'research-software-selection': [
      'assets/option-scorecard-sensitivity.md', 'scripts/check-option-scorecard-sensitivity.mjs',
      'assets/scorecard-gates-and-preferences.md', 'scripts/check-scorecard-gates-and-preferences.mjs',
      'assets/migration-metadata-parity-hold.md',
      'assets/version-matched-debug-evidence.md', 'scripts/check-version-matched-debug-evidence.mjs',
      'assets/compute-cost-crossover-fixture.md', 'scripts/check-compute-cost-crossover-fixture.mjs',
      'assets/software-adoption-and-suitability.md', 'scripts/check-software-adoption-and-suitability.mjs',
      'assets/pinned-api-stored-response-and-reuse-evidence.md', 'scripts/check-pinned-api-stored-response-and-reuse-evidence.mjs',
      'assets/software-selection-readiness-and-reference-fixtures.md', 'scripts/check-software-selection-readiness-and-reference-fixtures.mjs',
      'assets/scoped-capability-and-adoption-receipts.md', 'scripts/check-scoped-capability-and-adoption-receipts.mjs',
      'assets/verified-fragment-fixtures.md',
    ],
    'research-code-testing': [
      'assets/owned-test-gate-coverage.md', 'scripts/check-owned-test-gate-coverage.mjs',
      'assets/revision-bound-test-gate-history.md', 'scripts/check-revision-bound-test-gate-history.mjs',
      'assets/test-boundary-substitution-coverage.md', 'scripts/check-test-boundary-substitution-coverage.mjs',
      'assets/weighted-batch-state-replay.md', 'scripts/check-weighted-batch-state-replay.mjs',
      'assets/mobile-empty-state-and-caution.md', 'scripts/check-mobile-empty-state-and-caution.mjs',
      'assets/mobile-keyboard-observed-proof.md', 'assets/verified-fragment-fixtures.md',
      'assets/property-mutant-and-worker-fault-checks.md', 'assets/migration-rollback-and-assertion-replay.md',
      'assets/anomaly-replay-and-browser-handoff.md', 'scripts/check-anomaly-replay-and-browser-handoff.mjs',
      'assets/testing-rules-and-execution-receipts.md', 'scripts/check-testing-rules-and-execution-receipts.mjs',
      'assets/change-compatibility-and-suite-audit.md', 'scripts/check-change-compatibility-and-suite-audit.mjs',
      'assets/stateful-replay-fault-matrix-and-port-contract.md',
      'assets/native-observed-narrow-report.md',
      'assets/native-observed-survey-navigation.md', 'scripts/check-native-observed-survey-navigation.mjs',
    ],
    'research-code-verification': [
      'assets/residual-and-conditioning-evidence.md',
      'assets/convergence-and-sensitivity-cases.md',
      'assets/numerical-reference-and-identification.md',
      'assets/fixed-grid-convergence-control.md',
      'assets/convergence-and-notebook-preflight-replay.md', 'scripts/check-convergence-and-notebook-preflight-replay.mjs',
      'assets/driven-journey-coverage-and-run-log-evidence.md', 'scripts/check-driven-journey-coverage-and-run-log-evidence.mjs',
      'assets/pinned-log-and-interchange-replay.md', 'scripts/check-pinned-log-and-interchange-replay.mjs',
      'assets/offline-verification-receipts.md', 'scripts/check-offline-verification-receipts.mjs',
      'assets/research-code-handoff-audit.md', 'scripts/check-research-code-handoff-audit.mjs',
      'assets/failure-diagnosis-and-numerical-controls.md', 'scripts/check-failure-diagnosis-and-numerical-controls.mjs',
      'assets/verified-fragment-fixtures.md',
      'scripts/check-convergence-and-sensitivity-cases.mjs',
      'scripts/check-numerical-reference-and-identification.mjs',
    ],
  };
  for (const id of engineering) {
    const files = ['SKILL.md', ...engineeringFiles[id]];
    const directories = [...new Set(files.filter(file => file.includes('/')).map(file => file.split('/')[0]))];
    const actual = (await readdir(join(directory, id), { recursive: true })).map(file => file.replaceAll('\\', '/'));
    assert.deepEqual(actual.sort(), [...files, ...directories].sort());
    for (const file of files) {
      assert.deepEqual(await readFile(join(directory, id, file)),
        await readFile(new URL(`../skills/${id}/${file}`, import.meta.url)));
    }
  }
  const retry = run(...args);
  assert.equal(retry.status, 1);
  assert.match(retry.stderr, /already exists/);
});

test("rejects unknown packs and mixed selections without writing", async t => {
  const project = await workspace(t);
  const args = ["install", "--project", project];
  const unknown = run(...args, "--pack", "missing");
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown pack/);
  const mixed = run(...args, "--pack", "research-engineering", skill);
  assert.equal(mixed.status, 1);
  assert.match(mixed.stderr, /cannot be combined/);
  assert.deepEqual(await readdir(project), []);
});

test("invalid catalog pack reference prevents project writes", async t => {
  const packageCopy = await workspace(t);
  const project = await workspace(t);
  await mkdir(join(packageCopy, "bin"));
  await mkdir(join(packageCopy, "catalog"));
  const copiedCli = join(packageCopy, "bin", "aio-deep-research.mjs");
  await cp(cli, copiedCli);
  const catalog = JSON.parse(await readFile(new URL("../catalog/skills.json", import.meta.url), "utf8"));
  catalog.packs[1].skills.push("unknown-bundle");
  await writeFile(join(packageCopy, "catalog", "skills.json"), JSON.stringify(catalog));
  const result = spawnSync(process.execPath, [copiedCli, "install", "--project", project], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Invalid or duplicate pack catalog entry/);
  assert.deepEqual(await readdir(project), []);
});

test("project dry run leaves the target untouched", async t => {
  const project = await workspace(t);
  const result = run("install", "--project", project, "--dry-run", skill);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Would install/);
  assert.deepEqual(await readdir(project), []);
});

test("installs the selected bundle and preserves existing content on retry", async t => {
  const project = await workspace(t);
  const first = run("install", "--project", project, skill);
  assert.equal(first.status, 0, first.stderr);
  const installed = join(project, ".agents", "skills", skill, "SKILL.md");
  assert.equal(await readFile(installed, "utf8"), await readFile(new URL(`../skills/${skill}/SKILL.md`, import.meta.url), "utf8"));
  await writeFile(installed, "Local edits");
  const retry = run("install", "--project", project, skill);
  assert.equal(retry.status, 1);
  assert.match(retry.stderr, /already exists/);
  assert.equal(await readFile(installed, "utf8"), "Local edits");
});

test("refuses redirected project skill directories", async t => {
  const project = await workspace(t);
  const external = await workspace(t);
  await mkdir(join(project, ".agents"));
  await symlink(external, join(project, ".agents", "skills"), "junction");
  const result = run("install", "--project", project, skill);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /regular project directory/);
  assert.deepEqual(await readdir(external), []);
});

test("audit inventories local config without reading content or following redirects", async t => {
  const project = await workspace(t);
  const external = await workspace(t);
  await writeFile(join(project, ".mcp.json"), "must not be echoed or parsed");
  const clean = run("audit", "--project", project);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(JSON.parse(clean.stdout).findings.find(row => row.surface === ".mcp.json").state, "manual-review-required");
  assert.doesNotMatch(clean.stdout, /must not be echoed/);
  assert.deepEqual(await readdir(project), [".mcp.json"]);
  await symlink(external, join(project, ".claude"), "junction");
  const blocked = run("audit", "--project", project);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.equal(JSON.parse(blocked.stdout).findings.find(row => row.surface === ".claude/settings.json").state, "redirected");
  assert.deepEqual(await readdir(external), []);
});

test("rejects unknown names before creating project directories", async t => {
  const project = await workspace(t);
  const result = run("install", "--project", project, "../external");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown skill/);
  assert.deepEqual(await readdir(project), []);
});
