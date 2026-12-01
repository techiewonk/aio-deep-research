import { isDeepStrictEqual as equal } from 'node:util';
import { checkScorecardGatesAndPreferences } from './check-scorecard-gates-and-preferences.mjs';

// Bounded, fictional, in-memory evidence records. Locators are labels, never resolved.
const id = v => typeof v === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(v);
const ref = v => typeof v === 'string' && v.startsWith('toy:') && id(v.slice(4));
const count = v => Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000;
const list = (v, min, max) => Array.isArray(v) && v.length >= min && v.length <= max;
const unique = v => new Set(v).size === v.length;
function requireThat(test, message) { if (!test) throw new TypeError(message); }

export function integrationReceipt({ pin, capability, scope, expectedTotal, read, boundary }) {
  const validScope = s => id(s?.account) && id(s?.market);
  const matches = record => record?.pin === pin && record.capability === capability &&
    record.scope?.account === scope.account && record.scope?.market === scope.market;
  requireThat(ref(pin) && id(capability) && validScope(scope) && count(expectedTotal), 'Invalid integration target');
  const checks = { read: 'missing', scope: 'untested', totals: 'untested', restrictedData: 'untested' };
  if (read) {
    checks.read = read.ok === true && ref(read.receipt) ? 'observed-success' : 'failed';
    if (checks.read === 'observed-success') {
      checks.scope = matches(read) ? 'pass' : 'wrong-scope-or-pin';
      if (checks.scope === 'pass') checks.totals = read.total === expectedTotal ? 'pass' : 'mismatch';
    }
  }
  if (boundary) {
    checks.restrictedData = matches(boundary) && ref(boundary.receipt) &&
      boundary.receipt !== read?.receipt && boundary.probe === 'restricted-record-denied' ? 'pass' : 'failed';
  }
  const stage = checks.totals === 'pass' ? 'reconciled' : checks.scope === 'pass' ? 'observed' : 'declared';
  return { pin, capability, scope: { account: scope.account, market: scope.market }, stage, checks,
    evidence: { read: read?.receipt ?? null, restrictedData: boundary?.receipt ?? null },
    qualification: stage === 'reconciled' && checks.restrictedData === 'pass' ? 'fixture-pass' : 'unqualified' };
}

export function dependencyPreflight(pins, target) {
  const valid = row => id(row?.namespace) && id(row.name) && ref(row.revision);
  requireThat(list(pins, 2, 8) && pins.every(p => valid(p) && ref(p.manifest)) && valid(target), 'Invalid pinned package metadata');
  const matches = pins.filter(p => p.namespace === target.namespace && p.name === target.name && p.revision === target.revision);
  const selected = matches.length === 1 ? matches[0] : null;
  return { identity: selected ? { canonical: `${selected.namespace}/${selected.name}`, revision: selected.revision,
      manifest: selected.manifest } : null,
    localStatus: selected ? 'pinned-match' : matches.length ? 'ambiguous-pin' : 'missing-pin', registry: 'unverified' };
}

export function mockRuntimeReceipt({ pin, configured, probe, requiredPackage, expectedStatistic, expectedExport, toyRun }) {
  requireThat(ref(pin) && typeof configured === 'boolean' && id(requiredPackage) && count(expectedStatistic) && ref(expectedExport),
    'Invalid mock runtime target');
  const detected = configured && probe?.pin === pin && probe.readOnly === true && ref(probe.receipt) &&
    id(probe.version) && probe.toolResponse === 'ok';
  const missingPackage = detected && !(list(probe.packages, 0, 8) && probe.packages.every(id) && probe.packages.includes(requiredPackage));
  const status = !configured ? 'not-configured' : !detected ? 'configured-unreachable' : missingPackage ? 'detected-missing-package' : 'detected';
  const boundRun = detected && toyRun?.pin === pin && toyRun.probeReceipt === probe.receipt &&
    ref(toyRun.receipt) && toyRun.receipt !== probe.receipt;
  const statistic = boundRun && toyRun.statistic === expectedStatistic;
  const exported = boundRun && toyRun.exportArtifact === expectedExport && toyRun.exportStatistic === expectedStatistic;
  return { status, version: detected ? probe.version : null, toolResponse: detected ? probe.toolResponse : null,
    mockEvidence: { statistic, exported }, fixtureReady: status === 'detected' && statistic && exported, nativeReadiness: 'unverified' };
}

