import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assessBlend, auditOntology, compareModels, draftTaxonomy, reviewPatternTransfer } from '../../../skills/research-theory-mapping/scripts/check-model-blend-taxonomy-and-ontology.mjs';

const asset = readFileSync(new URL('../../../skills/research-theory-mapping/assets/model-blend-taxonomy-and-ontology-fixtures.md', import.meta.url), 'utf8');
const fixtures = [...asset.matchAll(/^```json\r?\n([\s\S]*?)^```$/gm)].map(match => JSON.parse(match[1]));
const { models, blend, taxonomy } = fixtures[0];

function relationObservation() {
  const result = compareModels(models);
  assert.deepEqual(result.shared, [{ from: 'cue', predicate: 'reduces', to: 'routing-errors', spans: [
    { source: 'tray-model', revision: 'r1', locator: 'L1', excerpt: 'A guide reduces misplaced tiles.' },
    { source: 'card-model', revision: 'r3', locator: 'L4', excerpt: 'A marker reduces cards filed in the wrong slot.' },
  ] }]);
  assert.deepEqual(result.excluded.map(({ term, reason, spans }) => [term, reason, spans.map(span => span.locator)]),
    [['buffer', 'different-directed-relations', ['L2', 'L5']]]);
  assert.equal(result.scope, 'declared-model-structure-only');
}

function alreadyInSource() {
  assert.deepEqual(assessBlend(blend)[1], { id: 'guide-visible', measure: 'visibility-flag', combined: true,
    sourceAlone: [{ factor: 'guide', outcome: true }, { factor: 'latch', outcome: false }],
    status: 'already-in-source', interaction: null });
}

function relationBlendConsolidated() {
  relationObservation();
  alreadyInSource();
}

test('F-07367246b12e154f relation original: two spans and no vocabulary-only match', relationObservation);
test('F-07367246b12e154f relation consolidated: shared spans, rejected label and pre-existing effect', relationBlendConsolidated);
test('F-07367246b12e154f blend original: same measure, both solo runs, combined interaction and source effect', () => {
  assert.deepEqual(assessBlend(blend)[0], { id: 'guided-lock', measure: 'guided-lock-flag', combined: true,
    sourceAlone: [{ factor: 'guide', outcome: false }, { factor: 'latch', outcome: false }],
    status: 'interaction-in-toy-rule', interaction: { rule: 'all', requires: ['guide', 'latch'] } });
  alreadyInSource();
});
test('F-07367246b12e154f blend consolidated: retained shared spans and negative controls', relationBlendConsolidated);

function assertAmbiguous(result) {
  assert.deepEqual(result.placements.find(row => row.id === 'P3'), {
    id: 'P3', term: 'buffer', status: 'ambiguous', candidates: ['batching', 'routing'], span: taxonomy.records[2].span,
  });
  assert.ok(result.tree.every(branch => branch.leaves.every(leaf => !leaf.evidence.some(row => row.id === 'P3'))));
}
function sixPaperGaps(result) {
  assertAmbiguous(result);
  assert.deepEqual(result.tree[0].leaves.find(row => row.id === 'stacking'), { id: 'stacking', status: 'unsupported', evidence: [] });
  assert.deepEqual(result.active, { revision: 'r4', label: 'Card and tray practices' });
  assert.equal(result.draftRevision, 'r5');
  assert.equal(result.draftStatus, 'unreviewed');
}
function fourPaperObservation() {
  const rows = taxonomy.records.slice(0, 4);
  const result = draftTaxonomy({ ...taxonomy, records: [...rows, structuredClone(rows[0])],
    branches: [{ id: 'organizing', leaves: ['routing', 'batching'] }] });
  const evidence = i => ({ id: rows[i].id, span: rows[i].span });
  assert.equal(result.placements.length, 4);
  assert.deepEqual(result.tree, [{ id: 'organizing', leaves: [
    { id: 'routing', status: 'sourced', evidence: [evidence(0), evidence(3)] },
    { id: 'batching', status: 'sourced', evidence: [evidence(1)] },
  ] }]);
  assertAmbiguous(result);
}

test('F-07367246b12e154f taxonomy original: six reviewed papers, sourced nodes and pinned prior', () => {
  const result = draftTaxonomy(taxonomy);
  assert.equal(taxonomy.records.filter(row => row.reviewed).length, 6);
  assert.equal(result.placements.length, 6);
  const spansFor = indices => indices.map(i => ({ id: taxonomy.records[i].id, span: taxonomy.records[i].span }));
  assert.deepEqual(result.tree[0].leaves.slice(0, 2), [
    { id: 'routing', status: 'sourced', evidence: spansFor([0, 3, 5]) },
    { id: 'batching', status: 'sourced', evidence: spansFor([1, 4]) },
  ]);
  sixPaperGaps(result);
});
test('F-07367246b12e154f taxonomy consolidated: unsupported leaf and ambiguous placement do not replace approved prior', () => {
  sixPaperGaps(draftTaxonomy(taxonomy));
});
test('F-07367246b12e154f harvest original: deduplicated records in a nested map, no inferred scope', fourPaperObservation);
test('F-07367246b12e154f harvest consolidated: two sourced leaves and unresolved term', fourPaperObservation);

