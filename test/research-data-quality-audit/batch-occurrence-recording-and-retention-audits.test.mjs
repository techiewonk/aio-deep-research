import assert from 'node:assert/strict';
import test from 'node:test';
import { auditBatchSignal, auditOccurrenceIntake, auditRecordingExport, compareFormatSnapshots,
  auditVersionedRetention } from '../../skills/research-data-quality-audit/scripts/check-batch-occurrence-recording-and-retention-audits.mjs';
import { auditChannels } from '../../skills/research-data-quality-audit/scripts/check-denominator-and-schema-audits.mjs';
import { retentionMatrix } from '../../skills/research-data-quality-audit/scripts/check-column-layer-retention-and-grid-controls.mjs';

test('a crossed classroom matrix removes a batch contrast but preserves a group contrast', () => {
  const design = { batches: ['day-one', 'day-two'], groups: ['oak', 'elm'] };
  const rows = [
    { id: 'r1', batch: 'day-one', group: 'oak', value: 10 },
    { id: 'r2', batch: 'day-one', group: 'elm', value: 14 },
    { id: 'r3', batch: 'day-two', group: 'oak', value: 16 },
    { id: 'r4', batch: 'day-two', group: 'elm', value: 20 },
  ];
  const receipt = auditBatchSignal(rows, design);
  assert.deepEqual(receipt.before, { batch: 6, group: 4 });
  assert.deepEqual(receipt.after, { batch: 0, group: 4 });
  assert.deepEqual(receipt.corrected.map(({ id, value }) => [id, value]), [['r1', 13], ['r2', 17], ['r3', 13], ['r4', 17]]);
  assert.equal(receipt.preservation, 'toy-contrast-preserved');
  const confounded = auditBatchSignal([rows[0], rows[3]], design);
  assert.deepEqual(confounded.before, { batch: 10, group: 10 });
  assert.deepEqual(confounded.cells.map(row => row.n), [1, 0, 0, 1]);
  assert.equal(confounded.after, null);
  assert.equal(confounded.corrected, null);
  assert.equal(confounded.reason, 'confounded');
  assert.equal(confounded.preservation, 'withheld');
  assert.equal(auditBatchSignal(rows.slice(0, 3), design).reason, 'incomplete-crossing');
  assert.equal(auditBatchSignal([...rows, { ...rows[0], id: 'r5' }], design).reason, 'unequal-cell-counts');
});

test('an invented field-card catalog keeps source credit and separates quarantine from uneven effort', () => {
  const row = { id: 'resolved', taxonId: 'paper-taxon-1', match: 'exact', date: '2026-02-28',
    latitude: 40, longitude: 120, uncertainty: 10, area: 'upper' };
  const dataset = { id: 'class-cards', query: 'paper taxa in the upper and lower practice areas',
    attribution: 'Imaginary Classroom Field-Card Team', license: 'CC BY 4.0' };
  const audit = auditOccurrenceIntake({ ...dataset, rows: [row,
    { ...row, id: 'unresolved', match: 'ambiguous', taxonId: null },
    { ...row, id: 'fuzzy', match: 'fuzzy' },
    { ...row, id: 'future', date: '2026-04-01' },
    { ...row, id: 'impossible-date', date: '2026-02-30' },
    { ...row, id: 'axes-swapped', latitude: 120, longitude: 40 },
    { ...row, id: 'imprecise', uncertainty: 31 },
    { ...row, id: 'at-boundary', uncertainty: 30, area: 'lower' },
  ] }, { asOf: '2026-03-01', maxUncertainty: 30, effortByArea: [
    { area: 'upper', visits: 7 }, { area: 'lower', visits: 2 },
  ] });
  assert.deepEqual(audit.dataset, dataset);
  assert.deepEqual(audit.retained.map(({ id, coverage }) => [id, coverage]), [
    ['resolved', 'coverage-limited'], ['at-boundary', 'coverage-limited'],
  ]);
  assert.deepEqual(audit.quarantined, [
    { id: 'unresolved', reasons: ['taxon-unresolved'] }, { id: 'fuzzy', reasons: ['taxon-unresolved'] },
    { id: 'future', reasons: ['invalid-date'] }, { id: 'impossible-date', reasons: ['invalid-date'] },
    { id: 'axes-swapped', reasons: ['invalid-coordinate'] }, { id: 'imprecise', reasons: ['uncertainty-out-of-bounds'] },
  ]);
});

test('simulator export reload preserves raw unit IDs and review dispositions', () => {
  const recording = { id: 'class-board', sortRevision: 'sort-2', units: [
    { id: 'unit-14', channel: 'board-left', drift: 0.1, disposition: 'keep' },
    { id: 'unit-29', channel: 'board-right', drift: 0.9, disposition: 'keep' },
    { id: 'unit-36', channel: 'board-left', drift: 0, disposition: 'uncertain' },
  ] };
  const reloaded = JSON.parse(JSON.stringify({ recordingId: 'class-board', sortRevision: 'sort-2',
    units: [{ id: 'unit-14', channel: 'board-left' }],
    dispositions: [{ id: 'unit-36', disposition: 'uncertain' }, { id: 'unit-29', disposition: 'uncertain' },
      { id: 'unit-14', disposition: 'keep' }],
  }));
  const audit = auditRecordingExport(recording, reloaded, 0.5);
  assert.deepEqual(audit.rawUnits, recording.units);
  assert.equal(audit.rawUnits[1].disposition, 'keep');
  assert.deepEqual(audit.uncertainIds, ['unit-29', 'unit-36']);
  assert.deepEqual(audit.driftingIds, ['unit-29']);
  assert.deepEqual(audit.acceptedIds, ['unit-14']);
  assert.equal(audit.accepted, true);
  const renumbered = auditRecordingExport(recording, { ...reloaded, units: [{ ...reloaded.units[0], id: 'unit-1' }] }, 0.5);
  assert.equal(renumbered.accepted, false);
  assert.deepEqual(renumbered.issues, [{ code: 'unexpected-export-id', id: 'unit-1' }, { code: 'missing-kept-id', id: 'unit-14' }]);
  assert.deepEqual(auditRecordingExport(recording, { ...reloaded, dispositions: reloaded.dispositions.slice(1) }, 0.5).issues,
    [{ code: 'export-disposition-mismatch', id: 'unit-36' }]);
});

