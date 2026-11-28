import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

const skills = new URL("../../skills/", import.meta.url);
const asset = (skill, path) => fileURLToPath(new URL(`${skill}/${path}`, skills));
const fixture = asset("research-experiment-execution", "assets/paired-fixture.json");
const [mode, output, ...extra] = process.argv.slice(2);

function invoke(skill, script, ...args) {
  const result = spawnSync(process.execPath, [asset(skill, `scripts/${script}`), ...args]);
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const error = new Error(`${skill}: ${result.stderr.toString("utf8").trim() || "execution failed"}`);
    error.output = result.stdout;
    throw error;
  }
  return result.stdout;
}

try {
  if (!output || extra.length || !["run", "verify"].includes(mode)) {
    throw new Error("Usage: node examples/synthetic-experiment/pilot.mjs run|verify OUTPUT-DIRECTORY");
  }
  const directory = resolve(output);
  const path = name => join(directory, name);
  if (mode === "run") mkdirSync(directory);
  const checked = [];
  function handoff(name, outputBytes) {
    if (mode === "run") writeFileSync(path(name), outputBytes, { flag: "wx" });
    else if (!readFileSync(path(name)).equals(outputBytes)) throw new Error(`Reproduction differs: ${name}`);
    checked.push(name);
  }
  let runReceipt;
  try {
    runReceipt = invoke("research-experiment-execution", "paired-run.mjs", "run", fixture);
  } catch (error) {
    let failure;
    try { failure = JSON.parse(error.output?.toString("utf8")); } catch { /* No structured receipt. */ }
    if (failure?.status === "failed" && typeof failure.reason === "string") {
      if (mode === "run") writeFileSync(path("run.json"), error.output, { flag: "wx" });
      throw new Error(`Experiment failed: ${failure.reason}`);
    }
    throw error;
  }
  handoff("run.json", runReceipt);
  handoff("results.json", invoke("research-statistical-analysis", "paired-summary.mjs", fixture, path("run.json")));
  handoff("table.csv", invoke("research-statistical-tables", "paired-table.mjs", path("results.json")));
  handoff("plot.svg", invoke("research-statistical-plots", "paired-plot.mjs", path("results.json")));
  handoff("claim.json", invoke("research-claim-audit", "paired-claim.mjs", path("results.json")));
  invoke("research-claim-audit", "paired-claim.mjs", path("results.json"), path("claim.json"));
  console.log(JSON.stringify({ status: mode === "run" ? "completed" : "verified", artifacts: checked }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
