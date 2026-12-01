#!/usr/bin/env node
import { cp, lstat, mkdir, readFile, readdir, realpath, rename, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const skillRoot = join(root, "skills");
const validId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const help = `aio-deep-research

Usage:
  aio-deep-research list [--packs | --agents] [--json]
  aio-deep-research validate
  aio-deep-research audit --project <directory>
  aio-deep-research plan --phase <R00–R44> [--route create|review|revise|resume]
  aio-deep-research plugin --target <claude-code|codex> --output <new-directory> [--pack <id> | --all] [--with-roles] [--with-hook]
  aio-deep-research install --project <directory> [--dry-run] [--pack <id> | skill ...]
`;

async function fileInfo(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}

async function loadCatalog() {
  const catalog = JSON.parse(await readFile(join(root, "catalog", "skills.json"), "utf8"));
  if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.skills) || !catalog.skills.length) {
    throw new Error("Invalid skill catalog.");
  }
  const seen = new Set();
  for (const entry of catalog.skills) {
    if (!entry || typeof entry.id !== "string" || !validId.test(entry.id) || entry.id.length > 64 ||
        !/^R\d\d$/.test(entry.phase) || typeof entry.summary !== "string" ||
        !entry.summary.trim() || seen.has(entry.id)) {
      throw new Error("Invalid or duplicate skill catalog entry.");
    }
    seen.add(entry.id);
  }
  const packIds = new Set();
  if (!Array.isArray(catalog.packs)) throw new Error("Missing pack catalog.");
  for (const pack of catalog.packs) {
    if (!pack || typeof pack.id !== "string" || !validId.test(pack.id) || packIds.has(pack.id) ||
        typeof pack.summary !== "string" || !pack.summary.trim() ||
        !Array.isArray(pack.skills) || !pack.skills.length ||
        new Set(pack.skills).size !== pack.skills.length || pack.skills.some(id => !seen.has(id))) {
      throw new Error("Invalid or duplicate pack catalog entry.");
    }
    packIds.add(pack.id);
  }
  if (!packIds.has("starter")) throw new Error("Missing starter pack.");
  return catalog;
}

async function loadRoles(skills) {
  const catalog = JSON.parse(await readFile(join(root, "catalog", "agents.json"), "utf8"));
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.agents) || !catalog.agents.length) throw new Error("Invalid role catalog.");
  const known = new Set(skills.map(skill => skill.id));
  const ids = new Set();
  for (const role of catalog.agents) {
    if (typeof role?.id !== "string" || !validId.test(role.id) || ids.has(role.id) ||
        !Array.isArray(role.skills) || !role.skills.length || new Set(role.skills).size !== role.skills.length ||
        role.skills.some(id => !known.has(id))) throw new Error("Invalid role or skill binding.");
    ids.add(role.id);
  }
  const files = await readdir(join(root, "agents"), { withFileTypes: true });
  if (files.length !== ids.size || files.some(file => !file.isFile() || !file.name.endsWith(".md") || !ids.has(file.name.slice(0, -3)))) {
    throw new Error("Role files and catalog entries differ.");
  }
  for (const id of ids) {
    const text = await readFile(join(root, "agents", `${id}.md`), "utf8");
    const header = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
    if (header?.match(/^name: ([^\r\n]+)$/m)?.[1] !== id || !/^description: \S/m.test(header)) throw new Error(`Invalid role frontmatter: ${id}`);
  }
  return catalog.agents;
}

async function regularBundle(directory) {
  for (const file of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, file.name);
    if (file.isDirectory()) await regularBundle(path);
    else if (!file.isFile()) throw new Error(`Unsupported skill bundle entry: ${path}`);
  }
}

async function validateBundles(skills) {
  const entries = await readdir(skillRoot, { withFileTypes: true });
  const ids = new Set(skills.map(skill => skill.id));
  if (entries.length !== ids.size || entries.some(entry => !entry.isDirectory() || !ids.has(entry.name))) {
    throw new Error("Skill folders and catalog entries differ.");
  }
  for (const { id } of skills) {
    const directory = join(skillRoot, id);
    await regularBundle(directory);
    const text = await readFile(join(directory, "SKILL.md"), "utf8");
    const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
    const name = frontmatter?.match(/^name:\s*([^\r\n]+)$/m)?.[1].trim();
    const description = frontmatter?.match(/^description:\s*(\S[^\r\n]*)$/m)?.[1].trim();
    if (name !== id || !description || description.length > 1024) {
      throw new Error(`Invalid name or description in ${id}/SKILL.md.`);
    }
  }
}

