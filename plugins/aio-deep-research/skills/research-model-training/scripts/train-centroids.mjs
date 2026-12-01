import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const id = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value);
try {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length) throw new Error("Usage: train-centroids.mjs SPLIT-DATA");
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error("Expected a regular input file up to 8 MiB.");
  const bytes = readFileSync(file);
  const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const { training, evaluation } = data ?? {};
  if (data?.schemaVersion !== 1 || !Array.isArray(training) || !Array.isArray(evaluation) || !training.length || !evaluation.length ||
      training.length + evaluation.length > 10000) throw new Error("Expected nonempty training and evaluation splits.");
  const width = training[0]?.features?.length;
  if (!Number.isInteger(width) || width < 1 || width > 32) throw new Error("Use between 1 and 32 numeric features.");
  const seen = new Set();
  const groups = new Map();
  for (const [split, rows] of [["training", training], ["evaluation", evaluation]]) {
    for (const row of rows) {
      if (!id(row?.id) || !id(row.group) || !id(row.label) || !Array.isArray(row.features) || row.features.length !== width ||
          !row.features.every(value => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1e6)) {
        throw new Error(`Invalid ${split} row or feature range.`);
      }
      if (seen.has(row.id) || (groups.has(row.group) && groups.get(row.group) !== split)) throw new Error("Duplicate row ID or group shared between splits.");
      seen.add(row.id);
      groups.set(row.group, split);
    }
  }
  const totals = new Map();
  for (const { label, features } of training) {
    const aggregate = totals.get(label) ?? { count: 0, sum: Array(width).fill(0) };
    aggregate.count++;
    features.forEach((value, index) => { aggregate.sum[index] += value; });
    totals.set(label, aggregate);
  }
  if (totals.size < 2 || totals.size > 64) throw new Error("Training requires between 2 and 64 classes.");
  const centroids = [...totals.keys()].sort().map(label => {
    const { count, sum } = totals.get(label);
    return { label, count, features: sum.map(value => value / count) };
  });
  const predictions = evaluation.map(row => {
    if (!totals.has(row.label)) throw new Error("Evaluation contains a class missing from training.");
    let best;
    let distance = Infinity;
    for (const centroid of centroids) {
      const candidate = centroid.features.reduce((sum, value, index) => sum + (value - row.features[index]) ** 2, 0);
      if (candidate < distance) { distance = candidate; best = centroid.label; }
    }
    return { id: row.id, expected: row.label, predicted: best };
  });
  const correct = predictions.filter(row => row.expected === row.predicted).length;
  console.log(JSON.stringify({ schemaVersion: 1, kind: "nearest-centroid-baseline", inputSha256: sha(bytes),
    trainerSha256: sha(readFileSync(new URL(import.meta.url))), trainingCount: training.length,
    evaluationCount: evaluation.length, tieBreak: "class ID order", centroids, predictions, accuracy: correct / evaluation.length }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
