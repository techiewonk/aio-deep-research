import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { phaseRows, planPhase } from "../workflows/plan-phase.mjs";
import { buildLocalPlugin } from "../plugins/build-local.mjs";

const cli = fileURLToPath(new URL("../bin/aio-deep-research.mjs", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const readJson = async file => JSON.parse(await readFile(file, "utf8"));

test("every research phase has all four read-only planner entry routes", async () => {
  for (let i = 0; i < 45; i++) {
    const phase = `R${String(i).padStart(2, "0")}`;
    for (const route of ["create", "review", "revise", "resume"]) {
      const plan = await planPhase({ phase, route, skills: [] });
      assert.equal(plan.phase, phase);
      assert.equal(plan.route, route);
      assert.equal(plan.externalEffects, false);
      assert.ok(plan.deliverable);
      assert.ok(plan.returnWhen);
      assert.ok(plan.candidateSteps.length >= 2);
    }
  }
  const review = run("plan", "--phase", "R33", "--route", "review");
  assert.equal(review.status, 0, review.stderr);
  const plan = JSON.parse(review.stdout);
  assert.ok(plan.packagedSkillIds.includes("research-flow-diagrams"));
  assert.ok(plan.packagedSkillIds.includes("research-deck-assembly"));
  assert.equal(plan.title, "Figures, tables and supplements");
  assert.deepEqual(plan.candidateSteps, ["Plan figures", "generate tables and plots", "make flow diagrams and schematics",
    "create conceptual imagery when useful", "audit and package"]);
  assert.throws(() => phaseRows("| R00 | Step | Return | ignored", 3), /table delimiter/);
  assert.throws(() => phaseRows("| R00 | Step; ; Next | Return |", 3), /Invalid phase row/);
  assert.equal(run("plan", "--phase", "R45").status, 1);
});

test("failed build removes staging without claiming the destination", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-failed-plugin-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await assert.rejects(buildLocalPlugin({ target: "claude-code", destination: join(temp, "new"),
    pack: { id: "fixture", skills: ["missing-skill"] }, withHook: false, skillsDirectory: join(temp, "missing"),
    packageRoot: fileURLToPath(new URL("../", import.meta.url)) }), { code: "ENOENT" });
  assert.deepEqual(await readdir(temp), []);
});

test("creates local plugin trees for both hosts and only includes an explicit hook", async t => {
  const temp = await mkdtemp(join(tmpdir(), "aio-plugin-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const standard = join(temp, "standard");
  const bundled = join(temp, "with-hook");
  const codex = join(temp, "codex");
  for (const [host, path, flags] of [["claude-code", standard, []], ["claude-code", bundled, ["--with-hook"]], ["codex", codex, []]]) {
    const result = run("plugin", "--target", host, "--output", path, ...flags);
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.status, "built-not-registered");
    assert.deepEqual(await readdir(join(path, output.pluginDirectory, "skills")), ["research-figure-planning", "research-paper-retrieval", "research-statistical-analysis"]);
  }
  assert.equal((await readJson(join(standard, ".claude-plugin", "plugin.json"))).name, "aio-deep-research");
  await assert.rejects(readdir(join(standard, "hooks")), { code: "ENOENT" });
  const { hooks } = await readJson(join(bundled, "hooks", "hooks.json"));
  assert.equal(hooks.SessionStart[0].matcher, "startup");
  const hook = spawnSync(process.execPath, [join(bundled, "hooks", "session-start.mjs")], { encoding: "utf8" });
  assert.equal(hook.status, 0, hook.stderr);
  assert.equal(JSON.parse(hook.stdout).hookSpecificOutput.hookEventName, "SessionStart");
  const local = join(codex, "plugins", "aio-deep-research");
  assert.equal((await readJson(join(local, "plugin.json"))).name, "aio-deep-research");
  assert.equal((await readJson(join(local, ".codex-plugin", "plugin.json"))).skills, "./skills/");
  assert.equal((await readJson(join(codex, ".agents", "plugins", "marketplace.json"))).plugins[0].source.path, "./plugins/aio-deep-research");
  const noRole = run("plugin", "--target", "claude-code", "--output", join(temp, "named-with-roles"), "--with-roles");
  assert.equal(noRole.status, 1);
  assert.match(noRole.stderr, /no complete role bindings/);
  await assert.rejects(readdir(join(temp, "named-with-roles")), { code: "ENOENT" });
  const all = join(temp, "all");
  const full = run("plugin", "--target", "claude-code", "--output", all, "--all", "--with-roles");
  assert.equal(full.status, 0, full.stderr);
  assert.equal(JSON.parse(full.stdout).roleCount, 21);
  assert.equal((await readdir(join(all, "agents"))).length, 21);
  const portable = join(temp, "codex-all");
  const codexRoles = run("plugin", "--target", "codex", "--output", portable, "--all", "--with-roles");
  assert.equal(codexRoles.status, 0, codexRoles.stderr);
  assert.equal((await readdir(join(portable, "plugins", "aio-deep-research", "roles"))).length, 21);
  await assert.rejects(readdir(join(portable, "plugins", "aio-deep-research", "agents")), { code: "ENOENT" });
  const listed = JSON.parse(run("list", "--json").stdout).map(skill => skill.id).sort();
  assert.deepEqual((await readdir(join(all, "skills"))).sort(), listed);
  assert.equal(run("plugin", "--target", "claude-code", "--output", join(temp, "mixed"), "--pack", "starter", "--all").status, 1);
  assert.equal(run("plugin", "--target", "claude-code", "--output", standard).status, 1);
  assert.equal(run("plugin", "--target", "codex", "--output", join(temp, "invalid"), "--with-hook").status, 1);
  await assert.rejects(readdir(join(temp, "invalid")), { code: "ENOENT" });
});