test('F-07367246b12e154f guard: mismatched measure or absent review/span cannot support a finding', () => {
  const draft = structuredClone(blend);
  draft.outcomes[0].blendMeasure = 'different-flag';
  assert.deepEqual(assessBlend(draft)[0], { id: 'guided-lock', measure: 'guided-lock-flag', status: 'open' });
  const incomplete = structuredClone(taxonomy);
  incomplete.records[0].span.locator = '';
  incomplete.records[1].reviewed = false;
  assert.deepEqual(draftTaxonomy(incomplete).placements.slice(0, 2).map(row => row.status), ['open', 'open']);
  const missingSpan = structuredClone(models);
  missingSpan[0].relations[0].locator = '';
  assert.throws(() => compareModels(missingSpan), /source span/);
});

const { ontology, directionCase, patterns, transfer } = fixtures[1];

function competencyGaps() {
  const result = auditOntology(ontology);
  assert.equal(result.validation, 'failed');
  assert.equal(result.semanticCompleteness, 'not-assessed');
  assert.deepEqual(result.issues.find(row => row.code === 'subclass-cycle'), { code: 'subclass-cycle', classes: ['card', 'tray'] });
  assert.deepEqual(result.issues.find(row => row.code === 'missing-or-unknown-range'), { code: 'missing-or-unknown-range', term: 'routes' });
  assert.deepEqual(result.unanswered, ['route-placement']);
  assert.deepEqual(result.queries, [
    { id: 'route-placement', status: 'unanswered', blockers: ['missing-or-unknown-range', 'subclass-cycle', 'no-matching-directed-type'], evidence: [] },
    { id: 'marker-placement', status: 'answered-in-fixture', blockers: [], evidence: [ontology.edges[1].span] },
  ]);
  return result;
}

test('F-0a701a0566f46319 constraints original: cycle, missing range, blocked competency, no completeness claim', competencyGaps);
test('F-0a701a0566f46319 constraints consolidated: frozen graph defects and affected unanswered query', competencyGaps);
test('F-0a701a0566f46319 identities original: aliases unresolved, unsupported class, cycle and unanswered query', () => {
  const result = competencyGaps();
  const conflict = { alias: 'holder', candidates: ['card', 'tray'], status: 'unresolved' };
  assert.deepEqual(result.unresolvedAliases, [conflict]);
  assert.deepEqual(result.issues.find(row => row.code === 'conflicting-alias'), { code: 'conflicting-alias', ...conflict });
  assert.deepEqual(result.issues.find(row => row.code === 'unsupported-class'), { code: 'unsupported-class', classId: 'holder-insert' });
});
test('F-0a701a0566f46319 identities consolidated: frozen cycle, missing range and query disposition', competencyGaps);
test('F-0a701a0566f46319 revision original: reversed reused term leaves only its query unanswered', () => {
  const { revision, subclasses, relation, edge } = directionCase;
  const result = auditOntology({ ...ontology, revision, subclasses, relations: [relation, ontology.relations[1]], edges: [edge, ontology.edges[1]] });
  assert.equal(result.revision, 'r3');
  assert.equal(result.priorRevision, 'r1');
  assert.deepEqual(result.issues.find(row => row.code === 'reversed-term'), { code: 'reversed-term', term: 'routes', before: ['card', 'tray'], after: ['tray', 'card'] });
  assert.deepEqual(result.unanswered, ['route-placement']);
  assert.deepEqual(result.queries, [
    { id: 'route-placement', status: 'unanswered', blockers: ['reversed-term', 'no-matching-directed-type'], evidence: [] },
    { id: 'marker-placement', status: 'answered-in-fixture', blockers: [], evidence: [ontology.edges[1].span] },
  ]);
});
test('F-0a701a0566f46319 revision consolidated: frozen cycle and missing range block the affected query', competencyGaps);

function transferObservation() {
  const result = reviewPatternTransfer(patterns, transfer);
  assert.deepEqual(result.entries, patterns);
  assert.deepEqual(result.entries.map(({ label, span, conditions }) => [label, span.source, span.revision, span.locator, conditions]), [
    ['Sorting buffer', 'bench-notes', 'r1', 'L7', { 'operator-count': 1, 'holding-slot': 'reserved' }],
    ['Sort buffer', 'desk-notes', 'r2', 'L7', { 'operator-count': 2, 'holding-slot': 'shared' }],
  ]);
  assert.deepEqual(result.selected, patterns[1]);
  assert.equal(result.status, 'unsupported-transfer');
  assert.deepEqual(result.unsupported, [{ condition: 'holding-slot', required: 'shared', supplied: null, reason: 'missing' }]);
}

test('F-0a701a0566f46319 transfer original: exact source retrieves context and preserves both entries', transferObservation);
test('F-0a701a0566f46319 transfer consolidated: distinct source links and unsupported assumption', transferObservation);
test('F-0a701a0566f46319 guard: absent competency evidence and ambiguous source lookup stay open', () => {
  const result = auditOntology({ ...ontology, edges: [ontology.edges[0]] });
  assert.deepEqual(result.queries[1], { id: 'marker-placement', status: 'unanswered', blockers: ['no-evidence-for-directed-edge'], evidence: [] });
  assert.equal(reviewPatternTransfer(patterns, { ...transfer, revision: 'r9' }).status, 'open');
  assert.equal(reviewPatternTransfer([...patterns, structuredClone(patterns[1])], transfer).status, 'open');
  const matching = reviewPatternTransfer(patterns, { ...transfer, proposedConditions: patterns[1].conditions });
  assert.equal(matching.status, 'declared-conditions-match-only');
});
