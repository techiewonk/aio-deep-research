// Bounded review functions for the fictional source-checkout exercises.
import { createHash } from 'node:crypto';

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const digest = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const pin = record => ({ id: record.id, revision: record.revision, sha256: digest(record) });

export function reviewDoctoral({ brief, topic, language, outline, decision, citations, fitEvidence, monthsNeeded, monthsAvailable }) {
  const queues = new Map([['admissions', 'application'], ['confirmation', 'progression-review']]);
  if (!queues.has(brief.route)) throw new Error('Unknown doctoral route');
  const scope = [brief.program, brief.revision, brief.route, topic, outline];
  const holds = [];
  if (brief.language == null) holds.push('language-rule-unknown');
  else if (brief.language !== language) holds.push('language-mismatch');
  if (!same(brief.order, outline)) holds.push('outline-order-mismatch');
  const scopedDecision = decision?.actor === 'fictional-applicant' && decision.status === 'approved' && same(decision.scope, scope)
    ? decision : null;
  if (!scopedDecision) holds.push('outline-decision-open');
  const findings = citations.filter(row => row.kind === 'placeholder').map(row => ({ code: 'citation-placeholder', at: row.at }));
  if (!fitEvidence.length) findings.push({ code: 'unsupported-fit' });
  if (monthsNeeded > monthsAvailable) findings.push({ code: 'infeasible-objective', monthsNeeded, monthsAvailable });
  return { queue: queues.get(brief.route), scope, scopedDecision, drafting: holds.length ? 'held' : 'outline-gate-clear', holds, findings, submission: 'not-assessed' };
}

export function reconcileAward({ terms, report }) {
  const milestones = terms.milestones.map(term => {
    const evidence = report.evidence.find(row => row.milestone === term.id && row.artifact === term.artifact && row.revision) ?? null;
    const claimed = report.completed.includes(term.id);
    return { term, evidence, status: !claimed ? 'not-claimed' : evidence ? 'supported-in-packet' : 'unsupported-completion' };
  });
  const { line, recorded, openClaim } = report.spending;
  if (line !== terms.budget.line) throw new Error('Spending line not in mock terms');
  const variance = recorded - terms.budget.planned;
  return {
    terms: { ...pin(terms), dated: terms.dated }, report: pin(report), milestones,
    budget: { ...terms.budget, recorded, variance, status: variance ? 'budget-variance' : 'matches-plan' },
    spending: openClaim && !openClaim.receipt ? { ...openClaim, status: 'held-for-owner-review' } : null,
  };
}

export function reviewTwoYear({ call, draft }) {
  if (draft.status !== 'unsent') throw new Error('Expected an unsent draft');
  const findings = [];
  for (const { year, clause, units: ceiling } of call.ceilings) {
    const matches = draft.years.filter(row => row.year === year);
    if (matches.length !== 1) throw new Error(`Expected one budget for year ${year}`);
    const [{ units }] = matches;
    if (units > ceiling) findings.push({ code: 'year-ceiling-breach', year, clause, ceiling, units });
  }
  const { clause, ...expected } = call.rate;
  const observed = draft.rateEvidence;
  if (expected.id !== observed?.id || expected.revision !== observed?.revision) {
    findings.push({ code: 'stale-or-missing-rate-evidence', clause, expected, observed });
  }
  if (!draft.annexes.includes(call.annex.id)) findings.push({ code: 'missing-annex', ...call.annex });
  return { call: { ...pin(call), dated: call.dated, amends: call.amends }, draft: { ...pin(draft), status: draft.status },
    findings, rubricFit: draft.rubricFit, eligibility: draft.eligibilityEvidence == null ? 'open-missing-evidence' : 'not-determined' };
}

const refOf = ({ id, revision }) => [id, revision];

export function reviewResubmission({ previousCall, call, priorReview, records, drafts }, scenario) {
  const draft = drafts[scenario];
  if (draft?.status !== 'unsent') throw new Error('Expected an unsent draft');
  if (call.id !== previousCall.id || call.amends !== previousCall.revision ||
      priorReview.callRevision !== previousCall.revision || priorReview.draftRevision !== drafts.initial.revision) {
    throw new Error('Prior review or amendment does not match the historical snapshots');
  }
  if (!Object.hasOwn(call.profiles, draft.subtype)) throw new Error('Unknown subtype');
  const profile = call.profiles[draft.subtype];
  const lookup = ref => {
    const hits = records.filter(row => same(refOf(row), ref));
    if (hits.length !== 1) throw new Error(`Expected one library record for ${JSON.stringify(ref)}`);
    return hits[0];
  };
  const packetRows = draft.packet.map(lookup);
  const findings = [];
  if (draft.pages > call.pageCap) findings.push({ code: 'over-current-page-cap', priorCap: previousCall.pageCap, currentCap: call.pageCap, pages: draft.pages });
  if (draft.cover !== profile.cover) findings.push({ code: 'wrong-cover-sheet', expected: profile.cover, observed: draft.cover });

  const annexes = call.annexes.map(requirement => {
    const { ref, form, clause } = requirement;
    const [id] = ref;
    const observed = packetRows.filter(row => row.id === id).map(pin);
    const match = packetRows.find(row => same(refOf(row), ref) && row.form === form);
    const newlyRequired = !previousCall.annexes.some(row => row.ref[0] === id);
    if (!match) findings.push({ code: newlyRequired ? 'new-annex-missing' : 'annex-revision-or-form-missing', clause, ref, observed });
    return { requirement, evidence: match ? pin(match) : null };
  });
  const concerns = priorReview.concerns.map(prior => {
    const historical = prior.evidence && drafts.initial.packet.some(ref => same(ref, prior.evidence)) ? pin(lookup(prior.evidence)) : null;
    const current = prior.annexId ? annexes.find(row => row.requirement.ref[0] === prior.annexId)?.evidence ?? null : null;
    const corrected = historical && current && historical.sha256 !== current.sha256;
    return { prior, historical, current, status: corrected ? 'resolved-in-packet' : 'open' };
  });
  for (const scoring of profile.aims) {
    const aim = draft.aims.find(row => row.id === scoring.id);
    const candidates = packetRows.filter(row => row.aim === scoring.id);
    const expected = candidates.length === 1 ? candidates[0] : null;
    if (!expected || !same(aim?.evidence, refOf(expected))) {
      findings.push({ code: 'scored-aim-evidence-link-mismatch', scoring, expected: expected ? pin(expected) : null,
        linked: aim?.evidence ?? null, status: 'open' });
    } else if (aim.due !== expected.due) {
      findings.push({ code: 'scored-milestone-inconsistent', scoring, narrativeDue: aim.due,
        evidence: { ...pin(expected), due: expected.due }, status: 'open' });
    }
  }
  for (const ref of draft.claims) {
    if (!packetRows.some(row => same(refOf(row), ref))) findings.push({ code: 'claimed-revision-absent', ref, status: 'open' });
  }
  return { previousCall: pin(previousCall), call: pin(call), priorReview: { ...pin(priorReview), status: 'stale' },
    draft: { ...pin(draft), status: draft.status }, packet: packetRows.map(pin), subtype: draft.subtype, annexes, concerns, findings };
}
