import { createHash } from 'node:crypto';
import { estimatePhase } from './check-skill-change-evidence.mjs';

const label = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && Buffer.byteLength(value) <= 4096;
const pin = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const sha = value => createHash('sha256').update(value).digest('hex');
const bounded = (value, max) => Array.isArray(value) && value.length > 0 && value.length <= max;
const unique = values => new Set(values).size === values.length;
function requireThat(ok, message) {
  if (!ok) throw new TypeError(message);
}

const inputKeys = ['brief', 'fixture', 'baseline', 'rubric'];
const pinKeys = inputKeys.map(key => `${key}Sha256`);
const validSlots = slots => bounded(slots, 16) && slots.every(row => label(row?.id) && label(row.workspaceId)) &&
  unique(slots.map(row => row.id)) && unique(slots.map(row => row.workspaceId));

// Workspace identifiers are logical allocations, not host paths or evidence of isolation.
export function variantWorklist(inputs, slots) {
  requireThat(inputKeys.every(key => text(inputs?.[key])) && validSlots(slots), 'Invalid worklist');
  const pins = Object.fromEntries(inputKeys.map(key => [`${key}Sha256`, sha(inputs[key])]));
  return { pins, slots: slots.map(({ id, workspaceId }) => ({ id, workspaceId })) };
}

export function reconcileVariantReceipts(worklist, receipts) {
  const { pins, slots } = worklist;
  requireThat(pinKeys.every(key => pin(pins?.[key])) && validSlots(slots), 'Invalid worklist');
  const byId = new Map(slots.map(row => [row.id, row]));
  requireThat(Array.isArray(receipts) && receipts.length <= slots.length &&
    receipts.every(row => byId.has(row?.id) && label(row.workspaceId) && pinKeys.every(key => pin(row[key])) &&
      text(row.evidence)) && unique(receipts.map(row => row.id)), 'Invalid variant receipts');
  const reported = new Map(receipts.map(row => [row.id, row]));
  return slots.map(({ id, workspaceId }) => {
    const row = reported.get(id);
    if (!row) return { id, workspaceId, status: 'pending' };
    const mismatches = ['workspaceId', ...pinKeys].filter(key => row[key] !== (key === 'workspaceId' ? workspaceId : pins[key]));
    return { id, workspaceId, evidence: row.evidence, mismatches, status: mismatches.length ? 'rejected' : 'matched-record' };
  });
}

// Only these structured toy outputs are graded: atomic claim strings and an observed heading.
export function compareEditingExemplars({ approvedStyles, cases, conditions }) {
  const styles = values => Array.isArray(values) && values.length === 2 && values.every(label) && unique(values);
  const claimList = values => Array.isArray(values) && values.length <= 16 && values.every(text) && unique(values);
  requireThat(styles(approvedStyles) && bounded(cases, 16) &&
    cases.every(row => label(row?.id) && text(row.input) && text(row.expectedHeading) && claimList(row.allowedClaims)) &&
    unique(cases.map(row => row.id)) && Array.isArray(conditions) &&
    styles(conditions.map(row => row?.style)) && conditions.every(row => approvedStyles.includes(row.style)),
  'Invalid editing comparison');
  const fixedCases = new Map(cases.map(row => [row.id, { ...row, inputSha256: sha(row.input) }]));
  return conditions.map(({ style, outputs }) => {
    requireThat(bounded(outputs, cases.length) && outputs.length === cases.length &&
      outputs.every(row => fixedCases.get(row?.id)?.inputSha256 === row?.inputSha256 && fixedCases.has(row?.id) &&
        claimList(row.claims) && text(row.heading) && text(row.evidence)) && unique(outputs.map(row => row.id)),
    'Unmatched or invalid editing outputs');
    const scored = outputs.map(({ id, inputSha256, evidence, claims, heading }) => {
      const { allowedClaims, expectedHeading } = fixedCases.get(id);
      return { id, inputSha256, evidence, unsupportedClaims: claims.filter(claim => !allowedClaims.includes(claim)),
        claimsChecked: claims.length, register: { observed: heading, expected: expectedHeading, passed: heading === expectedHeading } };
    });
    return { style, cases: scored,
      unsupported: { count: scored.reduce((sum, row) => sum + row.unsupportedClaims.length, 0),
        claimsChecked: scored.reduce((sum, row) => sum + row.claimsChecked, 0) },
      register: { passed: scored.filter(row => row.register.passed).length, casesChecked: scored.length } };
  });
}

const date = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

// Replay a single attempted phase and the disposition of later planned phases; never schedule work.
export function workflowCostLedger({ asOf, cards, phase, laterPhases }) {
  const rates = ['uncached', 'cached', 'output'];
  requireThat(date(asOf) && bounded(cards, 16) && cards.every(card => date(card?.effectiveFrom) &&
    rates.every(key => Number.isSafeInteger(card[key]) && card[key] >= 0)) && unique(cards.map(card => card.effectiveFrom)),
  'Invalid dated cards');
  requireThat(label(phase?.id) && bounded(phase.attempts, 64) && phase.attempts.every(row =>
    Number.isSafeInteger(row?.latencyMs) && row.latencyMs >= 0 && row.latencyMs <= 86_400_000) &&
    Array.isArray(laterPhases) && laterPhases.length <= 16 && laterPhases.every(label) && unique([phase.id, ...laterPhases]),
  'Invalid phase plan or attempt latency');
  const versions = cards.map(({ effectiveFrom, uncached, cached, output }) => ({ effectiveFrom, uncached, cached, output,
    revision: sha(JSON.stringify([effectiveFrom, uncached, cached, output])) }));
  const effective = versions.filter(card => card.effectiveFrom <= asOf)
    .sort((a, b) => a.effectiveFrom < b.effectiveFrom ? 1 : -1)[0];
  requireThat(effective, 'No effective card');
  const estimate = estimatePhase({ rateRevision: effective.revision, cards: versions, attempts: phase.attempts, cap: phase.cap });
  const rows = estimate.rows.map((row, i) => {
    const { uncached, cached, output, latencyMs } = phase.attempts[i];
    return { ...row, uncached, cached, output, latencyMs };
  });
  return { asOf, effectiveFrom: effective.effectiveFrom, phase: { id: phase.id, cap: phase.cap, ...estimate, rows,
    attemptLatencyMs: rows.reduce((sum, row) => sum + row.latencyMs, 0) },
    laterPhases: laterPhases.map(id => ({ id, status: estimate.capExceeded ? 'not-run' : 'unobserved',
      reason: estimate.capExceeded ? 'phase-cap-exceeded' : null, latencyMs: null, actualCharge: null })) };
}
