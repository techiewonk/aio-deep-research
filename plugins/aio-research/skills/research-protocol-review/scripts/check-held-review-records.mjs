import { inspectProposal, sha256 } from './protocol-review-helpers.mjs';

const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const digest = record => sha256(JSON.stringify(record));
const text = value => typeof value === 'string' && value.trim().length > 0;
function index(rows, key = 'id') {
  const map = new Map();
  for (const row of rows) {
    requireThat(text(row[key]) && !map.has(row[key]), `Missing or duplicate ${key}.`);
    map.set(row[key], row);
  }
  return map;
}
function utc(value) {
  requireThat(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value), 'Expected an unambiguous UTC instant.');
  const instant = new Date(value);
  requireThat(Number.isFinite(+instant) && instant.toISOString() === value.replace(/Z$/, '.000Z'), 'Invalid UTC instant.');
  return instant;
}

// A closed toy vocabulary: encoded quiz scores, available mean and available median.
export function rehearsePlan({ plan, instrument, worksheets, accessAt, analysis }) {
  const blockers = [];
  const { outcome, contrasts, family, rule } = plan;
  const encoding = instrument.fields[outcome];
  const instrumentReady = instrument.revision === plan.instrumentRevision && instrument.fieldId === outcome &&
    text(encoding?.missing) && Object.keys(encoding?.scores ?? {}).length > 0 &&
    !Object.hasOwn(encoding.scores, encoding.missing) && Object.values(encoding.scores).every(Number.isFinite);
  if (!instrumentReady) blockers.push('outcome-encoding');
  const contrastIds = index(contrasts);
  if (!text(family?.id) || !text(family?.adjustment) || !Array.isArray(family?.members) || !contrastIds.size ||
      family.members.length !== contrastIds.size || new Set(family.members).size !== contrastIds.size ||
      !family.members.every(id => contrastIds.has(id))) blockers.push('multiplicity-family');
  const estimators = {
    mean: values => values.reduce((a, b) => a + b, 0) / values.length,
    median: values => {
      const sorted = [...values].sort((a, b) => a - b);
      return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
    },
  };
  if (!Number.isFinite(rule?.above) || rule.above <= 0 || rule.above >= 1 || rule.primary === rule.fallback ||
      ![rule.primary, rule.fallback].every(id => Object.hasOwn(estimators, id))) blockers.push('missingness-rule');
  const receipt = { planSha256: digest(plan), instrumentSha256: digest(instrument), workbookSha256: digest(worksheets),
    independentReview: 'pending', blockers, branches: [], analysisDisposition: null };
  if (blockers.length) return receipt;
  const seen = index(worksheets);
  for (const { id, instrumentRevision, fieldId, codes } of seen.values()) {
    if (instrumentRevision !== instrument.revision || fieldId !== outcome || !Array.isArray(codes) || !codes.length ||
        codes.some(code => typeof code !== 'string' || (code !== encoding.missing && !Object.hasOwn(encoding.scores, code)))) {
      blockers.push(`worksheet-encoding:${id}`);
      continue;
    }
    const scores = codes.filter(code => code !== encoding.missing).map(code => encoding.scores[code]);
    if (!scores.length) { blockers.push(`no-observed-scores:${id}`); continue; }
    const missing = codes.length - scores.length;
    const fallback = missing / codes.length > rule.above;
    const estimator = fallback ? rule.fallback : rule.primary;
    receipt.branches.push({ id, missing, total: codes.length, branch: fallback ? 'fallback' : 'primary',
      estimator, value: estimators[estimator](scores) });
  }
  if (new Set(receipt.branches.map(row => row.branch)).size !== 2) blockers.push('branch-not-rehearsed');
  if (analysis && !blockers.length) {
    const selected = receipt.branches.find(row => row.id === analysis.worksheet);
    requireThat(selected && analysis.planSha256 === receipt.planSha256 && Object.hasOwn(estimators, analysis.estimator),
      'Analysis must reference a known worksheet, estimator and exact plan.');
    const access = utc(accessAt), recorded = utc(analysis.recordedAt);
    requireThat(utc(plan.frozenAt) < access && utc(plan.frozenAt) <= recorded, 'Declared chronology does not establish a pre-access plan.');
    receipt.analysisDisposition = { expected: selected.estimator, recorded: analysis.estimator,
      state: selected.estimator === analysis.estimator ? (selected.branch === 'fallback' ? 'prespecified-fallback' : 'as-planned') :
        recorded >= access ? 'post-outcome-deviation' : 'amendment-review-required' };
  }
  return receipt;
}