test('school bulletin aggregates compare matched formats only, with no missing-format zero fill', () => {
  const first = { period: 'term-1', measure: 'registrations-v1', days: 14, formats: [
    { format: 'poster', total: 12 }, { format: 'notice', total: 3 },
  ] };
  const second = { period: 'term-2', measure: 'registrations-v1', days: 14, formats: [{ format: 'poster', total: 15 }] };
  assert.deepEqual(compareFormatSnapshots(first, second), { periods: ['term-1', 'term-2'],
    matched: [{ format: 'poster', before: 12, after: 15, change: 3 }], leftOnly: ['notice'], rightOnly: [],
    sameBasis: true, overall: 'not-comparable' });
  assert.deepEqual(compareFormatSnapshots(first, { ...second, measure: 'registrations-v2' }).matched, []);
  assert.equal(compareFormatSnapshots(first, { ...second, formats: [...second.formats, { format: 'notice', total: 0 }] }).overall, 'comparable');
});

test('retention counts people within one versioned window and does not reconcile incompatible reports', () => {
  const definition = { revision: 'return-v1', unit: 'distinct-person', window: [10, 20], denominatorLineage: 'roster-v2' };
  const groups = [
    { id: 'oak', eligibleIds: ['o1', 'o2', 'o3'], events: [
      { person: 'o1', day: 10 }, { person: 'o1', day: 11 }, { person: 'o2', day: 19 },
      { person: 'o3', day: 20 }, { person: 'visitor', day: 14 },
    ] },
    { id: 'elm', eligibleIds: ['e1', 'e2'], events: [{ person: 'e1', day: 10 }, { person: 'e1', day: 11 }, { person: 'e2', day: 9 }] },
  ];
  const first = { id: 'summary', ...definition, totals: [{ id: 'oak', eligible: 3, retained: 2 }, { id: 'elm', eligible: 2, retained: 1 }] };
  const second = { ...first, id: 'pivot', totals: [...first.totals].reverse() };
  const audit = candidate => auditVersionedRetention(definition, groups, [first, candidate]);
  assert.deepEqual(audit(second).totals, [
    { id: 'oak', eligible: 3, retained: 2, duplicateEvents: 1, outsideRosterEvents: 1 },
    { id: 'elm', eligible: 2, retained: 1, duplicateEvents: 1, outsideRosterEvents: 0 },
  ]);
  assert.equal(audit(second).comparison, 'comparable');
  for (const [changed, reason] of [[{ unit: 'event' }, 'unit'], [{ window: [10, 21] }, 'window'],
    [{ denominatorLineage: 'roster-v1' }, 'denominatorLineage'], [{ revision: 'return-v2' }, 'revision'],
    [{ totals: first.totals.map(row => ({ ...row, retained: row.retained + 1 })) }, 'group-totals']]) {
    const result = audit({ ...second, ...changed });
    assert.equal(result.comparison, 'blocked');
    assert.deepEqual(result.reports, [{ id: 'summary', issues: [] }, { id: 'pivot', issues: [reason] }]);
  }
});

test('reuse stage denominators and cohort maturity without pooling fictional channels', () => {
  const audit = auditChannels([
    { id: 'hall-notice', viewDefinition: 'scan-v1', followUpDaysKey: 'day-14', mature: true,
      view: { eligible: 50, observed: 40 }, completion: { eligible: 12, observed: 6 }, retention: { eligible: 6, observed: 4 } },
    { id: 'class-bulletin', viewDefinition: 'read-v1', followUpDaysKey: 'day-7', mature: false,
      view: { eligible: 80, observed: 40 }, completion: { eligible: 8, observed: 2 }, retention: { eligible: 2, observed: 1 } },
  ]);
  assert.deepEqual(audit.channels.map(({ stages }) => [stages.view.observed, stages.view.eligible,
    stages.completion.eligible, stages.completion.rate, stages.retention.eligible, stages.retention.status, stages.retention.rate]),
  [[40, 50, 12, 0.5, 6, 'verified', 4 / 6], [40, 80, 8, 0.25, 2, 'immature', null]]);
  assert.equal(audit.pooledLift, 'blocked');
  assert.equal(audit.boundedComparison, null);
  const [cohort] = retentionMatrix([{ id: 'class-bulletin', enrollees: [
    { enrolledDay: 8, observedThroughDay: 15, retainedAtHorizon: true },
    { enrolledDay: 12, observedThroughDay: 15, retainedAtHorizon: false },
  ] }], { asOfDay: 15, horizonDays: 7, definitionVersion: 'retention-v1' });
  assert.deepEqual([cohort.enrolled, cohort.eligible, cohort.retained, cohort.nonretained, cohort.unclassified], [2, 1, 1, 0, 1]);
});
