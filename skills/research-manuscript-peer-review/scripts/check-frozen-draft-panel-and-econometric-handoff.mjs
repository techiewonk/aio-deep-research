import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha = text => createHash('sha256').update(text).digest('hex');
const requireThat = (ok, message) => { if (!ok) throw new Error(message); };
const isText = text => typeof text === 'string' && text.trim().length > 0;
const comparison = 'Mandatory comparison: list outcomes for early and later schools separately.';
const comparisonResult = 'Early schools: 9 and 11. Later schools: 3 and 5. Descriptive only.';
const assignment = 'Treatment was assigned by school; North and East adopted before South and West.';
const uncertainty = 'Headline contrast: 6 points, with student-level standard errors.';
const treatment = 'Staggered-adoption analysis uses school and term fixed effects; no cohort-specific checks are reported.';
const pdfText = [
  '[[page 1]]', '## Methods', 'Target estimand: equal weight per student.', assignment, treatment,
  '[[page 2]]', '## Results', uncertainty,
  '[[page 3]]', '## Appendix', 'Required sensitivity table: not included.',
].join('\n') + '\n';
const earlierText = pdfText.replace('student-level standard errors', 'school-level standard errors');
const repairedText = pdfText.replace('[[page 3]]', `${comparison}\n${comparisonResult}\n[[page 3]]`);
const plan = 'Fictional venue completeness rule: include the early vs later school comparison in Results.\n';

// Only the grammar of the supplied fictional PDF-text export, not a general PDF parser.
function readExport(text) {
  const coverage = {};
  let page, section;
  const lines = text.trimEnd().split('\n').map((quote, i) => {
    const marker = /^\[\[page (\d+)\]\]$/u.exec(quote);
    if (marker) { page = Number(marker[1]); section = undefined; }
    if (quote.startsWith('## ')) {
      section = quote.slice(3);
      requireThat(page && !Object.hasOwn(coverage, section), 'Invalid fixture heading');
      coverage[section] = { state: 'extracted', page, headingLine: i + 1 };
    }
    return { page, section, line: i + 1, quote };
  });
  return { sha256: sha(text), lines, coverage };
}