export function capabilityEvidence({ pin, claims, evidence }) {
  requireThat(ref(pin) && [claims?.license, claims?.exportFormat].every(id) && list(evidence, 0, 8), 'Invalid inventory record');
  return Object.fromEntries(['license', 'exportFormat'].map(field => {
    const value = claims[field];
    const matching = evidence.filter(e => e?.pin === pin && e.field === field && ref(e.receipt));
    const proof = matching.length === 1 && matching[0].value === value ? matching[0].receipt : null;
    return [field, { value, status: proof ? 'evidenced' : 'unverified', receipt: proof }];
  }));
}

// Exact spelling for these two known benign toy structures only; not a SMILES parser.
const toyStructures = new Map([['N[C@@H](C)C(=O)O', 'toy:alanine-a'], ['N[C@H](C)C(=O)O', 'toy:alanine-b']]);
export function toyStructureReceipt(input) {
  requireThat(Buffer.isBuffer(input) && input.length <= 1024, 'Expected up to 1 KiB of toy input bytes');
  const original = Buffer.from(input);
  const rows = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(original).split(/\r?\n/);
  if (rows.at(-1) === '') rows.pop();
  requireThat(list(rows, 1, 8), 'Expected one to eight rows');
  return { original, equality: 'exact spelling of allowlisted stereospecific tokens', rows: rows.map((token, index) => {
    const identity = toyStructures.get(token) ?? null;
    return { row: index + 1, identity, status: identity ? 'retained' : token === '?' ? 'malformed' : 'unsupported' };
  }) };
}

export function storageDecision({ workload, options, revisitOwner }) {
  requireThat(ref(workload?.pin) && count(workload.rows) && workload.rows > 0 && id(revisitOwner) && list(options, 2, 2) &&
    options.every(o => id(o?.id) && ref(o.revision) && o.workload === workload.pin && count(o.rowCeiling) && count(o.cost)) &&
    unique(options.map(o => o.id)), 'Expected two pinned stores at one toy workload');
  const candidates = options.filter(o => workload.rows <= o.rowCeiling).sort((a, b) => a.cost - b.cost);
  const chosen = candidates[0] && candidates[0].cost !== candidates[1]?.cost ? candidates[0] : null;
  return { workload, options, chosen: chosen?.id ?? null,
    revisit: { owner: revisitOwner, ...(chosen ? { metric: 'rows-per-run', reopenAbove: chosen.rowCeiling } : { reason: 'no-unique-fit' }) } };
}

export function forecastDrift({ baseline, update }) {
  const window = v => list(v, 2, 2) && v.every(count) && v[0] < v[1];
  requireThat(ref(baseline?.pin) && ref(update?.pin) && baseline.pin !== update.pin && [baseline, update].every(r =>
    window(r.train) && window(r.test)) && list(update.features, 1, 16) && update.features.every(f => id(f?.id) &&
    count(f.predictionAt) && f.predictionAt >= update.test[0] && f.predictionAt < update.test[1] && count(f.availableAt)),
  'Invalid pinned toy backtest records');
  const changedWindows = ['train', 'test'].filter(field => !equal(baseline[field], update[field]));
  const leakage = update.features.filter(f => f.availableAt > f.predictionAt).map(f => ({ ...f }));
  const splitLeakage = update.train[1] > update.test[0];
  const invalid = changedWindows.length > 0 || splitLeakage || leakage.length > 0;
  return { baseline: baseline.pin, update: update.pin, changedWindows, leakage, splitLeakage,
    comparison: invalid ? 'invalid' : 'no-drift-detected-in-fixture', decision: invalid ? 'reopen' : 'no-trigger-in-fixture' };
}

