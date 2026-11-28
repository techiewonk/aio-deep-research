import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const plain = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9 .,/:_()-]{0,59}$/.test(value);
const id = value => typeof value === "string" && /^[a-z][a-z0-9-]{0,31}$/.test(value);
try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: method-graph.mjs METHOD-RECORD");
  const bytes = readFileSync(file);
  const model = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const { sourceRevision, nodes, edges } = model ?? {};
  if (model?.schemaVersion !== 1 || !plain(sourceRevision) || !Array.isArray(nodes) || nodes.length < 2 || nodes.length > 24 ||
      !Array.isArray(edges) || edges.length < 1 || edges.length > 48) throw new Error("Invalid versioned method graph.");
  const lines = [`%% Method ${sourceRevision}; SHA-256: ${createHash("sha256").update(bytes).digest("hex")}`, "flowchart LR"];
  const names = new Map();
  for (const [index, node] of nodes.entries()) {
    if (!id(node?.id) || !plain(node.label) || names.has(node.id)) throw new Error("Components must have unique plain identifiers and labels.");
    const local = `component${index}`;
    names.set(node.id, local);
    lines.push(`  ${local}["${node.label}"]`);
  }
  const linked = new Set();
  for (const edge of edges) {
    if (!names.has(edge?.from) || !names.has(edge?.to) || !plain(edge.label)) throw new Error("Relationship must name existing components and a plain label.");
    const key = JSON.stringify([edge.from, edge.to, edge.label]);
    if (linked.has(key)) throw new Error("Duplicate relationship.");
    linked.add(key);
    lines.push(`  ${names.get(edge.from)} -->|${edge.label}| ${names.get(edge.to)}`);
  }
  console.log(lines.join("\n"));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
