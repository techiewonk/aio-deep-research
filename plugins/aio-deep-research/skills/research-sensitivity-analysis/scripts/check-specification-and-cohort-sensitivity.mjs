import { auditReporting, multiverseLedger } from './check-specification-multiverse-and-reporting-audit.mjs';

function requireThat(condition, message) {
  if (!condition) throw new TypeError(message);
}
const text = value => typeof value === 'string' && value.trim().length > 0;
const unique = values => new Set(values).size === values.length;
const bounded = value => Number.isSafeInteger(value) && Math.abs(value) <= 1_000_000;

// Exactly three binary choices in their declared order. IDs encode option indices.
export function makeSpecificationPlan({ choices, exclusions, primaryId, estimand, source }) {
  requireThat(choices.length === 3 && [...choices].every(axis => text(axis?.name) && axis.options?.length === 2 &&
    [...axis.options].every(text) && unique(axis.options)) && unique(choices.map(axis => axis.name)), 'expected three named binary choices');
  requireThat(text(estimand) && text(source), 'missing specification context');
  requireThat([...exclusions].every(row => typeof row?.id === 'string' && /^[01]{3}$/.test(row.id) && text(row.reason)) &&
    unique(exclusions.map(row => row.id)), 'invalid incompatibility roster');
  const excluded = new Map(exclusions.map(row => [row.id, row.reason]));
  const plan = Array.from({ length: 8 }, (_, index) => {
    const id = index.toString(2).padStart(3, '0');
    return { id, source: `${source}#${id}`, estimand, primary: id === primaryId, admissible: !excluded.has(id),
      choices: Object.fromEntries(choices.map((axis, i) => [axis.name, axis.options[Number(id[i])]])),
      ...(excluded.has(id) ? { reason: excluded.get(id) } : {}) };
  });
  requireThat(plan.some(spec => spec.primary && spec.admissible), 'registered primary must be eligible');
  return plan;
}

export function auditSpecificationSearch(design, runs, draft) {
  const plan = makeSpecificationPlan(design);
  const eligible = plan.filter(spec => spec.admissible);
  const byId = new Map([...runs].map(row => [row.id, row]));
  requireThat(byId.size === runs.length, 'duplicate run');
  const eligibleIds = new Set(eligible.map(spec => spec.id));
  requireThat(runs.every(row => eligibleIds.has(row.id)), 'run outside eligibility roster');
  const omissions = eligible.filter(spec => !byId.has(spec.id)).map(spec => spec.id);
  const failed = runs.filter(row => row.status === 'failed').map(row => row.id);
  // Validate actual records via the existing strict ledger. Do not manufacture runs for omissions.
  const slices = new Map();
  for (const spec of eligible) {
    if (!byId.has(spec.id)) continue;
    const one = multiverseLedger([{ ...spec, primary: true }], [byId.get(spec.id)])[0];
    slices.set(spec.id, { ...one, role: spec.primary ? 'primary' : 'alternative' });
  }
  const primarySpec = plan.find(spec => spec.primary);
  const reportPlan = eligible.map(spec => ({ id: spec.id, source: spec.source, role: spec.primary ? 'confirmatory' : 'exploratory' }));
  // "unavailable" is a draft-audit status only, not a run or an outcome estimate.
  const reportLedger = eligible.map(spec => {
    const entry = slices.get(spec.id);
    const outcome = entry?.status !== 'completed' ? 'unavailable' : entry.estimate === 0 ? 'null' : entry.estimate > 0 ? 'positive' : 'negative';
    return { id: spec.id, outcome, source: entry?.runSource ?? `${spec.source}/unrecorded` };
  });
  const reporting = auditReporting(reportPlan, reportLedger, draft);
  const primary = { ...primarySpec, run: slices.get(primarySpec.id) ?? null, outcome: reportLedger.find(row => row.id === primarySpec.id).outcome };
  return { plan, eligibleCount: eligible.length, recordedCount: runs.length, omissions, failed, primary, reporting,
    verdict: omissions.length || failed.length || reporting.flags.length ? 'withheld' : 'complete-ledger-only' };
}

