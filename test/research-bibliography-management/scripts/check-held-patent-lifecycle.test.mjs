import assert from 'node:assert/strict';
import test from 'node:test';
import { crosswalkHeldLifecycle } from '../../../skills/research-bibliography-management/scripts/check-held-patent-lifecycle.mjs';

const held = () => ({ records: [
  { id: 'app', kind: 'patent-application', number: 'toy-10', publicationId: 'pub' },
  { id: 'mark', kind: 'trademark', number: 'toy-10' },
  { id: 'pub', kind: 'patent-publication', number: 'toy-20', grantId: 'grant' },
  { id: 'grant', kind: 'patent-grant', number: 'toy-30' },
] });

test('original: link the lifecycle without merging a same-number trademark', () => {
  const result = crosswalkHeldLifecycle(held());
  assert.deepEqual(result.links.map(({ from, to }) => [from, to]), [['app', 'pub'], ['pub', 'grant']]);
  assert.deepEqual(result.records.filter(row => row.number === 'toy-10').map(row => row.kind), ['patent-application', 'trademark']);
});

test('consolidated: retain each distinct role and resolve evidence against the supplied fields', () => {
  const input = held();
  input.records.forEach(Object.freeze);
  Object.freeze(input.records);
  const { records, links } = crosswalkHeldLifecycle(input);
  assert.deepEqual(records, input.records);
  assert.deepEqual(links, [
    { from: 'app', type: 'published-as', to: 'pub', locator: '/records/0/publicationId' },
    { from: 'pub', type: 'granted-as', to: 'grant', locator: '/records/2/grantId' },
  ]);
  for (const { from, to, locator } of links) {
    const [, , index, field] = locator.split('/');
    assert.equal(input.records[index].id, from);
    assert.equal(input.records[index][field], to);
  }
});

test('does not infer absent links and refuses wrong kinds, dangling targets, and duplicate IDs', () => {
  const input = held();
  delete input.records[0].publicationId;
  input.records[2].number = input.records[0].number;
  assert.deepEqual(crosswalkHeldLifecycle(input).links.map(row => row.from), ['pub']);
  input.records[0].publicationId = 'mark';
  assert.throws(() => crosswalkHeldLifecycle(input), /wrong-kind target at \/records\/0\/publicationId/);
  input.records[0].publicationId = 'unknown';
  assert.throws(() => crosswalkHeldLifecycle(input), /Missing or wrong-kind/);
  input.records[1].id = 'app';
  assert.throws(() => crosswalkHeldLifecycle(input), /Duplicate held ID/);
});
