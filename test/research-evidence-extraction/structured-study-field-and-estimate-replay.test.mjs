import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { extractStudy } from '../../skills/research-evidence-extraction/scripts/check-held-study-snapshot-and-media-receipts.mjs';
import { collectEstimates, compareSplitUnits, extractEstimate, extractFields, extractOutcomes, indexEvidence, normalizeLength }
  from '../../skills/research-evidence-extraction/scripts/check-structured-study-field-and-estimate-replay.mjs';

const group = 'shape-sort';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const artifact = source => {
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, revision: 'r1', ...source }));
  return { bytes, sha256: sha(bytes), id: source.id };
};
const reported = (value, unit) => ({ status: 'reported', value, ...(unit ? { unit } : {}) });
const unreported = { status: 'unreported' };
const unavailable = { status: 'unavailable' };
const na = { status: 'not-applicable' };
const section = (id, kind, page, label, fields, extra = {}) => ({ id, kind, page, label, fields, experiment: group, ...extra });
const core = artifact({ id: 'paper-a', depth: 'full-text', sections: [
  section('m1', 'methods', 2, 'A-1', {
    comparator: reported('flat-tray'), length: reported(25, 'mm'), sampling: unreported, exclusion: unreported,
    splitUnit: reported('piece'), method: reported('manual count'), population: reported('mixed shapes'),
  }),
  section('r1', 'results', 5, 'A-4', {
    measure: reported('rejection-gap'), estimate: reported(4), variance: unreported, recalibration: na,
  }, { comparisonSection: 'm1' }),
  section('bin-a', 'results', 6, 'A-5', {
    followUp: reported(1, 'minute'), arm: reported('sloped-tray'), events: reported(0), denominator: reported(20),
  }, { outcomeKind: 'binary' }),
  section('bin-b', 'results', 6, 'A-5', {
    followUp: reported(1, 'minute'), arm: reported('flat-tray'), events: reported(3), denominator: unreported,
  }, { outcomeKind: 'binary' }),
  section('cont', 'results', 7, 'A-6', {
    followUp: reported(5, 'minute'), arm: reported('sloped-tray'), n: reported(20), mean: reported(8.5, 'mm'), sd: reported(1.5, 'mm'),
  }, { outcomeKind: 'continuous' }),
  section('tte', 'results', 8, 'A-7', {
    followUp: reported(10, 'minute'), contrast: reported('sloped vs flat'), hazardRatio: reported(0.7),
  }, { outcomeKind: 'time-to-event' }),
], table: { id: 'T2', page: 5, label: 'A-4', rows: [
  { row: 2, experiment: group, outcomes: { rejects: reported(0), variance: unreported, calibration: unavailable } },
  { row: 3, experiment: 'ring-sort', outcomes: { rejects: reported(3), variance: na } },
] } });
const brief = artifact({ id: 'paper-b', depth: 'abstract-only', sections: [
  section('a1', 'abstract', 1, 'Abstract', { estimate: reported(2), method: unavailable }),
] });
const second = artifact({ id: 'paper-c', depth: 'full-text', sections: [
  section('m1', 'methods', 3, 'C-2', { length: reported(2.5, 'cm'), splitUnit: reported('batch'),
    method: reported('camera count'), population: reported('triangles only') }),
  section('r1', 'results', 4, 'C-3', { measure: reported('rejection-gap'), estimate: reported(7) }, { comparisonSection: 'm1' }),
] });
const noSplit = artifact({ id: 'paper-d', depth: 'full-text', sections: [
  section('m1', 'methods', 1, 'D-1', { splitUnit: unreported }),
] });
const request = (section, field) => ({ experiment: group, section, field });
const one = (held, section, field) => extractFields(held, [request(section, field)])[0];
const locator = (held, kind, page, label, section, field) => ({
  sourceId: held.id, revision: 'r1', sha256: held.sha256, kind, page, label, section, field,
});
const method = (field) => locator(core, 'methods', 2, 'A-1', 'm1', field);
const result = (field) => locator(core, 'results', 5, 'A-4', 'r1', field);
const abstract = (field) => locator(brief, 'abstract', 1, 'Abstract', 'a1', field);