async function managedDirectory(path, create) {
  let info = await fileInfo(path);
  if (!info && create) {
    try {
      await mkdir(path);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    info = await lstat(path);
  }
  if (info && (!info.isDirectory() || info.isSymbolicLink())) {
    throw new Error(`Expected a regular project directory: ${path}`);
  }
}

async function ensureAvailable(installRoot, selected) {
  for (const id of selected) {
    const destination = join(installRoot, id);
    if (await fileInfo(destination)) {
      throw new Error(`Skill destination already exists: ${destination}`);
    }
  }
}

async function install({ skills, packs }, args) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { project: { type: "string" }, pack: { type: "string" }, "dry-run": { type: "boolean" } },
  });
  if (!values.project) throw new Error("Install requires --project <directory>.");
  if (values.pack !== undefined && positionals.length) {
    throw new Error("--pack cannot be combined with explicit skill names.");
  }
  const pack = packs.find(entry => entry.id === (values.pack ?? "starter"));
  if (!pack) throw new Error(`Unknown pack: ${values.pack}`);
  const known = new Set(skills.map(skill => skill.id));
  const selected = [...new Set(positionals.length ? positionals : pack.skills)];
  for (const id of selected) {
    if (!known.has(id)) throw new Error(`Unknown skill: ${id}`);
  }
  const project = await realpath(resolve(values.project));
  if (!(await lstat(project)).isDirectory()) throw new Error("Project must be an existing directory.");
  await validateBundles(skills);

  const agents = join(project, ".agents");
  const installRoot = join(agents, "skills");
  await managedDirectory(agents, false);
  await managedDirectory(installRoot, false);
  await ensureAvailable(installRoot, selected);
  if (values["dry-run"]) {
    for (const id of selected) console.log(`Would install ${id} → ${join(installRoot, id)}`);
    return;
  }

  await managedDirectory(agents, true);
  await managedDirectory(installRoot, true);
  const lock = join(installRoot, ".aio-deep-research-install.lock");
  try {
    await mkdir(lock);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(`Installation is locked at ${lock}.`);
  }
  try {
    await ensureAvailable(installRoot, selected);
    for (const id of selected) {
      await cp(join(skillRoot, id), join(lock, id), { recursive: true, force: false, errorOnExist: true });
    }
    for (const id of selected) {
      await ensureAvailable(installRoot, [id]);
      await rename(join(lock, id), join(installRoot, id));
      console.log(`Installed ${id} → ${join(installRoot, id)}`);
    }
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h") {
    console.log(help);
    return;
  }
  if (command === "audit") {
    const { values } = parseArgs({ args, options: { project: { type: "string" } } });
    if (!values.project) throw new Error("Audit requires --project <directory>.");
    const { auditProject } = await import("../guardrails/audit-config.mjs");
    const report = await auditProject(resolve(values.project));
    console.log(JSON.stringify(report, null, 2));
    if (report.status === "unsafe-path") process.exitCode = 1;
    return;
  }
  const catalog = await loadCatalog();
  const { skills, packs } = catalog;
  switch (command) {
    case "plan": {
      const { values } = parseArgs({ args, options: { phase: { type: "string" }, route: { type: "string" } } });
      const { planPhase } = await import("../workflows/plan-phase.mjs");
      console.log(JSON.stringify(await planPhase({ phase: values.phase, route: values.route ?? "create", skills }), null, 2));
      return;
    }
    case "plugin": {
      const { values } = parseArgs({ args, options: { target: { type: "string" }, output: { type: "string" }, pack: { type: "string" }, all: { type: "boolean" }, "with-roles": { type: "boolean" }, "with-hook": { type: "boolean" } } });
      if (!values.output?.trim()) throw new Error("Plugin requires --output <new-directory>.");
      if (values.all && values.pack !== undefined) throw new Error("--all cannot be combined with --pack.");
      const pack = values.all ? { id: "all", skills: skills.map(skill => skill.id) } : packs.find(entry => entry.id === (values.pack ?? "starter"));
      if (!pack) throw new Error(`Unknown pack: ${values.pack}`);
      await validateBundles(skills);
      const { buildLocalPlugin } = await import("../plugins/build-local.mjs");
      const roleIds = values["with-roles"] ? (await loadRoles(skills)).filter(role => role.skills.every(id => pack.skills.includes(id))).map(role => role.id) : [];
      if (values["with-roles"] && !roleIds.length) throw new Error("This pack has no complete role bindings; use --all --with-roles.");
      console.log(JSON.stringify(await buildLocalPlugin({ target: values.target, destination: resolve(values.output),
        pack, roleIds, withHook: values["with-hook"] ?? false, skillsDirectory: skillRoot, packageRoot: root }), null, 2));
      return;
    }
    case "list": {
      const { values } = parseArgs({ args, options: { packs: { type: "boolean" }, agents: { type: "boolean" }, json: { type: "boolean" } } });
      if (values.agents && values.packs) throw new Error("--agents cannot be combined with --packs.");
      if (values.agents) {
        const roles = await loadRoles(skills);
        if (values.json) console.log(JSON.stringify(roles, null, 2));
        else for (const role of roles) console.log(`${role.id}\t${role.skills.join(", ")}`);
      } else if (values.json) console.log(JSON.stringify(values.packs ? packs : skills, null, 2));
      else if (values.packs) for (const pack of packs) console.log(`${pack.id}\t${pack.skills.join(", ")}\t${pack.summary}`);
      else for (const skill of skills) console.log(`${skill.id}\t${skill.phase}\t${skill.summary}`);
      return;
    }
    case "validate":
      parseArgs({ args });
      await validateBundles(skills);
      const roles = await loadRoles(skills);
      console.log(`Validated ${skills.length} skill bundles and ${roles.length} role definitions.`);
      return;
    case "install":
      await install(catalog, args);
      return;
    default:
      throw new Error(`Unknown command: ${command}. Try --help.`);
  }
}

try {
  await main();
} catch (error) {
  console.error(`aio-deep-research: ${error.message}`);
  process.exitCode = 1;
}
