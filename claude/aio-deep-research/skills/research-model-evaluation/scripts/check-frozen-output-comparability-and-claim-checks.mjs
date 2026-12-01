import { createHash } from 'node:crypto';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pinned = value => typeof value === 'string' && value.length > 0;

export function applicabilityGate({ required, externalColumns, exploratoryMilestone }) {
  const missing = required.filter(column => !externalColumns.includes(column));
  return { exploratoryMilestone, missing, independentValidation: missing.length ? 'blocked' : 'not-established' };
}

function editDistance(left, right) {
  const a = [...left], b = [...right];
  let prior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (const [i, char] of a.entries()) {
    const row = [i + 1];
    for (const [j, other] of b.entries()) {
      row.push(Math.min(prior[j + 1] + 1, row[j] + 1, prior[j] + Number(char !== other)));
    }
    prior = row;
  }
  return prior[b.length];
}

export function scoreOcr(pages) {
  const rows = pages.map(({ id, reference, raw, proposal, decision }) => {
    const corrected = decision === 'accept' ? proposal : raw;
    return { id, decision, corrected, characters: [...reference].length,
      rawEdits: editDistance(raw, reference), correctedEdits: editDistance(corrected, reference) };
  });
  const sum = key => rows.reduce((total, row) => total + row[key], 0);
  const characters = sum('characters');
  return { rows, characters, rawCer: characters ? sum('rawEdits') / characters : null,
    correctedCer: characters ? sum('correctedEdits') / characters : null };
}

export function replayFigures({ modelRevision, processorRevision, figures }) {
  if (![modelRevision, processorRevision].every(pinned)) throw new Error('missing model or processor pin');
  return figures.map(({ id, imageRevision, target, candidates, visibleFacts, generatedFacts }) => {
    const ids = candidates.map(row => row.id);
    if (!pinned(imageRevision) || new Set(ids).size !== ids.length || !ids.includes(target) ||
        candidates.some(row => !Number.isFinite(row.score))) throw new Error('invalid pinned figure or candidates');
    const order = [...candidates].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : Number(a.id > b.id)))
      .map(candidate => candidate.id);
    return { id, modelRevision, processorRevision, imageRevision, order, targetRank: order.indexOf(target) + 1,
      unsupportedCaptionFacts: generatedFacts.filter(fact => !visibleFacts.includes(fact)) };
  });
}

// Narrow projection for controlled toy records: never copy arbitrary payload fields.
export function projectTrace({ parent, children }) {
  const { id, correlation, exampleRevision } = parent;
  const accepted = [], gaps = [];
  const counts = new Map();
  for (const child of children) counts.set(child.id, (counts.get(child.id) ?? 0) + 1);
  for (const child of children) {
    const reasons = [];
    if (!pinned(id) || !pinned(child.id) || child.id === id || child.parentId !== id || counts.get(child.id) !== 1) reasons.push('span-link');
    if (!pinned(correlation) || child.correlation !== correlation) reasons.push('correlation');
    if (!pinned(exampleRevision) || child.exampleRevision !== exampleRevision) reasons.push('example-revision');
    if (reasons.length) gaps.push({ spanId: child.id, reasons });
    else accepted.push({ spanId: child.id, parentId: id, correlation, exampleRevision,
      feedback: ['pass', 'fail'].includes(child.feedback) ? child.feedback : null });
  }
  return { parent: { id, correlation, exampleRevision }, children: accepted, gaps };
}

export function inspectTraceClaims({ edit, claim, invocation, result, proposedCause }) {
  const observedEdit = /^[a-f0-9]{64}$/.test(edit?.digest) ? { digest: edit.digest } : null;
  const matches = observedEdit && pinned(invocation?.id) && invocation.digest === observedEdit.digest &&
    result?.invocationId === invocation.id && result.digest === observedEdit.digest && result.outcome === 'pass';
  return { observedEdit, claimedPass: claim === 'pass' ? (matches ? 'supported-in-fixture' : 'unverified') : 'not-claimed',
    cause: proposedCause ? { text: proposedCause, status: 'inferred' } : null };
}

// Decode-key order is explicit; missing knobs never compare equal accidentally.
export function compareGenerations(left, right) {
  const fields = ['task', 'split', 'promptRevision', 'prompt', 'rubricRevision'];
  const keys = ['temperature', 'maxTokens', 'seed'];
  const mismatches = fields.filter(key => !pinned(left[key]) || left[key] !== right[key]);
  for (const key of keys) if (!Number.isFinite(left.decode?.[key]) || left.decode[key] !== right.decode?.[key]) mismatches.push(key);
  return { comparable: !mismatches.length, mismatches };
}

