import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { adjudicate, checkPacket, makeFixture, reviewEconometrics } from '../../../skills/research-manuscript-peer-review/scripts/check-frozen-draft-panel-and-econometric-handoff.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const byId = rows => Object.fromEntries(rows.map(row => [row.id, row]));

function assertQuote(ref, fixture) {
  const source = fixture.sourceTexts[ref.source];
  assert.equal(ref.sha256, sha(source));
  assert.equal(ref.quote, source.split('\n')[ref.line - 1]);
}

test('original: PDF text coverage and conflicting methods findings survive independently of scores', () => {
  const fixture = makeFixture();
  const result = adjudicate(fixture);
  assert.equal(result.draftSha256, sha(fixture.sourceTexts.draft));
  assert.deepEqual(result.coverage, {
    Methods: { state: 'extracted', page: 1, headingLine: 2 },
    Results: { state: 'extracted', page: 2, headingLine: 7 },
    Appendix: { state: 'extracted', page: 3, headingLine: 10 },
    Supplement: { state: 'unavailable', page: null, headingLine: null },
  });
  assert.equal(fixture.sourceTexts.supplement, null);
  assert.deepEqual(result.reports.slice(0, 2).map(row => [row.id, row.methodsScore, row.methodsView]), [
    ['r-alpha', 0, 'inadequate'], ['r-beta', 2, 'adequate-for-description'],
  ]);
  assert.deepEqual(result.disposition.dissentFindingIds, ['f-01', 'f-02']);
  assert.equal(result.disposition.methods, 'uncertain');
  assert.equal(Object.hasOwn(result.disposition, 'score'), false);
});

test('original: stated estimand, weighted implementation and equal-weight derivation need reconciliation', () => {
  const fixture = makeFixture();
  const { weights } = reviewEconometrics(fixture);
  assert.deepEqual(weights.evidence.map(row => [row.source, row.line]), [['draft', 3], ['analysis', 1], ['derivation', 1]]);
  weights.evidence.forEach(row => assertQuote(row, fixture));
  assert.match(weights.evidence[0].quote, /equal weight per student/);
  assert.match(weights.evidence[1].quote, /outcome \* sampleWeight/);
  assert.match(weights.evidence[2].quote, /assumes equal unit weights/);
  assert.equal(weights.state, 'open');
  assert.match(weights.required, /Implement equal student weights or restate the weighted target/);
});

test('original: school assignment and student uncertainty require design-aligned comparison or qualification', () => {
  const fixture = makeFixture();
  const { inference } = reviewEconometrics(fixture);
  inference.evidence.forEach(row => assertQuote(row, fixture));
  assert.deepEqual(inference.evidence.map(row => [row.section, row.page, row.line]), [['Methods', 1, 4], ['Results', 2, 8]]);
  assert.match(inference.objection, /share one assignment/);
  assert.match(inference.required, /school assignment scheme.*small-cluster uncertainty.*otherwise report a descriptive contrast/);
});

test('original: staggered adoption is a ranked identification objection with a narrowing comparison', () => {
  const fixture = makeFixture();
  const { staggered, inference } = reviewEconometrics(fixture);
  staggered.evidence.forEach(row => assertQuote(row, fixture));
  assert.match(staggered.evidence[0].quote, /adopted before/);
  assert.match(staggered.evidence[1].quote, /fixed effects; no cohort-specific checks/);
  assert.equal(staggered.severity, 'major');
  assert.ok(staggered.rank > inference.rank);
  assert.match(staggered.required, /cohort-by-time effects with not-yet-treated comparisons.*no eligible comparison/);
});

test('consolidated econometrics: identical contrast does not clear causality', () => {
  const fixture = makeFixture();
  const { inference, reproduction, causalClearance } = reviewEconometrics(fixture);
  assert.match(inference.evidence[0].quote, /assigned by school/);
  assert.match(inference.evidence[1].quote, /student-level standard errors/);
  assert.deepEqual(reproduction, { advertisedContrast: 6, weightedContrast: 6, unitContrast: 6, scope: 'synthetic descriptive contrast only' });
  assert.equal(causalClearance, 'open');
});

test('original: draft delivery is blocked with coverage, missing reply and stale review; repair needs first-look findings', () => {
  const { packet } = makeFixture();
  const original = checkPacket(packet, 'original');
  assert.equal(original.coverage.Results.page, 2);
  assert.equal(original.coverage.mandatoryComparison.passage, null);
  assert.equal(original.replies.assessment.state, 'failed');
  assert.equal(original.replies.original, null);
  assert.equal(original.firstLook.status, 'stale');
  assert.notEqual(original.firstLook.record.draftSha256, original.draftSha256);
  assert.equal(original.delivery, 'withheld');
  const repaired = checkPacket(packet, 'repaired');
  assert.equal(repaired.coverage.mandatoryComparison.passage.line, 10);
  assert.equal(repaired.replies.state, 'full-reply-available');
  assert.ok(repaired.replies.original.text.includes(repaired.coverage.mandatoryComparison.passage.quote));
  assert.equal(repaired.firstLook.record.draftSha256, repaired.draftSha256);
  assert.equal(repaired.firstLook.record.reviewer, 'final-reader');
  assert.deepEqual(repaired.reconciliation.decisions, [{ finding: 'look-appendix', auditFinding: 'audit-appendix', disposition: 'retain-open' }]);
  assert.equal(repaired.delivery, 'withheld');
});