export function reviewScope({ feature, histories, sections, edit }) {
  requireThat(text(feature), 'Missing feature.');
  const evidence = [...index(histories).values()].filter(row => row.feature === feature);
  requireThat(evidence.every(row => text(row.revision) && text(row.locator) && text(row.excerpt) &&
    ['in', 'out'].includes(row.position)) && new Set(evidence.map(row => row.position)).size === 2, 'Expected conflicting held histories.');
  const before = index(sections);
  requireThat([...before.values()].every(row => typeof row.body === 'string'), 'Invalid section body.');
  const baseSha256 = digest(sections);
  const result = { feature, evidence: evidence.map(row => ({ ...row, recordSha256: digest(row) })), verdict: 'pending',
    authority: 'unverified', baseSha256, changedSections: [], candidate: null };
  if (!edit) return result;
  const selected = before.get(edit.section);
  requireThat(selected && edit.baseSha256 === baseSha256 && text(edit.decisionId) &&
    text(edit.replacement) && edit.replacement !== selected.body && edit.disposition === 'recorded-allow',
  'Edit record must reference the exact base, section and proposed replacement.');
  const candidate = index(edit.candidate);
  requireThat(candidate.size === before.size && [...candidate.keys()].every((id, i) => id === sections[i].id),
    'Candidate section inventory changed.');
  const expected = sections.map(row => row.id === selected.id ? { ...row, body: edit.replacement } : row);
  requireThat(digest(edit.candidate) === digest(expected), 'Candidate edits text outside the selected replacement.');
  return { ...result, decisionId: edit.decisionId, changedSections: [selected.id], candidate: structuredClone(edit.candidate),
    candidateSha256: digest(edit.candidate) };
}

export function answerExpenseQuestions({ policy, requested, questions }) {
  requireThat(policy.id === requested.id && text(policy.revision) && policy.revision === requested.revision &&
    text(policy.text) && sha256(policy.text) === requested.sha256, 'Expected the exact held policy text and revision.');
  return questions.map(({ id, proposal }) => {
    // Literal extraction of the declared cap only, not a general policy interpreter.
    const found = id === 'visit-expense-cap' && proposal?.field === 'Visit expense cap' &&
      proposal.unit === 'credits' && proposal.condition === undefined && proposal.value >= 0 &&
      inspectProposal(JSON.stringify(proposal), policy);
    return found?.state === 'verified-literal' ? { id, state: 'cited', value: found.value, unit: found.unit,
      citation: { ...found.locator, revision: policy.revision, offsetUnit: 'Unicode code points', excerpt: found.excerpt } } :
      { id, state: 'unknown', citation: null };
  });
}

export function evidenceDecision({ rounds, proposals }) {
  requireThat(rounds.length >= 2, 'Expected a dialogue history.');
  let previous;
  const history = [...index(rounds).values()].map(row => {
    const { estimateRange: range, explanations, condition, claim, replyTo } = row;
    requireThat(range.length === 2 && range.every(Number.isFinite) && range[0] < range[1] &&
      explanations.length === 2 && new Set(explanations).size === 2 && explanations.every(text) && text(condition) && text(claim),
    'Every round needs a bounded conditional claim and both explanations.');
    if (previous) requireThat(replyTo === previous.id && range[0] >= previous.estimateRange[0] && range[1] <= previous.estimateRange[1] &&
      range[1] - range[0] < previous.estimateRange[1] - previous.estimateRange[0] &&
      explanations.every(id => previous.explanations.includes(id)), 'Later round must narrow the claim and carry the rival forward.');
    previous = row;
    return { ...structuredClone(row), recordSha256: digest(row) };
  });
  const [left, right] = previous.explanations;
  const ranked = [...index(proposals).values()].map(({ id, cost, outcomes }) => {
    requireThat(Number.isFinite(cost) && cost > 0 && outcomes.length === 3, 'Expected three prospective outcomes and a positive cost.');
    const expected = new Set([left, right]);
    const rows = [...index(outcomes).values()].map(row => {
      const { wording, compatible } = row;
      requireThat(text(wording) && (compatible.length === 1 || compatible.length === 2) &&
        new Set(compatible).size === compatible.length && compatible.every(item => expected.has(item)), 'Invalid prospective outcome.');
      return { ...structuredClone(row), state: compatible.length === 2 ? 'ambiguous' : 'distinguishing' };
    });
    requireThat(rows.some(row => row.state === 'ambiguous'), 'Preserve the ambiguous branch.');
    const distinguishes = [left, right].filter(explanation => rows.some(row => row.compatible.length === 1 && row.compatible[0] === explanation));
    return { id, cost, distinguishes, outcomes: rows };
  }).sort((a, b) => b.distinguishes.length - a.distinguishes.length || a.cost - b.cost);
  requireThat(ranked.length > 0, 'No next-test candidates.');
  return { history, conditionalClaim: { wording: previous.claim, condition: previous.condition, explanations: [left, right] }, ranked };
}

