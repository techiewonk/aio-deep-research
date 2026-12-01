import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSummary, resolvePin, sha256 } from '../../skills/research-context-budgeting/scripts/check-context-budget-and-fidelity.mjs';
import { questionPack, writerPacks } from '../../skills/research-context-budgeting/scripts/check-scoped-evidence-packs.mjs';

function fixture({ includeLater = false } = {}) {
  const excerpts = new Map();
  const grants = new Map();
  function add(id, excerpt, metadata) {
    const bytes = Buffer.from(excerpt);
    excerpts.set(id, bytes);
    grants.set(id, { scope: 'tray-count', sourceId: 'paper-tiles', revision: 'v1',
      sha256: sha256(bytes), claimIds: [], reviewedThrough: 12, ...metadata });
  }
  add('count', 'The tray held 12 paper tiles.', { locator: 'Results, paragraph 1', role: 'support', claimIds: ['tile-count'] });
  add('limitation', 'Limitation: only flat tiles were counted.', { locator: 'Methods, paragraph 2', role: 'limitation', reviewedThrough: 10 });
  add('decoration', 'Décor notes are outside the main count.', { locator: 'Appendix, paragraph 1', role: 'context' });
  if (includeLater) {
    add('later-count', 'The tray held 30 paper tiles and was sealed.', { scope: 'another-project', revision: 'v2',
      locator: 'Results, paragraph 1', role: 'support', claimIds: ['tile-count', 'sealed-tray'] });
  }
  const budget = excerpts.get('count').length + excerpts.get('limitation').length;
  const modules = [
    { id: 'tray-count', budget, paragraphs: [{ id: 'p1', intent: 'Report the count with its limitation.',
      claimId: 'tile-count', evidence: [
        { passageId: 'decoration', tier: 'context', required: false },
        { passageId: 'count', tier: 'primary', required: true },
        { passageId: 'limitation', tier: 'primary', required: true },
      ] }] },
    { id: 'storage', budget, paragraphs: [{ id: 'p1', intent: 'Say whether the tray was sealed.',
      claimId: 'sealed-tray', evidence: [{ passageId: 'count', tier: 'primary', required: false }] }] },
  ];
  const anchor = id => {
    const { sourceId, revision, locator, sha256 } = grants.get(id);
    return { passageId: id, sourceId, revision, locator, sha256 };
  };
  return { excerpts, grants, modules, budget, anchor };
}

test('writer pack retains exact required evidence, logs trimming and scope gaps, and invalidates selectively', () => {
  const { excerpts, grants, modules, budget, anchor } = fixture();
  const lookups = [];
  const build = (changes = {}) => writerPacks({ modules, grants, asOf: 10,
    excerpts: { get(id) { lookups.push(id); return excerpts.get(id); } }, ...changes });
  const first = build();
  assert.deepEqual(lookups, ['count', 'limitation', 'decoration']);
  const [storage, tray] = first.records;
  assert.equal(tray.id, 'tray-count');
  assert.equal(tray.status, 'ready');
  assert.equal(tray.usedBytes, budget);
  const [paragraph] = tray.paragraphs;
  assert.equal(paragraph.intent, modules[0].paragraphs[0].intent);
  assert.deepEqual(paragraph.retained.map(({ anchor, tier, required, role, excerpt }) => ({ anchor, tier, required, role, excerpt })),
    ['count', 'limitation'].map((id, i) => ({ anchor: anchor(id), tier: 'primary', required: true,
      role: i === 0 ? 'support' : 'limitation', excerpt: excerpts.get(id).toString() })));
  assert.deepEqual(paragraph.omissions, [{ tier: 'context', required: false, reason: 'trimmed-optional',
    anchor: anchor('decoration'), bytes: excerpts.get('decoration').length }]);
  assert.deepEqual(paragraph.gaps, []);
  assert.equal(storage.id, 'storage');
  assert.equal(storage.status, 'unresolved');
  assert.deepEqual(storage.paragraphs[0].retained, []);
  assert.deepEqual(storage.paragraphs[0].omissions, [{ tier: 'primary', required: false, reason: 'not-permitted' }]);
  assert.deepEqual(storage.paragraphs[0].gaps, ['support-gap']);
  assert.deepEqual(first.jsonl.trimEnd().split('\n').map(line => JSON.parse(line)), first.records);
  assert.equal(build({ modules: [...modules].reverse(), previous: first.digests }).jsonl, first.jsonl);

  const edited = structuredClone(modules);
  edited[0].paragraphs[0].intent = 'Contrast the observed count with its scope.';
  const updated = build({ modules: edited, previous: first.digests });
  assert.deepEqual(updated.invalidated, ['tray-count']);
  assert.deepEqual(updated.records[0], storage);
  assert.notEqual(updated.records[1].digest, tray.digest);

  const changedBytes = new Map(excerpts).set('limitation', Buffer.from('Limitation: revised bytes.'));
  const unpinned = build({ excerpts: changedBytes, previous: first.digests });
  assert.deepEqual(unpinned.invalidated, ['tray-count']);
  assert.equal(unpinned.records[1].status, 'blocked');
  assert.deepEqual(unpinned.records[1].paragraphs[0].retained, []);
  assert.ok(unpinned.records[1].paragraphs[0].omissions.some(row => row.reason === 'missing-or-changed-passage'));
});