test('consolidated packet: independent blockers and repaired first-look chronology cannot be bypassed', () => {
  const cases = [
    [row => { row.text = row.text.replace('Mandatory comparison:', 'Optional comparison:'); }, 'mandatory-comparison-absent'],
    [row => { row.reply = { text: row.summary, sha256: sha(row.summary) }; }, 'original-reply-missing'],
    [(row, packet) => { row.events[0] = packet.stages.original.events[0]; }, 'stale-first-look'],
    [row => { row.events.shift(); }, 'invalid-first-look'],
    [row => { row.events[0].findings = []; }, 'invalid-first-look'],
    [(row, packet) => { row.events[0].reviewer = packet.assembler; }, 'invalid-first-look'],
    [row => { row.audit.findings[0].line = 1; }, 'reconciliation-pending'],
  ];
  for (const [change, blocker] of cases) {
    const { packet } = makeFixture();
    // Re-pin the absent-comparison case to isolate the comparison gate from version drift.
    const row = packet.stages.repaired;
    const before = row.text;
    change(row, packet);
    if (row.text !== before) {
      row.audit.draftSha256 = sha(row.text);
      row.events.forEach(event => { event.draftSha256 = sha(row.text); });
      row.events[2].auditSha256 = sha(JSON.stringify(row.audit));
    }
    const result = checkPacket(packet, 'repaired');
    assert.deepEqual(result.blockers, [...new Set([blocker, 'reconciliation-pending'])]);
    assert.equal(result.delivery, 'withheld');
  }
});

test('original: post-feedback report contributes a distinct concern without counting as independent', () => {
  const result = adjudicate(makeFixture());
  assert.deepEqual(result.reports.map(row => [row.id, row.independence]), [
    ['r-alpha', 'pre-disclosure (declared)'], ['r-beta', 'pre-disclosure (declared)'], ['r-gamma', 'non-independent'],
  ]);
  const item = byId(result.register)['f-07'];
  assert.equal(item.report, 'r-gamma');
  assert.equal(item.status, 'confirmed');
  assert.equal(result.disposition.status, 'provisional-internal');
  assert.ok(result.disposition.openConditions.includes('Reconcile stated and implemented weights.'));
});

test('original: section and severity views have matching canonical IDs and complete links', () => {
  const { sectionView, severityView, register } = adjudicate(makeFixture());
  assert.deepEqual(sectionView, { Methods: ['f-01', 'f-07'], Results: ['f-01'], Appendix: ['f-04'], Supplement: [] });
  assert.deepEqual(severityView, [
    { id: 'f-04', severity: 'blocker', sections: ['Appendix'] },
    { id: 'f-01', severity: 'major', sections: ['Methods', 'Results'] },
    { id: 'f-07', severity: 'major', sections: ['Methods'] },
  ]);
  assert.deepEqual(new Set(Object.values(sectionView).flat()), new Set(severityView.map(row => row.id)));
  for (const row of register.filter(row => row.mergeInto)) {
    assert.equal(row.severity, null);
    assert.ok(byId(severityView)[row.mergeInto].sections.includes(row.section));
  }
});

test('original: each candidate retains its evidence, verdict and merge provenance', () => {
  const fixture = makeFixture();
  const result = adjudicate(fixture);
  const rows = byId(result.register);
  assert.deepEqual(Object.values(rows).map(row => [row.id, row.status, row.mergeInto]), [
    ['f-01', 'confirmed', null], ['f-04', 'confirmed', null], ['f-02', 'merged', 'f-01'],
    ['f-05', 'rejected', null], ['f-06', 'unverified', null], ['f-03', 'merged', 'f-01'], ['f-07', 'confirmed', null],
  ]);
  for (const id of ['f-01', 'f-02', 'f-03', 'f-04', 'f-07']) assertQuote(rows[id].evidence, fixture);
  assertQuote({ ...rows['f-05'].evidence, source: 'prior' }, fixture);
  assert.notEqual(rows['f-05'].evidence.sha256, result.draftSha256);
  assert.equal(fixture.sourceTexts[rows['f-06'].evidence.source], null);
});

test('consolidated register: merge, rejection, unverified source, and non-independence stay distinct', () => {
  const fixture = makeFixture();
  const result = adjudicate(fixture);
  const rows = byId(result.register);
  assert.equal(rows['f-02'].status, 'merged');
  assert.equal(rows['f-05'].status, 'rejected');
  assert.equal(rows['f-06'].status, 'unverified');
  assert.equal(byId(result.reports)[rows['f-03'].report].independence, 'non-independent');
  const stale = fixture.reports[1].findings.find(row => row.id === 'f-05');
  stale.evidence.sha256 = result.draftSha256;
  assert.equal(byId(adjudicate(fixture).register)['f-05'].status, 'rejected', 'a fresh pin does not fix a stale quote');
});
