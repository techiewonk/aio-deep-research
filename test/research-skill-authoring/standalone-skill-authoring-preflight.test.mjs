import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  checkTouchedInterface, inspectAdaptation, lintBundle, preflightCatalog, reviewRole,
} from '../../skills/research-skill-authoring/scripts/check-standalone-skill-authoring-preflight.mjs';
import { readExample, scoreExample } from '../../skills/research-skill-authoring/scripts/check-bibliography-acceptance-near-miss.mjs';

const toyBundle = {
  hub: 'preview/SKILL.md',
  hubBudgetBytes: 32,
  documents: [
    { path: 'preview/SKILL.md', description: 'Preview held index records.', body: 'Read the guide.', links: ['guide.md', 'wording/SKILL.md'] },
    { path: 'wording/SKILL.md', description: 'Edit index instructions.', body: 'Return revised wording.', links: [] },
    { path: 'guide.md', body: 'Read both notes.', links: ['references/terms.md', 'references/edge.md'] },
    { path: 'references/terms.md', body: 'Keep the supplied key.', links: [], normative: [{ id: 'key-policy', version: '1' }] },
    { path: 'references/edge.md', body: 'See the key policy.', links: ['references/terms.md'] },
  ],
};

test('role review records the citation loadout and flags each of the three classes without granting access', () => {
  const role = {
    selectedSkills: ['citation-preview', 'retired-index'], registry: ['citation-preview'],
    granted: ['read:snapshot'],
    requests: [
      { capability: 'read:snapshot', requestedBy: 'role' },
      { capability: 'write:index', requestedBy: 'role' },
      { capability: 'connector:sample-catalog', requestedBy: 'hook' },
    ],
    producer: 'preview-role', reviewer: 'preview-role',
  };
  const before = structuredClone(role);
  const result = reviewRole(role);
  assert.equal(result.ok, false);
  assert.deepEqual(result.selectedSkills, ['citation-preview', 'retired-index']);
  assert.deepEqual(result.issues, [
    { code: 'stale-skill', id: 'retired-index' },
    { code: 'ungranted-access', capability: 'write:index', requestedBy: 'role' },
    { code: 'ungranted-access', capability: 'connector:sample-catalog', requestedBy: 'hook' },
    { code: 'producer-self-signoff', role: 'preview-role' },
  ]);
  assert.deepEqual(result.access.map(row => row.disposition), ['already-granted', 'not-granted', 'not-granted']);
  assert.deepEqual(role, before);
  assert.equal(reviewRole({ ...role, selectedSkills: ['citation-preview'], requests: role.requests.slice(0, 1), reviewer: 'review-role' }).ok, true);
});

test('resolving links does not excuse exact trigger collisions or unfilled handoffs', () => {
  assert.deepEqual(lintBundle(toyBundle), { ok: true, issues: [] });
  const candidate = structuredClone(toyBundle);
  candidate.documents[1].description = candidate.documents[0].description;
  candidate.documents[1].body = 'Return: {{ handoff }}';
  assert.deepEqual(lintBundle(candidate), { ok: false, issues: [
    { code: 'duplicate-trigger-description', paths: ['preview/SKILL.md', 'wording/SKILL.md'] },
    { code: 'unfilled-handoff', path: 'wording/SKILL.md' },
  ] });
});

test('a declared hub byte budget and conflicting deep normative versions are checked independently of link resolution', () => {
  const candidate = structuredClone(toyBundle);
  candidate.hubBudgetBytes = 3;
  candidate.documents[0].body = 'éé';
  candidate.documents[4].normative = [{ id: 'key-policy', version: '2' }];
  assert.deepEqual(lintBundle(candidate).issues, [
    { code: 'oversized-hub', path: 'preview/SKILL.md', bytes: 4, limit: 3 },
    { code: 'conflicting-normative-versions', id: 'key-policy', declarations: [
      { path: 'references/terms.md', version: '1' }, { path: 'references/edge.md', version: '2' },
    ] },
  ]);
  candidate.hubBudgetBytes = 4;
  delete candidate.documents[4].normative;
  assert.equal(lintBundle(candidate).ok, true);
});