function consolidated() {
  const at = row => ({ sourceId: 'paper-a', revision: 'r1', sha256: core.sha256, table: 'T2', page: 5, label: 'A-4', row });
  assert.throws(() => extractStudy(core, [{ experiment: group, row: 3, outcome: 'rejects' }]), /belongs to another experiment/);
  assert.deepEqual(extractStudy(core, [
    { experiment: group, row: 2, outcome: 'variance' },
    { experiment: group, row: 2, outcome: 'calibration' },
    { experiment: 'ring-sort', row: 3, outcome: 'variance' },
  ]), [
    { experiment: group, outcome: 'variance', status: 'unreported', locator: at(2) },
    { experiment: group, outcome: 'calibration', status: 'unavailable', locator: at(2) },
    { experiment: 'ring-sort', outcome: 'variance', status: 'not-applicable', locator: at(3) },
  ]);
}

test('F-352e6111c722831b original 481fd1f6: cross-section estimate and comparator', () => {
  const spec = { experiment: group, section: 'r1', comparator: 'flat-tray' };
  const { estimate, comparison, variance } = extractEstimate(core, spec);
  assert.deepEqual([estimate.value, estimate.locator, comparison.value, comparison.locator],
    [4, result('estimate'), 'flat-tray', method('comparator')]);
  assert.deepEqual(variance, { depth: 'full-text', experiment: group, field: 'variance', ...unreported, locator: result('variance') });
  assert.throws(() => extractEstimate(core, { ...spec, comparator: 'sloped-tray' }), /comparator mismatch/);
  assert.throws(() => extractEstimate({ ...core, bytes: Buffer.from(core.bytes.toString().replace('flat-tray', 'sloped-tray')) }, spec), /digest/);
});

test('F-352e6111c722831b original 48730260: JSON field export retains depth and missing states', () => {
  const exported = JSON.parse(JSON.stringify([
    one(core, 'r1', 'variance'), one(brief, 'a1', 'method'), one(core, 'r1', 'recalibration'),
  ]));
  assert.deepEqual(exported, [
    { depth: 'full-text', experiment: group, field: 'variance', ...unreported, locator: result('variance') },
    { depth: 'abstract-only', experiment: group, field: 'method', ...unavailable, locator: abstract('method') },
    { depth: 'full-text', experiment: group, field: 'recalibration', ...na, locator: result('recalibration') },
  ]);
});

test('F-352e6111c722831b original 93a257f9: depth-limited evidence bank', () => {
  const a = indexEvidence(core, [request('m1', 'comparator'), request('r1', 'estimate'), request('r1', 'variance')]);
  const b = indexEvidence(brief, [request('a1', 'estimate'), request('a1', 'method')]);
  assert.deepEqual([...a.bank, ...b.bank].map(field => [field.value, field.locator]),
    [['flat-tray', method('comparator')], [4, result('estimate')], [2, abstract('estimate')]]);
  assert.deepEqual(a.gaps, [{ depth: 'full-text', experiment: group, field: 'variance', ...unreported, locator: result('variance') }]);
  assert.deepEqual(b.gaps, [{ depth: 'abstract-only', experiment: group, field: 'method', ...unavailable,
    limitation: 'depth-limited', locator: abstract('method') }]);
});

test('F-352e6111c722831b original a57c4385: located methods normalization preserves the originals', () => {
  const fields = [one(core, 'm1', 'length'), one(second, 'm1', 'length')].map(normalizeLength);
  assert.deepEqual(fields, [
    { reported: { depth: 'full-text', experiment: group, field: 'length', ...reported(25, 'mm'), locator: method('length') },
      normalized: { value: 25, unit: 'mm', factor: 1 } },
    { reported: { depth: 'full-text', experiment: group, field: 'length', ...reported(2.5, 'cm'),
      locator: locator(second, 'methods', 3, 'C-2', 'm1', 'length') }, normalized: { value: 25, unit: 'mm', factor: 10 } },
  ]);
  const missing = one(core, 'm1', 'sampling');
  assert.deepEqual(missing, { depth: 'full-text', experiment: group, field: 'sampling', ...unreported, locator: method('sampling') });
  assert.throws(() => normalizeLength(missing), /unsupported/);
});

test('F-352e6111c722831b consolidated: shared-table wrong experiment and distinct missing states', consolidated);

