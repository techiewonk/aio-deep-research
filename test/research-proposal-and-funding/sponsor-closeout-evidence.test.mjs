import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { forecastLedger } from '../../skills/research-proposal-and-funding/scripts/check-amendment-funnel-and-award-reconciliation.mjs';
import { reviewSponsorCloseout } from '../../skills/research-proposal-and-funding/scripts/check-sponsor-closeout-evidence.mjs';

const asset = new URL('../../skills/research-proposal-and-funding/assets/wayfinding-award-variance-and-sponsor-closeout.md', import.meta.url);
const bytes = row => Buffer.from(JSON.stringify(row));
const pin = rowBytes => createHash('sha256').update(rowBytes).digest('hex');

test('one wayfinding award: spending variance and sponsor evidence remain separate', () => {
  const blocks = [...readFileSync(asset, 'utf8').matchAll(/^```json funding-records\r?\n([\s\S]*?)^```\r?$/gm)];
  assert.equal(blocks.length, 1);
  const { budget, award, links, snapshots, alternatives } = JSON.parse(blocks[0][1]);
  const { ledger, firstBreach } = forecastLedger(budget);
  assert.deepEqual(ledger.map(row => row.lines.map(line => line.kind)), [['setup', 'consumables'], ['consumables']]);
  const consumables = ledger.flatMap(row => row.lines.filter(line => line.kind === 'consumables'));
  assert.deepEqual(consumables.map(row => [row.paidQuantity, row.unitCost, row.paid]), [[7, 2, 14], [4, 2, 8]]);
  assert.deepEqual(ledger.map(row => [row.complete, row.actual, row.committedUnpaid, row.uncommittedForecast,
    row.forecast, row.cumulative, row.observedVariance, row.comparison]), [
    [true, 44, 6, 0, 50, 50, 2, 'closed-month'],
    [false, 8, 22, 26, 56, 106, null, 'incomplete-do-not-compare'],
  ]);
  assert.equal(firstBreach, '2031-02');
  assert.equal(forecastLedger({ ...budget, cap: 50 }).firstBreach, '2031-02');
  assert.equal(forecastLedger({ ...budget, cap: 49 }).firstBreach, '2031-01');
  assert.equal(forecastLedger({ ...budget, cap: 106 }).firstBreach, null);

  const localSnapshots = new Map(snapshots.map(row => [row.source, bytes(row)]));
  const baseline = { award, links, snapshots: localSnapshots };
  const pending = reviewSponsorCloseout(baseline);
  assert.equal(pending.award, 'wayfinding-award@1');
  assert.equal(pending.status, 'pending');
  assert.equal(pending.sponsorAuthorization, 'not-assessed');
  assert.deepEqual(pending.rows.slice(0, 2).map(row => [row.id, row.clause, row.status, row.evidence.ref, row.evidence.sha256, row.value, row.unit]), [
    ['routes', 'wayfinding-award@1#evaluation.1', 'figure-verified-in-fixture', 'map-count@2#summary.1', links[0].sha256, 8, 'routes'],
    ['reviews', 'wayfinding-award@1#evaluation.2', 'figure-verified-in-fixture', 'review-count@1#summary.2', links[1].sha256, 12, 'reviews'],
  ]);
  assert.deepEqual(pending.rows[2], { id: 'sessions', clause: 'wayfinding-award@1#evaluation.3', metric: 'sessions-completed',
    unit: 'sessions', status: 'pending', reason: 'missing-metric-or-approved-deviation' });

  const addEvidence = ({ link, snapshot }) => ({ ...baseline, links: [...links, link],
    snapshots: new Map([...localSnapshots, [snapshot.source, bytes(snapshot)]]) });
  const tally = alternatives.tally;
  const deviation = alternatives.deviation;
  for (const [alternative, rowStatus, ref] of [
    [tally, 'figure-verified-in-fixture', 'session-count@1#summary.1'],
    [deviation, 'deviation-linked-in-fixture', 'deviation-register@1#entry.1'],
  ]) {
    const input = addEvidence(alternative);
    const report = reviewSponsorCloseout(input);
    assert.equal(report.status, 'requirements-linked-in-fixture');
    assert.equal(report.sponsorAuthorization, 'not-assessed');
    assert.deepEqual(report.rows.slice(0, 2), pending.rows.slice(0, 2));
    assert.equal(report.rows[2].status, rowStatus);
    assert.deepEqual(report.rows[2].evidence, { ref, sha256: alternative.link.sha256 });
    assert.equal(reviewSponsorCloseout({ ...input, links }).status, 'pending');
  }

  const repin = (alternative, change) => {
    const snapshot = { ...alternative.snapshot, ...change };
    return addEvidence({ snapshot, link: { ...alternative.link, sha256: pin(bytes(snapshot)) } });
  };
  for (const [input, reason] of [
    [{ ...baseline, links: [...links, tally.link] }, 'unlocated-evidence'],
    [addEvidence({ ...tally, snapshot: { ...tally.snapshot, value: 4 } }), 'invalid-snapshot'],
    [addEvidence({ ...tally, link: { ...tally.link, value: 4 } }), 'metric-or-deviation-not-verified'],
    [repin(tally, { unit: 'routes' }), 'metric-or-deviation-not-verified'],
    [repin(deviation, { decision: 'proposed' }), 'metric-or-deviation-not-verified'],
    [repin(deviation, { award: 'wayfinding-award@2' }), 'evidence-scope-mismatch'],
  ]) {
    const report = reviewSponsorCloseout(input);
    assert.equal(report.status, 'pending');
    assert.deepEqual(report.rows[2], { ...pending.rows[2], reason });
  }
});
