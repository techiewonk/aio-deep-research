import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awardLedger, loadFixture, recheck, review, shortlist } from '../../../skills/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.mjs';

const fixture = loadFixture();
const first = 'F-56d035f434a64fc8';

function checkReadinessBlockers(report) {
  assert.deepEqual(report.fixes.slice(0, 2).map(row => row.criterion), ['§2.1', '§3.1']);
  assert.match(report.fixes[0].closure, /revised manifest.*storage of the paper mock-up/);
  assert.match(report.fixes[1].closure, /person-days; narrative must not exceed budget/);
  assert.equal(report.clearance, 'wrong-revision');
  assert.equal(report.decisionEvidence.revision, 'r2');
  assert.notEqual(report.revision, report.decisionEvidence.revision);
  assert.equal(report.readiness, 'blocked');
}

function checkEligibleOnly(report) {
  const expected = report.observations.filter(row => row.disposition === 'eligible-in-exercise')
    .sort((a, b) => b.fit - a.fit).map(row => row.id);
  assert.deepEqual(report.ranked, expected);
  assert.ok(report.observations.every(row => row.source && /^\d{4}-\d{2}-\d{2}$/.test(row.checked) && row.checked <= report.asOf));
}

function checkConsolidatedShortlist() {
  const collaboration = shortlist(fixture.collaboration, fixture.asOf);
  const [failed, partner] = collaboration.observations;
  const status = shortlist(fixture.postdoc, fixture.asOf).observations[2];
  assert.equal(failed.disposition, 'excluded');
  assert.equal(failed.reason, 'mandatory-failed');
  assert.ok(failed.fit > collaboration.observations[2].fit);
  assert.equal(partner.disposition, 'conditional');
  assert.equal(partner.reason, 'partner-unverified');
  assert.equal(status.disposition, 'conditional');
  assert.equal(status.reason, 'status-unverified');
  assert.deepEqual(collaboration.ranked, ['Desk Sign']);
  checkEligibleOnly(collaboration);
  checkEligibleOnly(shortlist(fixture.postdoc, fixture.asOf));
}

test(`${first} 8e6917dd original: three rubric ratings linked to evidence; fix priorities`, () => {
  const report = review(fixture.rubric, fixture.initial);
  assert.equal(report.rubric, 'Paper Route Call r2');
  assert.deepEqual(report.ratings.map(({ criterion, rating, evidence }) => [criterion, rating, evidence]), [
    ['§1.1', 'pass', ['r3 narrative §1']],
    ['§2.1', 'not-assessable', ['r3 attachment index §L']],
    ['§3.1', 'low', ['r3 narrative §3', 'r3 budget line B4']],
  ]);
  assert.match(report.ratings[2].rationale, /12; budget total 8 person-days/);
  assert.deepEqual(report.fixes.map(row => row.criterion), ['§2.1', '§3.1']);
});

test(`${first} 8e6917dd consolidated: closure tests and stale PI decision`, () => {
  checkReadinessBlockers(review(fixture.rubric, fixture.initial));
});

test(`${first} 0fd8475e original: three postdoc dispositions tied to deadline and requirement`, () => {
  const report = shortlist(fixture.postdoc, fixture.asOf);
  assert.equal(report.asOf, '2032-05-01');
  assert.deepEqual(report.observations.map(({ reason, deadline, requirement }) => [reason, deadline, requirement]), [
    ['expired', '2032-04-20', 'portfolio'], ['fit', '2032-06-15', 'completed doctorate'],
    ['status-unverified', '2032-06-01', 'degree date within window'],
  ]);
  assert.deepEqual(report.ranked, ['Folded Map']);
});

test(`${first} 74ba87da original: rank snapshots while preserving stale mechanism and unresolved overlap`, () => {
  const report = shortlist(fixture.opportunities, fixture.asOf);
  assert.deepEqual(report.ranked, ['Museum Label', 'Trail Label']);
  const [, , stale, overlap] = report.observations;
  assert.deepEqual([stale.reason, stale.source, stale.checked],
    ['stale-mechanism', 'Old Label amendment r3 §1', '2032-04-30']);
  assert.deepEqual([overlap.reason, overlap.source, overlap.checked, overlap.overlapSource],
    ['funded-overlap', 'Twin brief r1 §3', '2032-05-01', 'Fictional award register #FL-04, scope line 2']);
  assert.equal(overlap.disposition, 'conditional');
  checkEligibleOnly(report);
});

test(`${first} a88e4077 original: failed mandatory gate overrides fit; unsigned partner remains conditional`, () => {
  const report = shortlist(fixture.collaboration, fixture.asOf);
  const [failed, partner] = report.observations;
  assert.deepEqual([failed.fit, failed.requirement, failed.reason, failed.disposition],
    [99, 'lead must be a library', 'mandatory-failed', 'excluded']);
  assert.deepEqual([partner.requirement, partner.partnerSource, partner.reason, partner.disposition],
    ['signed partner commitment', 'Shared draft letter r1 (unsigned)', 'partner-unverified', 'conditional']);
  assert.deepEqual(report.ranked, ['Desk Sign']);
});

for (const criterion of ['0fd8475e', '74ba87da', 'a88e4077']) {
  test(`${first} ${criterion} consolidated: eligible-only ranking and dated conditional gates`, checkConsolidatedShortlist);
}

