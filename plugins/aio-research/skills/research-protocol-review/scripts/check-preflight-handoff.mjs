import { createHash } from 'node:crypto';
import { reviewPacket } from './protocol-review-helpers.mjs';

// These projections accept the structured synthetic records documented in the companion asset.
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pin = doc => ({ id: doc.id, revision: doc.revision, sha256: digest(doc) });
const cite = (doc, path, value) => ({ ...pin(doc), path, value: structuredClone(value ?? null) });
const text = value => typeof value === 'string' && Boolean(value.trim());
const equal = (a, b) => digest([a]) === digest([b]);
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };

export function reviewIntegrity({ consent, coding, exclusions }) {
  const findings = [];
  const add = (id, owner, closureCriterion, evidence) => findings.push({ id, owner, closureCriterion, evidence, status: 'open' });
  if (consent.state !== 'resolved') add('consent-scope', 'consent steward', 'Record an applicable scope decision.',
    [cite(consent, '/state', consent.state), cite(consent, '/note', consent.note)]);
  if (new Set(coding.judgments.map(row => row.code)).size > 1) add('coder-disagreement', 'coding lead',
    'Record a reconciliation addressing each distinct judgment.',
    [cite(coding, '/item', coding.item), ...coding.judgments.map((row, i) => cite(coding, `/judgments/${i}`, row))]);
  const selective = exclusions.rows.flatMap((row, i) => row.removed && !row.prespecified ? [cite(exclusions, `/rows/${i}`, row)] : []);
  if (selective.length) add('selective-exclusions', 'analysis lead', 'Account for each removal against the pinned rule.',
    [cite(exclusions, '/rule', exclusions.rule), ...selective]);
  return { findings };
}

export function reviewObjective({ protocol, rubric }) {
  const findings = [];
  const covered = text(rubric.endpointKind) && protocol.stage === rubric.stage && protocol.objective === rubric.objective;
  if (!covered || protocol.endpoint?.kind !== rubric.endpointKind) findings.push({ id: covered ? 'endpoint-objective-mismatch' : 'objective-not-covered-by-rubric',
    evidence: [cite(rubric, '/endpointKind', rubric.endpointKind), cite(protocol, '/stage', protocol.stage),
      cite(protocol, '/objective', protocol.objective), cite(protocol, '/endpoint', protocol.endpoint)] });
  if (!text(protocol.progressionRule)) findings.push({ id: 'missing-progression-rule',
    evidence: [cite(protocol, '/progressionRule', protocol.progressionRule)] });
  return { findings, progression: 'undecided' };
}

export function reviewComparability({ summaries, reports }) {
  const [left, right] = summaries;
  const [first, second] = reports;
  requireThat(summaries.length === 2 && reports.length === 2, 'Expected two records of each comparison type.');
  const mismatch = (a, b, key, valid = text) => !valid(a[key]) || !valid(b[key]) || a[key] !== b[key]
    ? [a, b].map(row => cite(row, `/${key}`, row[key])) : null;
  const summaryFindings = [mismatch(left, right, 'coordinateRelease')];
  for (const row of summaries) if (row.coverage !== 'complete') summaryFindings.push([cite(row, '/coverage', row.coverage)]);
  const reportFindings = [mismatch(first, second, 'dictionary'), mismatch(first, second, 'denominator')];
  for (const row of reports) requireThat(Number.isSafeInteger(row.raw) && Number.isSafeInteger(row.deduplicated) &&
    row.deduplicated >= 0 && row.raw >= row.deduplicated, 'Invalid report count pair.');
  return {
    summary: { findings: summaryFindings.filter(Boolean), comparison: summaryFindings.some(Boolean) ? 'held' : 'metadata-compatible-only',
      sharedSignal: summaries.map(row => cite(row, '/reportedSignal', row.reportedSignal)), causalMediation: 'not-established' },
    report: { findings: reportFindings.filter(Boolean), pooling: reportFindings.some(Boolean) ? 'blocked' : 'not-performed',
      counts: reports.map(row => ['raw', 'deduplicated'].map(key => cite(row, `/${key}`, row[key]))),
      interpretation: 'signals-only', incidenceWording: 'withheld' },
  };
}

