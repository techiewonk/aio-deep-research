import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
  return { bytes: result.stdout, skill, script };
}

try {
  if (!output || extra.length || !["run", "verify", "run-inferential", "verify-inferential"].includes(mode)) {
    throw new Error("Usage: node examples/synthetic-experiment/pilot.mjs run|verify|run-inferential|verify-inferential OUTPUT-DIRECTORY");
  }
  const writing = mode === "run" || mode === "run-inferential";
  const inferential = mode === "run-inferential" || mode === "verify-inferential";
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const directory = resolve(output);
  const path = name => join(directory, name);
  if (writing) mkdirSync(directory);
  const checked = [];
  const skillRuns = [];
  function handoff(name, { bytes, skill, script }) {
    if (writing) writeFileSync(path(name), bytes, { flag: "wx" });
    else if (!readFileSync(path(name)).equals(bytes)) throw new Error(`Reproduction differs: ${name}`);
    checked.push(name);
    skillRuns.push({ artifact: name, skill, script });
    return bytes;
  }
  let runReceipt;
  try {
    runReceipt = invoke("research-experiment-execution", "paired-run.mjs", "run", fixture);
  } catch (error) {
    let failure;
    try { failure = JSON.parse(error.output?.toString("utf8")); } catch { /* No structured receipt. */ }
    if (failure?.status === "failed" && typeof failure.reason === "string") {
      if (writing) writeFileSync(path("run.json"), error.output, { flag: "wx" });
      throw new Error(`Experiment failed: ${failure.reason}`);
    }
    throw error;
  }
  handoff("run.json", runReceipt);
  const summary = handoff("results.json", invoke("research-statistical-analysis", "paired-summary.mjs", fixture, path("run.json")));
  if (inferential) {
    const inference = handoff("inference.json", invoke("research-statistical-analysis", "paired-randomization.mjs", path("results.json"), sha(summary)));
    const digest = sha(inference);
    handoff("inference-table.csv", invoke("research-statistical-tables", "randomization-table.mjs", path("inference.json"), digest));
    handoff("inference-plot.svg", invoke("research-statistical-plots", "randomization-plot.mjs", path("inference.json"), digest));
    console.log(JSON.stringify({ status: writing ? "completed" : "verified", artifacts: checked, skillRuns, inferenceSha256: digest }, null, 2));
  } else {
    handoff("table.csv", invoke("research-statistical-tables", "paired-table.mjs", path("results.json")));
    handoff("plot.svg", invoke("research-statistical-plots", "paired-plot.mjs", path("results.json")));
    handoff("claim.json", invoke("research-claim-audit", "paired-claim.mjs", path("results.json")));
    const audit = invoke("research-claim-audit", "paired-claim.mjs", path("results.json"), path("claim.json"));
    const claimCheck = { artifact: "claim.json", skill: audit.skill, script: audit.script };
    console.log(JSON.stringify({ status: writing ? "completed" : "verified", artifacts: checked, skillRuns, claimCheck }, null, 2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