export function makeFixture() {
  const draft = readExport(pdfText);
  const sourceTexts = {
    draft: pdfText,
    prior: earlierText,
    analysis: `${weightedMean.toString()}\n`,
    derivation: 'The derivation assumes equal unit weights in each arm.\n',
    supplement: null,
  };
  const result = { source: 'draft', sha256: draft.sha256, line: 8, quote: uncertainty };
  const method = { ...result, line: 4, quote: assignment };
  const appendix = { source: 'draft', sha256: draft.sha256, line: 11, quote: 'Required sensitivity table: not included.' };
  const supplement = { source: 'supplement', sha256: null, line: 2, quote: 'Sensitivity values are unchanged.' };
  const stale = { source: 'draft', sha256: sha(earlierText), line: 8, quote: earlierText.split('\n')[7] };
  const issue = (id, key, section, evidence, concern) => ({ id, key, section, evidence, concern });
  const reports = [
    { id: 'r-alpha', role: 'design-reader', methodsScore: 0, methodsView: 'inadequate', findings: [
      issue('f-01', 'assignment-inference', 'Methods', method, 'Student errors ignore school assignment; withhold the headline inference.'),
      issue('f-04', 'appendix', 'Appendix', appendix, 'Missing sensitivity table blocks appendix review.'),
    ] },
    { id: 'r-beta', role: 'reporting-reader', methodsScore: 2, methodsView: 'adequate-for-description', findings: [
      issue('f-02', 'assignment-inference', 'Results', result, 'Uncertainty is student-level; the headline contrast can still stand as descriptive.'),
      issue('f-05', 'claimed-clustering', 'Results', stale, 'A previous version quoted school-level errors.'),
      issue('f-06', 'supplement-sensitivity', 'Supplement', supplement, 'Supplement reportedly verifies sensitivity.'),
    ] },
    { id: 'r-gamma', role: 'followup-reader', methodsScore: null, methodsView: 'not-scored', findings: [
      issue('f-03', 'assignment-inference', 'Results', result, 'The uncertainty unit does not match assignment.'),
      issue('f-07', 'unclear-estimand', 'Methods', { source: 'draft', sha256: draft.sha256, line: 3,
        quote: 'Target estimand: equal weight per student.' }, 'Label the analysis estimand beside its estimate.'),
    ] },
  ];
  const reply = `Full comparison contribution\n${comparison}\n${comparisonResult}`;
  const audit = { draftSha256: sha(repairedText), findings: [{ id: 'audit-appendix', line: 13, quote: appendix.quote }] };
  const assignmentId = 'comparison-contribution';
  return {
    sourceTexts, reports: reports.map(report => ({ ...report, draftSha256: draft.sha256 })),
    registerTimeline: [ { report: 'r-alpha' }, { report: 'r-beta' }, { disclose: ['r-alpha'] }, { report: 'r-gamma' } ],
    packet: {
      assembler: 'packet-assembler',
      assignmentId,
      workers: ['comparison-writer'],
      stages: {
        original: { text: pdfText, summary: 'Comparison writer says finished.', reply: null,
          assessment: { state: 'failed', reason: 'Original full reply unavailable to assembler.' },
          events: [{ kind: 'first-look', reviewer: 'prior-reader', draftSha256: sha(earlierText), fullDraft: true,
            findings: [{ id: 'prior-finding', line: 8, quote: stale.quote }] }] },
        repaired: { text: repairedText, summary: 'Comparison writer says finished.',
          reply: { text: reply, sha256: sha(reply) }, assessment: { state: 'received' }, audit, events: [
            { kind: 'first-look', reviewer: 'final-reader', draftSha256: sha(repairedText), fullDraft: true,
              findings: [{ id: 'look-appendix', line: 13, quote: appendix.quote }] },
            { kind: 'disclosure', draftSha256: sha(repairedText) },
            { kind: 'reconcile', draftSha256: sha(repairedText), auditSha256: sha(JSON.stringify(audit)),
              decisions: [{ finding: 'look-appendix', auditFinding: 'audit-appendix', disposition: 'retain-open' }] },
          ] },
      },
    },
  };
}

