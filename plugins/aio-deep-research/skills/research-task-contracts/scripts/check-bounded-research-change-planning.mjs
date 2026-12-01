import { createHash } from 'node:crypto';
import { TextDecoder } from 'node:util';

const token = (x) => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(x);
const prose = (x) => typeof x === 'string' && x.length <= 1000 && x.trim().length > 0;
const object = (x) => x !== null && typeof x === 'object' &&
  (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
const fields = (x, ...names) => object(x) && Object.keys(x).length === names.length &&
  names.every((name) => Object.hasOwn(x, name));
const countAtMost = (x, max) => Array.isArray(x) && x.length <= max;

function requireRecord(condition, message) {
  if (!condition) throw new TypeError(message);
}

function index(rows, predicate, label) {
  requireRecord(countAtMost(rows, 64), `Invalid ${label} list`);
  const result = new Map();
  for (const row of rows) {
    requireRecord(predicate(row) && token(row.id) && !result.has(row.id), `Invalid or duplicate ${label}`);
    result.set(row.id, row);
  }
  return result;
}

const outcomes = new Set(['supported', 'unsupported', 'inconclusive']);
const uncertainties = new Set(['low', 'medium', 'high', 'unknown']);

// Completion here describes the supported record, not executed work or authority.
export function checkOutlineResults(record) {
  requireRecord(fields(record, 'displayLocale', 'items', 'batches', 'results') &&
    token(record.displayLocale) && countAtMost(record.results, 128), 'Invalid outline record');
  const batches = index(record.batches, (b) => fields(b, 'id', 'revision', 'review') &&
    token(b.revision) && (b.review === null || (fields(b.review, 'revision', 'outcome') &&
      token(b.review.revision) && ['approved', 'pending', 'denied'].includes(b.review.outcome))), 'batch');
  const items = index(record.items, (i) => fields(i, 'id', 'question', 'batchId') &&
    prose(i.question) && batches.has(i.batchId), 'item');
  const grouped = new Map();
  const unboundResultIndexes = [];
  for (let n = 0; n < record.results.length; n++) {
    const result = record.results[n];
    if (!object(result) || !Object.hasOwn(result, 'itemId') || !items.has(result.itemId)) {
      unboundResultIndexes.push(n);
      continue;
    }
    if (!grouped.has(result.itemId)) grouped.set(result.itemId, []);
    grouped.get(result.itemId).push(result);
  }
  const rows = [];
  for (const item of items.values()) {
    const batch = batches.get(item.batchId);
    const reasons = [];
    if (batch.review?.revision !== batch.revision || batch.review?.outcome !== 'approved') {
      reasons.push('no-current-batch-approval');
    }
    const results = grouped.get(item.id) ?? [];
    if (results.length === 0) reasons.push('missing-result');
    else if (results.length > 1) reasons.push('duplicate-result');
    else {
      const [result] = results;
      if (!fields(result, 'itemId', 'batchRevision', 'schemaVersion', 'language', 'outcome', 'uncertainty', 'evidenceRef')) {
        reasons.push('result-field-set');
      }
      if (result.batchRevision !== batch.revision) reasons.push('stale-batch-result');
      if (result.schemaVersion !== 2) reasons.push('wrong-result-schema');
      if (result.language !== 'en' || !outcomes.has(result.outcome) || !uncertainties.has(result.uncertainty)) {
        reasons.push('invalid-english-result-values');
      }
      if (!token(result.evidenceRef)) reasons.push('invalid-evidence-ref');
    }
    rows.push({ itemId: item.id, batchId: item.batchId, status: reasons.length ? 'held' : 'complete-by-record', reasons });
  }
  return { resultLanguage: 'en', rows, unboundResultIndexes,
    completeCount: rows.filter((row) => row.status === 'complete-by-record').length };
}

export function checkOutputMap(record) {
  requireRecord(fields(record, 'hubId', 'nodes', 'references', 'consumptions', 'revisions'), 'Invalid output map');
  const nodes = index(record.nodes, (n) => fields(n, 'id', 'role') && token(n.role), 'node');
  const { hubId, references, consumptions, revisions } = record;
  requireRecord(nodes.has(hubId) && countAtMost(references, 256) && countAtMost(consumptions, 256) &&
    object(revisions) && Object.keys(revisions).length <= 128, 'Invalid hub, edges or revisions');
  const pins = new Map(Object.entries(revisions));
  for (const [id, revision] of pins) requireRecord(token(id) && token(revision), 'Invalid revision pin');

  const links = new Map([...nodes.keys()].map((id) => [id, new Set()]));
  for (const edge of references) {
    requireRecord(fields(edge, 'from', 'to') && nodes.has(edge.from) && nodes.has(edge.to) &&
      edge.from !== edge.to && !links.get(edge.from).has(edge.to), 'Invalid or duplicate reference');
    links.get(edge.from).add(edge.to);
  }
  const reachable = new Set([hubId]);
  for (const id of reachable) for (const to of links.get(id)) reachable.add(to);
  const orphanIds = [], missingHubLinks = [], missingBacklinks = [];
  for (const id of [...nodes.keys()].sort()) {
    if (id === hubId) continue;
    if (!reachable.has(id)) orphanIds.push(id);
    if (!links.get(hubId).has(id)) missingHubLinks.push({ from: hubId, to: id });
    if (!links.get(id).has(hubId)) missingBacklinks.push({ from: id, to: hubId });
  }

  const consumers = new Map();
  const reopen = new Set();
  const invalidatedInputs = [];
  for (const edge of consumptions) {
    requireRecord(fields(edge, 'consumer', 'input', 'atRevision') && nodes.has(edge.consumer) &&
      token(edge.input) && edge.input !== edge.consumer && token(edge.atRevision), 'Invalid consumption');
    if (!consumers.has(edge.input)) consumers.set(edge.input, new Set());
    requireRecord(!consumers.get(edge.input).has(edge.consumer), 'Duplicate consumption');
    consumers.get(edge.input).add(edge.consumer);
    if (pins.get(edge.input) !== edge.atRevision) {
      reopen.add(edge.consumer);
      invalidatedInputs.push({ consumer: edge.consumer, input: edge.input,
        reason: pins.has(edge.input) ? 'changed-revision' : 'missing-current-revision' });
    }
  }
  for (const id of reopen) for (const consumer of consumers.get(id) ?? []) reopen.add(consumer);
  return { nodes: [...nodes.values()].map(({ id, role }) => ({ id, role })), orphanIds,
    missingHubLinks, missingBacklinks, invalidatedInputs, reopenedIds: [...reopen].sort() };
}

export function deriveExerciseSupplement(planBytes, proposals) {
  requireRecord(Buffer.isBuffer(planBytes) && planBytes.length > 0 && planBytes.length <= 16_384 &&
    countAtMost(proposals, 64), 'Invalid supplement inputs');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(planBytes);
  const plan = JSON.parse(text);
  requireRecord(text === JSON.stringify(plan) && fields(plan, 'schemaVersion', 'modules') && plan.schemaVersion === 1,
    'Expected compact version 1 plan bytes');
  const modules = index(plan.modules, (m) => fields(m, 'id', 'sourceRefs', 'exercise') &&
    countAtMost(m.sourceRefs, 32) && m.sourceRefs.every(token) &&
    new Set(m.sourceRefs).size === m.sourceRefs.length, 'module');
  const additions = new Map();
  for (const proposal of proposals) {
    requireRecord(fields(proposal, 'moduleId', 'sourceRef', 'prompt', 'expected', 'verification') &&
      modules.has(proposal.moduleId) && !additions.has(proposal.moduleId) &&
      token(proposal.sourceRef) && prose(proposal.prompt) && prose(proposal.expected) && prose(proposal.verification),
    'Invalid or duplicate exercise proposal');
    const module = modules.get(proposal.moduleId);
    requireRecord(module.exercise === null && module.sourceRefs.includes(proposal.sourceRef),
      'Cannot replace existing exercise or use an undeclared source');
    const { sourceRef, prompt, expected, verification } = proposal;
    additions.set(proposal.moduleId, { sourceRef, prompt, expected, verification });
  }
  const derived = { ...plan, modules: plan.modules.map((module) => additions.has(module.id)
    ? { ...module, exercise: additions.get(module.id) } : module) };
  return { inputSha256: createHash('sha256').update(planBytes).digest('hex'),
    addedModuleIds: plan.modules.filter((module) => additions.has(module.id)).map((module) => module.id),
    derivedBytes: Buffer.from(JSON.stringify(derived), 'utf8') };
}
