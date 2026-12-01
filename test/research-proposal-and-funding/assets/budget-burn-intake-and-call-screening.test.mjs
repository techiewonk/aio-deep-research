import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const asset = readFileSync(new URL('../../../skills/research-proposal-and-funding/assets/budget-burn-intake-and-call-screening.md', import.meta.url), 'utf8');
const blocks = new Map();
for (const [, name, body] of asset.matchAll(/^```json (\w+)\r?\n([\s\S]*?)^```\r?$/gm)) {
  assert.ok(!blocks.has(name), `Duplicate fixture: ${name}`);
  blocks.set(name, body);
}
const fixture = name => JSON.parse(blocks.get(name));
const sum = numbers => numbers.reduce((total, n) => total + n, 0);

// The calculations below are for the supplied fictional fixture, not a general finance API.
function reconcile({ opening, reportedJuneClose, lines, receipts }) {
  assert.equal(new Set(lines.map(line => line.id)).size, lines.length);
  assert.equal(new Set(receipts.map(row => row.id)).size, receipts.length);
  assert.ok(receipts.every(row => lines.some(line => line.id === row.line)));
  const detail = lines.map(line => {
    const paid = sum(receipts.filter(row => row.line === line.id).map(row => row.amount));
    return { id: line.id, paid, matched: paid === line.booked };
  });
  const classes = Object.fromEntries(['direct', 'indirect'].map(kind => {
    const rows = lines.filter(line => line.class === kind);
    const planned = sum(rows.map(row => row.planned));
    const booked = sum(rows.map(row => row.booked));
    return [kind, { planned, booked, variance: booked - planned }];
  }));
  const burn = sum(Object.values(classes).map(row => row.booked));
  const closing = opening - burn;
  return { detail, classes, burn, closing, balanceMatches: closing === reportedJuneClose,
    missingBasis: lines.filter(row => row.class === 'indirect' && !row.allocationBasis).map(row => row.id) };
}

function forecast(opening, model, storage) {
  const [year, month] = model.start.split('-').map(Number);
  const monthlyNet = model.monthlyInflows - model.nonStorageMonthly - storage;
  let balance = opening;
  for (let i = 0; i < model.horizonMonths; i++) {
    const end = new Date(Date.UTC(year, month + i, 0)).toISOString().slice(0, 10);
    const previous = balance;
    balance += monthlyNet;
    if (balance < 0) return { month: end.slice(0, 7), date: end, previous, balance };
  }
  return null;
}

function seedReview(packet, version) {
  const disallowed = packet.lines.filter(row => !packet.allowed.includes(row.kind)).map(row => row.id);
  const years = [1, 2].map(year => {
    const items = packet.lines.filter(row => row.year === year && !disallowed.includes(row.id))
      .map(row => ({ kind: row.kind, amount: row.kind === 'personnel' ? row.annualRate * row.effortPct / 100 : row[version] }));
    const direct = sum(items.map(row => row.amount));
    const base = sum(items.filter(row => packet.indirectBase.includes(row.kind)).map(row => row.amount));
    const indirect = base * packet.indirectPercent / 100;
    return { year, direct, base, indirect, total: direct + indirect };
  });
  const grand = sum(years.map(row => row.total));
  const mismatches = version === 'after' ? years.filter(row => row.total !== packet.submittedRevisedTotals[row.year])
    .map(row => ({ year: row.year, submitted: packet.submittedRevisedTotals[row.year], computed: row.total })) : [];
  return { years, grand, disallowed, excess: Math.max(0, grand - packet.cap), mismatches };
}

function reviewIntake(packet, intake) {
  const profile = intake.fit.profile;
  return {
    output: { admissions: 'concept-and-fit-intake', registration: 'registration-plan', confirmation: 'panel-review-packet' }[intake.stage],
    open: [
      ...(intake.stage === 'admissions' && !intake.languageRule ? ['unknown-language-rule'] : []),
      ...(intake.stage === 'confirmation' && !intake.outlineApproval ? ['unapproved-outline'] : []),
    ],
    fitSupported: Boolean(profile?.topic === intake.fit.topic && profile.role && profile.source && profile.asOf <= packet.reviewBy),
    objectives: intake.objectives.map(row => ({ id: row.id,
      gaps: ['data', 'method', 'analysis'].filter(key => !row[key]).concat(!row.milestone || row.milestone > packet.reviewBy ? ['achievable-milestone'] : []) })),
  };
}

function verifyCandidates(packet) {
  return packet.candidates.filter(candidate => packet.referenceRecords.filter(record =>
    ['id', 'revision', 'locator', 'excerpt'].every(key => candidate[key] && candidate[key] === record[key])).length === 1);
}

