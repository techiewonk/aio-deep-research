import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { maxAnalysisTasks, validatePlanningFields } from './delivery-graph-analysis.mjs';

const maxInputBytes = 128 * 1024;
const maxDesignBytes = 64 * 1024;
const maxLinks = 256;
const checker = fileURLToPath(new URL('./check-delivery-graph.mjs', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const isId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(value);
const isText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 512 &&
  !/[\p{Cc}\p{Cs}]/u.test(value);

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function parse(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const value = JSON.parse(text);
  // The grammar is already checked. Skip strings as single tokens and compare decoded key names.
  const objects = [];
  for (const [token, key] of text.matchAll(/("(?:[^"\\]|\\[\s\S])*")[ \t\r\n]*:|"(?:[^"\\]|\\[\s\S])*"|[{}]/g)) {
    if (token === '{') objects.push(new Set());
    else if (token === '}') objects.pop();
    else if (key !== undefined) {
      const name = JSON.parse(key);
      const seen = objects.at(-1);
      requireThat(!seen.has(name), 'Duplicate JSON object key.');
      seen.add(name);
    }
  }
  return value;
}

function shape(value, keys, label) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)), `Invalid ${label} fields.`);
}

function boundedArray(value, max, label, min = 0) {
  requireThat(Array.isArray(value) && value.length >= min && value.length <= max, `Invalid ${label} array size.`);
  return value;
}

function distinctIds(value, limit, label, min = 0) {
  const list = boundedArray(value, limit, label, min);
  requireThat(list.every(isId) && new Set(list).size === list.length, `Invalid or duplicate ${label} ID.`);
  return list;
}

function derive(design, addedPrerequisites) {
  const archived = design?.kind === 'archived-data';
  shape(design, ['schemaVersion', 'kind', 'requirementIds', 'units', ...(archived ? ['collection'] : [])], 'approved design');
  requireThat(design.schemaVersion === 1 && (archived || design.kind === 'invariants'), 'Unsupported approved design version or kind.');
  const requirementIds = distinctIds(design.requirementIds, maxLinks, 'requirement', 1);
  const requirementSet = new Set(requirementIds);
  const units = boundedArray(design.units, maxAnalysisTasks, 'units', 1);
  const unitIds = new Set(distinctIds(units.map(unit => unit?.id), maxAnalysisTasks, 'unit'));

  if (archived) {
    shape(design.collection, ['status', 'reasonCode', 'reason', 'snapshotId'], 'collection waiver');
    const { status, reasonCode, reason, snapshotId } = design.collection;
    requireThat(status === 'waived' && reasonCode === 'existing-snapshot' && isText(reason) && isId(snapshotId),
      'Collection waiver requires existing-snapshot, an explicit reason and a snapshot ID.');
    requireThat(unitIds.size === 2 && unitIds.has('import') && unitIds.has('analyze'), 'Archived-data design requires import and analyze units only.');
  }

  const checkLinks = [];
  const checkIds = new Set();
  const tasks = units.map(unit => {
    shape(unit, ['id', 'prerequisites', 'durationMinutes', 'writePaths', 'checks'], 'unit');
    const { id, durationMinutes, writePaths } = unit;
    validatePlanningFields(unit);
    const prerequisites = [...distinctIds(unit.prerequisites, maxAnalysisTasks, 'prerequisite')];
    requireThat(prerequisites.every(prerequisite => unitIds.has(prerequisite)), 'Approved prerequisite must name a declared unit.');
    if (archived) requireThat(id === 'import' ? prerequisites.length === 0 :
      prerequisites.length === 1 && prerequisites[0] === 'import', 'The approved archived-data order must be import then analyze.');
    const acceptance = boundedArray(unit.checks, maxLinks, 'checks', 1).map((check, acceptanceIndex) => {
      shape(check, ['id', 'requirementId', 'observation', 'expected'], 'check');
      const { id: checkId, requirementId, observation, expected } = check;
      requireThat(isId(checkId) && !checkIds.has(checkId) && checkIds.size < maxLinks, 'Invalid, duplicate or excessive check IDs.');
      requireThat(requirementSet.has(requirementId) && isText(observation) && isText(expected), 'Check requires a declared requirement, observation and expected result.');
      checkIds.add(checkId);
      checkLinks.push({ checkId, unitId: id, requirementId, acceptanceIndex });
      return { requirementId, observation, expected };
    });
    return { id, prerequisites, durationMinutes, writePaths, acceptance };
  });

  const taskIndex = new Map(tasks.map(task => [task.id, task]));
  for (const edge of boundedArray(addedPrerequisites, maxLinks, 'added prerequisites')) {
    shape(edge, ['unitId', 'prerequisiteId'], 'added prerequisite');
    const task = taskIndex.get(edge.unitId);
    requireThat(task && unitIds.has(edge.prerequisiteId), 'Added prerequisite must link two declared units.');
    requireThat(!task.prerequisites.includes(edge.prerequisiteId), 'Duplicate prerequisite link.');
    task.prerequisites.push(edge.prerequisiteId);
  }
  const requirements = requirementIds.map(id => ({ id, mandatory: true }));
  return { graph: { schemaVersion: 2, requirements, tasks }, checkLinks, collection: design.collection ?? null };
}

try {
  const args = process.argv.slice(2);
  requireThat(args.length === 1 && /^[a-f0-9]{64}$/.test(args[0]) && !process.stdin.isTTY,
    'Usage: pass the independently trusted design SHA-256 and provide a JSON envelope on stdin.');
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    requireThat(size <= maxInputBytes, 'Input exceeds 128 KiB.');
    chunks.push(chunk);
  }
  const envelope = parse(Buffer.concat(chunks, size));
  shape(envelope, ['approvedDesignBase64', 'addedPrerequisites'], 'envelope');
  const encoded = envelope.approvedDesignBase64;
  requireThat(typeof encoded === 'string' && encoded.length > 0 && encoded.length <= 4 * Math.ceil(maxDesignBytes / 3),
    'Approved design must be bounded canonical base64.');
  const bytes = Buffer.from(encoded, 'base64');
  requireThat(bytes.length <= maxDesignBytes && bytes.toString('base64') === encoded, 'Approved design must be bounded canonical base64.');
  const approvedDesignSha256 = sha256(bytes);
  requireThat(approvedDesignSha256 === args[0], 'Approved design SHA-256 does not match the trusted pin.');
  const handoff = derive(parse(bytes), envelope.addedPrerequisites);

  // Analyze the exact derived graph without turning structural path analysis into a readiness verdict.
  const child = spawnSync(process.execPath, [checker, '--analyze'], {
    input: JSON.stringify(handoff.graph), encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024,
  });
  requireThat(!child.error && !child.stderr && (child.status === 0 || child.status === 1), 'Delivery graph checker failed.');
  const diagnostic = JSON.parse(child.stdout);
  console.log(JSON.stringify({ schemaVersion: 1, status: diagnostic.status, approvedDesignSha256, ...handoff, diagnostic }, null, 2));
  process.exitCode = child.status;
} catch (error) {
  const message = error instanceof SyntaxError ? 'Invalid JSON.' : error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA'
    ? 'Invalid UTF-8.' : error.message;
  console.log(JSON.stringify({ schemaVersion: 1, status: 'invalid-input', error: message }));
  process.exitCode = 2;
}
