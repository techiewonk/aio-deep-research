import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

// Virtual settings layers, not working settings files. Reconstruct exact LF bytes on all platforms.
export const syntheticSettings = Object.freeze({
  global: [
    '{"kind":"option","id":"fixture-tone","value":"fictional-amber"}',
    '{"kind":"instruction","id":"fixture-note","value":"fictional-global-note"}',
    '{"kind":"component","id":"fictional-verified-component"}',
    "",
  ].join("\n"),
  project: [
    '{"kind":"option","id":"fixture-tone","value":"fictional-violet"}',
    '{"kind":"instruction","id":"fixture-note","value":"fictional-project-note"}',
    '{"kind":"component","id":"fictional-unreviewed-component"}',
    "",
  ].join("\n"),
});

const pins = {
  global: [196, "9f41313ca7d17c6f5d2b7eb0b411d1a080ce2b9567ccfbfe4b3723f05844d09e"],
  project: [200, "cf3df30c7467fa40569503246293aefd952af1254467ba9afa4a2fd0c41db2e5"],
};
const approvedComponents = new Set(["fictional-verified-component"]);
const scope = "Fictional settings only; no host settings inspected or changed; runtime state not assessed.";

function readPinned(bytes, layer) {
  const [length, digest] = pins[layer];
  if (!Buffer.isBuffer(bytes) || bytes.length !== length) {
    throw new Error(`Synthetic fixture pin mismatch (${layer}).`);
  }
  const snapshot = Buffer.from(bytes);
  if (createHash("sha256").update(snapshot).digest("hex") !== digest) {
    throw new Error(`Synthetic fixture pin mismatch (${layer}).`);
  }
  return snapshot.toString("utf8").trimEnd().split("\n").map((line, index) => ({
    ...JSON.parse(line), location: { layer, line: index + 1 },
  }));
}

export function replaySyntheticSettings(
  globalBytes = Buffer.from(syntheticSettings.global),
  projectBytes = Buffer.from(syntheticSettings.project),
) {
  const global = readPinned(globalBytes, "global");
  const project = readPinned(projectBytes, "project");
  const counts = {
    "precedence-conflict": 0,
    "shadowed-instruction": 0,
    "unapproved-component": 0,
  };
  const findings = [];
  function record(code, location, related) {
    counts[code]++;
    findings.push({ code, location, ...(related && { related }) });
  }

  // The toy policy gives project rows precedence over global rows of the same kind and ID.
  for (const row of project) {
    const lower = global.find(candidate => candidate.kind === row.kind && candidate.id === row.id);
    if (row.kind === "option" && lower && lower.value !== row.value) {
      record("precedence-conflict", row.location, lower.location);
    } else if (row.kind === "instruction" && lower) {
      record("shadowed-instruction", lower.location, row.location);
    }
  }
  for (const row of [...global, ...project]) {
    if (row.kind === "component" && !approvedComponents.has(row.id)) {
      record("unapproved-component", row.location);
    }
  }
  return { scope, counts, findings };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 2) {
    console.error("This replay accepts no arguments; it uses fixed fictional settings only.");
    process.exitCode = 2;
  } else {
    try {
      console.log(JSON.stringify(replaySyntheticSettings(), null, 2));
    } catch {
      console.error("Synthetic settings replay failed; no settings data emitted.");
      process.exitCode = 1;
    }
  }
}
