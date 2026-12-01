import { auditDraft, rawDigest, sha256 } from './check-manuscript-inventory-and-quantitative-traceability.mjs';

const isText = value => typeof value === 'string' && value.trim().length > 0;
function requireRecord(condition, message) {
  if (!condition) throw new Error(message);
}
function index(rows, key, label) {
  const byId = new Map();
  for (const row of rows) {
    const id = row[key];
    requireRecord(isText(id) && !byId.has(id), `Invalid or duplicate ${label} ID`);
    byId.set(id, row);
  }
  return byId;
}

// The author supplies the semantic fields. A branch of a disjunction is not a standalone assertion.
function validateClaim(claim) {
  requireRecord(['actor', 'action', 'subgroup'].every(key => isText(claim[key])) &&
    ['either', 'both'].includes(claim.operator) && Array.isArray(claim.outcomes) && claim.outcomes.length === 2 &&
    claim.outcomes.every(isText) && new Set(claim.outcomes).size === 2, 'Invalid scoped two-branch claim');
}
export function splitClaim(claim) {
  validateClaim(claim);
  const { actor, action, subgroup, operator, outcomes } = claim;
  return { operator, atoms: outcomes.map(outcome => ({ actor, action, subgroup, outcome, standalone: operator === 'both' })) };
}
export function checkReconstruction(original, proposed) {
  validateClaim(original);
  const issues = [];
  if (!isText(proposed.subgroup) || proposed.subgroup !== original.subgroup) issues.push('changed-subgroup');
  if (proposed.operator !== original.operator) issues.push('changed-operator');
  if (proposed.actor !== original.actor || proposed.action !== original.action) issues.push('changed-predicate');
  if (!Array.isArray(proposed.outcomes) || proposed.outcomes.length !== original.outcomes.length ||
      new Set(proposed.outcomes).size !== original.outcomes.length ||
      !proposed.outcomes.every(outcome => original.outcomes.includes(outcome))) issues.push('changed-outcomes');
  return { status: issues.length ? 'hold' : 'declared-structure-matches', issues };
}

// Page records are supplied, not extracted from PDFs. Offsets are zero-based UTF-16 indices.
export function sweepPages({ pages, declarations, plots, currentGeneratorRevision }) {
  const declared = index(declarations, 'id', 'declaration');
  const provenance = index(plots, 'id', 'plot provenance');
  requireRecord(isText(currentGeneratorRevision), 'Missing current generator revision');
  const findings = [];
  const seen = new Set();
  for (const { page, text } of pages) {
    requireRecord(Number.isSafeInteger(page) && page > 0 && !seen.has(page) && typeof text === 'string', 'Invalid or duplicate page');
    seen.add(page);
    for (const match of text.matchAll(/(?<![\w.,+-])[+-]?\d+(?:\.\d+)?%(?!\w)/g)) {
      const id = `p${page}:${match.index}`;
      if (declared.get(id)?.value !== match[0]) findings.push({ id, page, offset: match.index, code: 'undeclared-percentage', value: match[0] });
    }
    for (const match of text.matchAll(/\[Plot:([A-Za-z0-9-]+)\]/g)) {
      const plotId = match[1];
      const recorded = provenance.get(plotId)?.generatorRevision;
      const code = !isText(recorded) ? 'missing-generator-revision' : recorded !== currentGeneratorRevision ? 'stale-generator' : null;
      if (code) findings.push({ id: `p${page}:${match.index}`, plotId, page, offset: match.index, code, recorded, currentGeneratorRevision });
    }
  }
  return { inputSha256: rawDigest([pages, declarations, plots, currentGeneratorRevision]), findings };
}

const token = /^[A-Za-z0-9-]+$/;
const scoreSentence = /^Model ([A-Za-z0-9-]+)(?: under ([A-Za-z0-9-]+))?( scored \d+(?:\.\d+)?%(?: \[[A-Za-z0-9-]+\])*\.)$/;
export function checkEvaluationSection(sentences, runs) {
  index(sentences, 'id', 'sentence');
  const byRun = index(runs, 'id', 'run');
  const findings = [];
  const proposals = [];
  for (const { id, runId, text } of sentences) {
    if (runId === undefined) continue;
    const run = byRun.get(runId);
    requireRecord(run && [run.model, run.protocol].every(value => isText(value) && token.test(value)), 'Invalid or missing run');
    const match = typeof text === 'string' && scoreSentence.exec(text);
    if (!match || match[0] !== text) {
      findings.push({ id, issues: ['unparsed-score-sentence'] });
      continue;
    }
    const [, model, protocol, suffix] = match;
    const issues = [];
    if (model !== run.model) issues.push('conflicting-model-label');
    if (protocol !== run.protocol) issues.push(protocol === undefined ? 'missing-protocol-anchor' : 'conflicting-protocol-anchor');
    if (issues.length) {
      findings.push({ id, issues });
      proposals.push({ id, original: text, proposed: `Model ${run.model} under ${run.protocol}${suffix}` });
    }
  }
  return { findings, proposals, changedSentenceIds: proposals.map(row => row.id) };
}