export function comparePlans({ plans, rubric, revisions, dissent }) {
  const [a, b] = plans;
  requireThat(plans.length === 2 && a.id !== b.id && text(a.aim) && a.aim === b.aim, 'Expected two plans with one shared aim.');
  requireThat(Number.isSafeInteger(rubric.revisionCap) && rubric.revisionCap > 0 &&
    revisions.length <= rubric.revisionCap && revisions.every((row, i) => row.number === i + 1 &&
      plans.some(plan => plan.id === row.planId && plan.revision === row.currentRevision) &&
      text(row.previousRevision) && row.previousRevision !== row.currentRevision), 'Invalid revision history or cap.');
  const findings = plans.filter(plan => !text(plan.methods?.splitGuard)).map(plan => ({ id: 'missing-leakage-control',
    evidence: [cite(rubric, '/leakage', rubric.leakage), cite(plan, '/methods/splitGuard', plan.methods?.splitGuard)] }));
  const retained = reviewPacket({ reviews: [], amendments: [], dissent });
  return { plans: plans.map(pin), findings, dissent: retained.dissent, recordedRevisions: structuredClone(revisions),
    revisions: revisions.length === rubric.revisionCap ? 'stopped-at-cap' : 'below-cap',
    disposition: retained.disposition, permission: 'not-granted' };
}

// Feed the existing chronology checker the original registry projection, amendment and supplied access time.
export function chronologyInput({ registry, amendment, outcomeAccessAt }) {
  const project = doc => ({ protocolSha256: digest(doc), recordedAt: doc.recordedAt, outcomes: doc.outcomes });
  return { kind: 'preregistration-chronology', schemaVersion: 1, frozenOriginalSha256: digest(registry),
    original: project(registry), amendment: { ...project(amendment), reason: amendment.reason }, outcomeAccessAt };
}

export function reviewPreflight(packet, chronologyReceipt) {
  const { registry, pap } = packet;
  const chronology = chronologyInput(packet);
  requireThat(chronologyReceipt?.kind === 'preregistration-chronology-receipt' &&
    chronologyReceipt.inputSha256 === digest(chronology), 'Chronology receipt does not match the preregistration projection.');
  const findings = [];
  const add = (id, evidence) => findings.push({ id, evidence });
  const access = chronologyReceipt.outcomeAccessAt;
  requireThat(access === chronology.outcomeAccessAt && chronologyReceipt.originalRecordedAt === registry.recordedAt, 'Chronology receipt fields differ from the projection.');
  const registryDates = [cite(registry, '/recordedAt', registry.recordedAt), { path: '/outcomeAccessAt', value: access,
    chronologyInputSha256: chronologyReceipt.inputSha256 }];
  if (access === 'unknown') add('registration-timing-unverified', registryDates);
  else if (Date.parse(registry.recordedAt) >= Date.parse(access)) add('late-registration', registryDates);
  if (pap.allocationUnit === 'cluster' && pap.powerUnit !== 'cluster') add('power-unit-mismatch',
    ['clusters', 'allocationUnit', 'powerUnit'].map(key => cite(pap, `/${key}`, pap[key])));
  if (registry.outcomes.length > 1 && !text(pap.multiplicity)) add('missing-multiplicity-rule', [cite(pap, '/multiplicity', pap.multiplicity)]);
  if (!text(pap.attrition)) add('missing-attrition-rule', [cite(pap, '/attrition', pap.attrition)]);
  const missing = registry.outcomes.flatMap((row, i) => pap.primaryOutcomes.includes(row.id) ? [] : [cite(registry, `/outcomes/${i}`, row)]);
  if (missing.length) add('missing-registered-primary', [...missing, cite(pap, '/primaryOutcomes', pap.primaryOutcomes)]);
  const unclassified = pap.secondaryTests.flatMap((row, i) => text(row.family) ? [] : [cite(pap, `/secondaryTests/${i}`, row)]);
  if (unclassified.length) add('undefined-secondary-family', unclassified);
  return { registry: pin(registry), pap: pin(pap), findings, readiness: findings.length ? 'withheld' : 'not-determined', accessVerified: false };
}

