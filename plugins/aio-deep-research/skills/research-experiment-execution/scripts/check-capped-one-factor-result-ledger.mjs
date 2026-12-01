import { checkAttempts } from './check-attempts.mjs';

const token = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,95}$/.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Replay JSON records only. No attempt runner, writes, authorization, or baseline promotion.
export function checkCappedLedger(plan, baseline, captures) {
  if (!token(plan?.id) || plan.cap !== 2 || !token(plan.factor) ||
      !token(baseline?.id) || plan.baselineId !== baseline.id || !token(baseline.evaluator) ||
      !record(baseline.settings) || !Object.hasOwn(baseline.settings, plan.factor)) {
    throw new Error('Expected a two-attempt plan bound to a recorded baseline and factor.');
  }
  const settings = Object.keys(baseline.settings);
  if (settings.length > 32 || settings.some(key => !token(key) || !token(baseline.settings[key]))) {
    throw new Error('Expected bounded baseline settings.');
  }
  if (!Array.isArray(captures)) throw new Error('Expected ordered attempt captures.');
  if (captures.length > plan.cap) throw new Error('Attempt cap exceeded under the same plan.');

  const attempts = [];
  const decisions = [];
  for (const [index, row] of captures.entries()) {
    if (!token(row?.id) || row.planId !== plan.id || !token(row.evaluator) ||
        !record(row.settings) || Object.keys(row.settings).length !== settings.length ||
        settings.some(key => !Object.hasOwn(row.settings, key) || !token(row.settings[key]))) {
      throw new Error('Capture must match the plan and record all controlled settings.');
    }
    const changed = settings.filter(key => row.settings[key] !== baseline.settings[key]);
    if (changed.length !== 1 || changed[0] !== plan.factor) {
      throw new Error('Capture must change exactly the planned factor.');
    }

    let disposition, reason, qc;
    if (row.execution === 'failed') {
      if (typeof row.error !== 'string' || row.error.length > 240 || !row.error.trim()) {
        throw new Error('Failed execution requires a bounded error record.');
      }
      [disposition, reason, qc] = ['errored', row.error, 'not-checked'];
    } else if (row.execution === 'completed' && !Object.hasOwn(row, 'error')) {
      [disposition, reason, qc] = row.evaluator !== baseline.evaluator
        ? ['rejected', 'evaluator-mismatch', 'failed']
        : ['review-required', 'comparison-not-assessed', 'not-checked'];
    } else {
      throw new Error('Capture must record a consistent execution status.');
    }
    const outcome = 'not-assessed';
    attempts.push({ id: row.id, condition: 'one-factor', repeat: index + 1, execution: row.execution, qc, outcome });
    decisions.push({ id: row.id, execution: row.execution, disposition, reason, outcome });
  }
  const budget = checkAttempts({ schemaVersion: 1, kind: 'computational-attempt-ledger', cap: plan.cap,
    conditions: [{ id: 'one-factor', repeats: plan.cap }], attempts });
  return {
    planId: plan.id, retainedBaselineId: baseline.id, cap: budget.cap, attempts: budget.attempts,
    remaining: budget.remaining, status: budget.status,
    nextAttempt: budget.remaining === 0 ? 'blocked-at-cap' : 'not-authorized-by-replay', decisions,
  };
}
