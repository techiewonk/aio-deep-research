import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const freezeRows = rows => Object.freeze(rows.map(Object.freeze));
export const rubric = Object.freeze({
  version: 'manuscript-review-v1',
  highThreshold: 85,
  anchors: Object.freeze([
    'Absent or contradicted in the assessed passage',
    'Present but missing material detail',
    'Explicit and usable within the stated scope',
  ]),
  criteria: freezeRows([
    { id: 'contribution', weight: 15, empiricalOnly: false, check: 'Identify the contribution and what it adds.' },
    { id: 'framing', weight: 10, empiricalOnly: false, check: 'State the question and delimit its scope.' },
    { id: 'reasoning', weight: 20, empiricalOnly: false, check: 'Give the inference or derivation and its assumptions.' },
    { id: 'support', weight: 20, empiricalOnly: false, check: 'Link the claim to an observation, argument or proof.' },
    { id: 'limitations', weight: 10, empiricalOnly: false, check: 'State where the claim may not hold.' },
    { id: 'reporting', weight: 10, empiricalOnly: false, check: 'Define terms and make the result traceable in the draft.' },
    { id: 'empirical-methods', weight: 10, empiricalOnly: true, check: 'Describe sampling and observation procedures.' },
    { id: 'data-access', weight: 5, empiricalOnly: true, check: 'Specify the data location or a usable access process.' },
  ]),
});

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

const isText = value => typeof value === 'string' && value.trim().length > 0;
export const draftRevision = (kind, lines) => createHash('sha256').update(JSON.stringify([kind, lines])).digest('hex');

export function evaluateReview(review) {
  requireValue(review?.rubricVersion === rubric.version, 'Unknown rubric version');
  const { draft, assessments, findings } = review;
  requireValue(draft?.kind === 'empirical' || draft?.kind === 'theoretical', 'Unknown draft kind');
  const { kind, revision, lines } = draft;
  requireValue(Array.isArray(lines) && lines.length > 0 && lines.every(line => typeof line === 'string' && !/[\r\n]/u.test(line)),
    'Expected a nonempty array of draft lines');
  requireValue(revision === draftRevision(kind, lines), 'Draft revision mismatch');
  requireValue(Array.isArray(assessments) && Array.isArray(findings), 'Expected assessment and finding arrays');

  function checkEvidence(evidence, label) {
    requireValue(evidence?.revision === revision, `${label}: stale evidence revision`);
    const { line, quote } = evidence;
    requireValue(Number.isInteger(line) && line > 0 && isText(quote) && lines[line - 1] === quote,
      `${label}: invalid evidence line or quote`);
    return { revision, line, quote };
  }

  const byId = new Map();
  for (const row of assessments) {
    const criterion = rubric.criteria.find(({ id }) => id === row?.id);
    requireValue(criterion && !byId.has(row.id), 'Unknown or duplicate assessment');
    requireValue(kind === 'empirical' || !criterion.empiricalOnly, `${row.id}: cannot score an inapplicable criterion`);
    requireValue(Number.isInteger(row.score) && row.score >= 0 && row.score < rubric.anchors.length, `${row.id}: invalid anchor score`);
    byId.set(row.id, { score: row.score, evidence: checkEvidence(row.evidence, row.id) });
  }

  let eligibleWeight = 0;
  let weightedPoints = 0;
  const criteria = rubric.criteria.map(({ id, empiricalOnly, weight }) => {
    if (empiricalOnly && kind === 'theoretical') return { id, status: 'inapplicable', reason: 'empirical-only', score: null };
    requireValue(byId.has(id), `${id}: missing applicable assessment`);
    const { score, evidence } = byId.get(id);
    eligibleWeight += weight;
    weightedPoints += score * weight;
    return { id, status: 'applicable', score, evidence };
  });

  const seenFindings = new Set();
  const reviewedFindings = findings.map(finding => {
    requireValue(isText(finding?.id) && !seenFindings.has(finding.id), 'Missing or duplicate finding ID');
    const { id, severity, state, closureCheck } = finding;
    requireValue(['critical', 'major', 'minor'].includes(severity), `${id}: invalid severity`);
    requireValue(['open', 'closed'].includes(state) && isText(closureCheck), `${id}: expected finding state and closure check`);
    seenFindings.add(id);
    const evidence = checkEvidence(finding.evidence, id);
    requireValue(state === 'closed' || finding.closureEvidence === undefined, `${id}: open findings cannot carry closure evidence`);
    const closureEvidence = state === 'closed' ? checkEvidence(finding.closureEvidence, `${id} closure`) : null;
    return { id, severity, state, closureCheck, evidence, closureEvidence };
  });
  const blockers = reviewedFindings.filter(({ severity, state }) => severity === 'critical' && state === 'open').map(({ id }) => id);
  const availablePoints = eligibleWeight * (rubric.anchors.length - 1);
  const scorePercent = 100 * weightedPoints / availablePoints;
  const highScore = 100 * weightedPoints >= rubric.highThreshold * availablePoints;
  const overallDisposition = blockers.length ? 'revision-required' : highScore ? 'high' : 'below-high';
  return {
    rubricVersion: rubric.version, draftRevision: revision, kind, criteria, eligibleWeight, weightedPoints,
    availablePoints, scorePercent, findings: reviewedFindings, blockers, overallDisposition,
    readiness: overallDisposition === 'high' ? 'ready' : 'withheld',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = evaluateReview(JSON.parse(readFileSync(0, 'utf8')));
    console.log(JSON.stringify(result, null, 2));
    if (result.readiness === 'withheld') process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