function outlineGate(packet, verified) {
  if (verified.length !== packet.candidates.length || new Set(verified.map(ref => ref.id)).size !== verified.length) return 'hold-references';
  return packet.intakes.find(row => row.stage === 'confirmation').outlineApproval ? 'may-draft' : 'hold-approval';
}

function preflight(draft, verified) {
  return draft.sections.flatMap(section => [
    ...(/\[(?:TODO|TBD)\b[^\]]*\]/i.test(section.text) ? [{ section: section.id, code: 'placeholder' }] : []),
    ...section.claims.filter(claim => !verified.some(ref => ref.id === claim.ref && ref.revision === claim.revision && ref.locator === claim.locator))
      .map(claim => ({ section: section.id, claim: claim.id, code: 'unverified-source-pin', observed: claim.revision,
        verified: verified.find(ref => ref.id === claim.ref)?.revision })),
  ]);
}

function observeQuarterConsolidation() {
  const q = fixture('quarterly');
  const result = reconcile(q);
  assert.deepEqual(result.detail, [
    { id: 'screen', paid: 1000, matched: true }, { id: 'enroll', paid: 1600, matched: true },
    { id: 'site', paid: 1200, matched: true }, { id: 'overhead', paid: 500, matched: true },
  ]);
  assert.equal(result.burn, 4300);
  assert.equal(sum(result.detail.map(row => row.paid)), result.burn);
  assert.deepEqual(q.lines.slice(0, 2).map(row => [row.id, row.count, row.rate, row.count * row.rate]),
    [['screen', 100, 10, 1000], ['enroll', 40, 40, 1600]]);
  assert.deepEqual([q.forecast.baselineStorage, q.forecast.increasedStorage]
    .map(storage => forecast(result.closing, q.forecast, storage).month), ['2031-11', '2031-10']);
  assert.deepEqual(result.missingBasis, ['overhead']);
}

function observeSeedConsolidation() {
  const packet = fixture('seed');
  const before = seedReview(packet, 'before');
  const after = seedReview(packet, 'after');
  assert.deepEqual(before.years.map(row => row.total), [13900, 12160]);
  assert.equal(before.grand, 26060);
  assert.deepEqual(after.years, [
    { year: 1, direct: 12700, base: 12000, indirect: 1200, total: 13900 },
    { year: 2, direct: 10400, base: 9600, indirect: 960, total: 11360 },
  ]);
  assert.equal(after.grand, 25260);
  assert.equal(before.grand - after.grand, 800);
  assert.deepEqual(after.disallowed, ['a2']);
  assert.equal(after.excess, 2260);
  assert.deepEqual(after.mismatches, [{ year: 2, submitted: 11500, computed: 11360 }]);
}

function observeDoctoralConsolidation() {
  const packet = fixture('doctoral');
  const [admissions, confirmation] = packet.intakes.map(row => reviewIntake(packet, row));
  assert.equal(admissions.output, 'concept-and-fit-intake');
  assert.equal(confirmation.output, 'panel-review-packet');
  assert.deepEqual(admissions.open, ['unknown-language-rule']);
  assert.deepEqual(confirmation.open, ['unapproved-outline']);
  assert.equal(admissions.fitSupported, false);
  assert.deepEqual(admissions.objectives, [{ id: 'o-a', gaps: ['data', 'achievable-milestone'] }]);
  assert.equal(confirmation.fitSupported, true);
  assert.deepEqual(confirmation.objectives, [{ id: 'o-c', gaps: [] }]);
}

test('F1 quarterly original: plan vs actual and conditional milestone runway', () => {
  const q = fixture('quarterly');
  const result = reconcile(q);
  assert.equal(q.quarter, '2031-Q2');
  assert.deepEqual(result.classes, {
    direct: { planned: 3700, booked: 3800, variance: 100 }, indirect: { planned: 400, booked: 500, variance: 100 },
  });
  assert.equal(result.balanceMatches, true);
  assert.deepEqual(result.missingBasis, ['overhead']);
  const baseline = forecast(result.closing, q.forecast, q.forecast.baselineStorage);
  const increased = forecast(result.closing, q.forecast, q.forecast.increasedStorage);
  assert.equal(baseline.date, '2031-11-30');
  assert.equal(increased.date, '2031-10-31');
  assert.equal(q.milestone.id, 'map-review');
  assert.ok(q.milestone.due < baseline.date && q.milestone.due >= increased.date);
});