export function scoreGeneration({ reference, text, requiredFacts, proposedFacts }) {
  const tokens = string => new Set(string.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const a = tokens(reference), b = tokens(text);
  const union = new Set([...a, ...b]);
  return { lexicalJaccard: union.size ? [...a].filter(word => b.has(word)).length / union.size : null,
    missing: requiredFacts.filter(fact => !proposedFacts.includes(fact)),
    unsupported: proposedFacts.filter(fact => !requiredFacts.includes(fact)) };
}

export function replayBlindedJudgments({ calibration, heldOut }) {
  const assess = ({ id, judgments }) => ({ id, judgments: [...judgments],
    disagreement: new Set(judgments).size > 1 });
  return { calibration: calibration.map(row => ({ ...assess(row),
    fixtureAgreement: row.judgments.length > 0 && row.judgments.every(judgment => judgment === row.expected) })),
  heldOut: heldOut.map(assess) };
}

// Fixed-horizon toy ROC: only when every record has a known binary endpoint.
export function fixedHorizonRoc(rows, horizon) {
  if (new Set(rows.map(row => row.subject)).size !== rows.length) return { status: 'blocked', reason: 'repeated-subject' };
  if (!Number.isFinite(horizon) || horizon <= 0 || rows.some(row => !Number.isFinite(row.time) || row.time < 0 ||
      !Number.isFinite(row.score) || !['interest', 'competing', 'censored'].includes(row.event))) {
    return { status: 'blocked', reason: 'invalid-input' };
  }
  const endpoints = rows.map(({ subject, event, time }) => ({ subject, event,
    label: time > horizon ? 'observed-negative' : event === 'interest' ? 'case' :
      event === 'competing' ? 'competing' : time === horizon ? 'observed-negative' : 'unknown' }));
  const n = endpoints.filter(row => row.label === 'case').length;
  if (endpoints.some(row => row.label === 'unknown') || n === 0 || n === rows.length) {
    return { status: 'withheld', endpoints, auc: null, roc: null };
  }
  const roc = [{ fpr: 0, tpr: 0 }];
  for (const threshold of [...new Set(rows.map(row => row.score))].sort((a, b) => b - a)) {
    let tp = 0, fp = 0;
    for (const [i, row] of rows.entries()) if (row.score >= threshold) {
      if (endpoints[i].label === 'case') tp++;
      else fp++;
    }
    roc.push({ threshold, fpr: fp / (rows.length - n), tpr: tp / n });
  }
  const auc = roc.slice(1).reduce((area, point, i) => area + (point.fpr - roc[i].fpr) * (point.tpr + roc[i].tpr) / 2, 0);
  return { status: 'toy-rank-only', endpoints, roc, auc };
}

export function auditRepeatedAnswers({ prompt, references, runs }) {
  const windows = Object.fromEntries(Object.keys(references).map(key => [key, { compared: 0, factCount: 0, supported: 0, omissions: 0, reversals: 0 }]));
  const excluded = [], details = [];
  for (const run of runs) {
    const ref = Object.hasOwn(references, run.window) ? references[run.window] : null;
    if (run.prompt !== prompt || !ref) {
      excluded.push({ id: run.id, reason: run.prompt !== prompt ? 'changed-prompt' : 'unknown-window' });
      continue;
    }
    const counts = windows[run.window];
    counts.compared++;
    const facts = Object.entries(ref).map(([key, expected]) => {
      const answer = Object.hasOwn(run.facts, key) ? run.facts[key] : undefined;
      const status = answer === undefined ? 'omissions' : answer === expected ? 'supported' : 'reversals';
      counts.factCount++;
      counts[status]++;
      return { key, status };
    });
    details.push({ id: run.id, window: run.window, facts, unsupported: Object.keys(run.facts).filter(key => !Object.hasOwn(ref, key)) });
  }
  const runRate = status => details.length ? details.filter(row => row.facts.some(fact => fact.status === status)).length / details.length : null;
  return { prompt, references, windows, details, excluded, omissionRate: runRate('omissions'),
    reversalRate: runRate('reversals'), attribution: 'not-established' };
}

// Storage footprint only; predictions are supplied, not produced by the buffers.
export function compareToyArtifacts(reference, candidate, cases) {
  const ids = cases.map(row => row.id);
  if (!ids.length || new Set(ids).size !== ids.length) throw new Error('use unique frozen cases');
  return [reference, candidate].map(({ bytes, settings, predictions, backendAvailable }) => {
    const base = { digest: sha256(bytes), storedBytes: bytes.byteLength, settings: { ...settings } };
    if (!backendAvailable) return { ...base, quality: 'untested', runtimeMemory: 'untested' };
    if (Object.keys(predictions).length !== ids.length || ids.some(id => !Object.hasOwn(predictions, id))) throw new Error('case mismatch');
    return { ...base, caseIds: [...ids], quality: cases.filter(row => predictions[row.id] === row.expected).length / cases.length,
      runtimeMemory: 'not-measured' };
  });
}
