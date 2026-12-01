import { replayToy } from './check-seeded-replay-and-model-receipts.mjs';
import { bytesSha256, reconcilePopulation } from './check-design-population-and-numerical-balance.mjs';
import { intakeTarget } from './check-reproduction-entrypoints-and-lineage-replay.mjs';

const digest = value => bytesSha256(JSON.stringify(value));
const text = value => typeof value === 'string' && value.trim().length > 0;
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const uint32 = value => Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
const nonnegative = value => Number.isFinite(value) && value >= 0;
const seedKeys = ['split', 'initializer', 'sampler'];

// Declared lock/cache/kernel records gate a local JS toy; they are not an inspection of a live runtime.
export function cleanReplay({ lock, session, offlineCache, priorBytes }) {
  if (lock?.schemaVersion !== 1 || !text(lock.kernel) || !Array.isArray(lock.dependencies)
    || !lock.dependencies.length || new Set(lock.dependencies.map(row => row.id)).size !== lock.dependencies.length
    || !lock.dependencies.every(row => text(row.id) && sha(row.sha256))
    || !seedKeys.every(key => uint32(lock.seeds?.[key]))) throw new TypeError('Invalid replay lock');
  const lockSha256 = digest(lock);
  const priorOutputSha256 = bytesSha256(priorBytes);
  const issues = [];
  if (session?.kernel !== lock.kernel || session.lockSha256 !== lockSha256 || session.clean !== true) {
    issues.push('kernel-conflicts-with-lock');
  }
  for (const { id, sha256 } of lock.dependencies) {
    if (!offlineCache.some(row => row.id === id && row.sha256 === sha256)) issues.push(`offline-dependency-unavailable:${id}`);
  }
  if (!seedKeys.every(key => session?.seeds?.[key] === lock.seeds[key])) issues.push('seed-conflicts-with-lock');
  const base = { scope: 'modeled-environment/local-js-toy', lockSha256, priorOutputSha256, issues };
  if (issues.length) return { ...base, status: 'blocked', fresh: null, comparison: null };
  const { status, reference, rerun } = replayToy(lock.seeds, session.seeds);
  return { ...base, status: 'local-toy-replayed', fresh: rerun,
    comparison: { status, referenceOutputSha256: reference.outputSha256, freshOutputSha256: rerun.outputSha256 } };
}

const located = record => text(record?.revision) && text(record.locator) && text(record.preprocessing);

// The second argument is a separate fictional authorization record. It never grants real permission.
export function reviewReproductionTarget({ paper, repository, substitution }, modeledGrant) {
  const target = intakeTarget({ ...repository, expectedPreprocessing: located(paper) ? paper.preprocessing : null });
  if (target.status !== 'open-preprocessing-conflict') return { ...target, conflict: null, substitution: null };
  const selected = target.inventory.filter(row => row.role === 'result-candidate' && row.locator === target.review.locator
    && Number.isInteger(row.scope) && row.scope > 0).sort((a, b) => a.scope - b.scope)[0];
  const evidence = ({ revision, locator, preprocessing }) => ({ revision, locator, preprocessing });
  const conflict = { paper: evidence(paper), repository: evidence(selected), metric: target.review.metric };
  const conflictSha256 = digest(conflict);
  const decision = { conflictSha256, choice: substitution?.choice, reason: substitution?.reason };
  const valid = substitution?.conflictSha256 === conflictSha256 && decision.choice === 'repository'
    && text(decision.reason) && modeledGrant?.kind === 'fictional-owner-grant'
    && text(modeledGrant.id) && modeledGrant.decisionSha256 === digest(decision);
  return { ...target, conflict, conflictSha256, status: valid ? 'modeled-authorized-substitution' : target.status,
    substitution: valid ? { ...decision, modeledGrantId: modeledGrant.id } : null };
}

const identities = ['code', 'inputs', 'procedure', 'environment', 'evaluation'];
const measure = record => text(record?.id) && text(record.definitionRevision) && text(record.unit);