test('F1 quarterly consolidated: burn receipts, stage costs, shortfalls and allocation', observeQuarterConsolidation);

test('F1 seed original: annual effort, restricted base, disallowed line and linked rationale', () => {
  const packet = fixture('seed');
  const report = seedReview(packet, 'after');
  assert.equal(packet.call, 'map-seed@v2');
  assert.deepEqual(packet.lines.filter(row => row.kind === 'personnel').map(row => [row.annualRate, row.effortPct]),
    [[48000, 25], [48000, 20]]);
  assert.deepEqual(report.years.map(row => [row.base, row.total]), [[12000, 13900], [9600, 11360]]);
  assert.equal(report.grand, 25260);
  assert.deepEqual(report.disallowed, ['a2']);
  for (const row of packet.lines) {
    assert.equal(row.justification, `#j-${row.kind}`);
    assert.ok(asset.includes(`<a id="${row.justification.slice(1)}"></a>`));
  }
});

test('F1 seed consolidated: travel revision, disallowance, cap and subtotal', observeSeedConsolidation);

test('F1 intake original: admissions vs confirmation, fit and objective gaps', () => {
  const packet = fixture('doctoral');
  const [admissions, confirmation] = packet.intakes.map(row => reviewIntake(packet, row));
  assert.deepEqual([admissions.output, confirmation.output], ['concept-and-fit-intake', 'panel-review-packet']);
  assert.equal(admissions.fitSupported, false);
  assert.deepEqual(admissions.objectives, [{ id: 'o-a', gaps: ['data', 'achievable-milestone'] }]);
  assert.deepEqual(confirmation.objectives, [{ id: 'o-c', gaps: [] }]);
});

test('F1 intake consolidated: distinct routing and open requirements', observeDoctoralConsolidation);

test('F1 draft original: verify two sources, hold outline and check revised sections', () => {
  const packet = fixture('doctoral');
  const verified = verifyCandidates(packet);
  assert.deepEqual(verified.map(row => `${row.id}@${row.revision}`), ['r-label@v1', 'r-grid@v3']);
  assert.equal(outlineGate(packet, verified), 'hold-approval');
  const changed = structuredClone(packet);
  changed.referenceRecords[0].excerpt += ' (changed)';
  assert.equal(outlineGate(changed, verifyCandidates(changed)), 'hold-references');
  assert.equal(packet.draft.revision, 'map-proposal@v4');
  assert.deepEqual(preflight(packet.draft, verified), [
    { section: 'design', code: 'placeholder' },
    { section: 'design', claim: 'cl-grid', code: 'unverified-source-pin', observed: 'v2', verified: 'v3' },
  ]);
});

test('F1 draft consolidated: route both packets while leaving fit, feasibility and approvals open', observeDoctoralConsolidation);

function shortlist(packet) {
  const dated = (row, issued) => row.record && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && row.date >= issued && row.date <= packet.asOf;
  const reviews = packet.cards.map(card => {
    const gates = card.gates.map(gate => ({
      check: gate.check, clause: gate.clause, record: gate.record, date: gate.date,
      state: dated(gate, card.issued) ? gate.state : 'unknown',
    }));
    const fit = dated(card.fit, card.issued) && card.fit.reason ? card.fit : null;
    const status = gates.some(gate => gate.state === 'fail') ? 'rejected'
      : gates.length && gates.every(gate => gate.state === 'pass') ? 'eligible-in-fixture' : 'conditional';
    return { pin: `${card.id}@${card.revision}`, status, gates, fit };
  });
  const ranked = reviews.filter(row => row.status === 'eligible-in-fixture' && row.fit)
    .sort((a, b) => b.fit.score - a.fit.score || a.pin.localeCompare(b.pin)).map(row => row.pin);
  return { reviews, ranked };
}

test('F2 calls original: screen three versioned cards and rank one by sourced fit', () => {
  const { reviews, ranked } = shortlist(fixture('calls'));
  assert.deepEqual(reviews.map(row => [row.pin, row.status]), [
    ['map-fellowship@v3', 'rejected'], ['map-partnership@v2', 'conditional'], ['map-materials@v1', 'eligible-in-fixture'],
  ]);
  assert.deepEqual(reviews[0].gates[0], { check: 'doctoral-status', clause: 'A1', record: 'status-card@v1', date: '2031-05-20', state: 'fail' });
  assert.deepEqual(reviews[1].gates[0], { check: 'manual-status', clause: 'B1', record: 'intake-note@v1', date: '2031-05-20', state: 'unknown' });
  assert.deepEqual(ranked, ['map-materials@v1']);
  assert.deepEqual(reviews[2].fit, { score: 6, record: 'fit-note@v1 §3', date: '2031-05-25', reason: 'The proposed paper cards match the venue-materials theme.' });
});

