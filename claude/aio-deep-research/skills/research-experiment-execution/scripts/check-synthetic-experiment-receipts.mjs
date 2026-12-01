import { createHash } from 'node:crypto';

const token = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._:/#-]{0,119}$/i.test(value);
const list = value => Array.isArray(value) && value.length <= 128;
const tokens = value => list(value) && value.every(token) && new Set(value).size === value.length;
const sameSet = (a, b) => a.length === b.length && a.every(value => b.includes(value));
const need = (ok, message) => { if (!ok) throw new Error(message); };
function index(rows, valid, label) {
  need(list(rows), `Expected bounded ${label} rows`);
  const byId = new Map();
  for (const row of rows) {
    need(token(row?.id) && !byId.has(row.id) && valid(row), `Invalid or repeated ${label} row`);
    byId.set(row.id, row);
  }
  return byId;
}
const spec = row => token(row.metric) && tokens(row.exclusions) && tokens(row.terms) && tokens(row.covariates);

// Compare frozen declarations to captured rows. Clearance is local to this receipt.
export function reconcileResults({ plan, runs, claims }) {
  const planned = index(plan, row => spec(row) && tokens(row.seeds) && token(row.locator), 'plan');
  const observed = index(runs, row => token(row.locator) && (row.amendment === undefined || token(row.amendment)) &&
    (row.execution === 'failed' || (row.execution === 'completed' && spec(row) && Number.isSafeInteger(row.seed) &&
    Number.isFinite(row.value) && ['positive', 'null', 'other'].includes(row.outcome) &&
    ['direct', 'proxy'].includes(row.reference?.kind) && token(row.reference.locator) &&
    (row.check === undefined || (['failed', 'passed'].includes(row.check?.status) && token(row.check.locator) &&
    typeof row.check.independent === 'boolean')))), 'run');
  const draft = index(claims, row => token(row.test) && token(row.output) && token(row.metric) &&
    Number.isFinite(row.value) && ['positive', 'null', 'other'].includes(row.outcome), 'claim');
  const rows = [...new Set([...planned.keys(), ...observed.keys()])].map(id => {
    const p = planned.get(id);
    const run = observed.get(id);
    const blockers = [];
    const flag = (code, locator) => blockers.push({ code, locator });
    let status = run ? (p ? 'planned' : 'unplanned') : 'unrun';
    if (!run) flag('unrun', p.locator);
    else if (run.execution === 'failed') flag('failed', run.locator);
    else {
      if (p) {
        for (const field of ['exclusions', 'terms', 'covariates']) {
          if (!sameSet(p[field], run[field])) flag(`changed-${field}`, run.locator);
        }
        if (!p.seeds.includes(String(run.seed))) flag('undeclared-seed', run.locator);
        if (p.metric !== run.metric) flag('changed-metric', run.locator);
        if (blockers.length || run.amendment) {
          status = 'amended';
          if (run.amendment) flag('amended-plan', run.amendment);
        }
      } else flag('unplanned', run.locator);
      if (run.reference.kind === 'proxy') flag('proxy-reference', run.reference.locator);
      if (run.check === undefined) flag('check-unperformed', run.locator);
      else if (run.check.status === 'failed') flag('check-failed', run.check.locator);
      else if (!run.check.independent) flag('check-not-independent', run.check.locator);
    }
    const completed = run?.execution === 'completed';
    return { id, status, execution: run?.execution ?? 'unrun', planLocator: p?.locator ?? null,
      comparison: p ? { metric: p.metric, exclusions: [...p.exclusions], terms: [...p.terms], covariates: [...p.covariates], seeds: [...p.seeds] } : null,
      actual: completed ? { metric: run.metric, exclusions: [...run.exclusions], terms: [...run.terms], covariates: [...run.covariates], seed: run.seed } : null,
      output: run?.locator ?? null, amendment: run?.amendment ?? null, value: completed ? run.value : null,
      outcome: completed ? run.outcome : null, omitted: completed && ![...draft.values()].some(row => row.test === id), blockers };
  });
  const byId = new Map(rows.map(row => [row.id, row]));
  return { rows, claims: [...draft.values()].map(claim => {
    const row = byId.get(claim.test);
    const run = observed.get(claim.test);
    const exact = run?.execution === 'completed' && claim.output === run.locator && claim.metric === run.metric &&
      claim.value === run.value && claim.outcome === run.outcome;
    return { id: claim.id, status: !exact ? 'unsupported' : row.blockers.length ? 'descriptive-only' : 'confirmed-in-fixture' };
  }) };
}