const expectedFields = (held, kind, page, label, section, fields) => Object.fromEntries(
  Object.entries(fields).map(([field, state]) => [field, { depth: 'full-text', experiment: group, field, ...state,
    locator: locator(held, kind, page, label, section, field) }]),
);
const contextSpec = artifact => ({ artifact, experiment: group, methods: 'm1', results: 'r1' });

test('F-fdbd77a2967d71a3 original 26271f88: distinct outcome kinds, follow-ups and missing arm denominator', () => {
  const expected = [
    ['bin-a', 'binary', 6, 'A-5', { followUp: reported(1, 'minute'), arm: reported('sloped-tray'), events: reported(0), denominator: reported(20) }],
    ['bin-b', 'binary', 6, 'A-5', { followUp: reported(1, 'minute'), arm: reported('flat-tray'), events: reported(3), denominator: unreported }],
    ['cont', 'continuous', 7, 'A-6', { followUp: reported(5, 'minute'), arm: reported('sloped-tray'), n: reported(20), mean: reported(8.5, 'mm'), sd: reported(1.5, 'mm') }],
    ['tte', 'time-to-event', 8, 'A-7', { followUp: reported(10, 'minute'), contrast: reported('sloped vs flat'), hazardRatio: reported(0.7) }],
  ];
  assert.deepEqual(extractOutcomes(core, expected.map(([section, kind]) => ({ section, kind, experiment: group }))),
    expected.map(([section, kind, page, label, fields]) => ({ kind, fields: expectedFields(core, 'results', page, label, section, fields) })));
  assert.throws(() => extractOutcomes(core, [{ experiment: group, section: 'tte', kind: 'binary' }]), /outcome kind mismatch/);
});

test('F-fdbd77a2967d71a3 original 2774f8a9: conflicting and missing split units block direct comparison', () => {
  const [a, b, d] = [core, second, noSplit].map(contextSpec);
  assert.deepEqual(compareSplitUnits([a, b, d]), {
    fields: [
      expectedFields(core, 'methods', 2, 'A-1', 'm1', { splitUnit: reported('piece') }).splitUnit,
      expectedFields(second, 'methods', 3, 'C-2', 'm1', { splitUnit: reported('batch') }).splitUnit,
      expectedFields(noSplit, 'methods', 1, 'D-1', 'm1', { splitUnit: unreported }).splitUnit,
    ], reasons: ['different-split-units', 'missing-split-unit'], comparison: 'blocked',
  });
  assert.deepEqual(compareSplitUnits([a, b]).reasons, ['different-split-units']);
  assert.deepEqual(compareSplitUnits([a, d]).reasons, ['missing-split-unit']);
});

test('F-fdbd77a2967d71a3 original 3b6f61a6: retain both same-name estimates and linked context', () => {
  const { records, status } = collectEstimates([core, second].map(contextSpec));
  assert.equal(status, 'distinct-estimates-retained');
  assert.deepEqual(records, [
    { ...expectedFields(core, 'results', 5, 'A-4', 'r1', { measure: reported('rejection-gap'), estimate: reported(4) }),
      ...expectedFields(core, 'methods', 2, 'A-1', 'm1', { method: reported('manual count'), population: reported('mixed shapes') }) },
    { ...expectedFields(second, 'results', 4, 'C-3', 'r1', { measure: reported('rejection-gap'), estimate: reported(7) }),
      ...expectedFields(second, 'methods', 3, 'C-2', 'm1', { method: reported('camera count'), population: reported('triangles only') }) },
  ]);
  assert.deepEqual(collectEstimates([second, core].map(contextSpec)).records, [...records].reverse());
});

test('F-fdbd77a2967d71a3 original 3cd899db: located methods/results and unreported exclusion', () => {
  const actual = extractFields(core, [request('m1', 'method'), request('r1', 'estimate'), request('m1', 'exclusion')]);
  assert.deepEqual(actual, [
    expectedFields(core, 'methods', 2, 'A-1', 'm1', { method: reported('manual count') }).method,
    expectedFields(core, 'results', 5, 'A-4', 'r1', { estimate: reported(4) }).estimate,
    expectedFields(core, 'methods', 2, 'A-1', 'm1', { exclusion: unreported }).exclusion,
  ]);
});

test('F-fdbd77a2967d71a3 consolidated: shared-table wrong experiment and distinct missing states', consolidated);