export function reviewSnapshot({ requested, records }) {
  requireThat(text(requested.id) && text(requested.revision) && text(requested.authorRevision), 'Missing requested citation key.');
  const sameId = records.filter(row => row.id === requested.id);
  const matches = sameId.filter(row => row.revision === requested.revision);
  const request = { id: requested.id, revision: requested.revision, authorRevision: requested.authorRevision };
  if (matches.length !== 1) return { requested: request, selected: null, findings: [matches.length ? 'ambiguous-revision' : 'revision-not-held'] };
  const row = matches[0], findings = [];
  if (row.authorRevision !== requested.authorRevision) findings.push('author-revision-mismatch');
  if (!text(row.credit)) findings.push('missing-credit');
  const authors = sameId.map(record => JSON.stringify(record.authors));
  if (new Set(authors).size > 1 || row.authors.length !== 1) findings.push('ambiguous-authorship');
  const stepIds = new Set(row.stepIds);
  requireThat(stepIds.size === row.stepIds.length && row.stepIds.every(text), 'Invalid step label inventory.');
  const orphanReferences = row.references.filter(ref => !stepIds.has(ref.from) || !stepIds.has(ref.to));
  if (orphanReferences.length) findings.push('orphan-step-reference');
  return { requested: request, selected: { id: row.id, revision: row.revision, authorRevision: row.authorRevision,
    recordSha256: digest(row) }, findings, orphanReferences: structuredClone(orphanReferences) };
}

export function reviewVisitWindows({ revision, reference, timeZone, convention, windows, followUps }) {
  requireThat(text(revision) && text(timeZone) && convention === 'local-calendar-days-baseline-day-zero', 'Missing revision, timezone or day-count convention.');
  const format = new Intl.DateTimeFormat('en-US-u-ca-iso8601-nu-latn', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const localDate = instant => {
    const parts = Object.fromEntries(format.formatToParts(utc(instant)).map(({ type, value }) => [type, value]));
    return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
  };
  const baselineDate = localDate(reference);
  const asDay = date => +utc(`${date}T00:00:00Z`) / 86400000;
  const shift = offset => new Date((asDay(baselineDate) + offset) * 86400000).toISOString().slice(0, 10);
  const windowIndex = index(windows), visits = index(followUps);
  requireThat([...visits.keys()].every(id => windowIndex.has(id)), 'Follow-up has no declared window.');
  const checks = [...windowIndex.values()].map(({ id, earliest, latest }) => {
    requireThat([earliest, latest].every(value => Number.isSafeInteger(value) && value >= 0 && value <= 3660) && earliest <= latest,
      'Invalid window offsets.');
    const start = shift(earliest), end = shift(latest);
    const observed = visits.has(id) ? localDate(visits.get(id).at) : null;
    return { id, start, end, observed, state: observed === null ? 'not-held' : observed < start ? 'early' : observed > end ? 'late' : 'in-window' };
  });
  return { revision, baselineDate, timeZone, convention, checks };
}

// Report inventory only. The findings concern what a held review can say, not safety or rates.
export function reviewReports({ strata, reports }) {
  const groups = index(strata);
  requireThat(groups.size >= 2 && strata.every(row => [row.dictionary, row.eligibility, row.denominatorBasis].every(text)), 'Missing comparison metadata.');
  const byStratum = new Map(strata.map(({ id }) => [id, { id, raw: 0, cases: 0 }]));
  const seenCases = new Map();
  for (const { caseId, stratum } of index(reports).values()) {
    requireThat(text(caseId) && groups.has(stratum), 'Unlinked report metadata.');
    const counts = byStratum.get(stratum);
    counts.raw++;
    requireThat(!seenCases.has(caseId) || seenCases.get(caseId) === stratum, 'Duplicate case has conflicting strata.');
    if (!seenCases.has(caseId)) counts.cases++;
    seenCases.set(caseId, stratum);
  }
  const mismatches = ['dictionary', 'eligibility', 'denominatorBasis'].filter(key => new Set(strata.map(row => row[key])).size > 1);
  const counts = [...byStratum.values()];
  const leads = key => counts.filter(row => row[key] > 0 && counts.every(other => other === row || row[key] > other[key])).map(row => row.id);
  return { counts, recordsSha256: digest({ strata, reports }), unmatchedComparisonFields: mismatches,
    rawCountLeads: leads('raw'), deduplicatedCountLeads: leads('cases'), wording: {
      'descriptive-counts': 'allowed', pooling: mismatches.length ? 'blocked' : 'not-assessed',
      incidence: 'blocked', risk: 'blocked', causation: 'blocked',
    } };
}