test('two drafts pin handbook excerpts; an uncited decision and a sibling using an excluded quotation block handoff', () => {
  const pin = (excerptId, disposition, text) => ({
    sourceId: 'toy-index-handbook', revision: 'r2', excerptId, disposition, text,
    sha256: createHash('sha256').update(text, 'utf8').digest('hex'),
  });
  const included = pin('inventory-key', 'included', 'Retain the inventory key.');
  const excluded = pin('retired-label', 'excluded', 'Replace the inventory key with a display label.');
  const anchor = ({ sourceId, revision, excerptId }) => ({ sourceId, revision, excerptId });
  const bundle = {
    excerpts: [included, excluded],
    drafts: [
      { id: 'index-preview', index: [{ id: 'keys', title: 'Inventory keys', anchors: [anchor(included)] }],
        glossary: [{ id: 'inventory-key', definition: 'The key supplied by the inventory.', anchors: [anchor(included)] }],
        decisions: [{ id: 'missing-label', rule: 'If the label is missing, return the key alone.', anchors: [] }] },
      { id: 'index-handoff', index: [{ id: 'keys', title: 'Key handoff', anchors: [anchor(included)] }],
        glossary: [{ id: 'inventory-key', definition: 'The unchanged handoff key.', anchors: [anchor(included)] }],
        decisions: [{ id: 'legacy-display', rule: excluded.text, anchors: [anchor(excluded)] }] },
    ],
  };
  const key = JSON.stringify(['toy-index-handbook', 'r2', 'retired-label']);
  const blocked = inspectAdaptation(bundle);
  assert.equal(blocked.ok, false);
  assert.deepEqual(blocked.issues, [
    { code: 'unanchored-decision', draftId: 'index-preview', section: 'decisions', entryId: 'missing-label' },
    { code: 'excluded-excerpt', draftId: 'index-handoff', section: 'decisions', entryId: 'legacy-display', key },
  ]);
  assert.equal(inspectAdaptation(bundle, { bundleDigest: blocked.bundleDigest }).reviewState, 'blocked');

  const updated = structuredClone(bundle);
  updated.drafts[0].decisions[0] = { id: 'missing-label', rule: included.text, anchors: [anchor(included)] };
  updated.drafts[1].decisions[0] = { id: 'handoff-key', rule: included.text, anchors: [anchor(included)] };
  const ready = inspectAdaptation(updated);
  assert.equal(ready.ok, true);
  const receipt = { bundleDigest: ready.bundleDigest };
  assert.equal(inspectAdaptation(updated, receipt).reviewState, 'matches-modeled-bundle');
  updated.drafts[1].decisions[0].rule = 'Keep the inventory key in the handoff.';
  const stale = inspectAdaptation(updated, receipt);
  assert.notEqual(stale.bundleDigest, receipt.bundleDigest);
  assert.equal(stale.reviewState, 'stale');
  assert.deepEqual(stale.issues, [{ code: 'stale-adaptation-review' }]);
  updated.excerpts[0].text = 'Changed text without a new pin.';
  assert.equal(inspectAdaptation(updated).issues[0].code, 'invalid-source-pin');
});

test('edited fixture field requires the worked example and regression record to match the edited revision', () => {
  const before = { revision: 'r1', fields: { key: 'string', year: 'integer' } };
  const after = { revision: 'r2', fields: { key: 'string', year: 'integer-or-null' } };
  const examples = [{ id: 'preview-example', ...before }];
  const regressions = [{ revision: 'r1', fields: ['year'] }, { revision: 'r2', fields: ['key'] }];
  assert.deepEqual(checkTouchedInterface({ before, after, examples, regressions }), {
    ok: false, changedFields: ['year'], issues: [
      { code: 'stale-worked-example', id: 'preview-example', expectedRevision: 'r2' },
      { code: 'missing-interface-regression', field: 'year', expectedRevision: 'r2' },
    ],
  });
  assert.deepEqual(checkTouchedInterface({ before, after,
    examples: [{ id: 'preview-example', ...after }], regressions: [{ revision: 'r2', fields: ['year'] }],
  }), { ok: true, changedFields: ['year'], issues: [] });
});

test('a matching catalog ID does not authorize a promise beyond trigger and tested behavior', () => {
  const draft = { id: 'citation-preview', triggerCapabilities: ['preview'], acceptanceCapabilities: ['preview'] };
  const good = { capability: 'preview', text: 'Preview citations from a held index.' };
  const extra = { capability: 'export', text: 'Export the complete catalog.' };
  const proposal = { id: draft.id, summaryClauses: [good, extra] };
  assert.deepEqual(preflightCatalog({ draft, proposal }), {
    ok: false, summary: `${good.text} ${extra.text}`, issues: [
      { code: 'overbroad-catalog-promise', ...extra, unsupportedBy: ['trigger', 'acceptance'] },
    ],
  });
  assert.equal(preflightCatalog({ draft, proposal: { ...proposal, summaryClauses: [good] } }).ok, true);
});

test('reuse the exact bibliography reference and replay failure and retest without conflating the two scores', () => {
  const baseline = readExample();
  const good = {
    positive: { activation: 1, outputCorrectness: 1 },
    nearMiss: { activation: 1, outputCorrectness: 'not-applicable' },
  };
  assert.equal(baseline.reference.fragment, '#toy-1-2-undated-inventory-records');
  assert.deepEqual(scoreExample(baseline), good);
  const regression = structuredClone(baseline);
  const undated = regression.fixtures.positive.output.entries.find(entry => entry.year === 'n.d.');
  const exact = structuredClone(undated.exception);
  delete undated.exception.reference;
  assert.deepEqual(scoreExample(regression), { ...good, positive: { activation: 1, outputCorrectness: 0 } });
  const falseActivation = structuredClone(baseline);
  falseActivation.fixtures.nearMiss.activated = true;
  assert.deepEqual(scoreExample(falseActivation), { ...good, nearMiss: { activation: 0, outputCorrectness: 'not-applicable' } });
  undated.exception = exact;
  assert.deepEqual(scoreExample(regression), good);
});
