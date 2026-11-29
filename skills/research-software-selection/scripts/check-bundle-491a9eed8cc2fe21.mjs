// Offline decision records over supplied fictional observations. No execution or permission grant.
const token = value => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const percent = value => Number.isInteger(value) && value >= 0 && value <= 100;
const money = value => Number.isSafeInteger(value) && value >= 0;
const unique = values => new Set(values).size === values.length;
const need = (condition, message) => { if (!condition) throw new TypeError(message); };

export function adoptionDecision({ owner, costCeiling, maxKeyErrors, minFidelity, primary, fallback, confidence }) {
  need(token(owner) && money(costCeiling) && money(maxKeyErrors) && percent(minFidelity) && text(confidence),
    'Supply the decision owner, frozen gates and an uncertainty note.');
  need(primary?.id !== fallback?.id, 'Primary and fallback must be distinct.');
  const tools = [primary, fallback].map(tool => {
    need(token(tool?.id) && token(tool.revision) && money(tool.cost) && Array.isArray(tool.cases) && tool.cases.length > 0 &&
      tool.cases.every(c => token(c?.id) && (c.fidelity === null || percent(c.fidelity)) &&
        (c.keyError === null || typeof c.keyError === 'boolean') &&
        (c.unsafeOverride === null || typeof c.unsafeOverride === 'boolean')) && unique(tool.cases.map(c => c.id)),
    'Supply pinned tool observations and unique case IDs; use null for unknown observations.');
    const failures = [];
    const unknown = [];
    const measured = (key, predicate) => {
      const missing = tool.cases.some(c => c[key] === null);
      const count = tool.cases.filter(c => c[key] !== null && predicate(c[key])).length;
      if (missing) unknown.push(key);
      return { status: missing ? 'unknown' : 'measured', count: missing ? null : count, observedCount: count };
    };
    const keyErrors = measured('keyError', value => value);
    const unsafeOverrides = measured('unsafeOverride', value => value);
    const fidelityFailures = measured('fidelity', value => value < minFidelity);
    if (keyErrors.observedCount > maxKeyErrors) failures.push('key-error-limit');
    if (unsafeOverrides.observedCount > 0) failures.push('unsafe-override');
    if (fidelityFailures.observedCount > 0) failures.push('evidence-fidelity');
    if (tool.cost > costCeiling) failures.push('cost-ceiling');
    return { id: tool.id, revision: tool.revision, cost: tool.cost, testedCaseIds: tool.cases.map(c => c.id),
      keyErrors, unsafeOverrides, fidelityFailures, failures, unknown,
      status: failures.length ? 'rejected' : unknown.length ? 'unknown' : 'eligible-for-review' };
  });
  const [preferred, spare] = tools;
  const caseIds = [...preferred.testedCaseIds].sort();
  need(caseIds.length === spare.testedCaseIds.length && [...spare.testedCaseIds].sort().every((id, i) => id === caseIds[i]),
    'Compare the same case IDs.');
  const stopTrigger = { unsafeOverrideAtLeast: 1, keyErrorsAbove: maxKeyErrors, fidelityBelow: minFidelity, costAbove: costCeiling };
  return { owner, mode: 'advisory-only', selectedForReview: tools.find(t => t.status === 'eligible-for-review')?.id ?? null,
    fallback: { id: spare.id, status: spare.status, cheaper: spare.cost < preferred.cost }, tools,
    budget: { costCeiling, unit: 'fictional-credits' }, uncertainty: { note: confidence }, stopTrigger,
    rollback: { owner, trigger: stopTrigger, action: 'return-to-manual-review' },
    reconsideration: { owner, condition: 'rereview both pinned options on the same cases with complete evidence and every gate met' } };
}

const timestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const toyRef = value => typeof value === 'string' && /^toy:[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

export function alternativesDecision({ rubric, proposals }) {
  need(token(rubric?.revision) && timestamp(rubric.frozenAt) && timestamp(rubric.alternateDeclaredAt) &&
    Array.isArray(rubric.criteria) && rubric.criteria.length === 2 && rubric.criteria.every(token) && unique(rubric.criteria) &&
    [rubric.primary, rubric.alternate].every(weights => Array.isArray(weights) && weights.length === 2 &&
      weights.every(percent) && weights[0] + weights[1] === 100), 'Supply a frozen two-criterion rubric and declared weights.');
  need(Array.isArray(proposals) && proposals.length === 3 && proposals.every(p => token(p?.id) &&
    timestamp(p.submittedAt) && p.submittedAt > rubric.frozenAt && p.submittedAt > rubric.alternateDeclaredAt && toyRef(p.receipt) &&
    (p.incumbentExposure === null || typeof p.incumbentExposure === 'boolean') &&
    Array.isArray(p.scores) && p.scores.length === 2 && p.scores.every(percent)) &&
    ['id', 'submittedAt', 'receipt'].every(field => unique(proposals.map(p => p[field]))), 'Supply three distinct timestamped proposals.');
  const rows = proposals.map(p => ({ ...p, scores: [...p.scores], independence: p.incumbentExposure === true ?
    'non-independent' : p.incumbentExposure === false ? 'declared-independent' : 'unknown' }));
  function rank(weights) {
    const rowsScored = rows.filter(row => row.independence === 'declared-independent').map(row => ({
      id: row.id, points: row.scores[0] * weights[0] + row.scores[1] * weights[1],
    })).sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
    const winner = rowsScored.length < 2 || rowsScored[0].points === rowsScored[1].points ? null : rowsScored[0].id;
    return { weights: [...weights], rows: rowsScored, winner };
  }
  const primary = rank(rubric.primary);
  const alternate = rank(rubric.alternate);
  return { rubric: { revision: rubric.revision, frozenAt: rubric.frozenAt, criteria: [...rubric.criteria],
    alternateDeclaredAt: rubric.alternateDeclaredAt }, proposals: rows, primary, alternate,
    winnerChanged: primary.winner && alternate.winner ? primary.winner !== alternate.winner : null };
}

export function suitabilityDecision({ minQuality, device, permittedLicenses, candidates, results }) {
  need(percent(minQuality) && token(device) && Array.isArray(permittedLicenses) && permittedLicenses.length > 0 &&
    permittedLicenses.every(token), 'Supply the intended device, toy license allowlist and quality floor.');
  const key = ({ artifact, revision }) => `${artifact}:${revision}`;
  const pin = row => token(row?.artifact) && typeof row.revision === 'string' && /^[0-9a-f]{40}$/.test(row.revision);
  need(Array.isArray(candidates) && candidates.length === 2 && candidates.every(c => pin(c) && toyRef(c.trainingSource) &&
    (c.license === null || token(c.license)) && (c.deviceFit === null || token(c.deviceFit)) && typeof c.claimsExternal === 'boolean') &&
    unique(candidates.map(key)), 'Supply two distinct pinned candidates with training provenance.');
  const pins = new Set(candidates.map(key));
  need(Array.isArray(results) && results.every(r => pin(r) && pins.has(key(r)) && toyRef(r.locator) &&
    ['internal', 'external'].includes(r.scope) && (r.quality === null || percent(r.quality))) &&
    unique(results.map(r => r.locator)), 'Each benchmark result needs an exact candidate pin, scope and unique proof locator.');
  const rows = candidates.map(c => {
    const metrics = results.filter(r => key(r) === key(c)).map(r => ({ ...r }));
    const quality = { status: !metrics.length || metrics.some(r => r.quality === null) ? 'unknown' : 'measured',
      reason: !metrics.length ? 'benchmark-absent' : metrics.some(r => r.quality === null) ? 'measurement-unknown' : null };
    const failed = [];
    const unknown = [];
    if (c.license === null) unknown.push('license');
    else if (!permittedLicenses.includes(c.license)) failed.push('incompatible-license');
    if (c.deviceFit === null) unknown.push('device-fit');
    else if (c.deviceFit !== device) failed.push('incompatible-device');
    if (quality.status === 'unknown') unknown.push('quality');
    if (metrics.some(r => r.quality !== null && r.quality < minQuality)) failed.push('quality-floor');
    const recorded = metrics.filter(r => r.quality !== null);
    const externalClaim = !c.claimsExternal ? 'absent' : recorded.some(r => r.scope === 'external') ? 'external-result-recorded' :
      recorded.some(r => r.scope === 'internal') ? 'unsupported-internal-only' : 'unsupported-no-results';
    return { ...c, metrics, quality, failed, unknown, externalClaim,
      status: failed.length ? 'rejected' : unknown.length ? 'unknown' : 'shortlisted' };
  });
  return { candidates: rows, shortlist: rows.filter(row => row.status === 'shortlisted').map(key) };
}