export function adjudicate({ sourceTexts, reports, registerTimeline }) {
  const draft = readExport(sourceTexts.draft);
  const seen = new Set();
  const roles = new Set();
  let disclosed = false;
  const reviewReports = [];
  const register = [];
  const byKey = new Map();
  const ids = new Set();
  for (const event of registerTimeline) {
    if (event.disclose) {
      requireThat(event.disclose.length > 0 && event.disclose.every(id => seen.has(id)), 'Invalid disclosure history');
      disclosed = true;
      continue;
    }
    const report = reports.find(row => row.id === event.report);
    requireThat(report && !seen.has(report.id) && !roles.has(report.role) && report.draftSha256 === draft.sha256, 'Invalid report identity or pin');
    seen.add(report.id);
    roles.add(report.role);
    const independence = disclosed ? 'non-independent' : 'pre-disclosure (declared)';
    const { findings, ...header } = report;
    reviewReports.push({ ...header, independence, findingIds: findings.map(row => row.id) });
    for (const finding of findings) {
      requireThat(!ids.has(finding.id), 'Repeated finding ID');
      ids.add(finding.id);
      const { section, evidence, key } = finding;
      const source = sourceTexts[evidence.source];
      const mergeTarget = byKey.get(key);
      const status = source == null ? 'unverified' :
        evidence.sha256 !== sha(source) || source.split('\n')[evidence.line - 1] !== evidence.quote ? 'rejected' :
        mergeTarget ? 'merged' : 'confirmed';
      const severity = status === 'confirmed' ? (key === 'appendix' ? 'blocker' : 'major') : null;
      const row = { ...finding, report: report.id, status, severity, mergeInto: status === 'merged' ? mergeTarget.id : null };
      register.push(row);
      if (status === 'confirmed') byKey.set(key, { ...row, sections: new Set([section]) });
      if (status === 'merged') mergeTarget.sections.add(section);
    }
  }
  requireThat(reviewReports.length === reports.length, 'Incomplete report history');
  const coverage = { ...draft.coverage, Supplement: { state: 'unavailable', page: null, headingLine: null } };
  const severityView = [...byKey.values()].map(({ id, severity, sections }) => ({ id, severity, sections: [...sections] }))
    .sort((a, b) => Number(b.severity === 'blocker') - Number(a.severity === 'blocker'));
  const sectionView = Object.fromEntries(Object.keys(coverage).map(section => [section,
    severityView.filter(row => row.sections.includes(section)).map(row => row.id)]));
  const methods = reviewReports.filter(row => row.independence.startsWith('pre-disclosure'));
  return { draftSha256: draft.sha256, coverage, reports: reviewReports, register, severityView, sectionView,
    disposition: { status: 'provisional-internal', methods: new Set(methods.map(row => row.methodsView)).size > 1 ? 'uncertain' : 'not-adjudicated',
      dissentFindingIds: methods.flatMap(row => row.findingIds.filter(id => register.find(item => item.id === id).key === 'assignment-inference')),
      openConditions: ['Resolve assignment-aligned uncertainty.', 'Show the missing appendix sensitivity table.',
        'Obtain the supplement before verifying its quote.', 'Reconcile stated and implemented weights.'] } };
}

export function checkPacket(packet, stage) {
  const { text, reply, summary, assessment, audit, events } = packet.stages[stage];
  const draft = readExport(text);
  const title = draft.lines.find(line => line.section === 'Results' && line.quote === comparison);
  const passage = title && draft.lines.find(line => line.section === 'Results' && line.line === title.line + 1 && line.quote === comparisonResult);
  const replyAvailable = isText(reply?.text) && reply.sha256 === sha(reply.text) &&
    reply.text.split('\n').includes(comparisonResult) && assessment.state === 'received';
  const replies = { assignmentId: packet.assignmentId, summary, assessment,
    state: replyAvailable ? 'full-reply-available' : 'missing-original', original: replyAvailable ? reply : null };
  const blockers = [];
  if (!passage) blockers.push('mandatory-comparison-absent');
  if (!replyAvailable) blockers.push('original-reply-missing');
  const [look, disclose, reconciliation] = events;
  const disqualified = [packet.assembler, ...packet.workers, ...(stage === 'repaired' ?
    packet.stages.original.events.map(event => event.reviewer).filter(Boolean) : [])];
  const lookStatus = !look ? 'missing' : look.draftSha256 !== draft.sha256 ? 'stale' :
    look.kind === 'first-look' && look.fullDraft === true && isText(look.reviewer) && !disqualified.includes(look.reviewer) &&
    Array.isArray(look.findings) && look.findings.length > 0 && new Set(look.findings.map(row => row.id)).size === look.findings.length &&
    look.findings.every(row => isText(row.id) && isText(row.quote) && draft.lines[row.line - 1]?.quote === row.quote) ?
      'recorded-first-look' : 'invalid';
  if (lookStatus !== 'recorded-first-look') blockers.push(`${lookStatus}-first-look`);
  const mayReconcile = blockers.length === 0 && disclose?.kind === 'disclosure' && disclose.draftSha256 === draft.sha256;
  const auditSha256 = audit ? sha(JSON.stringify(audit)) : null;
  const reconciled = mayReconcile && events.length === 3 && reconciliation?.kind === 'reconcile' &&
    reconciliation.draftSha256 === draft.sha256 && audit?.draftSha256 === draft.sha256 && reconciliation.auditSha256 === auditSha256 &&
    Array.isArray(reconciliation.decisions) && reconciliation.decisions.length === look.findings.length && look.findings.every(finding =>
      reconciliation.decisions.filter(row => row.finding === finding.id && row.disposition === 'retain-open' &&
        audit.findings.some(auditRow => auditRow.id === row.auditFinding && auditRow.line === finding.line && auditRow.quote === finding.quote)).length === 1);
  if (!reconciled) blockers.push('reconciliation-pending');
  else blockers.push('open-material-finding');
  return { draftSha256: draft.sha256, coverage: { ...draft.coverage, mandatoryComparison: { ruleSha256: sha(plan), passage: passage ?? null } },
    replies, firstLook: { status: lookStatus, record: look ?? null },
    reconciliation: reconciled ? { state: 'recorded', decisions: reconciliation.decisions } : { state: 'blocked' },
    blockers, delivery: 'withheld' };
}