export function discoverySnapshot({ pin, month, prior, entries, releases, coverage }) {
  const monthFormat = /^\d{4}-(?:0[1-9]|1[0-2])$/;
  const day = s => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s) || !s.startsWith(`${month}-`)) return false;
    const d = new Date(s);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  };
  requireThat(ref(pin) && typeof month === 'string' && monthFormat.test(month) && list(prior, 0, 16) && prior.every(id) &&
    list(entries, 1, 16) && entries.every(e => id(e?.id) && ref(e.pin) && day(e.date) && count(e.popularity) &&
      ['relevant', 'not-relevant', 'unreviewed'].includes(e.relevance)) && unique(entries.map(e => e.id)) &&
    list(releases, 0, 16) && releases.every(r => id(r?.id) && ref(r.pin) && day(r.date) && ref(r.receipt)) &&
    list(coverage, 1, 8) && coverage.every(c => id(c?.source) && (c.status === 'held' || c.status === 'unavailable')),
  'Invalid held discovery snapshot');
  return { pin, month, coverage: coverage.map(c => ({ source: c.source, status: c.status })), entries: entries.map(e => {
    const matched = releases.filter(r => r.id === e.id && r.pin === e.pin && r.date === e.date);
    const release = matched.length === 1 ? matched[0].receipt : null;
    return { ...e, event: !prior.includes(e.id) ? 'new-tool' : release ? 'confirmed-release' : 'activity', release };
  }) };
}

export function constrainedAdoption({ pair, costs, dataUse, fallback }) {
  const comparison = checkScorecardGatesAndPreferences(Buffer.from(JSON.stringify(pair)));
  const validDataUse = dataUse?.basis === pair.basis && dataUse.revision === pair.options[1].revision && ref(dataUse.receipt) &&
    ['pass', 'fail'].includes(dataUse.status);
  requireThat(comparison.kind === 'toy-pair-v1' && list(costs, 2, 2) && costs.every((c, i) =>
    c?.id === pair.options[i].id && count(c.credits) && ref(c.receipt)) && fallback === pair.options[0].id,
  'Expected compare-only record, both fictional costs and pinned baseline fallback');
  const dataUseStatus = validDataUse ? dataUse.status : 'untested';
  return { comparison, costs, costUnit: 'fictional-credits', fallback: { id: fallback, revision: pair.options[0].revision },
    dataUse: dataUseStatus, dataUseReceipt: validDataUse ? dataUse.receipt : null,
    decision: dataUseStatus === 'fail' ? 'blocked-data-use' : 'hold-for-review' };
}

export function interfaceDecision({ pin, callers, reference }) {
  requireThat(ref(pin) && list(callers, 2, 2) && callers.every(c => id(c?.id) && list(c.samples, 1, 8) && c.samples.every(count) &&
    count(c.scale) && list(c.sharedEdits, 0, 8) && list(c.scatteredEdits, 0, 8) && [c.sharedEdits, c.scatteredEdits].every(edits =>
      edits.every(id) && unique(edits))) && unique(callers.map(c => c.id)) && list(reference, 2, 2), 'Invalid interface fixture');
  const total = values => values.reduce((sum, value) => sum + value, 0);
  const estimate = ({ values, factor }) => total(values) * factor;
  const shared = callers.map(c => ({ id: c.id, value: estimate({ values: c.samples, factor: c.scale }) }));
  const scattered = callers.map(c => ({ id: c.id, value: total(c.samples.map(value => value * c.scale)) }));
  const parity = { shared: equal(shared, reference), scattered: equal(scattered, reference) };
  const migration = callers.map(c => ({ id: c.id, unit: 'planned-edits', shared: c.sharedEdits.length,
    scattered: c.scatteredEdits.length, sharedEdits: [...c.sharedEdits], scatteredEdits: [...c.scatteredEdits] }));
  const sharedCount = total(migration.map(row => row.shared));
  const scatteredCount = total(migration.map(row => row.scattered));
  return { pin, shared, scattered, parity, migration,
    decision: !parity.shared || !parity.scattered ? 'hold' : sharedCount < scatteredCount ? 'prefer-shared-for-fixture'
      : sharedCount > scatteredCount ? 'prefer-scattered-for-fixture' : 'no-preference' };
}