export function bindProtocol({ mode, claim, reference, intended, criterion, controls }) {
  const issues = [];
  if (!text(claim) || !measure(reference?.measurement) || !measure(intended?.measurement)
    || !text(controls?.sampleRule)) issues.push('incomplete-protocol');
  if (mode === 'exact') {
    for (const name of identities) {
      const expected = reference?.identities?.[name];
      const actual = intended?.identities?.[name];
      if (!sha(expected) || !sha(actual)) issues.push(`unknown-identity:${name}`);
      else if (expected !== actual) issues.push(`different-identity:${name}`);
    }
    if (['id', 'definitionRevision', 'unit'].some(key => reference?.measurement?.[key] !== intended?.measurement?.[key]))
      issues.push('measurement-changed');
    if (criterion?.kind !== 'absolute-delta' || !nonnegative(criterion.tolerance) || !uint32(controls?.seed))
      issues.push('invalid-exact-criterion-or-seed');
  } else if (mode === 'statistical') {
    if (['id', 'definitionRevision', 'unit'].some(key => reference?.measurement?.[key] !== intended?.measurement?.[key]))
      issues.push('measurement-changed');
    if (criterion?.kind !== 'interval-contained-in-margin' || !Number.isFinite(criterion.margin) || criterion.margin <= 0
      || !Number.isFinite(criterion.level) || criterion.level <= 0 || criterion.level >= 1
      || !text(controls?.intervalMethod) || !Array.isArray(controls?.seeds) || controls.seeds.length < 2
      || !controls.seeds.every(uint32) || new Set(controls.seeds).size !== controls.seeds.length)
      issues.push('invalid-statistical-criterion-or-controls');
  } else if (mode === 'conceptual') {
    if (criterion?.kind !== 'direction-on-substitute-measure' || !['increase', 'decrease'].includes(criterion.direction)
      || !text(controls?.measurementRationale) || !text(controls?.contrast)) issues.push('invalid-conceptual-criterion-or-controls');
  } else issues.push('unknown-target');
  const protocol = issues.length ? null : structuredClone({ mode, claim, reference, intended, criterion, controls });
  return { requestedMode: mode, status: protocol ? 'protocol-bound' : 'open-protocol', issues, protocol,
    protocolSha256: protocol ? digest(protocol) : null };
}

export function compareImplementationReceipts(rule, reference, candidate) {
  if (!measure(rule) || !nonnegative(rule.tolerance)) throw new TypeError('Invalid comparison rule');
  for (const row of [reference, candidate]) {
    if (!text(row?.implementation) || !text(row.revision) || !Array.isArray(row.ids) || !row.ids.length
      || !row.ids.every(text) || new Set(row.ids).size !== row.ids.length || !Number.isFinite(row.value)) {
      throw new TypeError('Invalid implementation receipt');
    }
  }
  const receipts = [reference, candidate].map(({ implementation, revision }) => ({ implementation, revision }));
  if ([reference, candidate].some(row => ['id', 'definitionRevision', 'unit'].some(key => row.metric?.[key] !== rule[key]))) {
    return { status: 'metric-context-mismatch', receipts, comparison: null };
  }
  const asPopulation = row => ({ eligibleIds: row.ids, attrition: null, variable: row.metric,
    cells: { [rule.id]: row.value } });
  // Only use shared sample/cell semantics here. Numeric agreement cannot clear sample drift.
  const compared = reconcilePopulation([{ id: rule.id, tolerance: rule.tolerance }],
    asPopulation(reference), asPopulation(candidate));
  const candidateIds = new Set(candidate.ids), referenceIds = new Set(reference.ids);
  const missingIds = reference.ids.filter(id => !candidateIds.has(id)).sort();
  const addedIds = candidate.ids.filter(id => !referenceIds.has(id)).sort();
  const drift = compared.issues.includes('sample-mismatch');
  return { status: drift ? 'sample-drift' : compared.cells[0].withinTolerance ? 'within-tolerance' : 'outside-tolerance',
    receipts, missingIds, addedIds, comparison: drift ? null : { ...compared.cells[0], absoluteTolerance: rule.tolerance } };
}
