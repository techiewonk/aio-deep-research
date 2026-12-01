import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkRegistration, fixturePins, inspectTeaching, inspectTerm, reloadRegistration,
} from '../../../skills/research-data-preparation/scripts/check-pinned-vocabulary-candidates.mjs';

const v1 = { revision: 'workshop-v1', sha256: '34dbc6ead96027c1393a3ec444b10d05e2c1b861540fde131ff939faac407ed4' };
const v2 = { revision: 'workshop-v2', sha256: 'a95cf124348c11907eaf76bf131163e4dcd5b04c63de9d86b9c9edc81338eae7' };
const east = { revision: 'teaching-east-r3', sha256: '670e247860f3d3a4b4e531ae58a1808677aafc72b7912e60bb98363b1b6263d3' };
const west = { revision: 'teaching-west-r8', sha256: '2903dd2fac72739096f8d9586e3d264b8d3168fba42accc2afbd6ac29485188f' };
const teaching = [east, west];
const old = { rowId: 'inventory-01', termId: 'ITEM:OLD', originalLabel: 'Old Sconce (as entered)' };
const strip = { rowId: 'inventory-02', termId: 'ITEM:STRIP', originalLabel: 'Strip' };
const missing = { rowId: 'inventory-03', termId: 'ITEM:MISSING', originalLabel: 'Unlisted lamp' };
const ids = result => result.candidates.map(({ id }) => id);

test('registration identifies the exact eligible revision and refuses unknown IDs and mismatched pins', () => {
  assert.deepEqual(fixturePins(), { vocabularies: [v1, v2], teaching });
  for (const [row, eligiblePin, blockedPin, blockedDisposition] of [
    [old, v1, v2, 'blocked-obsolete'], [strip, v2, v1, 'blocked-unknown'],
  ]) {
    const allowed = checkRegistration(eligiblePin, row);
    assert.equal(allowed.disposition, 'eligible');
    assert.deepEqual(allowed.record, { ...row, vocabulary: eligiblePin });
    const denied = checkRegistration(blockedPin, row);
    assert.equal(denied.disposition, blockedDisposition);
    assert.equal(denied.record, null);
  }
  for (const pin of [v1, v2]) {
    const denied = checkRegistration(pin, missing);
    assert.equal(denied.disposition, 'blocked-unknown');
    assert.deepEqual(denied.original, missing);
    assert.deepEqual(denied.match.vocabulary, pin);
    assert.equal(denied.record, null);
  }
  const alias = checkRegistration(v1, { ...old, termId: 'desk arc' });
  assert.equal(alias.disposition, 'blocked-unknown');
  assert.equal(alias.record, null);
  for (const bad of [{ ...v1, sha256: v2.sha256 }, { revision: v1.revision }, { ...v1, revision: 'latest' }]) {
    assert.throws(() => checkRegistration(bad, old), /No exact held vocabulary pin/);
  }
});

test('serialized v1 registrations reload against v1 after v2 registration; invalid terms stay explicit', () => {
  const registered = checkRegistration(v1, old);
  assert.equal(checkRegistration(v2, strip).disposition, 'eligible');
  const serialized = JSON.stringify(registered.record);
  assert.deepEqual(reloadRegistration(JSON.parse(serialized)), registered);
  const obsolete = checkRegistration(v2, old);
  assert.deepEqual(obsolete.original, old);
  assert.equal(obsolete.disposition, 'blocked-obsolete');
  assert.equal(obsolete.record, null);
  assert.equal(obsolete.match.candidateState, 'multiple');
  assert.throws(() => reloadRegistration({ ...registered.record, vocabulary: v2 }), /blocked-obsolete/);
  assert.throws(() => reloadRegistration({ ...missing, vocabulary: v1 }), /blocked-unknown/);
  assert.throws(() => reloadRegistration({ ...registered.record, vocabulary: { ...v1, sha256: v2.sha256 } }),
    /No exact held vocabulary pin/);
});