export function checkQuestionCoverage(questions, answers) {
  index(questions, 'id', 'question');
  index(answers, 'id', 'answer');
  const byQuestion = new Map();
  for (const answer of answers) {
    if (!isText(answer.text) || !isText(answer.locator)) continue;
    const linked = byQuestion.get(answer.questionId) ?? [];
    linked.push(answer);
    byQuestion.set(answer.questionId, linked);
  }
  return questions.map(({ id }) => {
    const linked = byQuestion.get(id) ?? [];
    const supporting = linked.filter(answer => answer.support?.judgment === 'supports' &&
      answer.support.questionId === id && answer.support.answerId === answer.id && isText(answer.support.locator));
    return { id, status: supporting.length ? 'supported' : linked.length ? 'addressed-without-support' : 'omitted',
      answerIds: linked.map(answer => answer.id), supportingAnswerIds: supporting.map(answer => answer.id) };
  });
}

export function coverageBinding(draft, raw, supplement) {
  requireRecord(typeof draft === 'string' && typeof supplement === 'string', 'Expected exact draft and supplement text');
  return { draftSha256: sha256(draft), resultsSha256: rawDigest(raw), supplementSha256: sha256(supplement) };
}

export function coverageReceipt({ draft, raw, supplement, receipt }) {
  const binding = coverageBinding(draft, raw, supplement);
  const staleInputs = receipt ? Object.keys(binding).filter(key => binding[key] !== receipt.binding?.[key]) : [];
  const verdicts = receipt?.verdicts ?? [];
  const current = auditDraft(draft, raw, []);
  const inventory = new Set(current.claims.map(row => row.id));
  const offered = index(verdicts, 'claimId', 'review');
  const orphanedVerdictIds = verdicts.filter(row => !inventory.has(row.claimId)).map(row => row.claimId);
  const audited = auditDraft(draft, raw, verdicts.filter(row => inventory.has(row.claimId)));
  const claims = audited.claims.map(row => ({ ...row,
    status: offered.has(row.id) && staleInputs.length ? 'stale' : row.status,
  }));
  const gaps = claims.filter(row => row.status !== 'recorded-support' || row.kind === 'ambiguous')
    .map(({ id, locator, kind, status }) => ({ id, locator, kind, status }));
  const gapJsonl = gaps.map(row => JSON.stringify(row)).join('\n');
  const report = ['# Draft coverage', '', ...claims.map(row =>
    `- ${row.id} (${row.locator}; ${row.kind}): ${row.status} — ${JSON.stringify(row.text)}`),
  ...(staleInputs.length ? ['', `Stale bindings: ${staleInputs.join(', ')}`] : []),
  ...(orphanedVerdictIds.length ? ['', `Verdict IDs absent from draft: ${orphanedVerdictIds.join(', ')}`] : [])].join('\n');
  return { binding, claims, staleInputs, orphanedVerdictIds, gaps, gapJsonl, report, independence: 'unverified',
    status: claims.length && !gaps.length && !staleInputs.length && !orphanedVerdictIds.length ? 'coverage-recorded' : 'not-ready' };
}

// One fictional additive count, same scope and year, with four observed quarters; never extrapolate one quarter.
export function recordWithdrawal({ claim, quarters, contrary }) {
  const aligned = row => row && row.year === claim.year && row.metric === claim.metric && row.scope === claim.scope &&
    isText(row.locator) && Number.isSafeInteger(row.count) && row.count >= 0;
  requireRecord(aligned(claim) && isText(claim.id) && isText(claim.text) && isText(claim.revision) && claim.period === 'annual', 'Invalid annual claim');
  requireRecord(Array.isArray(quarters) && quarters.length === 4 && quarters.every(row => aligned(row) &&
    [1, 2, 3, 4].includes(row.quarter)) && new Set(quarters.map(row => row.quarter)).size === 4, 'Need four distinct aligned quarters');
  requireRecord(aligned(contrary) && contrary.period === 'annual' && isText(contrary.revision), 'Invalid contrary annual record');
  const ordered = [...quarters].sort((a, b) => a.quarter - b.quarter);
  const annualCount = ordered.reduce((sum, row) => sum + row.count, 0);
  requireRecord(Number.isSafeInteger(annualCount), 'Annual count exceeds exact range');
  const status = annualCount === contrary.count && contrary.count !== claim.count ? 'withdrawn' : 'needs-review';
  return { claim: { ...claim }, conversion: { rule: 'sum-four-observed-quarters', quarters: ordered.map(row => ({ ...row })), annualCount },
    contrary: { ...contrary }, status };
}
