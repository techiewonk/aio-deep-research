import { planReplay } from './check-pinned-handoff-and-dependency-replay.mjs';
import { resumeQueries, sha } from './check-checkpoint-stewardship.mjs';

const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isText = value => typeof value === 'string' && value.trim() !== '' && value.length <= 512;
const hashRecord = record => sha(JSON.stringify(record));
function requireRecord(condition, message) {
  if (!condition) throw new TypeError(message);
}
function bounded(rows) {
  requireRecord(Array.isArray(rows) && rows.length <= 64, 'Expected at most 64 records');
  return rows;
}
function indexed(rows, valid, label) {
  const index = new Map();
  for (const row of bounded(rows)) {
    requireRecord(isText(row?.id) && !index.has(row.id) && valid(row), `Invalid or duplicate ${label}`);
    index.set(row.id, row);
  }
  return index;
}

// Three fixed toy operators; fixtures cannot supply code, paths to read, or execution settings.
const operators = new Map([
  ['read-table', { output: 'numeric-table', run: text =>
    /^[0-9]{1,3}(,[0-9]{1,3}){0,15}$/.test(text) ? text.split(',').map(Number) : undefined }],
  ['summarize', { output: 'text-summary', run: text => `Toy note: ${text}` }],
  ['fit-total', { output: 'total', input: 'numeric-table', run: table => table.reduce((sum, n) => sum + n, 0) }],
]);
const environmentSha256 = sha('steward-tail-10:bounded-in-memory-operators-v1');

export function replayToy(stages, catalog) {
  const data = indexed(catalog, row => isText(row.text) && isDigest(row.sha256) && sha(row.text) === row.sha256, 'catalog pin');
  const graph = indexed(stages, row => {
    const op = operators.get(row.op);
    return op && Array.isArray(row.inputs) && Array.isArray(row.edges) &&
      (op.input ? row.inputs.length === 0 && row.edges.length === 1 && row.edges[0]?.type === op.input
        : row.inputs.length === 1 && row.edges.length === 0);
  }, 'toy stage');
  const specs = [...graph.values()].map(({ id, op, inputs, edges }) => ({
    id, inputs, edges, outputType: operators.get(op).output, paramsSha256: sha(op), environmentSha256,
  }));
  const plan = planReplay(specs, [...data.values()]);
  const plans = new Map(plan.rows.map(row => [row.id, row]));
  const receipts = new Map();
  function visit(id) {
    if (receipts.has(id)) return receipts.get(id);
    const row = plans.get(id);
    const { op } = graph.get(id);
    const deps = row.dependencies.map(visit);
    const pins = { catalog: row.inputs, paramsSha256: sha(op), environmentSha256,
      upstream: deps.map(dep => [dep.id, dep.receiptSha256]) };
    const blockedBy = deps.filter(dep => dep.status !== 'completed').map(dep => dep.id);
    let status = 'skipped', result = null, reason = 'upstream-incomplete';
    if (!blockedBy.length) {
      const input = deps.length ? deps[0].result : data.get(row.inputs[0][0]).text;
      const value = operators.get(op).run(input);
      if (value === undefined) { status = 'failed'; reason = 'invalid-numeric-table'; }
      else { status = 'completed'; result = value; reason = null; }
    }
    const record = { id, op, pins, planInputSha256: row.inputSha256, status, reason, blockedBy, result };
    const receipt = { ...record, receiptSha256: hashRecord(record) };
    receipts.set(id, receipt);
    return receipt;
  }
  // Visit dependencies first even when the supplied manifest lists a consumer first.
  for (const id of graph.keys()) visit(id);
  const rows = [...receipts.values()];
  return { rows, summary: rows.every(row => row.status === 'completed') ? { status: 'fixture-pass' } : null };
}

// Reuse query/screening dispositions and add revision-bound per-source progress. This is a
// plan over supplied records, not a reader. A scheduled inspection does not close a question.
export function resumeReview({ queries, screening, exports, sources, inspections, question, readBudget }) {
  requireRecord(isText(question) && Number.isSafeInteger(readBudget) && readBudget >= 0 && readBudget <= 64,
    'Invalid review question or read budget');
  const bySource = indexed(sources, row => isDigest(row.sha256), 'source pin');
  const inspected = indexed(inspections, row => bySource.has(row.id) && isDigest(row.sha256) && isText(row.locator), 'inspection');
  let remaining = readBudget;
  const sourcePlan = [...bySource.values()].map(({ id, sha256 }) => {
    const prior = inspected.get(id);
    if (prior?.sha256 === sha256) return { id, sha256, action: 'skip-inspected', locator: prior.locator };
    if (remaining === 0) return { id, sha256, action: 'keep-unread' };
    remaining--;
    return { id, sha256, action: 'inspect-next' };
  });
  return { ...resumeQueries(queries, screening, exports), sources: sourcePlan,
    question: { text: question, state: 'unanswered' },
    stopReason: sourcePlan.some(row => row.action === 'keep-unread') ? 'read-budget' : null };
}