test('active, obsolete and unknown IDs report one, multiple and zero candidates without remapping', () => {
  assert.deepEqual(inspectTerm(v2, 'id', 'ITEM:ARC'), {
    input: 'ITEM:ARC', kind: 'id', vocabulary: v2, termStatus: 'active',
    matchedTerms: [{ id: 'ITEM:ARC', label: 'Arc task lamp', status: 'active' }], candidateState: 'one',
    candidates: [{ id: 'ITEM:ARC', label: 'Arc task lamp', evidence: { vocabulary: v2, matchedBy: 'id' } }],
  });
  const obsolete = inspectTerm(v2, 'id', 'ITEM:OLD');
  assert.deepEqual(obsolete, {
    input: 'ITEM:OLD', kind: 'id', vocabulary: v2, termStatus: 'obsolete',
    matchedTerms: [{ id: 'ITEM:OLD', label: 'Old sconce', status: 'obsolete' }], candidateState: 'multiple',
    candidates: [['ITEM:ARC', 'Arc task lamp'], ['ITEM:CUBE', 'Cube lamp']].map(([id, label]) => ({
      id, label, evidence: { vocabulary: v2, matchedBy: 'replacement', obsoleteId: 'ITEM:OLD', originalMatch: 'id' },
    })),
  });
  assert.deepEqual(inspectTerm(v2, 'id', 'ITEM:MISSING'), {
    input: 'ITEM:MISSING', kind: 'id', vocabulary: v2, termStatus: 'unknown',
    matchedTerms: [], candidateState: 'zero', candidates: [],
  });
});

test('literal aliases retain evidence for canonical targets and do not collapse ambiguous results', () => {
  for (const [pin, input, state, expected] of [
    [v1, 'desk arc', 'one', ['ITEM:ARC']], [v1, 'reading light', 'multiple', ['ITEM:ARC', 'ITEM:CUBE']],
    [v1, 'Reading Light', 'zero', []], [v2, 'reading light', 'one', ['ITEM:ARC']],
  ]) {
    const result = inspectTerm(pin, 'alias', input);
    assert.equal(result.input, input);
    assert.equal(result.kind, 'alias');
    assert.deepEqual(result.vocabulary, pin);
    assert.equal(result.candidateState, state);
    assert.deepEqual(ids(result), expected);
    assert.deepEqual(result.candidates.map(candidate => candidate.evidence),
      expected.map(() => ({ vocabulary: pin, matchedBy: 'alias' })));
    assert.equal(Object.hasOwn(result, 'selectedId'), false);
  }
  const oldAlias = inspectTerm(v2, 'alias', 'wall light');
  assert.equal(oldAlias.termStatus, 'obsolete');
  assert.equal(oldAlias.candidateState, 'multiple');
  assert.deepEqual(ids(oldAlias), ['ITEM:ARC', 'ITEM:CUBE']);
  assert.deepEqual(oldAlias.candidates.map(c => c.evidence.originalMatch), ['alias', 'alias']);
});

test('pinned crosswalk keeps unmatched, single and multiple fictional stock rows', () => {
  const stock = ['STOCK:00', 'STOCK:01', 'STOCK:02'];
  const results = inspectTeaching(teaching, 'stock-id', stock);
  assert.deepEqual(results.map(row => [row.input, row.kind, row.candidateState, ids(row)]), [
    ['STOCK:00', 'stock-id', 'zero', []], ['STOCK:01', 'stock-id', 'one', ['ITEM:ARC']],
    ['STOCK:02', 'stock-id', 'multiple', ['ITEM:ARC', 'ITEM:CUBE']],
  ]);
  assert.deepEqual(results[1].candidates, [{ id: 'ITEM:ARC', evidence: [east] }]);
  assert.deepEqual(results[2].candidates, [{ id: 'ITEM:ARC', evidence: [east] }, { id: 'ITEM:CUBE', evidence: [west] }]);
  assert.equal(Object.hasOwn(results[2], 'selectedId'), false);
});

test('teaching synonyms retain original values, both candidates or none, and both exact source revisions', () => {
  const inputs = ['study glow', 'unlisted'];
  assert.deepEqual(inspectTeaching(teaching, 'synonym', inputs), [
    { input: 'study glow', kind: 'synonym', candidateState: 'multiple',
      candidates: [{ id: 'ITEM:ARC', evidence: [east] }, { id: 'ITEM:CUBE', evidence: [west] }],
      sources: [{ ...east, matchedIds: ['ITEM:ARC'] }, { ...west, matchedIds: ['ITEM:CUBE'] }] },
    { input: 'unlisted', kind: 'synonym', candidateState: 'zero', candidates: [],
      sources: [{ ...east, matchedIds: [] }, { ...west, matchedIds: [] }] },
  ]);
  for (const bad of [[east], [west, west], [east, { ...west, sha256: east.sha256 }], [east, { ...west, revision: 'latest' }]]) {
    assert.throws(() => inspectTeaching(bad, 'synonym', inputs), /Both exact held teaching table pins/);
  }
});