test('F2 calls consolidated: mandatory failure outranks fit; dated evidence must clear each condition', () => {
  const packet = fixture('calls');
  const { reviews, ranked } = shortlist(packet);
  assert.ok(reviews[0].fit.score > reviews[2].fit.score);
  assert.equal(reviews[0].status, 'rejected');
  assert.deepEqual(ranked, ['map-materials@v1']);
  assert.deepEqual(reviews[1].gates.map(row => [row.check, row.state, row.date, row.record]), [
    ['manual-status', 'unknown', '2031-05-20', 'intake-note@v1'],
    ['partner-commitment', 'unknown', '2031-05-21', 'draft-partner-note@v1'],
  ]);
  const [status, partner] = packet.cards[1].gates;
  Object.assign(status, { state: 'pass', record: 'fictional-status-record@v2', date: '2031-05-29' });
  assert.equal(shortlist(packet).reviews[1].status, 'conditional');
  Object.assign(partner, { state: 'pass', record: 'fictional-partner-record@v2', date: '2031-06-02' });
  assert.deepEqual(shortlist(packet).ranked, ['map-materials@v1']);
  partner.date = '2031-05-30';
  assert.deepEqual(shortlist(packet).ranked, ['map-partnership@v2', 'map-materials@v1']);
});

test('F2 travel cut original: recompute before and after with unchanged personnel and indirect base', () => {
  const packet = fixture('seed');
  assert.deepEqual(packet.lines.filter(row => row.kind === 'travel').map(row => [row.year, row.before, row.after]), [[1, 700, 700], [2, 1600, 800]]);
  const before = seedReview(packet, 'before');
  const after = seedReview(packet, 'after');
  assert.deepEqual(before.years.map(row => [row.base, row.total]), [[12000, 13900], [9600, 12160]]);
  assert.deepEqual(after.years.map(row => [row.base, row.total]), [[12000, 13900], [9600, 11360]]);
  assert.deepEqual([before.excess, after.excess], [3060, 2260]);
  assert.deepEqual(after.mismatches, [{ year: 2, submitted: 11500, computed: 11360 }]);
});

test('F2 travel cut consolidated: revised annual and grand totals retain all three findings', observeSeedConsolidation);

test('F2 storage original: named currency, monthly assumptions and first negative balances', () => {
  const q = fixture('quarterly');
  assert.equal(q.currency, 'XCU');
  assert.equal(q.reportedJuneClose, 4800);
  assert.deepEqual(q.forecast, {
    start: '2031-07', horizonMonths: 12, monthlyInflows: 0, nonStorageMonthly: 1000, baselineStorage: 200, increasedStorage: 600,
  });
  assert.deepEqual(forecast(q.reportedJuneClose, q.forecast, q.forecast.baselineStorage),
    { month: '2031-11', date: '2031-11-30', previous: 0, balance: -1200 });
  assert.deepEqual(forecast(q.reportedJuneClose, q.forecast, q.forecast.increasedStorage),
    { month: '2031-10', date: '2031-10-31', previous: 0, balance: -1600 });
});

test('F2 storage consolidated: receipt-backed burn and distinct cost bases with unresolved allocation', observeQuarterConsolidation);

test('F2 burn original: separate denominators, receipts and unsupported milestone completion', () => {
  const q = fixture('quarterly');
  const { detail, burn } = reconcile(q);
  for (const [id, count, rate] of [['screen', 100, 10], ['enroll', 40, 40]]) {
    const line = q.lines.find(row => row.id === id);
    assert.deepEqual([line.count, line.rate, line.booked], [count, rate, count * rate]);
    assert.equal(detail.find(row => row.id === id).paid, count * rate);
  }
  assert.ok(detail.every(row => row.matched));
  assert.equal(sum(q.receipts.map(row => row.amount)), burn);
  const { id, claimedComplete, completionEvidence } = q.milestone;
  const findings = claimedComplete && !completionEvidence ? [{ id, code: 'unsupported-completion' }] : [];
  assert.deepEqual(findings, [{ id: 'map-review', code: 'unsupported-completion' }]);
  q.receipts[2].amount -= 1;
  assert.deepEqual(reconcile(q).detail.filter(row => !row.matched), [{ id: 'enroll', paid: 1599, matched: false }]);
});

test('F2 burn consolidated: reconcile receipts and shortfall months without inferring allocation', observeQuarterConsolidation);
