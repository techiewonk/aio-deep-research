import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { chartScopingReview, previewRegistryAmendment } from '../../../skills/research-review-protocol/scripts/check-scoping-chart-and-registry-amendment.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
const concepts = ['wayfinding', 'checkout'];
const contexts = ['branch', 'mobile'];
const pcc = { population: 'Library patrons', concept: 'Self-service kiosk use', context: 'Branches and mobile libraries' };

function scopeFixture(settings) {
  const reports = settings.map(([concept, context], index) => ({ id: `report-${index + 1}`, concept, context }));
  const includedIds = reports.map(report => report.id);
  const handoffs = {
    'protocol-v1': `${pcc.population}; ${pcc.concept}; ${pcc.context}\n`,
    'selection-v1': `Included IDs: ${includedIds.join(', ')}\n`,
    'chart-v1': `${reports.map(row => `${row.id}: ${row.concept}; ${row.context ?? 'unknown'}`).join('\n')}\n`,
  };
  // Fictional receipt assignments, not a scientific assessment of item applicability or reporting quality.
  const named = new Map([[4, 'protocol-v1'], [14, 'selection-v1'], [15, 'chart-v1']]);
  const checklist = { datedOn: '2025-02-03', items: Array.from({ length: 22 }, (_, index) => {
    const number = index + 1;
    if (named.has(number)) {
      const handoff = named.get(number);
      return { number, status: 'receipt', handoff, sha256: sha256(handoffs[handoff]) };
    }
    if ([12, 16].includes(number)) return { number, status: 'not-applicable', reason: 'No critical appraisal in this fixture.' };
    return { number, status: 'blocked', reason: `Reporting section for item ${number} not supplied.` };
  }) };
  return { pcc, concepts, contexts, includedIds, reports, checklist, handoffs };
}

const gap = { context: 'mobile', concept: 'checkout', reportIds: [], status: 'corpus-gap' };

function assertChecklist(output, fixture) {
  assert.equal(output.checklist.datedOn, '2025-02-03');
  assert.deepEqual(output.checklist.items.map(item => item.number), Array.from({ length: 22 }, (_, i) => i + 1));
  const applicable = output.checklist.items.filter(item => item.status !== 'not-applicable');
  assert.deepEqual(applicable.filter(item => item.status === 'receipt').map(({ number, handoff, sha256: hash }) => [number, handoff, hash]),
    [[4, 'protocol-v1', sha256(fixture.handoffs['protocol-v1'])], [14, 'selection-v1', sha256(fixture.handoffs['selection-v1'])],
      [15, 'chart-v1', sha256(fixture.handoffs['chart-v1'])]]);
  assert.equal(applicable.filter(item => item.status === 'blocked' && item.reason).length, 17);
}

test('088817b8: six inclusions span two contexts and reconcile to a dated checklist', () => {
  const fixture = scopeFixture([['wayfinding', 'branch'], ['checkout', 'branch'], ['wayfinding', 'mobile'],
    ['wayfinding', 'branch'], ['checkout', 'branch'], ['wayfinding', 'mobile']]);
  const output = chartScopingReview(fixture);
  assert.deepEqual(output.pcc, pcc);
  assert.deepEqual(output.includedIds, ['report-1', 'report-2', 'report-3', 'report-4', 'report-5', 'report-6']);
  assert.deepEqual(output.cells, [
    { context: 'branch', concept: 'wayfinding', reportIds: ['report-1', 'report-4'], status: 'charted' },
    { context: 'branch', concept: 'checkout', reportIds: ['report-2', 'report-5'], status: 'charted' },
    { context: 'mobile', concept: 'wayfinding', reportIds: ['report-3', 'report-6'], status: 'charted' }, gap,
  ]);
  assert.deepEqual(output.unknown, []);
  assertChecklist(output, fixture);
  assert.throws(() => chartScopingReview({ ...fixture, reports: fixture.reports.slice(1) }), /reconcile exactly/);
  assert.throws(() => chartScopingReview({ ...fixture, checklist: { ...fixture.checklist, datedOn: '2025-02-30' } }), /dated dispositions/);
});

