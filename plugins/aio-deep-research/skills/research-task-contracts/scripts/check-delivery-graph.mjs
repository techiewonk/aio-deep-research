import { createHash } from 'node:crypto';
import { analyzeDeliveryGraph, maxAnalysisTasks, validatePlanningFields } from './delivery-graph-analysis.mjs';
import { diagnoseDeliveryReadiness } from './delivery-graph-readiness.mjs';

const maxBytes = 256 * 1024;
const isId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(value);
const nonblank = value => typeof value === 'string' && value.trim().length > 0;

function parseInput(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const graph = JSON.parse(text);
  // JSON.parse validates the grammar but silently keeps the last duplicate key.
  // Scan the valid source for object boundaries and keys, decoding escapes before comparison.
  const objects = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")[ \t\r\n]*:|"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (key !== undefined) {
      const name = JSON.parse(key);
      const seen = objects.at(-1);
      if (seen.has(name)) throw new Error('Duplicate JSON object key.');
      seen.add(name);
    }
  }
  return graph;
}

function shape(value, fields, location) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== fields.length || fields.some(key => !Object.hasOwn(value, key))) {
    throw new Error(`Expected exactly ${fields.join(', ')} at ${location}.`);
  }
}

function records(rows, name) {
  if (!Array.isArray(rows)) throw new Error(`${name} must be an array.`);
  const indexed = new Map();
  for (const [index, row] of rows.entries()) {
    if (!isId(row?.id)) throw new Error(`Invalid ID at ${name}[${index}].`);
    if (indexed.has(row.id)) throw new Error(`Duplicate ID in ${name}: ${row.id}.`);
    indexed.set(row.id, row);
  }
  return indexed;
}

function check(graph, analysis, diagnoseReadiness) {
  shape(graph, ['schemaVersion', 'requirements', 'tasks'], 'input');
  const version = analysis ? 2 : 1;
  if (graph.schemaVersion !== version) throw new Error(`Expected schemaVersion ${version}.`);
  if (analysis && Array.isArray(graph.tasks) && graph.tasks.length > maxAnalysisTasks) {
    throw new Error(`Analysis supports at most ${maxAnalysisTasks} tasks.`);
  }
  const requirements = records(graph.requirements, 'requirements');
  const tasks = records(graph.tasks, 'tasks');
  const coveredBy = new Map();
  for (const [id, requirement] of requirements) {
    shape(requirement, ['id', 'mandatory'], `requirement ${id}`);
    if (typeof requirement.mandatory !== 'boolean') throw new Error(`Expected a mandatory boolean for ${id}.`);
    coveredBy.set(id, new Set());
  }

  const unknownPrerequisites = [];
  const unknownRequirements = [];
  const dependents = new Map([...tasks.keys()].map(id => [id, []]));
  const remaining = new Map();
  for (const [id, task] of tasks) {
    const fields = ['id', 'prerequisites', 'acceptance'];
    if (analysis) fields.push('durationMinutes', 'writePaths');
    shape(task, fields, `task ${id}`);
    if (analysis) validatePlanningFields(task);
    if (!Array.isArray(task.prerequisites) || !task.prerequisites.every(isId) ||
        new Set(task.prerequisites).size !== task.prerequisites.length) {
      throw new Error(`Expected distinct prerequisite IDs for ${id}.`);
    }
    let knownCount = 0;
    for (const prerequisiteId of task.prerequisites) {
      if (!tasks.has(prerequisiteId)) unknownPrerequisites.push({ taskId: id, prerequisiteId });
      else {
        knownCount++;
        dependents.get(prerequisiteId).push(id);
      }
    }
    remaining.set(id, knownCount);

    if (!Array.isArray(task.acceptance)) throw new Error(`Expected an acceptance array for ${id}.`);
    for (const [index, criterion] of task.acceptance.entries()) {
      const location = `task ${id} acceptance[${index}]`;
      shape(criterion, ['requirementId', 'observation', 'expected'], location);
      if (!isId(criterion.requirementId) || !nonblank(criterion.observation) || !nonblank(criterion.expected)) {
        throw new Error(`Expected a requirement ID, observation and expected result at ${location}.`);
      }
      if (!requirements.has(criterion.requirementId)) {
        unknownRequirements.push({ taskId: id, requirementId: criterion.requirementId });
      } else coveredBy.get(criterion.requirementId).add(id);
    }
  }

  const coverage = [...requirements.values()].map(({ id, mandatory }) => ({
    requirementId: id, mandatory, taskIds: [...coveredBy.get(id)],
  }));
  const missingCoverage = coverage.filter(row => row.mandatory && !row.taskIds.length).map(row => row.requirementId);

  // Check known edges even if another edge refers to an unknown task.
  const order = [...tasks.keys()].filter(id => remaining.get(id) === 0);
  for (let index = 0; index < order.length; index++) {
    for (const next of dependents.get(order[index])) {
      const count = remaining.get(next) - 1;
      remaining.set(next, count);
      if (count === 0) order.push(next);
    }
  }
  const cycleBlockedTaskIds = [...tasks.keys()].filter(id => remaining.get(id) > 0);
  const blocked = missingCoverage.length || unknownPrerequisites.length || unknownRequirements.length || cycleBlockedTaskIds.length ||
    (diagnoseReadiness && [...tasks.values()].some(task => !task.acceptance.length));
  const report = {
    status: blocked ? 'blocked' : 'order-suggested',
    missingCoverage, coverage, unknownPrerequisites, unknownRequirements, cycleBlockedTaskIds,
    suggestedOrder: blocked ? null : order,
  };
  const result = analysis ? analyzeDeliveryGraph(tasks, order, report) : report;
  if (!diagnoseReadiness) return result;
  if (analysis && result.status === 'blocked') result.criticalPath = null;
  return { ...result, readinessDiagnostic: diagnoseDeliveryReadiness(tasks, dependents, report) };
}

const flags = process.argv.slice(2);
const validFlags = new Set(flags).size === flags.length &&
  flags.every(flag => flag === '--analyze' || flag === '--diagnose-readiness');
const analysis = validFlags && flags.includes('--analyze');
const diagnoseReadiness = validFlags && flags.includes('--diagnose-readiness');
const schemaVersion = analysis ? 2 : 1;
let inputSha256;
try {
  if (!validFlags || process.stdin.isTTY) {
    throw new Error('Usage: provide one UTF-8 delivery graph JSON document on standard input.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Input exceeds 256 KiB.');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, size);
  inputSha256 = createHash('sha256').update(bytes).digest('hex');
  const result = check(parseInput(bytes), analysis, diagnoseReadiness);
  console.log(JSON.stringify({ schemaVersion, inputSha256, ...result }, null, 2));
  if (result.status === 'blocked') process.exitCode = 1;
} catch (error) {
  // Native parser diagnostics can include user data; report only a generic syntax error.
  const message = error instanceof SyntaxError ? 'Invalid JSON.' : error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA'
    ? 'Invalid UTF-8.' : error.message;
  console.log(JSON.stringify({ schemaVersion, inputSha256: inputSha256 ?? null, status: 'invalid-input',
    error: message, suggestedOrder: null,
    ...(analysis ? { criticalPath: null, writeConflictCount: null, writeConflicts: null, suggestedWaves: null } : {}) }, null, 2));
  process.exitCode = 2;
}
