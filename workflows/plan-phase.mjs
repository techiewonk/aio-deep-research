import { readFile } from "node:fs/promises";

const routes = {
  create: "Set scope and acceptance checks, then run only applicable stages with reviewed inputs.",
  review: "Freeze the target artifact and evidence revisions before review or reproduction.",
  revise: "Locate the finding and change only the owning artifact; recheck closure on the new revision.",
  resume: "Check the last checkpoint for changed inputs, permissions, criteria and unresolved findings before resuming.",
};

export function phaseRows(text, width) {
  const rows = new Map();
  for (const line of text.split(/\r?\n/u)) {
    if (!/^\| R\d\d \|/.test(line)) continue;
    const row = line.trimEnd();
    if (!row.endsWith("|")) throw new Error("Phase row must end with a table delimiter.");
    const cells = row.split("|").slice(1, -1).map(cell => cell.trim());
    if (cells.length !== width || cells.some(cell => !cell) || rows.has(cells[0]) ||
        (width === 3 && cells[1].split(";").some(step => !step.trim()))) throw new Error(`Invalid phase row: ${cells[0]}`);
    rows.set(cells[0], cells);
  }
  if (rows.size !== 45 || Array.from({ length: 45 }, (_, index) => `R${String(index).padStart(2, "0")}`).some(id => !rows.has(id))) {
    throw new Error("Phase map must contain exactly R00–R44.");
  }
  return rows;
}

export async function planPhase({ phase, route, skills }) {
  if (typeof phase !== "string" || !/^R(?:[0-3]\d|4[0-4])$/.test(phase)) throw new Error("Choose a phase from R00 through R44.");
  if (!Object.hasOwn(routes, route)) throw new Error("Choose create, review, revise or resume.");
  const [map, detail] = await Promise.all(["research-phases.md", "research-subphases.md"].map(name => readFile(new URL(`../docs/${name}`, import.meta.url), "utf8")));
  const [, family, title, objective, deliverable, typicalStages] = phaseRows(map, 6).get(phase);
  const [, steps, returnWhen] = phaseRows(detail, 3).get(phase);
  return { schemaVersion: 1, phase, family, title, route, nextAction: routes[route], objective, deliverable,
    typicalStages: typicalStages.split(", "), candidateSteps: steps.split(";").map(step => step.trim()), returnWhen,
    packagedSkillIds: skills.filter(skill => skill.phase === phase).map(skill => skill.id),
    status: "proposed", externalEffects: false };
}