test('41fe29df: five inclusions retain unknown setting separately from the empty cell', () => {
  const fixture = scopeFixture([['wayfinding', 'branch'], ['checkout', 'branch'], ['wayfinding', 'mobile'],
    ['wayfinding', 'branch'], ['checkout', null]]);
  const output = chartScopingReview(fixture);
  assert.equal(output.includedIds.length, 5);
  assert.deepEqual(output.unknown, [{ id: 'report-5', concept: 'checkout' }]);
  assert.deepEqual(output.cells.flatMap(cell => cell.reportIds), ['report-1', 'report-4', 'report-2', 'report-3']);
  assert.deepEqual(output.cells.filter(cell => cell.status === 'corpus-gap'), [gap]);
  assertChecklist(output, fixture);
  assert.throws(() => chartScopingReview({ ...fixture, handoffs: { ...fixture.handoffs, 'chart-v1': 'different chart\n' } }), /Item 15.*exact handoff/);
  const noBlocker = fixture.checklist.items.map(item => item.number === 1 ? { number: 1, status: 'blocked' } : item);
  assert.throws(() => chartScopingReview({ ...fixture, checklist: { ...fixture.checklist, items: noBlocker } }), /Item 1.*explicit reason/);
});

const registryV1 = {
  schemaVersion: 1,
  categories: [
    { id: 'setting', handoffs: ['chart-template', 'setting-notes'], fields: [
      { id: 'site', labels: { en: 'Site', 'zh-CN': '地点' }, detail: 'Reported site only.' },
    ] },
    { id: 'population', handoffs: ['population-notes'], fields: [
      { id: 'patron', labels: { en: 'Patron group' }, detail: 'Use the reported group.' },
    ] },
  ],
};
const add = (id, fieldId, label, detail) => ({ id, kind: 'add', category: 'setting', fieldId, labels: { en: label }, detail });
const withField = field => ({ ...registryV1, categories: [
  { ...registryV1.categories[0], fields: [...registryV1.categories[0].fields, field] }, registryV1.categories[1],
] });
const proposal = (locale, ...operations) => bytes({ schemaVersion: 1, locale, operations });
const review = (registryBytes, proposalBytes, ...selectedIds) => ({
  registrySha256: sha256(registryBytes), proposalSha256: sha256(proposalBytes), selectedIds,
});

test('015e41ca: a category/field collision is rejected while the declared new field is previewed', () => {
  const input = bytes(registryV1);
  const changes = proposal('en', add('duplicate-site', 'site', 'Replacement', 'Leave this out.'),
    add('add-room', 'room', 'Room', 'Preserve the reported room.'));
  const selection = review(input, changes, 'duplicate-site', 'add-room');
  const outcome = previewRegistryAmendment(input, changes, selection);
  const room = { id: 'room', labels: { en: 'Room' }, detail: 'Preserve the reported room.' };
  assert.deepEqual(outcome.previewBytes, bytes(withField(room)));
  assert.deepEqual(outcome.conflicts, [{ operationId: 'duplicate-site', category: 'setting', fieldId: 'site',
    handoffsToRevisit: ['chart-template', 'setting-notes'], reason: 'duplicate-field-id' }]);
  assert.deepEqual(outcome.delta, [{ operationId: 'add-room', category: 'setting', fieldId: 'room',
    handoffsToRevisit: ['chart-template', 'setting-notes'], property: 'field', before: null, after: room }]);
  assert.equal(outcome.beforeSha256, selection.registrySha256);
  assert.equal(outcome.afterSha256, sha256(bytes(withField(room))));
  const duplicateRegistry = bytes(withField(registryV1.categories[0].fields[0]));
  assert.throws(() => previewRegistryAmendment(duplicateRegistry, changes, review(duplicateRegistry, changes, 'add-room')), /must be unique/);
});