const weightedMean = rows => rows.reduce((n, { outcome, sampleWeight }) => n + outcome * sampleWeight, 0) / rows.reduce((n, { sampleWeight }) => n + sampleWeight, 0);

export function reviewEconometrics({ sourceTexts }) {
  const draft = readExport(sourceTexts.draft);
  const cite = (source, line) => ({ source, sha256: sha(sourceTexts[source]), line, quote: sourceTexts[source].split('\n')[line - 1],
    ...(source === 'draft' ? { page: draft.lines[line - 1].page, section: draft.lines[line - 1].section } : {}) });
  // Four schools with two identical synthetic student records each. A descriptive contrast only.
  const schools = [['North', 1, 9, 1], ['East', 1, 11, 3], ['South', 0, 3, 1], ['West', 0, 5, 3]];
  const students = schools.flatMap(row => [row, row]);
  const mean = (arm, weighted) => {
    const rows = students.filter(([, treatment]) => treatment === arm)
      .map(([, , outcome, sampleWeight]) => ({ outcome, sampleWeight: weighted ? sampleWeight : 1 }));
    return weightedMean(rows);
  };
  const weightedContrast = mean(1, true) - mean(0, true);
  return {
    weights: { evidence: [cite('draft', 3), cite('analysis', 1), cite('derivation', 1)], state: 'open',
      required: 'Implement equal student weights or restate the weighted target and revise the derivation to match, then rerun.' },
    inference: { evidence: [cite('draft', 4), cite('draft', 8)], severity: 'blocker', rank: 1,
      objection: 'Students within a school share one assignment; student-level errors treat more observations as independent than the design supplies.',
      required: 'Compare against inference based on the documented school assignment scheme with small-cluster uncertainty; otherwise report a descriptive contrast without causal clearance.' },
    staggered: { evidence: [cite('draft', 4), cite('draft', 5)], severity: 'major', rank: 2,
      objection: 'The pooled fixed-effects contrast can use already-treated schools as controls and mask cohort differences.',
      required: 'Show cohort-by-time effects with not-yet-treated comparisons where available, and flag cohorts or periods with no eligible comparison.' },
    reproduction: { advertisedContrast: Number(/Headline contrast: (\d+) points/u.exec(draft.lines[7].quote)[1]), weightedContrast,
      unitContrast: mean(1, false) - mean(0, false), scope: 'synthetic descriptive contrast only' },
    causalClearance: 'open',
  };
}

// Both direct entry points run the same demo; imports run neither.
const invokedUrl = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (invokedUrl === import.meta.url || invokedUrl === new URL('./check-frozen-draft-panel-and-econometric-handoff.mjs', import.meta.url).href) {
  const fixture = makeFixture();
  console.log(JSON.stringify({ limits: 'Fictional fixture; declared sequence only; no real review, scientific support, or delivery.',
    adjudication: adjudicate(fixture), econometrics: reviewEconometrics(fixture),
    packet: Object.fromEntries(['original', 'repaired'].map(stage => [stage, checkPacket(fixture.packet, stage)])) }, null, 2));
}
