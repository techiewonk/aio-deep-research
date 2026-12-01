import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const digest = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// Fixed fictional company-year pilot; no runtime input or outcome-driven choices.
export function reproducePilot(revision = 'current') {
  if (revision !== 'current' && revision !== 'prior') throw new Error('Unknown fixture revision');
  const plan = {
    revision: 'pilot-plan-v1', frozenOn: '2021-01-01',
    periods: { earlyPre: 2021, baseline: 2022, post: 2023 },
    sampleRule: 'require a finite outcome in every planned year for each company',
    primary: 'unweighted-cohort-mean-change-gap',
    estimand: 'program minus comparison mean 2022 to 2023 change among complete companies',
    sensitivity: 'matched-stratum-mean-change-gap',
    exploratory: 'early-reference-mean-change-gap',
    diagnosticThresholds: { pretrend: 0, placebo: 0 },
  };
  const companies = [
    ['A', 'program', 'north', [0, 4, 6], [0, 0, 2]],
    ['B', 'program', 'south', [2, 4, 6], [0, 0, 0]],
    ['C', 'comparison', 'north', [0, 0, 1], [0, 0, 0]],
    ['D', 'comparison', 'south', [2, 2, 5], [0, 0, 0]],
    ['E', 'program', 'outpost', [revision === 'current' ? 7 : 8, null], [0, 0]],
  ];
  const { earlyPre, baseline, post } = plan.periods;
  const years = [earlyPre, baseline, post];
  const source = {
    revision: revision === 'current' ? 'fictional-panel-v2' : 'fictional-panel-v1',
    rows: companies.flatMap(([company, cohort, subgroup, values, controls]) => values.map((outcome, i) => ({
      rowId: `${company}/${years[i]}`, company, cohort, subgroup, year: years[i], outcome, negativeControl: controls[i],
    }))),
  };
  const attrition = companies.map(([company, cohort, subgroup]) => {
    const rows = source.rows.filter(row => row.company === company);
    const absentYears = years.filter(year => !rows.some(row => row.year === year));
    const missingOutcomeRowIds = rows.filter(row => !Number.isFinite(row.outcome)).map(row => row.rowId);
    return {
      company, cohort, subgroup, absentYears, missingOutcomeRowIds,
      included: absentYears.length === 0 && missingOutcomeRowIds.length === 0,
      sourceRowIds: rows.map(row => row.rowId),
    };
  });
  const retained = attrition.filter(row => row.included);
  const change = (company, from, to, field) => {
    const valueAt = year => source.rows.find(row => row.company === company && row.year === year)?.[field];
    const start = valueAt(from), end = valueAt(to);
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Incomplete analysis input');
    return end - start;
  };
  const gap = (sample, from, to, field = 'outcome') => {
    const changes = cohort => sample.filter(row => row.cohort === cohort).map(row => change(row.company, from, to, field));
    const program = changes('program'), comparison = changes('comparison');
    if (!program.length || !comparison.length) throw new Error('Missing comparison arm');
    return mean(program) - mean(comparison);
  };
  const strata = [...new Set(retained.map(row => row.subgroup))].map(subgroup => {
    const members = retained.filter(row => row.subgroup === subgroup);
    // Equal stratum weights target the same contrast only for this balanced pilot.
    if (members.length !== 2) throw new Error('Sensitivity requires one company per arm in every stratum');
    return { subgroup, estimate: gap(members, baseline, post) };
  });
  const diagnostics = [
    { id: 'pretrend', statistic: gap(retained, earlyPre, baseline) },
    { id: 'placebo', statistic: gap(retained, baseline, post, 'negativeControl') },
  ].map(row => {
    const threshold = plan.diagnosticThresholds[row.id];
    return { ...row, threshold, status: Math.abs(row.statistic) > threshold ? 'failed' : 'passed' };
  });
  const ledger = {
    kind: 'fictional-panel-reproduction-ledger', schemaVersion: 1,
    manifest: { planRevision: plan.revision, planSha256: digest(plan), sourceRevision: source.revision, sourceSha256: digest(source) },
    attrition,
    counts: { sourceRows: source.rows.length, retainedRows: retained.flatMap(row => row.sourceRowIds).length, sourceCompanies: companies.length, retainedCompanies: retained.length },
    diagnostics,
    estimates: [
      { role: 'primary', specification: plan.primary, estimand: plan.estimand, estimate: gap(retained, baseline, post) },
      { role: 'sensitivity', specification: plan.sensitivity, estimand: plan.estimand, estimate: mean(strata.map(row => row.estimate)), strata },
      { role: 'exploratory', specification: plan.exploratory, estimand: 'program minus comparison mean 2021 to 2023 change among complete companies', estimate: gap(retained, earlyPre, post) },
    ],
    interpretation: { causalWording: diagnostics.some(row => row.status === 'failed') ? 'blocked' : 'not-assessed', claimCeiling: 'descriptive-only' },
  };
  const resultRevision = digest(ledger);
  const exhibit = {
    resultRevision, manifest: ledger.manifest,
    denominator: { companyYears: ledger.counts.retainedRows, companies: ledger.counts.retainedCompanies },
    estimateRows: ledger.estimates.map(({ strata: _strata, ...row }) => row),
    diagnostics: ledger.diagnostics,
    interpretation: ledger.interpretation,
    caption: 'Descriptive contrasts for complete companies; no causal conclusion.',
  };
  return { plan, source, resultRevision, ledger, exhibit };
}