test('2e6a3f50: changed registry bytes require renewed review in both locale packs', () => {
  const v1 = bytes(registryV1);
  const v2 = bytes(withField({ id: 'room', labels: { en: 'Room' }, detail: 'Already added in v2.' }));
  for (const locale of ['en', 'zh-CN']) {
    const changes = proposal(locale, add('add-device', 'device', 'Device', 'Record only the reported type.'));
    const stale = previewRegistryAmendment(v2, changes, review(v1, changes, 'add-device'));
    assert.deepEqual(stale, { status: 'renewed-review-required', beforeSha256: sha256(v2), proposalSha256: sha256(changes) });
    const current = previewRegistryAmendment(v2, changes, review(v2, changes, 'add-device'));
    assert.equal(current.status, 'preview');
    assert.deepEqual(JSON.parse(current.previewBytes).categories[0].fields.map(field => field.id), ['site', 'room', 'device']);
    assert.throws(() => previewRegistryAmendment(v2, Buffer.concat([changes, Buffer.from(' ')]), review(v2, changes, 'add-device')),
      /exact proposal revision/);
  }
});

test('3cfa1a38: localized-label preview retains the stable ID and omits unselected detail', () => {
  const input = bytes(registryV1);
  const changes = proposal('zh-CN',
    { id: 'label-site', kind: 'set-label', category: 'setting', fieldId: 'site', locale: 'zh-CN', value: '服务地点' },
    { id: 'detail-site', kind: 'set-detail', category: 'setting', fieldId: 'site', value: 'Do not preview this detail.' });
  const outcome = previewRegistryAmendment(input, changes, review(input, changes, 'label-site'));
  const expected = structuredClone(registryV1);
  expected.categories[0].fields[0].labels['zh-CN'] = '服务地点';
  assert.deepEqual(input, bytes(registryV1));
  assert.deepEqual(outcome.previewBytes, bytes(expected));
  assert.deepEqual(outcome.delta, [{ operationId: 'label-site', category: 'setting', fieldId: 'site',
    handoffsToRevisit: ['chart-template', 'setting-notes'], property: 'labels.zh-CN', before: '地点', after: '服务地点' }]);
  assert.deepEqual([outcome.beforeSha256, outcome.afterSha256], [sha256(input), sha256(bytes(expected))]);
  assert.notEqual(outcome.beforeSha256, outcome.afterSha256);
  const v2 = Buffer.concat([input, Buffer.from(' ')]);
  assert.equal(previewRegistryAmendment(v2, changes, review(input, changes, 'label-site')).status, 'renewed-review-required');
});

test('d9a68bab: select one of two field additions and preview the exact category and detail delta', () => {
  const input = bytes(registryV1);
  const changes = proposal('en', add('add-device', 'device', 'Device', 'Use the device type reported by the study.'),
    add('add-room', 'room', 'Room', 'Do not preview this field.'));
  const outcome = previewRegistryAmendment(input, changes, review(input, changes, 'add-device'));
  const device = { id: 'device', labels: { en: 'Device' }, detail: 'Use the device type reported by the study.' };
  const expected = bytes(withField(device));
  assert.equal(outcome.status, 'preview');
  assert.deepEqual(outcome.previewBytes, expected);
  assert.deepEqual(outcome.delta, [{ operationId: 'add-device', category: 'setting', fieldId: 'device',
    handoffsToRevisit: ['chart-template', 'setting-notes'], property: 'field', before: null, after: device }]);
  assert.deepEqual(outcome.conflicts, []);
  assert.deepEqual([outcome.beforeSha256, outcome.proposalSha256, outcome.afterSha256], [sha256(input), sha256(changes), sha256(expected)]);
  assert.throws(() => previewRegistryAmendment(input, changes, review(input, changes, 'missing-selection')), /unknown operation/);
});