export function reviewHandoff({ prior, candidate, reviews, alternatives, runs, budget }) {
  const approvedProblemSha256 = digest(prior.problem);
  const problemSha256 = digest(candidate.problem);
  requireThat(equal(prior.claims.map(row => row.id), candidate.claims.map(row => row.id)) &&
    new Set(prior.claims.map(row => row.id)).size === prior.claims.length, 'Frozen claim IDs changed or are duplicated.');
  requireThat(Number.isSafeInteger(budget) && budget >= 0 && new Set(runs.map(row => row.id)).size === runs.length &&
    runs.every(row => Number.isSafeInteger(row.value) && row.value >= 0 && candidate.claims.some(claim => claim.id === row.claimId)),
  'Invalid budget or run priority ledger.');
  const ranked = [...runs].sort((a, b) => b.value - a.value);
  const planned = ranked.slice(0, budget);
  const decisions = reviews.map(row => {
    requireThat(['problem', 'methods', 'framework'].includes(row.subject), 'Unknown historical review subject.');
    return { ...row, priorSubjectSha256: digest(prior[row.subject]), appliesTo: pin(prior),
      applicability: equal(prior[row.subject], candidate[row.subject]) &&
        (row.subject === 'problem' || approvedProblemSha256 === problemSha256) ? 'retained' : 'stale' };
  });
  const drift = [];
  if (approvedProblemSha256 !== problemSha256) drift.push({ id: 'problem-drift',
    evidence: [cite(prior, '/problem', prior.problem), cite(candidate, '/problem', candidate.problem)] });
  if (prior.outcome !== candidate.outcome) drift.push({ id: 'outcome-proxy-drift',
    evidence: [cite(prior, '/outcome', prior.outcome), cite(candidate, '/outcome', candidate.outcome)] });
  const components = candidate.methods.components;
  const rationale = components.flatMap((row, i) => prior.methods.components.some(old => old.id === row.id) || text(row.ablation)
    ? [] : [cite(candidate, `/methods/components/${i}`, row)]);
  const claims = candidate.claims.map((row, i) => {
    const matching = planned.filter(run => run.claimId === row.id);
    const discriminating = matching.find(run => text(row.baseline) && text(row.minimumTest) &&
      run.baseline === row.baseline && run.test === row.minimumTest);
    return { id: row.id, requirement: cite(candidate, `/claims/${i}`, row), plannedRunIds: matching.map(run => run.id),
      qualifyingRunId: discriminating?.id ?? null, previousRequirement: cite(prior, `/claims/${i}`, prior.claims[i]),
      missingComparison: discriminating ? null : row.baseline ?? prior.claims[i].baseline ?? null,
      disposition: !text(row.baseline) ? 'open-missing-baseline' : discriminating ? 'planned-only' :
        matching.length ? 'blocked-missing-comparison' : 'unsupported-by-planned-evidence' };
  });
  const blockers = [...drift.map(row => row.id), ...decisions.filter(row => row.applicability === 'stale').map(row => `stale:${row.subject}`),
    ...claims.filter(row => row.disposition !== 'planned-only').map(row => `${row.disposition}:${row.id}`),
    ...(!text(candidate.stop) ? ['missing-stop-condition'] : []), ...(rationale.length ? ['unresolved-component-rationale'] : [])];
  return { prior: pin(prior), candidate: pin(candidate), approvedProblemSha256, problemSha256, decisions, drift, rationale,
    alternatives: structuredClone(alternatives), claims, planned: structuredClone(planned), deferred: structuredClone(ranked.slice(budget)),
    blockers, handoff: blockers.length ? 'withheld' : 'planning-review-only', permission: 'not-granted' };
}