// Bounded synthetic null replay of a supplied routing record, not a search optimizer.
export function replayToyNull({ seed, trials, branchLog }) {
  requireThat(Number.isInteger(seed) && seed >= 1 && seed < 2147483647 &&
    Number.isInteger(trials) && trials >= 1 && trials <= 10000, 'invalid toy replay parameters');
  const branches = ['below-alpha', 'borderline', 'outside-window'];
  requireThat([...branchLog].every(row => branches.includes(row?.branch) && ['primary', 'alternative'].includes(row.select)) &&
    unique(branchLog.map(row => row.branch)), 'invalid branch log');
  const routing = new Map(branchLog.map(row => [row.branch, row.select]));
  const unrecorded = branches.filter(branch => !routing.has(branch));
  if (unrecorded.length) return { status: 'withheld', unrecorded, counts: null };
  let state = seed;
  const draw = () => (state = (16807 * state) % 2147483647) / 2147483647;
  const counts = { primaryFalsePositives: 0, selectedFalsePositives: 0 };
  const visits = Object.fromEntries(branches.map(branch => [branch, 0]));
  for (let i = 0; i < trials; i++) {
    const primary = draw(), alternative = draw(); // paired draws consumed even on no-switch branches
    const branch = primary < 0.05 ? 'below-alpha' : primary < 0.9 ? 'borderline' : 'outside-window';
    visits[branch]++;
    const selected = routing.get(branch) === 'primary' ? primary : alternative;
    counts.primaryFalsePositives += Number(primary < 0.05);
    counts.selectedFalsePositives += Number(selected < 0.05);
  }
  return { status: 'modeled-replay', seed, trials, visits, counts };
}

// Registered cohort membership and cutoffs are inputs distinct from measurement rows.
export function cohortSelectionReceipt({ design, measurements }) {
  const { source, roster, cutoffs, proxyLimitation } = design;
  const arms = ['candidate', 'comparator'];
  requireThat(text(source) && text(proxyLimitation) && cutoffs.length === 2 && [...cutoffs].every(bounded) && cutoffs[0] < cutoffs[1], 'invalid frozen cohort design');
  requireThat(roster.length > 0 && roster.length <= 10000 && [...roster].every(row => text(row?.id) && arms.includes(row.arm) &&
    text(row.kind) && typeof row.eligible === 'boolean' && (row.eligible || text(row.reason))) && unique(roster.map(row => row.id)), 'invalid frozen roster');
  const byId = new Map([...measurements].map(row => [row.id, row]));
  requireThat(measurements.length === roster.length && byId.size === roster.length, 'measurement roster mismatch');
  const rows = roster.map(member => {
    const row = byId.get(member.id);
    requireThat(bounded(row?.proxy) && bounded(row.outcome) && (row.anomaly === null || text(row.anomaly)), 'invalid or missing measurement');
    return { ...member, proxy: row.proxy, outcome: row.outcome, anomaly: row.anomaly };
  });
  const eligible = rows.filter(row => row.eligible);
  const retained = eligible.filter(row => row.anomaly === null);
  const composition = sample => Object.fromEntries(arms.map(arm => {
    const group = sample.filter(row => row.arm === arm);
    const byKind = new Map();
    for (const row of group) byKind.set(row.kind, (byKind.get(row.kind) ?? 0) + 1);
    return [arm, { ids: group.map(row => row.id), count: group.length, byKind: Object.fromEntries(byKind) }];
  }));
  const sensitivity = cutoffs.map(cutoff => {
    const included = retained.filter(row => row.proxy >= cutoff);
    const [a, b] = arms.map(arm => included.map(row => row.arm === arm ? row.outcome : null).filter(value => value !== null));
    const sum = values => values.reduce((total, value) => total + value, 0);
    // Compare cross-products so exact zero is not a floating-point subtraction artifact.
    const numerator = a.length && b.length ? sum(a) * b.length - sum(b) * a.length : null;
    return { cutoff, composition: composition(included),
      belowCutoff: retained.filter(row => row.proxy < cutoff).map(row => row.id),
      contrast: numerator === null ? null : numerator / (a.length * b.length),
      direction: numerator === null ? 'unavailable' : numerator > 0 ? 'positive' : numerator < 0 ? 'negative' : 'zero' };
  });
  const [primary, alternative] = sensitivity.map(row => row.direction);
  const gate = primary === 'unavailable' || alternative === 'unavailable' ? 'blocked-incomplete' :
    primary !== alternative ? 'blocked-direction-change' : primary === 'zero' ? 'blocked-no-direction' : 'same-direction-in-this-fixture-only';
  return { designSource: source, proxyLimitation, comparison: 'descriptive-only',
    ineligible: rows.filter(row => !row.eligible).map(({ id, reason }) => ({ id, reason })),
    anomalies: eligible.filter(row => row.anomaly !== null).map(({ id, anomaly }) => ({ id, reason: anomaly })),
    beforeAnomalyExclusions: composition(eligible), afterAnomalyExclusions: composition(retained), sensitivity, gate };
}