test('questions cite exact allowed passages, flag staleness, and abstain without reading a conflicting later revision', () => {
  const { excerpts, grants, anchor } = fixture({ includeLater: true });
  const reads = [];
  const input = { scope: 'tray-count', grants, asOf: 11,
    excerpts: { get(id) { reads.push(id); assert.notEqual(id, 'later-count'); return excerpts.get(id); } },
    claims: [{ id: 'tile-count', passageIds: ['later-count', 'count', 'limitation'] },
      { id: 'sealed-tray', passageIds: ['later-count', 'count'] }],
  };
  const report = questionPack(input);
  assert.deepEqual(reads, ['count', 'limitation']);
  assert.deepEqual(report, [
    { id: 'tile-count', status: 'mapped-current-support', citations: ['count', 'limitation'].map((id, i) => ({
      anchor: anchor(id), role: i === 0 ? 'support' : 'limitation', freshness: i === 0 ? 'current' : 'stale',
      excerpt: excerpts.get(id).toString(), bytes: excerpts.get(id).length,
    })) },
    { id: 'sealed-tray', status: 'abstain', citations: [] },
  ]);
  const [expired] = questionPack({ ...input, asOf: 13 });
  assert.equal(expired.status, 'abstain');
  assert.equal(expired.citations[0].freshness, 'stale');
});

test('existing summary checker rejects removal of a warning or stop although the number and limitation remain', () => {
  const { excerpts } = fixture();
  const anchors = new Map([
    ['count', excerpts.get('count')], ['limitation', excerpts.get('limitation')],
    ['warning', Buffer.from('Warning: a second tray has not been counted.')],
    ['stop', Buffer.from('Stop: do not release the tally yet.')],
  ]);
  const pins = [...anchors].map(([id, bytes]) => ({ id, sha256: sha256(bytes) }));
  const explanation = Buffer.from('Appendix: the tray was labelled Café.');
  const paragraph = rows => Buffer.from(rows.map(bytes => bytes.toString()).join('\n'));
  const before = paragraph([...anchors.values(), explanation]);
  const shorter = paragraph([...anchors.values()]);
  assert.ok(shorter.length < before.length);
  assert.deepEqual(checkSummary(before, shorter, pins, anchors), {
    status: 'passed', beforeBytes: before.length, afterBytes: shorter.length, issues: [],
  });
  for (const id of ['warning', 'stop']) {
    const after = paragraph([...anchors.keys()].filter(key => key !== id).map(key => anchors.get(key)));
    assert.ok(after.toString().startsWith(`${anchors.get('count')}\n${anchors.get('limitation')}\n`));
    const report = checkSummary(before, after, pins, anchors);
    assert.deepEqual(report, { status: 'failed', beforeBytes: Buffer.byteLength(before.toString()),
      afterBytes: Buffer.byteLength(after.toString()), issues: [{ pin: pins.find(pin => pin.id === id), reason: 'omitted-anchor' }] });
    assert.deepEqual(resolvePin(anchors, report.issues[0].pin), anchors.get(id));
  }
});