// Inspect inert, nonreactive toy frame records only. Do not simulate or infer absent frames.
export function checkToyFrames({ integrator, seed, timestep, frameCount, frames, driftTolerance }) {
  const nonnegative = value => Number.isFinite(value) && value >= 0;
  need(token(integrator) && Number.isSafeInteger(seed) && Number.isFinite(timestep) && timestep > 0 &&
    Number.isSafeInteger(frameCount) && frameCount > 0 && frameCount <= 128 && nonnegative(driftTolerance) && list(frames),
  'Invalid toy trajectory declaration');
  const energies = new Map();
  for (const [i, frame] of frames.entries()) {
    need(Number.isSafeInteger(frame?.index) && frame.index >= 0 && frame.index < frameCount &&
      (i === 0 || frame.index > frames[i - 1].index) && nonnegative(frame.energy), 'Invalid or out-of-order toy frame');
    energies.set(frame.index, frame.energy);
  }
  const canonical = Array.from(energies);
  const trajectorySha256 = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  const missingFrames = Array.from({ length: frameCount }, (_, i) => i).filter(i => !energies.has(i));
  const baseline = energies.get(0);
  const observedDrift = baseline === undefined ? null : Math.max(...canonical.map(([, value]) => Math.abs(value - baseline)));
  const drift = observedDrift === null ? 'unknown' : observedDrift > driftTolerance ? 'breach' : missingFrames.length ? 'partial' : 'within';
  return { integrator, seed, timestep, trajectorySha256, missingFrames, observedDrift, driftTolerance, drift,
    status: drift === 'breach' ? 'rejected' : missingFrames.length ? 'incomplete' : 'accepted-in-fixture' };
}

export function deviationRegister(entries) {
  const rows = [...index(entries, row => ['clerical', 'assignment'].includes(row.kind) && token(row.locator) &&
    token(row.owner) && token(row.action) && typeof row.reason === 'string' && row.reason.trim().length > 0 && row.reason.length <= 240 &&
    tokens(row.affected) && row.affected.length > 0 && (row.resolution === undefined ||
    (row.resolution?.owner === row.owner && token(row.resolution.locator) && ['no-impact', 'resolved-impact'].includes(row.resolution.decision))),
  'deviation').values()];
  return { rows: rows.map(row => ({ ...structuredClone(row), status: row.resolution ? 'resolved-in-fixture' : 'awaiting-owner' })),
    blocked: [...new Set(rows.filter(row => !row.resolution).flatMap(row => row.affected))] };
}

export function iterationReceipt({ heldOut, reproduction, revision }) {
  const capture = row => token(row?.locator) && token(row?.comparison) && token(row?.expected) &&
    (row.state === 'technical-failure' ? token(row.observed) && row.observed !== row.expected : row.state === 'valid-null');
  need(capture(heldOut) && (reproduction === undefined || capture(reproduction)), 'Invalid held-out observation');
  const reproduced = heldOut.state === 'technical-failure' && reproduction?.state === 'technical-failure' &&
    reproduction.locator !== heldOut.locator && ['comparison', 'expected', 'observed'].every(field => reproduction[field] === heldOut[field]);
  const finding = heldOut.state === 'valid-null' ? 'valid-null' : reproduced ? 'reproduced-defect-in-fixture' : 'suspected-defect';
  const revisionId = token(revision?.id) ? revision.id : null;
  const bound = record => revisionId !== null && record?.revision === revisionId && token(record?.locator);
  const design = bound(revision?.design) && revision.design.review === 'reviewed';
  const scope = bound(revision?.scope) && revision.scope.decision === 'architecture-in-scope';
  const ablation = bound(revision?.ablation) && revision.ablation.comparison === heldOut.comparison &&
    tokens(revision.ablation.checks) && revision.ablation.checks.length > 0;
  return { finding, evidence: reproduced ? [heldOut.locator, reproduction.locator] : [heldOut.locator], revision: revisionId,
    design: design ? revision.design.locator : null, scope: scope ? revision.scope.locator : null,
    ablation: ablation ? { locator: revision.ablation.locator, checks: [...revision.ablation.checks] } : null,
    pending: [...(!design ? ['reviewed-design'] : []), ...(!scope ? ['scope-decision'] : []), ...(!ablation ? ['linked-ablation'] : [])],
    architecture: design && scope && ablation ? 'ready-for-owner-review' : 'pending' };
}