// Gate records and return decisions are supplied in journal order. A decision only projects a
// route if its current source gate is recorded as completed and its bindings match that gate.
export function reconstructRun({ revision, evidenceSha256, returnRoute, events }) {
  requireRecord(isText(revision) && isDigest(evidenceSha256) && isText(returnRoute?.from) && isText(returnRoute.to) &&
    returnRoute.from !== returnRoute.to, 'Invalid run scope');
  const journal = indexed(events, row => isText(row.revision) && isDigest(row.evidenceSha256) && isText(row.locator) &&
    (row.kind === 'gate' ? isText(row.gate) && ['completed', 'skipped'].includes(row.state)
      : row.kind === 'return' && isText(row.from) && isText(row.to)), 'journal event');
  const gates = new Map(), returns = [];
  const matches = event => event.revision === revision && event.evidenceSha256 === evidenceSha256;
  for (const event of journal.values()) {
    if (event.kind === 'gate') {
      if (matches(event)) gates.set(event.gate, { gate: event.gate, state: event.state, locator: event.locator, eventId: event.id });
    } else {
      returns.push({ event, gateEventId: gates.get(event.from)?.eventId });
    }
  }
  const rejectedReturns = [];
  let currentReturn = null;
  for (const { event, gateEventId } of returns) {
    const gate = gates.get(event.from);
    const reason = !matches(event) ? 'stale-binding'
      : event.from !== returnRoute.from || event.to !== returnRoute.to ? 'wrong-route'
      : !gateEventId || gate?.eventId !== gateEventId || gate.state !== 'completed' ? 'source-gate-not-current' : null;
    if (reason) rejectedReturns.push({ id: event.id, reason });
    else currentReturn = { id: event.id, from: event.from, to: event.to, locator: event.locator };
  }
  return { revision, evidenceSha256, gates: [...gates.values()], currentReturn, rejectedReturns };
}

function readRevision(pin) {
  requireRecord(typeof pin?.bytes === 'string' && Buffer.byteLength(pin.bytes) <= 65536 &&
    isDigest(pin.sha256) && sha(pin.bytes) === pin.sha256, 'Invalid revision pin');
  const snapshot = JSON.parse(pin.bytes);
  requireRecord(isText(snapshot?.revision) && isText(snapshot.result), 'Invalid revision snapshot');
  const artifacts = indexed(snapshot.artifacts, row => isText(row.name) && isDigest(row.sha256), 'artifact identity');
  return { revision: snapshot.revision, sha256: pin.sha256, artifacts, resultSha256: sha(snapshot.result) };
}

// Snapshot-only catch-up. These observations do not reconstruct a prior decision.
export function compareRevisions(beforePin, afterPin) {
  const before = readRevision(beforePin), after = readRevision(afterPin);
  requireRecord(before.revision !== after.revision, 'Expected two distinct revisions');
  const artifactDeltas = [];
  for (const id of [...new Set([...before.artifacts.keys(), ...after.artifacts.keys()])].sort()) {
    const prior = before.artifacts.get(id), next = after.artifacts.get(id);
    if (!prior) artifactDeltas.push({ id, kind: 'added', name: next.name });
    else if (!next) artifactDeltas.push({ id, kind: 'removed', name: prior.name });
    else {
      if (prior.name !== next.name) artifactDeltas.push({ id, kind: 'renamed', from: prior.name, to: next.name });
      if (prior.sha256 !== next.sha256) artifactDeltas.push({ id, kind: 'content-changed', fromSha256: prior.sha256, toSha256: next.sha256 });
    }
  }
  return { before: { revision: before.revision, sha256: before.sha256 }, after: { revision: after.revision, sha256: after.sha256 },
    artifactDeltas, resultDelta: before.resultSha256 === after.resultSha256 ? null
      : { kind: 'result-changed', fromSha256: before.resultSha256, toSha256: after.resultSha256 }, priorDecision: 'unknown' };
}