export function checkExhibit(exhibit) {
  const expected = reproducePilot().exhibit;
  if (exhibit?.resultRevision !== expected.resultRevision) return 'stale-result-revision';
  return isDeepStrictEqual(exhibit, expected) ? 'matches-pinned-exhibit' : 'exhibit-mismatch';
}

const conventions = ['arithmetic-mean:sample-sd/sqrt(n)', 'arithmetic-mean:population-sd/sqrt(n)'];

export function offlineExportFixture() {
  const retained = {
    missingGroupPolicy: 'retain-all-missing', seConvention: conventions[0],
    groups: [
      { id: 'headline', n: 2, estimate: 2, se: 1 },
      { id: 'zero', n: 2, estimate: 0, se: 0 },
      { id: 'unmeasured', n: 0, estimate: null, se: null },
    ],
  };
  const dropped = { ...structuredClone(retained), missingGroupPolicy: 'drop-all-missing', groups: structuredClone(retained.groups.slice(0, 2)) };
  return { retained, dropped, repaired: structuredClone(retained) };
}

function summarizeExport(record) {
  if (!['retain-all-missing', 'drop-all-missing'].includes(record?.missingGroupPolicy)
    || !conventions.includes(record.seConvention) || !Array.isArray(record.groups)) {
    throw new Error('Unknown or incomplete export metadata');
  }
  const ids = new Set(), eligible = [], allMissing = [];
  for (const { id, n, estimate, se } of record.groups) {
    if (typeof id !== 'string' || !id || ids.has(id) || !Number.isSafeInteger(n) || n < 0 || n === 1) {
      throw new Error('Invalid group identity or count; fixture format supports zero or at least two observations');
    }
    ids.add(id);
    if (n === 0) {
      if (record.missingGroupPolicy !== 'retain-all-missing' || estimate !== null || se !== null) {
        throw new Error('An all-missing group must not have an estimate or SE');
      }
      allMissing.push(id);
    } else {
      if (!Number.isFinite(estimate) || !Number.isFinite(se) || se < 0) throw new Error('Invalid estimate or SE');
      eligible.push({ id, n, estimate, se });
    }
  }
  if (!eligible.length) throw new Error('No eligible groups to reconcile');
  return { eligible: eligible.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0), allMissing: allMissing.sort() };
}

export function compareOfflineExports(left, right) {
  const a = summarizeExport(left), b = summarizeExport(right);
  const issues = [];
  if (left.missingGroupPolicy !== right.missingGroupPolicy) issues.push('missing-group-policy-mismatch');
  if (!isDeepStrictEqual(a.allMissing, b.allMissing)) issues.push('all-missing-group-mismatch');
  if (!isDeepStrictEqual(a.eligible, b.eligible)) issues.push('eligible-group-count-estimate-or-se-mismatch');
  if (left.seConvention !== right.seConvention) issues.push('se-convention-mismatch');
  return {
    scope: 'recorded-offline-exports-only',
    status: issues.length ? 'mismatch' : 'recorded-values-reconciled', issues,
    left: { seConvention: left.seConvention, missingGroupPolicy: left.missingGroupPolicy, ...a },
    right: { seConvention: right.seConvention, missingGroupPolicy: right.missingGroupPolicy, ...b },
  };
}

// Both filenames are executable; importing either from another entry stays silent.
const entryUrl = process.argv[1] && pathToFileURL(process.argv[1]).href;
const legacyUrl = new URL('./check-panel-pilot-reproduction.mjs', import.meta.url).href;
if (entryUrl === import.meta.url || entryUrl === legacyUrl) {
  const { retained, dropped, repaired } = offlineExportFixture();
  console.log(JSON.stringify({
    pilot: reproducePilot(),
    offlineExports: { before: compareOfflineExports(retained, dropped), after: compareOfflineExports(retained, repaired) },
  }, null, 2));
}