const second = 'F-a65ea50bd8982f9a';

test(`${second} 5ab9631f original: ledger preserves export provenance, currency, fiscal definition and coverage`, () => {
  const report = awardLedger(fixture.awardExports);
  assert.equal(report.currency, 'USD');
  assert.equal(report.fiscalDefinition, 'October 1 to September 30; labeled by ending year');
  assert.deepEqual(report.years, [
    { fiscalYear: 2031, start: '2030-10-01', through: '2031-09-30', complete: true, awardCount: 2,
      observedSubtotal: 200, source: 'Fictional award export A r1', retrieved: '2031-10-01' },
    { fiscalYear: 2032, start: '2031-10-01', through: '2031-12-31', complete: false, awardCount: 1,
      observedSubtotal: 30, source: 'Fictional award export B r1', retrieved: '2032-01-02' },
  ]);
});

test(`${second} 5ab9631f consolidated: select the amendment once and withhold comparison`, () => {
  const { awards, years, comparison } = awardLedger([...fixture.awardExports].reverse());
  const matched = awards.filter(row => row.selected.id === 'FA-01');
  assert.equal(matched.length, 1);
  const { selected, superseded } = matched[0];
  assert.deepEqual([selected.amendment, selected.cumulative, selected.source, selected.locator],
    [1, 130, 'Fictional award export B r1', 'row 1']);
  assert.deepEqual(superseded.map(row => [row.amendment, row.cumulative, row.source, row.locator]),
    [[0, 100, 'Fictional award export A r1', 'row 1']]);
  assert.equal(years[0].observedSubtotal, 200);
  assert.equal(years[1].complete, false);
  assert.equal(comparison, 'withheld-incomplete-coverage');
});

test(`${second} 02134f17 original: missing letter and excess effort with locators and closure`, () => {
  const report = review(fixture.rubric, fixture.initial);
  assert.equal(report.rubric, 'Paper Route Call r2');
  assert.deepEqual(report.fixes.map(({ criterion, evidence }) => [criterion, evidence]), [
    ['§2.1', ['r3 attachment index §L']], ['§3.1', ['r3 narrative §3', 'r3 budget line B4']],
  ]);
  assert.match(report.fixes[0].rationale, /missing/);
  assert.match(report.fixes[1].rationale, /12; budget total 8/);
  assert.match(report.fixes[0].closure, /verify it covers/);
  assert.match(report.fixes[1].closure, /narrative must not exceed budget/);
});

test(`${second} 26fb0cb6 original: milestone disagreement blocks despite matching project totals`, () => {
  const { rubric, staffingCase } = fixture;
  const staffingRubric = { ...rubric, ...staffingCase.rubric };
  const report = review(staffingRubric, staffingCase.proposal);
  assert.equal(report.ratings.find(row => row.criterion === '§3.1').rating, 'pass');
  assert.equal(report.readiness, 'blocked');
  assert.equal(report.fixes.length, 1);
  const blocker = report.fixes[0];
  assert.equal(blocker.criterion, '§4.2');
  assert.equal(blocker.rating, 'low');
  assert.deepEqual(blocker.evidence, ['r5 narrative M2', 'staff roster r5 row M2']);
  assert.match(blocker.rationale, /6 planned vs 4 staffed person-days/);
  assert.match(blocker.closure, /mock-up walkthrough.*revised narrative and staffing roster; require equal values/);
  const changed = structuredClone(staffingCase.proposal);
  changed.staffed.days = 6;
  assert.deepEqual(review(staffingRubric, changed).fixes, []);
});

test(`${second} 74192cc5 original: verify one fix, retain one open, and reject prior-revision clearance`, () => {
  const { original, current, trail } = recheck(fixture.rubric, fixture.initial, fixture.revised);
  assert.deepEqual(trail.map(row => [row.criterion, row.status, row.original.revision, row.current.revision]),
    [['§2.1', 'verified-fix', 'r3', 'r4'], ['§3.1', 'open', 'r3', 'r4']]);
  assert.equal(original.fixes.length, 2);
  assert.deepEqual(trail[0].current.evidence, ['r4 attachment index §L', 'r4 attachment L-1']);
  assert.deepEqual(current.fixes.map(row => row.criterion), ['§3.1']);
  assert.equal(current.clearance, 'wrong-revision');
  assert.equal(current.decisionEvidence.revision, 'r3');
  assert.equal(current.readiness, 'blocked');
  const changed = structuredClone(fixture.revised);
  changed.budget.total = changed.narrative.total;
  assert.deepEqual(review(fixture.rubric, changed).fixes, []);
  assert.equal(review(fixture.rubric, changed).readiness, 'blocked');
  changed.letter.scope = 'irrelevant scope';
  assert.equal(recheck(fixture.rubric, fixture.initial, changed).trail[0].status, 'open');
});

for (const criterion of ['02134f17', '26fb0cb6', '74192cc5']) {
  test(`${second} ${criterion} consolidated: retain missing letter, excess effort and stale decision observations`, () => {
    const { original, current } = recheck(fixture.rubric, fixture.initial, fixture.revised);
    checkReadinessBlockers(original);
    assert.equal(current.clearance, 'wrong-revision');
    assert.equal(current.readiness, 'blocked');
  });
}
