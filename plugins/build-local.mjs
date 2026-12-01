import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const portableSchema = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const name = "aio-deep-research";
const description = "Versioned workflows for reproducible research.";
const author = { name: "aio-deep-research contributors" };
const writeJson = (file, value) => writeFile(file, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx" });

export async function buildLocalPlugin({ target, destination, pack, roleIds = [], withHook, skillsDirectory, packageRoot }) {
  if (!["claude-code", "codex"].includes(target)) throw new Error("Choose claude-code or codex.");
  if (withHook && target !== "claude-code") throw new Error("The optional session-start hook is only available for claude-code.");
  if (!Array.isArray(roleIds) || roleIds.some(id => typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) {
    throw new Error("Invalid role IDs for plugin bundle.");
  }
  const staged = await mkdtemp(join(dirname(destination), ".aio-plugin-"));
  let claimed = false;
  try {
    const plan = await materialize({ target, destination: staged, pack, roleIds, withHook, skillsDirectory, packageRoot });
    const entries = await readdir(staged);
    await mkdir(destination); // Claim a new directory without replacing an existing one.
    claimed = true;
    for (const entry of entries) await rename(join(staged, entry), join(destination, entry));
    return plan;
  } catch (error) {
    if (claimed) await rm(destination, { recursive: true, force: true });
    throw error;
  } finally {
    await rm(staged, { recursive: true, force: true });
  }
}

async function materialize({ target, destination, pack, roleIds, withHook, skillsDirectory, packageRoot }) {
  const { version } = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8"));
  const pluginDirectory = target === "codex" ? "plugins/aio-deep-research" : ".";
  const bundle = join(destination, pluginDirectory);
  if (target === "codex") await mkdir(bundle, { recursive: true });
  await cp(join(packageRoot, "LICENSE"), join(bundle, "LICENSE"), { force: false, errorOnExist: true });
  await cp(join(packageRoot, "NOTICE"), join(bundle, "NOTICE"), { force: false, errorOnExist: true });
  await writeFile(join(bundle, "README.md"), `# aio-deep-research\n\nThis local plugin exposes the ${pack.id} skills for planning, documenting and checking research work. It does not register itself, configure services, or grant permissions. Open a new session after loading the reviewed bundle and invoke only the skill needed for the task. ${withHook ? "The optional startup hook supplies static guidance and does not read project data." : "No hook is included."}\n`, { flag: "wx" });
  const skills = join(bundle, "skills");
  await mkdir(skills);
  for (const id of pack.skills) {
    await cp(join(skillsDirectory, id), join(skills, id), { recursive: true, force: false, errorOnExist: true });
  }
  const roleDirectory = roleIds.length ? target === "claude-code" ? "agents" : "roles" : null;
  if (roleDirectory) {
    await mkdir(join(bundle, roleDirectory));
    for (const id of roleIds) await cp(join(packageRoot, "agents", `${id}.md`), join(bundle, roleDirectory, `${id}.md`), { force: false, errorOnExist: true });
  }
  if (target === "claude-code") {
    await mkdir(join(bundle, ".claude-plugin"));
    await writeJson(join(bundle, ".claude-plugin", "plugin.json"), { name, version, description, author });
    if (withHook) {
      const hooks = join(bundle, "hooks");
      await mkdir(hooks);
      await cp(join(packageRoot, "hooks", "session-start.mjs"), join(hooks, "session-start.mjs"), { force: false, errorOnExist: true });
      await writeJson(join(hooks, "hooks.json"), { hooks: { SessionStart: [{ matcher: "startup", hooks: [
        { type: "command", command: 'node "${CLAUDE_PLUGIN_ROOT}/hooks/session-start.mjs"' },
      ] }] } });
    }
  } else {
    await writeJson(join(bundle, "plugin.json"), { $schema: portableSchema, name, version, description });
    await mkdir(join(bundle, ".codex-plugin"));
    await writeJson(join(bundle, ".codex-plugin", "plugin.json"), { name, version, description, skills: "./skills/" });
    const marketplace = join(destination, ".agents", "plugins");
    await mkdir(marketplace, { recursive: true });
    await writeJson(join(marketplace, "marketplace.json"), { name: "aio-deep-research-local", plugins: [{ name,
      source: { source: "local", path: `./${pluginDirectory}` }, policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" }, category: "Research",
    }] });
  }
  return { status: "built-not-registered", target, pack: pack.id, pluginDirectory, roleDirectory, roleCount: roleIds.length, hookIncluded: withHook };
}
